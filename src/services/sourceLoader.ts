/**
 * 源加载编排（架构 §4.21）。
 *
 * 串联「解析输入 → 读取 → 形态识别 → 解析 → 归一 → LFS 确认 → 组装结果」；
 * 实现限流降级链路。
 *
 * 边界：不写 store（由调用方根据 outcome 写）；不操作 DOM；不做 UI 提示。
 */

import type {
  AlternativeFormat,
  AppError as AppErrorShape,
  DirectoryEntry,
  FormatDetection,
  ParseContext,
  Playlist,
  RawParseOutput,
  SourceDescriptor,
  SourceFormat,
  SourceRef,
  Video,
} from '@/domain/types';
import {
  CANDIDATE_CONFIG_NAMES,
  LFS_PROBE_BYTES,
  MAX_LFS_SUSPECT_CHECKS,
  NORMALIZE_BATCH_SIZE,
  YIELD_THRESHOLD_BYTES,
} from '@/config/constants';
import { AppError, isAbortError } from '@/error/errors';
import { logger } from '@/config/logger';
import { parseSourceInput, toRawUrl } from '@/github/sourceInputParser';
import {
  fetchHeadBytes,
  fetchRawByCandidates,
  fetchRawContent,
  isLfsPointerText,
  listDirectory,
  resolveHeadRef,
} from '@/github/githubClient';
import { detectDirectoryFormat, detectFileFormat, joinRawUrl } from '@/services/formatDetector';
import { parseJsonPlaylist } from '@/parsers/jsonPlaylistParser';
import { parseM3u } from '@/parsers/m3uParser';
import { parseMarkdownLinks } from '@/parsers/markdownLinkParser';
import { parseDirectoryVideos } from '@/parsers/directoryVideoParser';
import { normalizeToPlaylist } from '@/domain/normalizer';
import { SAMPLE_SOURCES, STATIC_SAMPLE_PLAYLIST, STATIC_SAMPLE_SOURCE } from '@/sources/sampleSources';

export type LoadSourceOutcome =
  | {
      ok: true;
      source: SourceRef;
      playlist: Playlist;
      videos: Video[];
      alternatives: AlternativeFormat[];
      notice: string | null;
      stale: false;
      error: AppErrorShape | null;
      /** 被忽略的非视频链接数 + 格式不受支持的条目数（裁决 2 后两者重叠） */
      ignoredCount: number;
    }
  | {
      ok: true;
      source: SourceRef;
      playlist: Playlist;
      videos: Video[];
      alternatives: AlternativeFormat[];
      notice: string;
      stale: true;
      error: AppErrorShape | null;
      /** 沿用上次结果，ignoredCount 无法重算，取 0 */
      ignoredCount: number;
    }
  | {
      ok: false;
      source: SourceRef | null;
      error: AppErrorShape;
      previousPlaylist: Playlist | null;
    };

export interface LoadOptions {
  signal?: AbortSignal;
  /** 目录源形态优先级覆盖（AC-24 的「手动切换」入口） */
  forceFormat?: SourceFormat;
  now?: string;
}

/** 让出主线程 */
function yieldToMain(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** 按形态分派解析器 */
function runParser(
  format: SourceFormat,
  text: string,
  ctx: ParseContext,
): RawParseOutput {
  switch (format) {
    case 'json':
      return parseJsonPlaylist(text, ctx);
    case 'm3u':
      return parseM3u(text, ctx);
    case 'markdown':
      return parseMarkdownLinks(text, ctx);
    default:
      return {
        items: [],
        warnings: ['未知源形态，无法解析'],
        ignoredCount: 0,
        detectedTitle: null,
        failure: { code: 'GVH-E-20', detail: '未知源形态' },
        lfsSuspects: [],
        encryptedIndexes: [],
      };
  }
}

/** 构造 ParseContext */
function makeContext(source: SourceRef, baseUrl: string): ParseContext {
  return { source, baseUrl };
}

/** LFS 疑似条目确认（≤20 个） */
async function confirmLfsSuspects(
  videos: Video[],
  suspects: readonly string[],
  opts: LoadOptions,
): Promise<string[]> {
  const warnings: string[] = [];
  if (suspects.length === 0) {
    return warnings;
  }
  const limited = suspects.slice(0, MAX_LFS_SUSPECT_CHECKS);
  if (suspects.length > MAX_LFS_SUSPECT_CHECKS) {
    warnings.push(
      `存在 ${suspects.length - MAX_LFS_SUSPECT_CHECKS} 个疑似 LFS 文件未逐一确认`,
    );
  }

  for (const url of limited) {
    try {
      const text = await fetchHeadBytes(url, LFS_PROBE_BYTES, {
        signal: opts.signal,
        maxRetries: 0,
        timeoutMs: 5_000,
      });
      if (isLfsPointerText(text)) {
        const target = videos.find((v) => v.url === url);
        if (target !== undefined) {
          target.status = 'lfs_unavailable';
          target.statusReason = '该文件通过 Git LFS 存储，无法直接播放';
        }
      }
    } catch (e) {
      if (isAbortError(e)) throw e;
      logger.debug('lfs confirm failed', { url, reason: String(e) });
    }
  }

  return warnings;
}

/** 解析结果 → outcome（处理失败与警告） */
function buildOutcome(
  source: SourceRef,
  result: ReturnType<typeof normalizeToPlaylist>,
  alternatives: AlternativeFormat[],
  notice: string | null,
  extraWarnings: readonly string[],
): LoadSourceOutcome {
  if (result.videos.length === 0) {
    const reasons = result.rejected
      .slice(0, 5)
      .map((r) => r.reason)
      .join('；');
    return {
      ok: false,
      source,
      error: new AppError('GVH-E-16', { reasons, rejectedCount: result.rejected.length }),
      previousPlaylist: null,
    };
  }

  const allWarnings = [...result.warnings, ...extraWarnings];
  const playlist: Playlist = {
    ...result.playlist,
    warnings: allWarnings.slice(0, 50),
  };

  // rejected.length>0 → 挂 GVH-E-07 提示（不置 ok:false）
  const error =
    result.rejected.length > 0
      ? new AppError('GVH-E-07', {
          total: result.rejected.length + result.videos.length,
          count: result.rejected.length,
        })
      : null;

  return {
    ok: true,
    source,
    playlist,
    videos: result.videos,
    alternatives,
    notice,
    stale: false,
    error,
    ignoredCount: result.ignoredCount,
  };
}

/** 文件分支：读取 + 识别 + 解析 */
async function loadFileBranch(
  desc: SourceDescriptor,
  rawUrl: string,
  opts: LoadOptions,
): Promise<{ output: RawParseOutput; detection: FormatDetection; baseUrl: string }> {
  const source = desc.ref;
  const raw = await fetchRawContent(rawUrl, source.sourceId, {
    signal: opts.signal,
  });

  const detection = detectFileFormat(raw, source.path);
  if (detection.primary === 'unknown') {
    throw new AppError('GVH-E-20', {
      variant: 'not_github',
      url: rawUrl,
      detail: detection.notice ?? '该文件不是受支持的配置格式',
    });
  }

  const ctx = makeContext(source, raw.baseUrl);
  const output = runParser(detection.primary, raw.text ?? '', ctx);
  return { output, detection, baseUrl: raw.baseUrl };
}

/**
 * 加载源。`input` 为用户输入字符串。
 */
export async function loadSource(
  input: string,
  opts: LoadOptions = {},
): Promise<LoadSourceOutcome> {
  const parsed = parseSourceInput(input);
  if (!parsed.ok) {
    return { ok: false, source: null, error: parsed.error, previousPlaylist: null };
  }
  const desc = parsed.descriptor;

  try {
    return await loadDescriptor(desc, null, opts);
  } catch (e) {
    if (isAbortError(e)) {
      throw e;
    }
    const error = AppError.from(e, 'GVH-E-00');
    logger.error(error.code, 'loadSource failed', { input: input.slice(0, 120) });
    return { ok: false, source: desc.ref, error, previousPlaylist: null };
  }
}

/** 内部：按 descriptor 加载 */
async function loadDescriptor(
  desc: SourceDescriptor,
  previous: Playlist | null,
  opts: LoadOptions,
): Promise<LoadSourceOutcome> {
  const source = desc.ref;

  // ── 文件类源 ──
  if (desc.ref.kind === 'file' && desc.rawUrl !== null) {
    let rawUrl = desc.rawUrl;
    if (desc.ref.ref === 'HEAD') {
      const branch = await resolveHeadRef(desc, { signal: opts.signal });
      rawUrl = toRawUrl(desc.ref.owner, desc.ref.repo, branch, desc.ref.path);
    }
    const { output, detection, baseUrl } = await loadFileBranch(desc, rawUrl, opts);
    if (output.failure !== null) {
      return {
        ok: false,
        source,
        error: new AppError(output.failure.code, { detail: output.failure.detail, url: rawUrl }),
        previousPlaylist: previous,
      };
    }
    const ctx = makeContext(source, baseUrl);
    const result = normalizeToPlaylist(output, ctx, {
      fallbackTitle: `${source.owner}/${source.repo}`,
      now: opts.now,
    });
    return buildOutcome(source, result, detection.alternatives, detection.notice, []);
  }

  // ── 目录类源 ──
  let entries: DirectoryEntry[];
  let truncated = false;
  let notice: string | null = null;
  let rawFallbackContent: { name: string; text: string; baseUrl: string } | null = null;

  try {
    const listed = await listDirectory(desc, { signal: opts.signal });
    entries = listed.entries;
    truncated = listed.truncated;
  } catch (e) {
    if (!AppError.is(e) || e.code !== 'GVH-E-03') {
      throw e;
    }
    // 限流降级链路
    logger.warn('rate limited, falling back to raw candidates', { sourceId: source.sourceId });
    const fallback = await fetchRawByCandidates(desc, CANDIDATE_CONFIG_NAMES, {
      signal: opts.signal,
    });
    if (fallback === null) {
      if (previous !== null) {
        return {
          ok: true,
          source,
          playlist: previous,
          videos: previous.videos,
          alternatives: [],
          notice: '数据可能已过期',
          stale: true,
          error: null,
          ignoredCount: 0,
        };
      }
      throw e;
    }
    notice = 'GitHub 访问受限，已回退为文件直链读取';
    rawFallbackContent = {
      name: fallback.name,
      text: fallback.content.text ?? '',
      baseUrl: fallback.content.baseUrl,
    };
    entries = [];
  }

  // raw 候选命中：按文件分支解析
  if (rawFallbackContent !== null) {
    const detection = detectFileFormat(
      {
        sourceId: source.sourceId,
        contentType: '',
        text: rawFallbackContent.text,
        entries: null,
        fetchedAt: new Date().toISOString(),
        byteSize: rawFallbackContent.text.length,
        baseUrl: rawFallbackContent.baseUrl,
      },
      rawFallbackContent.name,
    );
    if (detection.primary === 'unknown') {
      throw new AppError('GVH-E-20', { variant: 'not_github', detail: '候选文件不是受支持的配置格式' });
    }
    const ctx = makeContext(source, rawFallbackContent.baseUrl);
    const output = runParser(detection.primary, rawFallbackContent.text, ctx);
    if (output.failure !== null) {
      return {
        ok: false,
        source,
        error: new AppError(output.failure.code, { detail: output.failure.detail }),
        previousPlaylist: previous,
      };
    }
    const result = normalizeToPlaylist(output, ctx, {
      fallbackTitle: `${source.owner}/${source.repo}`,
      now: opts.now,
    });
    return buildOutcome(source, result, [], notice, []);
  }

  // 目录形态识别
  const baseRawUrl = `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${source.ref}/`;
  const detection = detectDirectoryFormat(entries, baseRawUrl);
  if (detection.primary === 'unknown') {
    throw new AppError('GVH-E-16', { sourceId: source.sourceId });
  }

  // forceFormat 手动切换（AC-24）
  let primary: SourceFormat = detection.primary;
  let alternatives = detection.alternatives;
  if (opts.forceFormat !== undefined && opts.forceFormat !== detection.primary) {
    const alt = detection.alternatives.find((a) => a.format === opts.forceFormat);
    if (alt !== undefined) {
      primary = alt.format;
      alternatives = [
        ...detection.alternatives.filter((a) => a.format !== opts.forceFormat),
        {
          format: detection.primary,
          entryName: detection.alternatives.find((a) => a.format === detection.primary)?.entryName ?? '',
          rawUrl: null,
        },
      ];
      notice = `已手动切换为 ${primary} 形态`;
    }
  }

  const ctx = makeContext(source, baseRawUrl);
  let output: RawParseOutput;
  const extraWarnings: string[] = [];

  if (primary === 'directory') {
    output = parseDirectoryVideos(entries, ctx);
  } else {
    const entry = entries.find((e) => e.name === findEntryName(detection, primary, entries));
    const rawUrl = entry?.downloadUrl ?? joinRawUrl(baseRawUrl, entry?.path ?? '');
    const raw = await fetchRawContent(rawUrl, source.sourceId, { signal: opts.signal });
    const fileCtx = makeContext(source, raw.baseUrl);
    if (raw.text !== null && raw.text.length > YIELD_THRESHOLD_BYTES) {
      await yieldToMain();
    }
    output = runParser(primary, raw.text ?? '', fileCtx);
    if (output.failure !== null) {
      return {
        ok: false,
        source,
        error: new AppError(output.failure.code, { detail: output.failure.detail, url: rawUrl }),
        previousPlaylist: previous,
      };
    }
  }

  if (output.items.length > NORMALIZE_BATCH_SIZE) {
    await yieldToMain();
  }

  const result = normalizeToPlaylist(output, ctx, {
    fallbackTitle: `${source.owner}/${source.repo}`,
    now: opts.now,
  });

  // LFS 确认
  const lfsWarnings = await confirmLfsSuspects(result.videos, output.lfsSuspects, opts);
  extraWarnings.push(...lfsWarnings);

  if (truncated) {
    extraWarnings.push('仅展示前 1000 个文件');
  }
  if (alternatives.length > 0 && notice === null) {
    notice = `检测到多种源形态，已按优先级选择 ${primary}，可手动切换`;
  }

  const outcome = buildOutcome(source, result, alternatives, notice, extraWarnings);
  return outcome;
}

/** 找到触发某形态的条目名 */
function findEntryName(
  detection: FormatDetection,
  format: SourceFormat,
  entries: readonly DirectoryEntry[],
): string {
  if (format === detection.primary) {
    const match = entries.find((e) => matchesFormat(e.name, format));
    return match?.name ?? '';
  }
  const alt = detection.alternatives.find((a) => a.format === format);
  return alt?.entryName ?? '';
}

function matchesFormat(name: string, format: SourceFormat): boolean {
  const lower = name.toLowerCase();
  if (format === 'json') return /^(playlist|index|videos)\.json$/.test(lower);
  if (format === 'm3u') return lower.endsWith('.m3u') || lower.endsWith('.m3u8');
  if (format === 'markdown') return lower.endsWith('.md') || lower.endsWith('.markdown');
  if (format === 'directory') {
    return ['.mp4', '.webm', '.m4v', '.mov', '.ogv', '.mkv'].some((ext) => lower.endsWith(ext));
  }
  return false;
}

/**
 * 重新加载源（携带上次成功结果用于限流降级）。
 */
export async function reloadSource(
  source: SourceRef,
  previous: Playlist | null,
  opts: LoadOptions = {},
): Promise<LoadSourceOutcome> {
  const input = source.input;
  const parsed = parseSourceInput(input);
  if (!parsed.ok) {
    return { ok: false, source, error: parsed.error, previousPlaylist: previous };
  }
  // 保持原 sourceId 与 addedAt
  const desc: SourceDescriptor = {
    ...parsed.descriptor,
    ref: { ...parsed.descriptor.ref, sourceId: source.sourceId, addedAt: source.addedAt, isSample: source.isSample },
  };
  try {
    return await loadDescriptor(desc, previous, opts);
  } catch (e) {
    if (isAbortError(e)) throw e;
    const error = AppError.from(e, 'GVH-E-00');
    logger.error(error.code, 'reloadSource failed', { sourceId: source.sourceId });
    return { ok: false, source, error, previousPlaylist: previous };
  }
}

/**
 * 加载内置网络示例源。
 */
export async function loadSampleSource(
  index: number,
  opts: LoadOptions = {},
): Promise<LoadSourceOutcome> {
  const sample = SAMPLE_SOURCES[index];
  if (sample === undefined) {
    return loadStaticSample();
  }
  const parsed = parseSourceInput(sample.input);
  if (!parsed.ok) {
    return { ok: false, source: sample, error: parsed.error, previousPlaylist: null };
  }
  const desc: SourceDescriptor = {
    ...parsed.descriptor,
    ref: { ...parsed.descriptor.ref, sourceId: sample.sourceId, addedAt: sample.addedAt, isSample: true },
  };
  try {
    const outcome = await loadDescriptor(desc, null, opts);
    if (outcome.ok) {
      return { ...outcome, source: { ...outcome.source, isSample: true } };
    }
    return outcome;
  } catch (e) {
    if (isAbortError(e)) throw e;
    const error = AppError.from(e, 'GVH-E-00');
    logger.error(error.code, 'loadSampleSource failed', { index });
    return { ok: false, source: sample, error, previousPlaylist: null };
  }
}

/** 静态兜底示例的 outcome（恒为成功） */
export type StaticSampleOutcome = Extract<LoadSourceOutcome, { ok: true; stale: false }>;

/**
 * 加载静态兜底示例（同步，永不失败）。
 * v1.0 最低交付要求：列表渲染零网络依赖。
 */
export function loadStaticSample(): StaticSampleOutcome {
  return {
    ok: true,
    source: STATIC_SAMPLE_SOURCE,
    playlist: STATIC_SAMPLE_PLAYLIST,
    videos: STATIC_SAMPLE_PLAYLIST.videos,
    alternatives: [],
    notice: null,
    stale: false,
    error: null,
    ignoredCount: 0,
  };
}
