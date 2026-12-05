/**
 * 字段级校验与归一纯函数（架构 §4.8）。
 *
 * 边界：不做 IO；不抛异常（全部返回判别联合）；不生成 id；不修改入参。
 * URL 安全链的**唯一实现**在本文件的 `validateMediaUrl`（架构 §10.1）。
 */

import type {
  ContainerFormat,
  MimeType,
  Playlist,
  SourceRef,
  UrlCheckResult,
  UrlRejectReason,
  Video,
  VideoStatus,
} from '@/domain/types';
import {
  ALLOWED_SOURCE_HOSTS,
  MAX_DESCRIPTION_LENGTH,
  MAX_DURATION_SECONDS,
  MAX_SIZE_BYTES,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TITLE_LENGTH,
  MAX_URL_LENGTH,
  PLAYLIST_EXTENSIONS,
  SUPPORTED_VIDEO_FORMAT_LABEL,
  UNSUPPORTED_VIDEO_EXTENSIONS,
  VIDEO_EXTENSIONS,
} from '@/config/constants';
import { CONTAINER_FORMATS, MIME_TYPES, VIDEO_STATUSES } from '@/domain/types';

// ════════════════════════════════════════════════════════════════
// URL 安全链
// ════════════════════════════════════════════════════════════════

/** 禁止的协议（除 http 升级与 https 外的全部） */
const FORBIDDEN_PROTOCOLS: readonly string[] = [
  'javascript:',
  'data:',
  'file:',
  'blob:',
  'vbscript:',
  'ftp:',
  'magnet:',
  'rtmp:',
  'rtsp:',
];

/** 判定结果构造器 */
function reject(reason: UrlRejectReason): UrlCheckResult {
  return { ok: false, url: null, reason, upgraded: false };
}

function accept(url: string, upgraded: boolean): UrlCheckResult {
  return { ok: true, url, reason: null, upgraded };
}

/**
 * 内网/回环黑名单（架构 §10.2）。
 * 在 PRD §9.4 的 6 类基础上加强：0.0.0.0/8、::、*.local、*.internal、
 * metadata.google.internal 与 IPv4-mapped IPv6。
 */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  // 名称类
  if (h === 'localhost' || h.endsWith('.localhost')) return true;
  if (h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === 'metadata.google.internal') return true;

  // IPv4
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const a = Number(v4[1]);
    const b = Number(v4[2]);
    if (a === 127) return true; // 127.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 169 && b === 254) return true; // 169.254.0.0/16
    if (a === 0) return true; // 0.0.0.0/8
    return false;
  }

  // IPv6
  if (h === '::1' || h === '::') return true;
  if (/^f[cd][0-9a-f]{2}:/.test(h)) return true; // fc00::/7
  if (/^fe[89ab][0-9a-f]:/.test(h)) return true; // fe80::/10

  // IPv4 映射的 IPv6（::ffff:192.168.1.1）
  const mapped = h.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped?.[1] !== undefined) {
    return isPrivateHost(mapped[1]);
  }

  return false;
}

/** 源输入主机白名单校验（F-01 用，AC-06） */
export function isAllowedSourceHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return ALLOWED_SOURCE_HOSTS.includes(h);
}

/** 是否看起来是相对路径（无协议） */
function looksRelative(candidate: string): boolean {
  // 协议相对 URL（//host/a.mp4）不算相对路径
  if (candidate.startsWith('//')) {
    return false;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    return false;
  }
  return true;
}

/**
 * 相对路径 → 绝对 URL。
 * 越出 baseUrl 的根（例如 `../../x.mp4` 超出仓库根）或不可解析时返回 null。
 */
export function resolveAgainstBase(candidate: string, baseUrl: string): string | null {
  if (baseUrl.length === 0) {
    return null;
  }
  // 协议相对 URL（//host/a.mp4）直接升级为 https
  if (candidate.startsWith('//')) {
    return `https:${candidate}`;
  }
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    return null;
  }
  let resolved: URL;
  try {
    resolved = new URL(candidate, base);
  } catch {
    return null;
  }
  // 越界判定：解析结果不得离开 baseUrl 的目录前缀
  const baseDir = base.href.slice(0, base.href.lastIndexOf('/') + 1);
  if (!resolved.href.startsWith(baseDir) && resolved.origin !== base.origin) {
    return null;
  }
  if (!resolved.href.startsWith(baseDir)) {
    // 同源但越出目录（例如 ../ 超出仓库根）
    return null;
  }
  return resolved.href;
}

/**
 * 视频/缩略图 URL 校验链（架构 §10.1 的唯一实现）。
 *
 * 顺序：类型与空值 → 长度 → 相对路径 → 可解析性 → 协议 → 主机黑名单。
 * 视频 URL 允许任意 https 主机（仅「源输入」域名做白名单）。
 */
export function validateMediaUrl(input: unknown, baseUrl?: string): UrlCheckResult {
  // 1. 类型与空值
  if (typeof input !== 'string' || input.trim().length === 0) {
    return reject('empty');
  }
  const candidate = input.trim();

  // 2. 长度
  if (candidate.length > MAX_URL_LENGTH) {
    return reject('too_long');
  }

  // 3. 相对路径
  let working = candidate;
  let upgraded = false;
  if (candidate.startsWith('//')) {
    // 协议相对 URL（//host/a.mp4）升级为 https
    working = `https:${candidate}`;
    upgraded = true;
  } else if (looksRelative(candidate)) {
    if (baseUrl === undefined || baseUrl.length === 0) {
      return reject('relative_unresolvable');
    }
    const resolved = resolveAgainstBase(candidate, baseUrl);
    if (resolved === null) {
      return reject('relative_unresolvable');
    }
    working = resolved;
  }

  // 4. 可解析性
  let parsed: URL;
  try {
    parsed = new URL(working);
  } catch {
    return reject('unparsable');
  }

  // 5. 协议
  const protocol = parsed.protocol.toLowerCase();
  if (protocol === 'http:') {
    parsed.protocol = 'https:';
    upgraded = true;
  } else if (protocol !== 'https:') {
    if (FORBIDDEN_PROTOCOLS.includes(protocol)) {
      return reject('bad_protocol');
    }
    return reject('bad_protocol');
  }

  // 6. 主机黑名单
  if (isPrivateHost(parsed.hostname)) {
    return reject('private_address');
  }

  // 7. 通过
  return accept(parsed.href, upgraded);
}

/** 是否为已知视频/播放列表 URL（Markdown 解析器用） */
export function isLikelyVideoUrl(url: string): boolean {
  const withoutQuery = url.split('?')[0]?.split('#')[0] ?? url;
  const lower = withoutQuery.toLowerCase();
  return (
    VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext)) ||
    PLAYLIST_EXTENSIONS.some((ext) => lower.endsWith(ext))
  );
}

// ════════════════════════════════════════════════════════════════
// 「是视频但不支持」两分法（team-lead 裁决 2）
// ════════════════════════════════════════════════════════════════

/** 条目级拒绝文案前缀；UI 层据此把 `rejected[]` 分项为「格式不受支持」 */
export const UNSUPPORTED_FORMAT_REASON_PREFIX = '不支持的视频格式';

/**
 * 判定 URL 是否指向「确实是视频但本应用播不了」的容器。
 *
 * 返回**实际扩展名**（含点、小写，如 `.flv`）；非此类返回 `null`。
 * 解析器据此保留条目（交给 normalizer 拒绝）而非静默忽略。
 */
export function unsupportedVideoExtensionOf(url: string): string | null {
  const withoutQuery = url.split('?')[0]?.split('#')[0] ?? url;
  const lower = withoutQuery.toLowerCase();
  for (const ext of UNSUPPORTED_VIDEO_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return ext;
    }
  }
  return null;
}

/** 生成条目级拒绝文案（格式固定，勿改：UI 与测试均依赖前缀） */
export function unsupportedFormatReason(extension: string): string {
  return `${UNSUPPORTED_FORMAT_REASON_PREFIX} ${extension}（仅支持 ${SUPPORTED_VIDEO_FORMAT_LABEL}）`;
}

/** 判定一条 `rejected[].reason` 是否属于「格式不受支持」类（供 UI 分项统计） */
export function isUnsupportedFormatReason(reason: string): boolean {
  return reason.startsWith(UNSUPPORTED_FORMAT_REASON_PREFIX);
}

// ════════════════════════════════════════════════════════════════
// 字段归一
// ════════════════════════════════════════════════════════════════

/** 去控制字符 */
function stripControlChars(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001F\u007F]/g, '');
}

/** 取 URL path 末段文件名（去扩展名） */
export function fileNameFromUrl(url: string | null): string | null {
  if (url === null || url.length === 0) {
    return null;
  }
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    pathname = url;
  }
  const segments = pathname.split('/').filter((s) => s.length > 0);
  const last = segments[segments.length - 1];
  if (last === undefined) {
    return null;
  }
  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    decoded = last;
  }
  const dot = decoded.lastIndexOf('.');
  const base = dot > 0 ? decoded.slice(0, dot) : decoded;
  const trimmed = stripControlChars(base).trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * 标题归一：非字符串 → fallback；去控制字符；trim；空 → fallback；>200 截断。
 */
export function normalizeTitle(input: unknown, fallbackUrl: string | null): string | null {
  const fallback = fileNameFromUrl(fallbackUrl);
  let value: string;
  if (typeof input === 'string') {
    value = stripControlChars(input).trim();
  } else if (typeof input === 'number' && Number.isFinite(input)) {
    value = String(input);
  } else {
    value = '';
  }
  if (value.length === 0) {
    value = fallback ?? '';
  }
  if (value.length === 0) {
    return null;
  }
  return value.length > MAX_TITLE_LENGTH ? value.slice(0, MAX_TITLE_LENGTH) : value;
}

/** 解析 `mm:ss` / `hh:mm:ss` 形式 */
function parseClockDuration(value: string): number | null {
  const parts = value.split(':');
  if (parts.length < 2 || parts.length > 3) {
    return null;
  }
  const nums = parts.map((p) => Number(p.trim()));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
    return null;
  }
  let seconds = 0;
  for (const n of nums) {
    seconds = seconds * 60 + n;
  }
  return Math.round(seconds);
}

/**
 * 时长归一（秒，整数）。
 * - number：整数化；<0 → null；>86400 → null（调用方记 warning）
 * - string：`mm:ss` / `hh:mm:ss` / 纯数字 → 秒；其他 → null
 */
export function parseDuration(input: unknown): number | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    const rounded = Math.round(input);
    if (rounded < 0) return null;
    if (rounded > MAX_DURATION_SECONDS) return null;
    return rounded;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.length === 0) return null;
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const num = Number(trimmed);
      if (!Number.isFinite(num)) return null;
      const rounded = Math.round(num);
      if (rounded < 0 || rounded > MAX_DURATION_SECONDS) return null;
      return rounded;
    }
    const clock = parseClockDuration(trimmed);
    if (clock === null) return null;
    if (clock < 0 || clock > MAX_DURATION_SECONDS) return null;
    return clock;
  }
  return null;
}

/** 时长是否因超上限被归一为 null（供 normalizer 记 warning） */
export function isDurationOutOfRange(input: unknown): boolean {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return input > MAX_DURATION_SECONDS;
  }
  if (typeof input === 'string' && /^\d+(\.\d+)?$/.test(input.trim())) {
    return Number(input.trim()) > MAX_DURATION_SECONDS;
  }
  return false;
}

/** 标签归一：去空、去重（保留首次顺序）、截断长度与数量 */
export function normalizeTags(input: unknown): { tags: string[]; truncated: boolean } {
  let list: unknown[];
  if (Array.isArray(input)) {
    list = input;
  } else if (typeof input === 'string') {
    list = input.split(/[,，]/);
  } else if (input === null || input === undefined) {
    return { tags: [], truncated: false };
  } else {
    list = [input];
  }

  const seen = new Set<string>();
  const tags: string[] = [];
  let truncated = false;

  for (const item of list) {
    if (item === null || item === undefined) continue;
    let value = typeof item === 'string' ? item : String(item);
    value = stripControlChars(value).trim();
    if (value.length === 0) continue;
    if (value.length > MAX_TAG_LENGTH) {
      value = value.slice(0, MAX_TAG_LENGTH);
      truncated = true;
    }
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(value);
    if (tags.length >= MAX_TAGS) {
      if (list.length > tags.length) {
        truncated = true;
      }
      break;
    }
  }

  return { tags, truncated };
}

/**
 * 发布日期归一 → ISO 8601 UTC。
 * 仅接受含时区或日期型的字符串；纯数字（时间戳）v1.0 不支持 → null。
 */
export function parsePublishedAt(input: unknown): string | null {
  if (typeof input !== 'string') {
    return null;
  }
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  if (/^\d+$/.test(trimmed)) return null;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

/** 分辨率归一：`^\d{2,5}x\d{2,5}$`（允许大写 X，输出统一小写 x） */
export function parseResolution(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!/^\d{2,5}[xX]\d{2,5}$/.test(trimmed)) return null;
  return trimmed.toLowerCase();
}
/** 文件大小归一：整数 ≥0 且 ≤1e11 */
export function parseSize(input: unknown): number | null {
  let num: number;
  if (typeof input === 'number') {
    num = input;
  } else if (typeof input === 'string' && /^\d+$/.test(input.trim())) {
    num = Number(input.trim());
  } else {
    return null;
  }
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 0 || rounded > MAX_SIZE_BYTES) return null;
  return rounded;
}

/** 简介归一：去控制字符、trim、截断到 500 */
export function normalizeDescription(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const value = stripControlChars(input).trim();
  if (value.length === 0) return null;
  return value.length > MAX_DESCRIPTION_LENGTH
    ? value.slice(0, MAX_DESCRIPTION_LENGTH)
    : value;
}

// ════════════════════════════════════════════════════════════════
// MIME / 容器推断
// ════════════════════════════════════════════════════════════════

/** 取 URL 的小写扩展名（含点）；无扩展名返回空串 */
export function extensionOf(url: string): string {
  const withoutQuery = url.split('?')[0]?.split('#')[0] ?? url;
  const slash = withoutQuery.lastIndexOf('/');
  const last = slash >= 0 ? withoutQuery.slice(slash + 1) : withoutQuery;
  const dot = last.lastIndexOf('.');
  if (dot <= 0 || dot === last.length - 1) {
    return '';
  }
  return last.slice(dot).toLowerCase();
}

const MIME_BY_EXT: Readonly<Record<string, MimeType>> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.ogg': 'video/ogg',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.m3u': 'application/vnd.apple.mpegurl',
};

const CONTAINER_BY_EXT: Readonly<Record<string, ContainerFormat>> = {
  '.mp4': 'mp4',
  '.m4v': 'mp4',
  '.webm': 'webm',
  '.ogv': 'ogg',
  '.ogg': 'ogg',
  '.mov': 'mov',
  '.mkv': 'mkv',
  '.m3u8': 'hls',
  '.m3u': 'hls',
};

/** 依扩展名推断 MIME；未知 → application/octet-stream */
export function inferMimeType(url: string): MimeType {
  const ext = extensionOf(url);
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

/** 依扩展名推断容器格式；未知 → unknown */
export function inferContainerFormat(url: string, _mimeType: MimeType): ContainerFormat {
  const ext = extensionOf(url);
  return CONTAINER_BY_EXT[ext] ?? 'unknown';
}

// ════════════════════════════════════════════════════════════════
// 运行时校验（类型守卫）
// ════════════════════════════════════════════════════════════════

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isVideoStatus(v: unknown): v is VideoStatus {
  return typeof v === 'string' && (VIDEO_STATUSES as readonly string[]).includes(v);
}

export function isContainerFormat(v: unknown): v is ContainerFormat {
  return typeof v === 'string' && (CONTAINER_FORMATS as readonly string[]).includes(v);
}

export function isMimeType(v: unknown): v is MimeType {
  return typeof v === 'string' && (MIME_TYPES as readonly string[]).includes(v);
}

/** SourceRef 运行时校验（11 个字段） */
export function validateSourceRef(
  v: unknown,
): { ok: true; ref: SourceRef } | { ok: false; reason: string } {
  if (!isPlainObject(v)) {
    return { ok: false, reason: '源描述不是对象' };
  }
  const required: ReadonlyArray<readonly [string, 'string' | 'boolean']> = [
    ['sourceId', 'string'],
    ['owner', 'string'],
    ['repo', 'string'],
    ['ref', 'string'],
    ['path', 'string'],
    ['kind', 'string'],
    ['format', 'string'],
    ['input', 'string'],
    ['addedAt', 'string'],
    ['isSample', 'boolean'],
  ];
  for (const [key, type] of required) {
    const value = v[key];
    if (typeof value !== type) {
      return { ok: false, reason: `源描述缺少字段或类型错误：${key}` };
    }
  }
  const rawUrl = v['rawUrl'];
  if (rawUrl !== null && typeof rawUrl !== 'string') {
    return { ok: false, reason: '源描述字段 rawUrl 类型错误' };
  }
  if (v['kind'] !== 'file' && v['kind'] !== 'directory') {
    return { ok: false, reason: '源描述字段 kind 取值非法' };
  }
  if (
    typeof v['format'] !== 'string' ||
    !['json', 'm3u', 'markdown', 'directory', 'unknown'].includes(v['format'])
  ) {
    return { ok: false, reason: '源描述字段 format 取值非法' };
  }
  if (typeof v['sourceId'] !== 'string' || !/^[0-9a-f]{16}$/.test(v['sourceId'])) {
    return { ok: false, reason: '源描述字段 sourceId 不是 16 位十六进制' };
  }
  return { ok: true, ref: v as unknown as SourceRef };
}

/** Video 运行时校验（16 个字段） */
export function validateVideo(
  v: unknown,
): { ok: true; video: Video } | { ok: false; reason: string } {
  if (!isPlainObject(v)) {
    return { ok: false, reason: '视频条目不是对象' };
  }
  if (typeof v['id'] !== 'string' || !/^[0-9a-f]{16}$/.test(v['id'])) {
    return { ok: false, reason: '视频条目 id 不是 16 位十六进制' };
  }
  if (typeof v['title'] !== 'string' || v['title'].length === 0) {
    return { ok: false, reason: '视频条目标题为空' };
  }
  if (v['title'].length > MAX_TITLE_LENGTH) {
    return { ok: false, reason: '视频条目标题超过 200 字符' };
  }
  if (typeof v['url'] !== 'string' || v['url'].length === 0) {
    return { ok: false, reason: '视频条目缺少 url' };
  }
  if (v['url'].length > MAX_URL_LENGTH) {
    return { ok: false, reason: '视频条目 url 超过 2048 字符' };
  }
  const urlCheck = validateMediaUrl(v['url']);
  if (!urlCheck.ok) {
    return { ok: false, reason: `视频条目 url 非法（${urlCheck.reason}）` };
  }
  const duration = v['duration'];
  if (duration !== null) {
    if (typeof duration !== 'number' || !Number.isInteger(duration)) {
      return { ok: false, reason: '视频条目 duration 不是整数或 null' };
    }
    if (duration < 0 || duration > MAX_DURATION_SECONDS) {
      return { ok: false, reason: '视频条目 duration 超出 0~86400' };
    }
  }
  if (!Array.isArray(v['tags'])) {
    return { ok: false, reason: '视频条目 tags 不是数组' };
  }
  if (!isVideoStatus(v['status'])) {
    return { ok: false, reason: '视频条目 status 取值非法' };
  }
  if (!isContainerFormat(v['containerFormat'])) {
    return { ok: false, reason: '视频条目 containerFormat 取值非法' };
  }
  if (!isMimeType(v['mimeType'])) {
    return { ok: false, reason: '视频条目 mimeType 取值非法' };
  }
  if (typeof v['order'] !== 'number' || !Number.isInteger(v['order']) || v['order'] < 0) {
    return { ok: false, reason: '视频条目 order 非法' };
  }
  const sourceCheck = validateSourceRef(v['source']);
  if (!sourceCheck.ok) {
    return { ok: false, reason: `视频条目 source 非法：${sourceCheck.reason}` };
  }
  return { ok: true, video: v as unknown as Video };
}

/** Playlist 运行时校验（9 个字段） */
export function validatePlaylist(
  v: unknown,
): { ok: true; playlist: Playlist } | { ok: false; reason: string } {
  if (!isPlainObject(v)) {
    return { ok: false, reason: '播放列表不是对象' };
  }
  if (typeof v['id'] !== 'string' || !/^[0-9a-f]{16}$/.test(v['id'])) {
    return { ok: false, reason: '播放列表 id 不是 16 位十六进制' };
  }
  if (typeof v['title'] !== 'string') {
    return { ok: false, reason: '播放列表标题类型错误' };
  }
  if (!Array.isArray(v['videos'])) {
    return { ok: false, reason: '播放列表 videos 不是数组' };
  }
  if (typeof v['videoCount'] !== 'number' || v['videoCount'] !== v['videos'].length) {
    return { ok: false, reason: '播放列表 videoCount 与 videos.length 不一致' };
  }
  if (typeof v['fetchedAt'] !== 'string') {
    return { ok: false, reason: '播放列表 fetchedAt 类型错误' };
  }
  if (!Array.isArray(v['rejected'])) {
    return { ok: false, reason: '播放列表 rejected 不是数组' };
  }
  if (!Array.isArray(v['warnings'])) {
    return { ok: false, reason: '播放列表 warnings 不是数组' };
  }
  if (v['schemaVersion'] !== '1.0') {
    return { ok: false, reason: '播放列表 schemaVersion 不是 "1.0"' };
  }
  const sourceCheck = validateSourceRef(v['source']);
  if (!sourceCheck.ok) {
    return { ok: false, reason: `播放列表 source 非法：${sourceCheck.reason}` };
  }
  return { ok: true, playlist: v as unknown as Playlist };
}

/** UrlRejectReason → 中文可读文案（normalizer 用） */
export function urlReasonToChinese(reason: UrlRejectReason, rawValue?: string): string {
  const preview =
    typeof rawValue === 'string' && rawValue.length > 0
      ? rawValue.length > 80
        ? `${rawValue.slice(0, 80)}…`
        : rawValue
      : null;
  switch (reason) {
    case 'empty':
      return '缺少必填字段 url';
    case 'too_long':
      return 'url 长度超过 2048 字符';
    case 'unparsable':
      return preview !== null
        ? `url 不是合法的地址（原始值：${preview}）`
        : 'url 不是合法的地址';
    case 'bad_protocol':
      return preview !== null
        ? `url 协议不受支持（${extractProtocol(preview) ?? '非 https'}），仅允许 https`
        : 'url 协议不受支持，仅允许 https';
    case 'private_address':
      return preview !== null
        ? `url 指向不允许的内网地址（${extractHost(preview) ?? '未知主机'}）`
        : 'url 指向不允许的内网地址';
    case 'not_allowed_host':
      return 'url 主机不在允许列表内';
    case 'relative_unresolvable':
      return preview !== null
        ? `url 为相对路径且无法基于源地址解析（原始值：${preview}）`
        : 'url 为相对路径且无法基于源地址解析';
    default:
      return 'url 校验未通过';
  }
}

function extractProtocol(raw: string): string | null {
  const match = raw.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:)/);
  return match?.[1] ?? null;
}

function extractHost(raw: string): string | null {
  try {
    return new URL(raw).hostname;
  } catch {
    return null;
  }
}
