/**
 * 搜索引擎（架构 §4.15 / F-08）。
 *
 * 边界：**不做分词/拼音/模糊匹配**（PRD Q-09）；不做防抖；不修改入参；不排序（保持 order）。
 */

import type { HighlightSegment, SearchIndex, SearchResult, Video } from '@/domain/types';
import { MAX_QUERY_LENGTH } from '@/config/constants';

/** 切分查询词 */
export function tokenizeQuery(query: string): string[] {
  const truncated = query.slice(0, MAX_QUERY_LENGTH);
  return truncated
    .split(/[\s,，]+/)
    .map((t) => t.toLowerCase().trim())
    .filter((t) => t.length > 0);
}

/** 预计算每个 video 的搜索索引 */
export function buildSearchIndex(videos: readonly Video[]): SearchIndex {
  return {
    haystacks: videos.map(
      (v) => `${v.title.toLowerCase()}\n${v.tags.join(' ').toLowerCase()}`,
    ),
  };
}

/**
 * 大小写不敏感子串匹配；多词 AND。
 * tokens 为空 → 返回全部。
 */
export function searchVideos(videos: readonly Video[], query: string): SearchResult {
  const tokens = tokenizeQuery(query);
  const totalCount = videos.length;

  if (tokens.length === 0) {
    return { videos: [...videos], hitCount: totalCount, totalCount, tokens };
  }

  const index = buildSearchIndex(videos);
  const matched: Video[] = [];
  for (let i = 0; i < videos.length; i += 1) {
    const haystack = index.haystacks[i];
    const video = videos[i];
    if (haystack === undefined || video === undefined) continue;
    if (tokens.every((t) => haystack.includes(t))) {
      matched.push(video);
    }
  }

  return { videos: matched, hitCount: matched.length, totalCount, tokens };
}

/** 用预计算索引搜索（避免重复 toLowerCase） */
export function searchWithIndex(
  videos: readonly Video[],
  index: SearchIndex,
  query: string,
): SearchResult {
  const tokens = tokenizeQuery(query);
  const totalCount = videos.length;

  if (tokens.length === 0) {
    return { videos: [...videos], hitCount: totalCount, totalCount, tokens };
  }

  const matched: Video[] = [];
  for (let i = 0; i < videos.length; i += 1) {
    const haystack = index.haystacks[i];
    const video = videos[i];
    if (haystack === undefined || video === undefined) continue;
    if (tokens.every((t) => haystack.includes(t))) {
      matched.push(video);
    }
  }

  return { videos: matched, hitCount: matched.length, totalCount, tokens };
}

/**
 * 标题高亮片段（纯数据，UI 用 `<mark>` 渲染，禁止 innerHTML）。
 * 大小写不敏感；多个 token 取最早匹配位置。
 */
export function highlightSegments(
  text: string,
  tokens: readonly string[],
): HighlightSegment[] {
  if (text.length === 0) {
    return [];
  }
  const validTokens = tokens.filter((t) => t.length > 0);
  if (validTokens.length === 0) {
    return [{ text, hit: false }];
  }

  const lower = text.toLowerCase();
  const marks: Array<[number, number]> = [];

  for (const token of validTokens) {
    const t = token.toLowerCase();
    let from = 0;
    while (from < lower.length) {
      const idx = lower.indexOf(t, from);
      if (idx < 0) break;
      marks.push([idx, idx + t.length]);
      from = idx + t.length;
    }
  }

  if (marks.length === 0) {
    return [{ text, hit: false }];
  }

  marks.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const mark of marks) {
    const last = merged[merged.length - 1];
    // 仅合并真正重叠的区间；相邻（首尾相接）不合并，保留多次出现
    if (last !== undefined && mark[0] < last[1]) {
      last[1] = Math.max(last[1], mark[1]);
    } else {
      merged.push([mark[0], mark[1]]);
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), hit: false });
    }
    segments.push({ text: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), hit: false });
  }

  return segments;
}
