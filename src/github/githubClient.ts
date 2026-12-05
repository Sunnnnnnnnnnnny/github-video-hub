/**
 * 源读取（架构 §4.2 / F-02）。
 *
 * 边界：不解析内容；不使用 Token；不设置 `credentials`；不递归子目录；
 * 不做任何代理/镜像；不缓存（v1.0 每次重新拉取）。
 */

import type {
  DirectoryEntry,
  RateLimitInfo,
  RawSourceContent,
  SourceDescriptor,
} from '@/domain/types';
import {
  DEFAULT_TIMEOUT_MS,
  LFS_POINTER_PREFIX,
  MAX_AUTO_RETRIES,
  MAX_DIRECTORY_ENTRIES,
  MAX_RESPONSE_BYTES,
  REPO_API_TEMPLATE,
  RETRY_BASE_DELAY_MS,
  RETRY_JITTER_RATIO,
  TEXT_CONTENT_TYPE_PREFIXES,
} from '@/config/constants';
import { AppError, isAbortError } from '@/error/errors';
import { logger } from '@/config/logger';

export interface FetchOptions {
  /** 单次请求超时，默认 10_000 ms */
  timeoutMs?: number;
  /** 响应体大小上限，默认 5MB */
  maxBytes?: number;
  /** 网络类错误自动重试次数，默认 1 */
  maxRetries?: number;
  /** 外部中止信号（组件卸载 / 切换源） */
  signal?: AbortSignal;
}

/** 读取限流响应头 */
export function readRateLimit(headers: Headers): RateLimitInfo {
  const remainingRaw = headers.get('X-RateLimit-Remaining');
  const resetRaw = headers.get('X-RateLimit-Reset');
  const remaining =
    remainingRaw !== null && /^\d+$/.test(remainingRaw) ? Number(remainingRaw) : null;
  const resetAt =
    resetRaw !== null && /^\d+$/.test(resetRaw)
      ? new Date(Number(resetRaw) * 1000).toISOString()
      : null;
  return { limited: remaining === 0, remaining, resetAt };
}

/** 指数退避 + jitter */
function backoffDelay(attempt: number): number {
  const base = RETRY_BASE_DELAY_MS * 2 ** attempt;
  const jitter = base * RETRY_JITTER_RATIO * (Math.random() * 2 - 1);
  return Math.max(0, Math.round(base + jitter));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** 仅网络类错误（GVH-E-01 / GVH-E-02）自动重试 */
function isAutoRetryable(e: unknown): boolean {
  return AppError.is(e) && (e.code === 'GVH-E-01' || e.code === 'GVH-E-02');
}

/** 带重试的执行器 */
async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number,
  signal: AbortSignal | undefined,
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (e) {
      if (isAbortError(e) || signal?.aborted === true) {
        throw e;
      }
      if (!isAutoRetryable(e) || attempt >= maxRetries) {
        throw e;
      }
      attempt += 1;
      logger.debug('auto retry', { attempt, code: AppError.is(e) ? e.code : null });
      await sleep(backoffDelay(attempt - 1));
    }
  }
}

/** 构造带超时的 signal */
function withTimeout(
  timeoutMs: number,
  external: AbortSignal | undefined,
): { signal: AbortSignal; cleanup: () => void; timedOut: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = (): void => controller.abort();
  if (external !== undefined) {
    if (external.aborted) {
      controller.abort();
    } else {
      external.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (external !== undefined) {
        external.removeEventListener('abort', onExternalAbort);
      }
    },
    timedOut: () => timedOut,
  };
}

/** 统一 fetch：credentials omit、无 Token、cache no-store */
async function request(
  url: string,
  init: RequestInit,
  opts: FetchOptions,
  context: Record<string, unknown>,
): Promise<Response> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const handle = withTimeout(timeoutMs, opts.signal);
  try {
    const response = await fetch(url, {
      ...init,
      credentials: 'omit',
      cache: 'no-store',
      signal: handle.signal,
    });
    return response;
  } catch (e) {
    if (isAbortError(e)) {
      if (handle.timedOut()) {
        throw new AppError('GVH-E-02', { ...context, url, timeoutMs });
      }
      throw e;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new AppError('GVH-E-01', { ...context, url }, { cause: e });
    }
    throw new AppError('GVH-E-01', { ...context, url }, { cause: e });
  } finally {
    handle.cleanup();
  }
}

/** HTTP 状态 → AppError */
function throwForStatus(
  response: Response,
  url: string,
  context: Record<string, unknown>,
): void {
  const status = response.status;
  if (status >= 200 && status < 300) {
    return;
  }
  const rateLimit = readRateLimit(response.headers);
  if (status === 403 && rateLimit.limited) {
    throw new AppError(
      'GVH-E-03',
      { ...context, url, resetAt: rateLimit.resetAt, remaining: rateLimit.remaining },
      { httpStatus: status },
    );
  }
  if (status === 401) {
    throw new AppError('GVH-E-05', { ...context, url }, { httpStatus: status });
  }
  if (status === 404 || status === 410) {
    throw new AppError('GVH-E-04', { ...context, url }, { httpStatus: status });
  }
  if (status === 403) {
    throw new AppError('GVH-E-04', { ...context, url }, { httpStatus: status });
  }
  if (status >= 500) {
    throw new AppError('GVH-E-01', { ...context, url }, { httpStatus: status });
  }
  throw new AppError('GVH-E-04', { ...context, url }, { httpStatus: status });
}

/** 读取响应体为文本，带大小上限 */
async function readTextWithLimit(
  response: Response,
  maxBytes: number,
  url: string,
  context: Record<string, unknown>,
): Promise<{ text: string; byteSize: number }> {
  const contentLengthRaw = response.headers.get('Content-Length');
  if (contentLengthRaw !== null && /^\d+$/.test(contentLengthRaw)) {
    const contentLength = Number(contentLengthRaw);
    if (contentLength > maxBytes) {
      throw new AppError(
        'GVH-E-14',
        { ...context, url, size: (contentLength / 1024 / 1024).toFixed(1) },
        { httpStatus: response.status },
      );
    }
  }

  const body = response.body;
  if (body === null) {
    const text = await response.text();
    return { text, byteSize: text.length };
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value === undefined) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new AppError(
        'GVH-E-14',
        { ...context, url, size: (total / 1024 / 1024).toFixed(1) },
        { httpStatus: response.status },
      );
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder('utf-8').decode(merged);
  return { text, byteSize: total };
}

/** 文本类响应判定 */
function isTextResponse(contentType: string, url: string): boolean {
  const ct = contentType.toLowerCase();
  if (TEXT_CONTENT_TYPE_PREFIXES.some((prefix) => ct.startsWith(prefix))) {
    return true;
  }
  const lower = url.toLowerCase();
  return ['.json', '.m3u', '.m3u8', '.md', '.markdown', '.txt'].some((ext) =>
    lower.endsWith(ext),
  );
}

/** 取 raw URL 的目录部分（相对路径解析基地址） */
function baseUrlOf(rawUrl: string): string {
  const idx = rawUrl.lastIndexOf('/');
  return idx >= 0 ? rawUrl.slice(0, idx + 1) : rawUrl;
}

/**
 * 文件类源：raw 直读。返回文本与 baseUrl。
 */
export async function fetchRawContent(
  rawUrl: string,
  sourceId: string,
  opts: FetchOptions = {},
): Promise<RawSourceContent> {
  const maxRetries = opts.maxRetries ?? MAX_AUTO_RETRIES;
  const maxBytes = opts.maxBytes ?? MAX_RESPONSE_BYTES;
  const context = { sourceId };

  return withRetry(
    async () => {
      const response = await request(rawUrl, { method: 'GET' }, opts, context);
      throwForStatus(response, rawUrl, context);

      const contentType = response.headers.get('Content-Type') ?? '';
      if (!isTextResponse(contentType, rawUrl)) {
        throw new AppError(
          'GVH-E-20',
          { ...context, url: rawUrl, variant: 'not_github', contentType },
          { httpStatus: response.status },
        );
      }

      const { text, byteSize } = await readTextWithLimit(response, maxBytes, rawUrl, context);
      return {
        sourceId,
        contentType,
        text,
        entries: null,
        fetchedAt: new Date().toISOString(),
        byteSize,
        baseUrl: baseUrlOf(rawUrl),
      } satisfies RawSourceContent;
    },
    maxRetries,
    opts.signal,
  );
}

/** contents API 条目 → DirectoryEntry */
function toDirectoryEntry(raw: unknown): DirectoryEntry | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const name = obj['name'];
  const path = obj['path'];
  const type = obj['type'];
  if (typeof name !== 'string' || typeof path !== 'string' || typeof type !== 'string') {
    return null;
  }
  const validTypes = ['file', 'dir', 'symlink', 'submodule'] as const;
  const normalizedType = (validTypes as readonly string[]).includes(type)
    ? (type as DirectoryEntry['type'])
    : 'file';
  const size = typeof obj['size'] === 'number' && Number.isFinite(obj['size']) ? obj['size'] : 0;
  const downloadUrl = typeof obj['download_url'] === 'string' ? obj['download_url'] : null;
  return { name, path, size, type: normalizedType, downloadUrl };
}

/** 解析默认分支（ref=HEAD 且文件类源时触发，计 1 次配额） */
async function resolveDefaultBranch(
  owner: string,
  repo: string,
  opts: FetchOptions,
): Promise<string> {
  const url = REPO_API_TEMPLATE.replace('{owner}', owner).replace('{repo}', repo);
  const response = await request(url, { method: 'GET' }, opts, { owner, repo });
  throwForStatus(response, url, { owner, repo });
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new AppError('GVH-E-06', { url, detail: '仓库信息不是合法 JSON' }, { cause: e });
  }
  const obj = parsed as Record<string, unknown>;
  const defaultBranch = obj['default_branch'];
  if (typeof defaultBranch !== 'string' || defaultBranch.length === 0) {
    throw new AppError('GVH-E-04', { url, detail: '无法获取默认分支' });
  }
  return defaultBranch;
}

/**
 * 目录类源：contents API。
 * 条目 > 1000 时截断并置 `truncated = true`。
 */
export async function listDirectory(
  desc: SourceDescriptor,
  opts: FetchOptions = {},
): Promise<{ entries: DirectoryEntry[]; truncated: boolean; rateLimit: RateLimitInfo }> {
  const maxRetries = opts.maxRetries ?? MAX_AUTO_RETRIES;
  const ref = desc.ref.ref;
  const owner = desc.ref.owner;
  const repo = desc.ref.repo;
  const path = desc.ref.path;
  const base = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  const url = `${base}?ref=${encodeURIComponent(ref)}`;
  const context = { sourceId: desc.ref.sourceId, owner, repo, ref, path };

  return withRetry(
    async () => {
      const response = await request(url, { method: 'GET' }, opts, context);
      const rateLimit = readRateLimit(response.headers);
      throwForStatus(response, url, context);

      const text = await response.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        throw new AppError('GVH-E-06', { ...context, url, detail: '目录响应不是合法 JSON' }, { cause: e });
      }
      if (!Array.isArray(parsed)) {
        throw new AppError('GVH-E-04', { ...context, url, detail: '目录响应不是数组' });
      }

      const entries: DirectoryEntry[] = [];
      for (const raw of parsed) {
        const entry = toDirectoryEntry(raw);
        if (entry !== null) {
          entries.push(entry);
        }
      }

      const truncated = entries.length > MAX_DIRECTORY_ENTRIES;
      return {
        entries: truncated ? entries.slice(0, MAX_DIRECTORY_ENTRIES) : entries,
        truncated,
        rateLimit,
      };
    },
    maxRetries,
    opts.signal,
  );
}

/**
 * 目录 API 限流时的 raw 回退：按候选文件名逐个尝试 raw 直读。
 * 全部未命中返回 null（404 视为未命中，其他错误向上抛）。
 */
export async function fetchRawByCandidates(
  desc: SourceDescriptor,
  candidateNames: readonly string[],
  opts: FetchOptions = {},
): Promise<{ name: string; content: RawSourceContent } | null> {
  const { owner, repo, ref, path, sourceId } = desc.ref;
  const dir = path.length > 0 ? `${path}/` : '';

  for (const name of candidateNames) {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${dir}${name}`;
    try {
      const content = await fetchRawContent(rawUrl, sourceId, { ...opts, maxRetries: 0 });
      return { name, content };
    } catch (e) {
      if (AppError.is(e) && e.code === 'GVH-E-04') {
        continue;
      }
      if (isAbortError(e)) {
        throw e;
      }
      logger.debug('candidate fetch failed', { name, rawUrl });
      continue;
    }
  }
  return null;
}

/**
 * 探测：Range GET 前 N 字节（用于 LFS 指针识别）。
 */
export async function fetchHeadBytes(
  url: string,
  byteCount: number,
  opts: FetchOptions = {},
): Promise<string> {
  const maxRetries = opts.maxRetries ?? MAX_AUTO_RETRIES;
  const context = { url };

  return withRetry(
    async () => {
      const response = await request(
        url,
        { method: 'GET', headers: { Range: `bytes=0-${byteCount - 1}` } },
        opts,
        context,
      );
      throwForStatus(response, url, context);
      const text = await response.text();
      return text.slice(0, byteCount);
    },
    maxRetries,
    opts.signal,
  );
}

/** 内容前缀是否为 LFS 指针 */
export function isLfsPointerText(text: string): boolean {
  return text.startsWith(LFS_POINTER_PREFIX);
}

/** 解析 ref=HEAD 的文件类源（取 default_branch 后拼 raw） */
export async function resolveHeadRef(
  desc: SourceDescriptor,
  opts: FetchOptions = {},
): Promise<string> {
  if (desc.ref.ref !== 'HEAD') {
    return desc.ref.ref;
  }
  return resolveDefaultBranch(desc.ref.owner, desc.ref.repo, opts);
}
