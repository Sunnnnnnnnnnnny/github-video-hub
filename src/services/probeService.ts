/**
 * 播放失败诊断阶梯（架构 §4.14）。
 *
 * 边界：**不做全量预探测**；单次探测超时 5s；不缓存探测结果；不重试。
 *
 * 判定阶梯（按顺序执行，命中即返回）：
 * 0. navigator.onLine === false → offline
 * 1. HEAD(cors) 5s → 2xx 进步骤 3 / 404,410 → not_found / 403 → forbidden / 抛错进步骤 2 / 超时 → timeout
 * 2. GET(no-cors) 5s → resolve(opaque) → cors_blocked / 抛错 → offline / 超时 → timeout
 * 3. fetchHeadBytes(url, 200) → LFS 前缀 → lfs_pointer；否则 reachable
 */

import type { ErrorCode, ProbeDiagnosis, ProbeOutcome, VideoStatus } from '@/domain/types';
import { LFS_PROBE_BYTES, PROBE_TIMEOUT_MS } from '@/config/constants';
import { AppError, isAbortError } from '@/error/errors';
import { logger } from '@/config/logger';
import { fetchHeadBytes, isLfsPointerText } from '@/github/githubClient';

/** outcome → (status, errorCode, detail) */
function describe(
  outcome: ProbeOutcome,
  httpStatus: number | null,
): { status: VideoStatus; code: ErrorCode; detail: string } {
  switch (outcome) {
    case 'reachable':
      return { status: 'playable', code: 'GVH-E-10', detail: '链接可访问' };
    case 'not_found':
      return {
        status: 'link_broken',
        code: 'GVH-E-10',
        detail: `链接失效（HTTP ${httpStatus ?? '未知'}）`,
      };
    case 'forbidden':
      return {
        status: 'link_broken',
        code: 'GVH-E-10',
        detail: `访问被拒绝（HTTP ${httpStatus ?? 403}）`,
      };
    case 'cors_blocked':
      return { status: 'cors_blocked', code: 'GVH-E-11', detail: '跨域限制，无法读取媒体' };
    case 'offline':
      return { status: 'unknown', code: 'GVH-E-01', detail: '网络不可用' };
    case 'timeout':
      return { status: 'unknown', code: 'GVH-E-02', detail: '探测超时' };
    case 'lfs_pointer':
      return {
        status: 'lfs_unavailable',
        code: 'GVH-E-15',
        detail: '该文件通过 Git LFS 存储，无法直接播放',
      };
    default:
      return { status: 'unknown', code: 'GVH-E-00', detail: '未知探测结果' };
  }
}

function buildDiagnosis(
  outcome: ProbeOutcome,
  httpStatus: number | null,
  isLfsPointer: boolean,
): ProbeDiagnosis {
  const { status, code, detail } = describe(outcome, httpStatus);
  return {
    outcome,
    httpStatus,
    isLfsPointer,
    suggestedStatus: status,
    errorCode: code,
    detail,
  };
}

/** 带超时的 fetch；返回 { response } 或 { timedOut: true } 或 { error } */
async function timedFetch(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ kind: 'response'; response: Response } | { kind: 'timeout' } | { kind: 'error'; error: unknown }> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
    });
    return { kind: 'response', response };
  } catch (e) {
    if (timedOut || (isAbortError(e) && controller.signal.aborted)) {
      return { kind: 'timeout' };
    }
    return { kind: 'error', error: e };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 诊断媒体 URL 可达性。
 */
export async function diagnoseMediaUrl(
  url: string,
  opts: { timeoutMs?: number } = {},
): Promise<ProbeDiagnosis> {
  const timeoutMs = opts.timeoutMs ?? PROBE_TIMEOUT_MS;

  // 步骤 0：离线
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return buildDiagnosis('offline', null, false);
  }

  // 步骤 1：HEAD(cors)
  const head = await timedFetch(url, { method: 'HEAD', mode: 'cors' }, timeoutMs);

  if (head.kind === 'timeout') {
    return buildDiagnosis('timeout', null, false);
  }

  if (head.kind === 'response') {
    const status = head.response.status;
    if (status >= 200 && status < 300) {
      // 步骤 3：Range GET 前 200 字节
      try {
        const text = await fetchHeadBytes(url, LFS_PROBE_BYTES, {
          timeoutMs,
          maxRetries: 0,
        });
        if (isLfsPointerText(text)) {
          return buildDiagnosis('lfs_pointer', status, true);
        }
        return buildDiagnosis('reachable', status, false);
      } catch (e) {
        logger.debug('probe range fetch failed', { url, reason: String(e) });
        return buildDiagnosis('reachable', status, false);
      }
    }
    if (status === 404 || status === 410) {
      return buildDiagnosis('not_found', status, false);
    }
    if (status === 403) {
      return buildDiagnosis('forbidden', status, false);
    }
    // 其他 4xx/5xx 保守视为不可用
    return buildDiagnosis('not_found', status, false);
  }

  // 步骤 2：GET(no-cors)
  const noCors = await timedFetch(url, { method: 'GET', mode: 'no-cors' }, timeoutMs);
  if (noCors.kind === 'timeout') {
    return buildDiagnosis('timeout', null, false);
  }
  if (noCors.kind === 'response') {
    return buildDiagnosis('cors_blocked', null, false);
  }
  return buildDiagnosis('offline', null, false);
}

/** 探测服务接口（供 controller 依赖注入） */
export interface ProbeService {
  diagnose(url: string, opts?: { timeoutMs?: number }): Promise<ProbeDiagnosis>;
}

/** 默认探测服务实现 */
export const defaultProbeService: ProbeService = {
  diagnose: diagnoseMediaUrl,
};

/** 导出错误构造辅助（供 controller 统一抛错） */
export function probeError(diagnosis: ProbeDiagnosis, url: string): AppError {
  return new AppError(diagnosis.errorCode, {
    url,
    status: diagnosis.httpStatus,
    outcome: diagnosis.outcome,
    detail: diagnosis.detail,
  });
}
