/**
 * 源形态识别与优先级（架构 §4.3）。
 *
 * 边界：不发起请求；不解析内容（只做扩展名 / Content-Type / 首字符嗅探）。
 */

import type {
  AlternativeFormat,
  DirectoryEntry,
  FormatDetection,
  RawSourceContent,
  SourceFormat,
} from '@/domain/types';
import {
  CONFIG_EXTENSIONS,
  MAX_DIRECTORY_ENTRIES,
  PLAYLIST_EXTENSIONS,
  VIDEO_EXTENSIONS,
} from '@/config/constants';

/** 取小写扩展名（含点） */
export function extensionOfName(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) {
    return '';
  }
  return name.slice(dot).toLowerCase();
}

/** 扩展名 → 是否为视频文件（目录源白名单） */
export function isVideoFileName(name: string): boolean {
  const ext = extensionOfName(name);
  return VIDEO_EXTENSIONS.includes(ext);
}

/** 是否为播放列表扩展名 */
export function isPlaylistFileName(name: string): boolean {
  const ext = extensionOfName(name);
  return PLAYLIST_EXTENSIONS.includes(ext);
}

/** 是否为配置文件扩展名 */
export function isConfigFileName(name: string): boolean {
  const ext = extensionOfName(name);
  return CONFIG_EXTENSIONS.includes(ext);
}

/** 扩展名 → 形态；未知返回 'unknown' */
export function formatFromExtension(path: string): SourceFormat {
  const ext = extensionOfName(path);
  if (ext === '.json') return 'json';
  if (ext === '.m3u' || ext === '.m3u8') return 'm3u';
  if (ext === '.md' || ext === '.markdown') return 'markdown';
  if (VIDEO_EXTENSIONS.includes(ext)) return 'unknown';
  return 'unknown';
}

/** 目录源形态优先级：JSON > M3U > Markdown > directory */
const FORMAT_PRIORITY: readonly SourceFormat[] = ['json', 'm3u', 'markdown', 'directory'];

function emptyDetection(): FormatDetection {
  return { primary: 'unknown', alternatives: [], notice: null };
}

/** 文件源形态识别 */
export function detectFileFormat(content: RawSourceContent, path: string): FormatDetection {
  const detection = emptyDetection();
  const byExtension = formatFromExtension(path);

  if (byExtension !== 'unknown') {
    detection.primary = byExtension;
    return detection;
  }

  // 扩展名为视频类 → unknown（由调用方抛 GVH-E-20）
  if (isVideoFileName(path)) {
    detection.primary = 'unknown';
    detection.notice = '这是一个视频文件，不是配置；请改为其所在目录或播放列表';
    return detection;
  }

  // 嗅探（顺序：Content-Type → 首字符 → M3U 指令 → Markdown 语法）
  const text = content.text ?? '';
  const contentType = content.contentType.toLowerCase();
  const trimmed = text.trimStart();

  if (contentType.includes('json')) {
    detection.primary = 'json';
    return detection;
  }

  const firstLine = text.split(/\r?\n/)[0] ?? '';
  if (firstLine.includes('#EXTM3U') || text.includes('#EXTINF')) {
    detection.primary = 'm3u';
    return detection;
  }

  // Markdown 链接语法优先于 JSON 首字符判定（`[A](url)` 也是 `[` 开头）
  if (/\[[^\]]+\]\([^)\s]+\)/.test(text)) {
    detection.primary = 'markdown';
    return detection;
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    detection.primary = 'json';
    return detection;
  }

  if (/https?:\/\//.test(text)) {
    detection.primary = 'markdown';
    return detection;
  }

  detection.primary = 'unknown';
  return detection;
}

/** 目录源形态识别（AC-24 多形态优先级） */
export function detectDirectoryFormat(
  entries: DirectoryEntry[],
  baseRawUrl: string,
): FormatDetection {
  const detection = emptyDetection();
  const limited = entries.slice(0, MAX_DIRECTORY_ENTRIES);

  const jsonEntry = limited.find(
    (e) => e.type === 'file' && /^(playlist|index|videos)\.json$/i.test(e.name),
  );
  const m3uEntry = limited.find((e) => e.type === 'file' && isPlaylistFileName(e.name));
  const mdEntry = limited.find(
    (e) => e.type === 'file' && /\.(md|markdown)$/i.test(e.name),
  );
  const videoEntry = limited.find((e) => e.type === 'file' && isVideoFileName(e.name));

  const candidates: Array<{ format: SourceFormat; entry: DirectoryEntry }> = [];
  if (jsonEntry !== undefined) candidates.push({ format: 'json', entry: jsonEntry });
  if (m3uEntry !== undefined) candidates.push({ format: 'm3u', entry: m3uEntry });
  if (mdEntry !== undefined) candidates.push({ format: 'markdown', entry: mdEntry });
  if (videoEntry !== undefined) candidates.push({ format: 'directory', entry: videoEntry });

  if (candidates.length === 0) {
    detection.primary = 'unknown';
    return detection;
  }

  candidates.sort(
    (a, b) => FORMAT_PRIORITY.indexOf(a.format) - FORMAT_PRIORITY.indexOf(b.format),
  );

  const primary = candidates[0];
  if (primary === undefined) {
    detection.primary = 'unknown';
    return detection;
  }

  detection.primary = primary.format;
  detection.alternatives = candidates.slice(1).map<AlternativeFormat>((c) => ({
    format: c.format,
    entryName: c.entry.name,
    rawUrl: c.entry.downloadUrl ?? joinRawUrl(baseRawUrl, c.entry.path),
  }));

  if (candidates.length > 1) {
    detection.notice = `检测到多种源形态，已按优先级选择 ${primary.format}，可手动切换`;
  }

  return detection;
}

/** 拼 raw URL */
export function joinRawUrl(baseRawUrl: string, path: string): string {
  const base = baseRawUrl.endsWith('/') ? baseRawUrl.slice(0, -1) : baseRawUrl;
  const suffix = path.startsWith('/') ? path.slice(1) : path;
  return `${base}/${suffix}`;
}
