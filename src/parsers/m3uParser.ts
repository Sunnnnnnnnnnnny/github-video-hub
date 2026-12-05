/**
 * M3U / M3U8 解析（架构 §4.5 / F-03b）。
 *
 * 边界：不解析加密；不解析 `#EXT-X-MEDIA`（v1.0 忽略并记 warning）；
 * 不递归子播放列表内容；不请求任何 URL。
 */

import type { ParseContext, RawParseOutput, RawVideoItem } from '@/domain/types';

export interface ExtInfInfo {
  /** -1 或缺失 → null */
  duration: number | null;
  title: string | null;
  attributes: Record<string, string>;
}

/** 解析属性列表：`KEY=VALUE,KEY="VALUE"` */
export function parseAttributeList(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  const pattern = /([A-Za-z0-9-]+)\s*=\s*(?:"([^"]*)"|([^,]*))/g;
  let match: RegExpExecArray | null = pattern.exec(raw);
  while (match !== null) {
    const key = match[1];
    if (key !== undefined) {
      const quoted = match[2];
      const bare = match[3];
      result[key.toUpperCase()] = (quoted ?? bare ?? '').trim();
    }
    match = pattern.exec(raw);
  }
  return result;
}

/** 解析 `#EXTINF:<duration>[ attrs],title` */
export function parseExtInf(line: string): ExtInfInfo | null {
  if (!line.startsWith('#EXTINF:')) {
    return null;
  }
  const body = line.slice('#EXTINF:'.length);

  // duration 是开头的数字（可能为负或小数），其后可能跟属性列表
  const durationMatch = body.match(/^\s*(-?\d+(?:\.\d+)?)/);
  const durationNum = durationMatch?.[1] !== undefined ? Number(durationMatch[1]) : Number.NaN;
  const duration =
    Number.isFinite(durationNum) && durationNum >= 0 ? Math.round(durationNum) : null;

  const afterDuration = durationMatch?.[1] !== undefined ? body.slice(durationMatch[1].length) : body;
  const firstComma = afterDuration.indexOf(',');
  const attrPart = firstComma >= 0 ? afterDuration.slice(0, firstComma) : afterDuration;
  const rest = firstComma >= 0 ? afterDuration.slice(firstComma + 1) : '';

  const attributes: Record<string, string> = attrPart.includes('=')
    ? parseAttributeList(attrPart)
    : {};

  const title = rest.trim();
  return {
    duration,
    title: title.length > 0 ? title : null,
    attributes,
  };
}

/** 已知但不影响的指令 */
const IGNORED_DIRECTIVES: readonly string[] = [
  '#EXT-X-VERSION',
  '#EXT-X-TARGETDURATION',
  '#EXT-X-MEDIA-SEQUENCE',
  '#EXT-X-DISCONTINUITY',
  '#EXT-X-PLAYLIST-TYPE',
  '#EXT-X-ENDLIST',
  '#EXT-X-INDEPENDENT-SEGMENTS',
];

/**
 * 播放器专有选项行：静默跳过，**不提取任何字段、不产生 warning、不改变当前条目状态**。
 *
 * 实测依据（B 路核验 `iptv-org/iptv` 的 `streams/aw.m3u`，含 3 行 `#EXTVLCOPT`）：
 * 该行夹在 `#EXTINF` 与其 URL 之间，若终止当前条目会导致整条丢失。
 * 带 `http-user-agent` / `http-referrer` 的流在浏览器 `<video>` 中必然播不了，
 * 最终 status 会落到 link_broken / cors_blocked —— 这是播放期的事，解析期不预判。
 */
const PLAYER_OPTION_DIRECTIVES: readonly string[] = ['#EXTVLCOPT:', '#EXTVLC-'];

function emptyOutput(): RawParseOutput {
  return {
    items: [],
    warnings: [],
    ignoredCount: 0,
    detectedTitle: null,
    failure: null,
    lfsSuspects: [],
    encryptedIndexes: [],
  };
}

/** 从 URL 末段取文件名（去扩展名） */
function lastSegmentName(url: string): string | null {
  const withoutQuery = url.split('?')[0]?.split('#')[0] ?? url;
  const segments = withoutQuery.split('/').filter((s) => s.length > 0);
  const last = segments[segments.length - 1];
  if (last === undefined) return null;
  const dot = last.lastIndexOf('.');
  const base = dot > 0 ? last.slice(0, dot) : last;
  return base.length > 0 ? base : null;
}

interface PendingEntry {
  duration: number | null;
  title: string | null;
  resolution: string | null;
  encrypted: boolean;
  isStreamInf: boolean;
}

/**
 * 逐行状态机解析 M3U / M3U8。
 * 永不抛异常：整体失败通过 `RawParseOutput.failure` 表达。
 */
export function parseM3u(text: string, _ctx: ParseContext): RawParseOutput {
  const output = emptyOutput();
  const lines = text.split(/\r?\n/);

  let hasHeader = false;
  let inBody = false;
  let pending: PendingEntry | null = null;
  let hasEncryption = false;
  let encryptionAppliesToNext = false;
  let encryptedSeenCount = 0;
  let plainSeenCount = 0;
  let itemIndex = 0;

  const flushPendingWithoutUrl = (): void => {
    if (pending !== null) {
      output.warnings.push('#EXTINF 后缺少 URL 行，该条目已跳过');
      pending = null;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i] ?? '';
    const line = rawLine.trim();

    // HEADER 状态
    if (!inBody) {
      if (line.startsWith('#EXTM3U')) {
        hasHeader = true;
        inBody = true;
        continue;
      }
      if (line.length === 0) {
        continue;
      }
      // 宽松模式（AC-20）：记 warning 并重新处理该行
      if (!hasHeader) {
        output.warnings.push('缺少 #EXTM3U 首行，已按宽松模式解析');
      }
      inBody = true;
      // 不 continue：重新处理该行
    }

    // BODY 状态
    if (line.length === 0) {
      continue;
    }

    if (line.startsWith('#')) {
      if (line.startsWith('#EXTINF:')) {
        flushPendingWithoutUrl();
        const info = parseExtInf(line);
        if (info !== null) {
          pending = {
            duration: info.duration,
            title: info.title,
            resolution: null,
            encrypted: encryptionAppliesToNext,
            isStreamInf: false,
          };
        }
        continue;
      }

      if (line.startsWith('#EXT-X-STREAM-INF:')) {
        flushPendingWithoutUrl();
        const attrs = parseAttributeList(line.slice('#EXT-X-STREAM-INF:'.length));
        pending = {
          duration: null,
          title: attrs['NAME'] ?? null,
          resolution: attrs['RESOLUTION'] ?? null,
          encrypted: encryptionAppliesToNext,
          isStreamInf: true,
        };
        continue;
      }

      if (line.startsWith('#EXT-X-KEY:')) {
        const attrs = parseAttributeList(line.slice('#EXT-X-KEY:'.length));
        const method = (attrs['METHOD'] ?? '').toUpperCase();
        if (method.length > 0 && method !== 'NONE') {
          hasEncryption = true;
          encryptionAppliesToNext = true;
          output.warnings.push('检测到 #EXT-X-KEY 加密流，相关条目将不可播放');
        } else {
          encryptionAppliesToNext = false;
        }
        continue;
      }

      if (line.startsWith('#EXT-X-MEDIA:')) {
        output.warnings.push('忽略 #EXT-X-MEDIA 指令（v1.0 不支持字幕/音轨）');
        continue;
      }

      // 播放器专有选项（#EXTVLCOPT 等）：静默跳过，保留 pending 条目状态
      if (PLAYER_OPTION_DIRECTIVES.some((d) => line.startsWith(d))) {
        continue;
      }

      if (IGNORED_DIRECTIVES.some((d) => line.startsWith(d))) {
        continue;
      }

      // 纯注释 / 未知指令：一律跳过，**不影响当前条目状态**（AC：不得终止 pending）
      const nameMatch = line.match(/^(#[A-Za-z0-9-]+)/);
      const name = nameMatch?.[1];
      if (name !== undefined && name !== '#') {
        output.warnings.push(`忽略未知指令 ${name}`);
      }
      continue;
    }

    // 媒体 URL 行
    const url = line;
    const current = pending;
    pending = null;
    encryptionAppliesToNext = false;

    if (url.length === 0) {
      output.warnings.push('URL 行为空，该条目已跳过');
      continue;
    }

    const title =
      current?.title ?? (current?.isStreamInf === true ? lastSegmentName(url) : null);

    // 两分法（裁决 2）：`.mpd` / `.flv` 等确实是视频但播不了 → 仍产出条目，
    // 由 normalizer 进 rejected[] 并统一累加 ignoredCount（此处不重复计数）。

    const item: RawVideoItem = {
      index: itemIndex,
      raw: { url, extinf: current },
      title,
      url,
      thumbnail: null,
      duration: current?.duration ?? null,
      tags: null,
      publishedAt: null,
      resolution: current?.resolution ?? null,
      size: null,
      description: null,
      sectionTag: null,
      baseUrl: null,
    };

    if (current?.encrypted === true) {
      encryptedSeenCount += 1;
      output.encryptedIndexes.push(itemIndex);
    } else {
      plainSeenCount += 1;
    }

    output.items.push(item);
    itemIndex += 1;
  }

  // END：未消费的 pending
  flushPendingWithoutUrl();

  // 加密流整体失败（E-09）
  if (hasEncryption && encryptedSeenCount > 0 && plainSeenCount === 0) {
    output.failure = {
      code: 'GVH-E-09',
      detail: '该播放列表为加密流，暂不支持播放',
    };
  }

  return output;
}
