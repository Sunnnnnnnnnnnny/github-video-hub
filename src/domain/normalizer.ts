/**
 * 统一转换（架构 §4.10 / F-04）。
 *
 * `RawParseOutput` → `ParseResult`：逐项归一 + 校验 + 生成 id + 去重 + 收集。
 *
 * 边界：不做 IO；不修改输入；**单项失败不抛异常**（进 `rejected`）；
 * 仅在「全部条目被拒绝」时通过返回值标记（不抛），由 loader 决定是否升级为 GVH-E-16。
 */

import type {
  ParseContext,
  ParseResult,
  Playlist,
  RawParseOutput,
  RawVideoItem,
  RejectedItem,
  Video,
} from '@/domain/types';
import {
  MAX_REASON_LENGTH,
  MAX_VIDEOS_PER_PLAYLIST,
  MAX_WARNINGS,
  MAX_WARNING_LENGTH,
  SCHEMA_VERSION,
} from '@/config/constants';
import {
  inferContainerFormat,
  inferMimeType,
  isDurationOutOfRange,
  isUnsupportedFormatReason,
  normalizeDescription,
  normalizeTags,
  normalizeTitle,
  parseDuration,
  parsePublishedAt,
  parseResolution,
  parseSize,
  unsupportedFormatReason,
  unsupportedVideoExtensionOf,
  urlReasonToChinese,
  validateMediaUrl,
  validateVideo,
} from '@/domain/schema';
import { createPlaylistId, createVideoId } from '@/domain/idGenerator';

export interface NormalizeOptions {
  /** Playlist.title 覆盖值（目录源用仓库名） */
  fallbackTitle?: string;
  /** 当前时间（ISO），便于单测固定 */
  now?: string;
}

/** 截断单条 warning */
function clampWarning(text: string): string {
  return text.length > MAX_WARNING_LENGTH ? `${text.slice(0, MAX_WARNING_LENGTH)}…` : text;
}

/** 截断 reason */
function clampReason(text: string): string {
  return text.length > MAX_REASON_LENGTH ? `${text.slice(0, MAX_REASON_LENGTH)}…` : text;
}

/** 描述原始条目的类型（用于「条目不是对象」文案） */
function describeRawType(raw: unknown): string {
  if (raw === null) return 'null';
  if (Array.isArray(raw)) return 'array';
  return typeof raw;
}

/**
 * 单项归一（导出供单测与探测复用）。
 * 永不抛异常：失败返回 `{ ok:false, reason, warnings }`。
 */
export function normalizeItem(
  item: RawVideoItem,
  ctx: ParseContext,
):
  | { ok: true; video: Video; warnings: string[] }
  | { ok: false; reason: string; warnings: string[]; unsupportedExtension: string | null } {
  const warnings: string[] = [];
  const index = item.index;

  // 条目非对象（原始内容不是对象）
  if (typeof item.raw !== 'object' || item.raw === null || Array.isArray(item.raw)) {
    // 允许解析器已提取出 url 的场景：仅当 url 缺失时才判定为「非对象」
    if (item.url === null || item.url === undefined || item.url === '') {
      return {
        ok: false,
        reason: `条目不是对象（实际类型：${describeRawType(item.raw)}）`,
        warnings,
        unsupportedExtension: null,
      };
    }
  }

  // 1. url 校验
  const baseUrl = item.baseUrl ?? ctx.baseUrl;
  const urlCheck = validateMediaUrl(item.url, baseUrl);
  if (!urlCheck.ok || urlCheck.url === null) {
    return {
      ok: false,
      reason: clampReason(
        urlReasonToChinese(urlCheck.reason ?? 'unparsable', item.url ?? undefined),
      ),
      warnings,
      unsupportedExtension: null,
    };
  }
  const url = urlCheck.url;
  if (urlCheck.upgraded) {
    warnings.push(`条目 index=${index} 的 url 使用 http 协议，已自动升级为 https`);
  }

  // 1b. 「是视频但播不了」两分法（team-lead 裁决 2）：条目级拒绝，非静默忽略
  const unsupportedExt = unsupportedVideoExtensionOf(url);
  if (unsupportedExt !== null) {
    return {
      ok: false,
      reason: clampReason(unsupportedFormatReason(unsupportedExt)),
      warnings,
      unsupportedExtension: unsupportedExt,
    };
  }

  // 2. 标题
  const title = normalizeTitle(item.title, url);
  if (title === null) {
    return {
      ok: false,
      reason: clampReason('缺少必填字段 url（无法推导标题）'),
      warnings,
      unsupportedExtension: null,
    };
  }

  // 3. 其余字段归一
  const duration = parseDuration(item.duration);
  if (duration === null && isDurationOutOfRange(item.duration)) {
    warnings.push(`条目 index=${index} 的 duration 超过 86400 秒，已置为未知`);
  } else if (duration === null && item.duration !== null && item.duration !== undefined) {
    warnings.push(`条目 index=${index} 的 duration 无法解析，已置为未知`);
  }

  const tagResult = normalizeTags(item.tags);
  if (tagResult.truncated) {
    warnings.push(`条目 index=${index} 的 tags 超过上限，已截断`);
  }
  const tags = tagResult.tags;

  const publishedAt = parsePublishedAt(item.publishedAt);
  if (publishedAt === null && item.publishedAt !== null && item.publishedAt !== undefined) {
    warnings.push(`条目 index=${index} 的 publishedAt 无法解析，已置为未知`);
  }

  const resolution = parseResolution(item.resolution);
  const size = parseSize(item.size);
  const description = normalizeDescription(item.description);

  // 4. 缩略图（失败不拒绝条目）
  let thumbnail: string | null = null;
  if (item.thumbnail !== null && item.thumbnail !== undefined && item.thumbnail !== '') {
    const thumbCheck = validateMediaUrl(item.thumbnail, baseUrl);
    if (thumbCheck.ok && thumbCheck.url !== null) {
      thumbnail = thumbCheck.url;
    } else {
      warnings.push(`条目 index=${index} 的 thumbnail 无效，已忽略`);
    }
  }

  // 5. MIME / 容器
  const mimeType = inferMimeType(url);
  const containerFormat = inferContainerFormat(url, mimeType);

  // 6. id
  const id = createVideoId(ctx.source.sourceId, url);

  const video: Video = {
    id,
    title,
    url,
    thumbnail,
    duration,
    source: ctx.source,
    mimeType,
    resolution,
    size,
    tags,
    publishedAt,
    status: 'unknown',
    statusReason: null,
    description,
    containerFormat,
    order: index,
  };

  // 10. 二次兜底
  const check = validateVideo(video);
  if (!check.ok) {
    return {
      ok: false,
      reason: clampReason(check.reason),
      warnings,
      unsupportedExtension: null,
    };
  }

  return { ok: true, video, warnings };
}

/**
 * 统计 `rejected[]` 中属于「视频格式不受支持」的条目数。
 *
 * 裁决 2 之后 `.flv` / `.mpd` 等**同时**进 `rejected[]` 与 `ignoredCount`，
 * 两个集合不再互斥。UI 层（`ParseDetailPanel.unsupportedFormatCount`）
 * 需要此精确值才能把「格式不受支持」与「非视频链接」分项展示。
 */
export function countUnsupportedFormatRejections(rejected: readonly RejectedItem[]): number {
  let count = 0;
  for (const item of rejected) {
    if (isUnsupportedFormatReason(item.reason)) {
      count += 1;
    }
  }
  return count;
}

/**
 * `RawParseOutput` → `ParseResult`。
 * 永不抛异常。
 */
export function normalizeToPlaylist(
  raw: RawParseOutput,
  ctx: ParseContext,
  opts: NormalizeOptions = {},
): ParseResult {
  const warnings: string[] = raw.warnings.map(clampWarning);
  const rejected: RejectedItem[] = [];
  const videos: Video[] = [];
  const seenIds = new Map<string, number>();
  const encryptedSet = new Set<number>(raw.encryptedIndexes);
  let unsupportedFormatCount = 0;

  for (const item of raw.items) {
    // 加密流条目（E-09 回退行为）
    if (encryptedSet.has(item.index)) {
      rejected.push({
        index: item.index,
        reason: clampReason('加密 HLS 流（#EXT-X-KEY），暂不支持'),
        raw: item.raw,
      });
      continue;
    }

    const result = normalizeItem(item, ctx);
    for (const w of result.warnings) {
      warnings.push(clampWarning(w));
    }

    if (!result.ok) {
      if (result.unsupportedExtension !== null) {
        unsupportedFormatCount += 1;
      }
      rejected.push({
        index: item.index,
        reason: clampReason(result.reason),
        raw: item.raw,
      });
      continue;
    }

    // 去重（保留首次出现）
    const firstIndex = seenIds.get(result.video.id);
    if (firstIndex !== undefined) {
      warnings.push(
        clampWarning(`条目 index=${item.index} 与 index=${firstIndex} 的 URL 重复，已去重`),
      );
      continue;
    }
    seenIds.set(result.video.id, item.index);

    if (videos.length >= MAX_VIDEOS_PER_PLAYLIST) {
      warnings.push(clampWarning(`视频数量超过 ${MAX_VIDEOS_PER_PLAYLIST}，已截断`));
      break;
    }

    videos.push(result.video);
  }

  videos.sort((a, b) => a.order - b.order);

  const title =
    raw.detectedTitle ?? opts.fallbackTitle ?? ctx.source.repo ?? '未命名播放列表';

  const playlist: Playlist = {
    id: createPlaylistId(ctx.source.sourceId),
    title,
    source: ctx.source,
    videos,
    videoCount: videos.length,
    fetchedAt: opts.now ?? new Date().toISOString(),
    rejected,
    warnings: warnings.slice(0, MAX_WARNINGS),
    schemaVersion: SCHEMA_VERSION,
  };

  return {
    playlist,
    videos,
    rejected,
    warnings: playlist.warnings,
    // 裁决 2：格式不受支持的条目同时计入 ignoredCount（与 rejected[] 重叠，非互斥）
    ignoredCount: raw.ignoredCount + unsupportedFormatCount,
  };
}
