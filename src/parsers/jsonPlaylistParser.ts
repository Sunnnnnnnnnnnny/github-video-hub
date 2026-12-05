/**
 * JSON 播放列表解析（架构 §4.4 / F-03a）。
 *
 * 边界：不做字段级校验（交 normalizer）；不生成 id；不抛「单项错误」——
 * 单项问题全部以 `RawVideoItem` 形式交给 normalizer 判定。
 */

import type { ParseContext, RawParseOutput, RawVideoItem } from '@/domain/types';
import { AppError } from '@/error/errors';

/** 标准字段名（别名表的键） */
export type StandardField =
  | 'title'
  | 'url'
  | 'thumbnail'
  | 'duration'
  | 'tags'
  | 'publishedAt'
  | 'resolution'
  | 'size'
  | 'description'
  | 'id';

/** 别名表（与 PRD F-03a 完全一致，大小写不敏感） */
export const FIELD_ALIASES: Readonly<Record<StandardField, readonly string[]>> = Object.freeze({
  title: ['title', 'name', 'label'],
  url: ['url', 'src', 'file', 'link', 'videourl', 'video_url'],
  thumbnail: ['thumbnail', 'thumb', 'poster', 'cover', 'image'],
  duration: ['duration', 'length', 'durationseconds', 'duration_seconds'],
  tags: ['tags', 'categories', 'keywords'],
  publishedAt: ['publishedat', 'published_at', 'date', 'created_at'],
  resolution: ['resolution', 'quality'],
  size: ['size', 'bytes', 'filesize'],
  description: ['description', 'desc', 'summary'],
  id: ['id', 'guid', 'uid'],
});

/** 顶层数组候选键（大小写不敏感） */
const TOP_LEVEL_ARRAY_KEYS: readonly string[] = ['videos', 'items', 'entries'];

/** 从 JSON.parse 的错误消息提取位置 */
function extractJsonErrorPosition(message: string): string | null {
  const posMatch = message.match(/at position (\d+)/i);
  if (posMatch?.[1] !== undefined) {
    return `第 ${posMatch[1]} 个字符处`;
  }
  const lineCol = message.match(/at line (\d+) column (\d+)/i);
  if (lineCol?.[1] !== undefined && lineCol[2] !== undefined) {
    return `第 ${lineCol[1]} 行第 ${lineCol[2]} 列`;
  }
  return null;
}

/**
 * 顶层形态提取；失败抛 GVH-E-06。
 */
export function extractTopLevelArray(parsed: unknown): {
  items: unknown[];
  title: string | null;
} {
  if (Array.isArray(parsed)) {
    return { items: parsed, title: null };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new AppError('GVH-E-06', {
      detail: 'JSON 顶层结构不受支持：需要数组，或包含 videos / items / entries 数组的对象',
    });
  }
  const obj = parsed as Record<string, unknown>;
  const lowerMap = new Map<string, string>();
  for (const key of Object.keys(obj)) {
    lowerMap.set(key.toLowerCase(), key);
  }

  const detectedTitle = pickStringValue(obj['title'] ?? obj['name']);

  for (const candidate of TOP_LEVEL_ARRAY_KEYS) {
    const actualKey = lowerMap.get(candidate);
    if (actualKey === undefined) continue;
    const value = obj[actualKey];
    if (Array.isArray(value)) {
      return { items: value, title: detectedTitle };
    }
  }

  // 单项包装：对象本身含 url / src
  const hasUrl = lowerMap.has('url') || lowerMap.has('src');
  if (hasUrl) {
    return { items: [obj], title: detectedTitle };
  }

  throw new AppError('GVH-E-06', {
    detail: 'JSON 顶层结构不受支持：需要数组，或包含 videos / items / entries 数组的对象',
  });
}

function pickStringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * 别名归一（大小写不敏感，命中即用）。
 * 返回命中的值与实际使用的别名。
 */
export function pickAliasedField(
  raw: Record<string, unknown>,
  field: StandardField,
): { value: unknown; usedAlias: string | null } {
  const aliases = FIELD_ALIASES[field];
  const lowerMap = new Map<string, string>();
  for (const key of Object.keys(raw)) {
    lowerMap.set(key.toLowerCase(), key);
  }
  for (const alias of aliases) {
    const actualKey = lowerMap.get(alias);
    if (actualKey === undefined) continue;
    const value = raw[actualKey];
    if (value === undefined || value === null) continue;
    return { value, usedAlias: actualKey };
  }
  return { value: undefined, usedAlias: null };
}

/** 构造空的 RawParseOutput */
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

/** 把对象元素转为 RawVideoItem */
function toRawVideoItem(element: unknown, index: number): RawVideoItem {
  if (typeof element !== 'object' || element === null || Array.isArray(element)) {
    return {
      index,
      raw: element,
      title: null,
      url: null,
      thumbnail: null,
      duration: null,
      tags: null,
      publishedAt: null,
      resolution: null,
      size: null,
      description: null,
      sectionTag: null,
      baseUrl: null,
    };
  }
  const obj = element as Record<string, unknown>;
  const title = pickAliasedField(obj, 'title');
  const url = pickAliasedField(obj, 'url');
  const thumbnail = pickAliasedField(obj, 'thumbnail');
  const duration = pickAliasedField(obj, 'duration');
  const tags = pickAliasedField(obj, 'tags');
  const publishedAt = pickAliasedField(obj, 'publishedAt');
  const resolution = pickAliasedField(obj, 'resolution');
  const size = pickAliasedField(obj, 'size');
  const description = pickAliasedField(obj, 'description');

  return {
    index,
    raw: element,
    title: typeof title.value === 'string' ? title.value : null,
    url: typeof url.value === 'string' ? url.value : null,
    thumbnail: typeof thumbnail.value === 'string' ? thumbnail.value : null,
    duration: duration.value ?? null,
    tags: tags.value ?? null,
    publishedAt: publishedAt.value ?? null,
    resolution: resolution.value ?? null,
    size: size.value ?? null,
    description: description.value ?? null,
    sectionTag: null,
    baseUrl: null,
  };
}

/**
 * 解析 JSON 播放列表。
 * `JSON.parse` 失败 → 抛 GVH-E-06（含位置信息）。
 */
export function parseJsonPlaylist(text: string, _ctx: ParseContext): RawParseOutput {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const position = extractJsonErrorPosition(message);
    throw new AppError(
      'GVH-E-06',
      {
        detail: position !== null ? `${message}（${position}）` : message,
      },
      { cause: e },
    );
  }

  const { items, title } = extractTopLevelArray(parsed);
  const output = emptyOutput();
  output.detectedTitle = title;

  // 单项包装警告
  if (
    typeof parsed === 'object' &&
    parsed !== null &&
    !Array.isArray(parsed) &&
    items.length === 1 &&
    items[0] === parsed
  ) {
    output.warnings.push('JSON 顶层为单个对象，已按单条目解析');
  }

  output.items = items.map((element, index) => toRawVideoItem(element, index));
  return output;
}
