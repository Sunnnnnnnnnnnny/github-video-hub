/**
 * Markdown 链接提取（架构 §4.6 / F-03c）。
 *
 * **安全红线**：本模块只提取链接字符串，**全程不产生任何 HTML 字符串**、
 * 不构造 DOM、不引入任何 Markdown 库。`<video>` / `<source>` 的 `src` 只用正则读取字符串。
 */

import type { ParseContext, RawParseOutput, RawVideoItem } from '@/domain/types';
import { isLikelyVideoUrl, unsupportedVideoExtensionOf } from '@/domain/schema';
import { MAX_IGNORED_WARNINGS } from '@/config/constants';

export interface MarkdownLinkCandidate {
  kind: 'inline' | 'bare' | 'angle' | 'video-tag' | 'source-tag';
  title: string | null;
  url: string;
}

/** 行内链接 `[text](url "title")` */
const INLINE_LINK = /\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

/** 图片 `![alt](url)` */
const IMAGE_LINK = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

/** 尖括号裸链接 `<https://...>` */
const ANGLE_LINK = /<(https?:\/\/[^>\s]+)>/g;

/** 行内裸链接（必须带捕获组，供 collect 统一取 match[1]） */
const BARE_LINK = /(https?:\/\/[^\s<>()[\]"'`]+)/g;

/** `<video src="...">` */
const VIDEO_TAG = /<video[^>]*\ssrc=["']([^"']+)["']/gi;

/** `<source src="...">` */
const SOURCE_TAG = /<source[^>]*\ssrc=["']([^"']+)["']/gi;

/** ATX 标题 */
const ATX_HEADING = /^(#{1,6})\s+(.+?)\s*#*$/;

/** Setext 标题下划线 */
const SETEXT_UNDERLINE = /^(=+|-+)\s*$/;

/** 围栏代码块起始 */
const FENCE = /^\s*(```|~~~)/;

/** 引用式链接定义 `[b]: url` */
const REFERENCE_DEFINITION = /^\s*\[[^\]]+\]:\s*\S+/;

/**
 * 提取单行内的所有候选链接（供单测）。
 * 顺序：video-tag / source-tag → inline → angle → bare（bare 需剔除已匹配片段）。
 */
export function extractLinksFromLine(line: string): MarkdownLinkCandidate[] {
  const results: MarkdownLinkCandidate[] = [];
  const consumed: Array<[number, number]> = [];

  const overlaps = (start: number, end: number): boolean =>
    consumed.some(([s, e]) => start < e && end > s);

  const collect = (
    pattern: RegExp,
    kind: MarkdownLinkCandidate['kind'],
    titleFromGroup: boolean,
  ): void => {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(line);
    while (match !== null) {
      const start = match.index;
      const end = match.index + match[0].length;
      const url = titleFromGroup ? match[2] : match[1];
      const title = titleFromGroup ? match[1] : null;
      if (url !== undefined && !overlaps(start, end)) {
        consumed.push([start, end]);
        results.push({
          kind,
          title: title !== undefined && title !== null && title.length > 0 ? title : null,
          url,
        });
      }
      match = pattern.exec(line);
    }
  };

  collect(VIDEO_TAG, 'video-tag', false);
  collect(SOURCE_TAG, 'source-tag', false);
  collect(INLINE_LINK, 'inline', true);
  collect(ANGLE_LINK, 'angle', false);
  collect(BARE_LINK, 'bare', false);

  results.sort((a, b) => line.indexOf(a.url) - line.indexOf(b.url));
  return results;
}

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

/** 裸链接标题兜底：取 URL path 末段文件名（去扩展名） */
function titleFromUrl(url: string): string | null {
  const withoutQuery = url.split('?')[0]?.split('#')[0] ?? url;
  const segments = withoutQuery.split('/').filter((s) => s.length > 0);
  const last = segments[segments.length - 1];
  if (last === undefined) return null;
  const dot = last.lastIndexOf('.');
  const base = dot > 0 ? last.slice(0, dot) : last;
  return base.length > 0 ? base : null;
}

/**
 * 逐行状态机提取 Markdown 中的视频链接。
 * 永不抛异常。
 */
export function parseMarkdownLinks(text: string, _ctx: ParseContext): RawParseOutput {
  const output = emptyOutput();
  const lines = text.split(/\r?\n/);

  let inFence = false;
  let inFrontMatter = false;
  let frontMatterDone = false;
  let currentSection: string | null = null;
  let itemIndex = 0;
  let ignoredWarnCount = 0;

  const pushIgnoredWarning = (message: string): void => {
    output.ignoredCount += 1;
    if (ignoredWarnCount < MAX_IGNORED_WARNINGS) {
      output.warnings.push(message);
      ignoredWarnCount += 1;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';

    // 1. YAML front-matter
    if (!frontMatterDone && i === 0 && line.trim() === '---') {
      inFrontMatter = true;
      continue;
    }
    if (inFrontMatter) {
      if (line.trim() === '---') {
        inFrontMatter = false;
        frontMatterDone = true;
      }
      continue;
    }

    // 2. 围栏代码块（AC-21）
    if (FENCE.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      continue;
    }

    // 3. ATX 标题（AC-22）
    const atx = line.match(ATX_HEADING);
    if (atx?.[2] !== undefined) {
      currentSection = atx[2].trim();
      continue;
    }

    // 4. Setext 标题
    const nextLine = lines[i + 1];
    if (
      nextLine !== undefined &&
      line.trim().length > 0 &&
      !line.trim().startsWith('#') &&
      SETEXT_UNDERLINE.test(nextLine)
    ) {
      currentSection = line.trim();
      i += 1;
      continue;
    }

    // 引用式链接定义（v1.0 忽略）
    if (REFERENCE_DEFINITION.test(line)) {
      output.warnings.push('引用式链接 [a][b] v1.0 不支持，已忽略');
      continue;
    }

    // 5. 图片：跳过并计数
    IMAGE_LINK.lastIndex = 0;
    let imageMatch: RegExpExecArray | null = IMAGE_LINK.exec(line);
    while (imageMatch !== null) {
      output.ignoredCount += 1;
      imageMatch = IMAGE_LINK.exec(line);
    }

    // 6~9. 提取链接
    const candidates = extractLinksFromLine(line);
    for (const candidate of candidates) {
      // 10. 视频判定（两分法）：受支持视频 → 正常条目；
      //     「是视频但播不了」（.flv/.mpd…）→ 仍产出条目，交 normalizer 进 rejected[]；
      //     明确非视频（.html/.png…）→ 忽略并计入 ignoredCount
      const isSupportedVideo = isLikelyVideoUrl(candidate.url);
      const isUnsupportedVideo =
        !isSupportedVideo && unsupportedVideoExtensionOf(candidate.url) !== null;
      if (!isSupportedVideo && !isUnsupportedVideo) {
        pushIgnoredWarning(`忽略非视频链接：${truncate(candidate.url, 60)}`);
        continue;
      }

      const title = candidate.title ?? titleFromUrl(candidate.url);
      const item: RawVideoItem = {
        index: itemIndex,
        raw: { kind: candidate.kind, title: candidate.title, url: candidate.url, line: i + 1 },
        title,
        url: candidate.url,
        thumbnail: null,
        duration: null,
        tags: currentSection !== null ? [`section:${currentSection}`] : null,
        publishedAt: null,
        resolution: null,
        size: null,
        description: null,
        sectionTag: currentSection !== null ? `section:${currentSection}` : null,
        baseUrl: null,
      };
      output.items.push(item);
      itemIndex += 1;
    }
  }

  return output;
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}
