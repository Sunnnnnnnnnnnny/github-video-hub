/**
 * HLS 按需加载（架构 §4.13）。
 *
 * **本文件是全应用唯一允许 `import('hls.js')` 的模块**；
 * Vite 通过 `manualChunks` 把 hls.js 固定为独立 chunk，永不进首屏包。
 */

import type { HlsHandle } from '@/domain/types';
import { AppError } from '@/error/errors';
import { logger } from '@/config/logger';

/** hls.js 的最小结构类型（避免静态 import 类型导致 chunk 合并） */
interface HlsInstance {
  loadSource(url: string): void;
  attachMedia(element: HTMLVideoElement): void;
  destroy(): void;
  on(event: string, handler: (event: string, data: HlsErrorData) => void): void;
}

interface HlsErrorData {
  fatal: boolean;
  details?: string;
  reason?: string;
  type?: string;
}

interface HlsConstructor {
  new (config: Record<string, unknown>): HlsInstance;
  isSupported(): boolean;
}

/**
 * 动态 `import('hls.js')`；不可用时抛 GVH-E-12。
 * 这是本文件内**唯一**的动态导入。
 */
export async function attachHls(
  element: HTMLVideoElement,
  url: string,
  onFatalError: (message: string) => void,
): Promise<HlsHandle> {
  let Hls: HlsConstructor;
  try {
    const mod = (await import('hls.js')) as unknown as {
      default?: HlsConstructor;
      Hls?: HlsConstructor;
    };
    const ctor = mod.default ?? mod.Hls;
    if (ctor === undefined) {
      throw new AppError('GVH-E-12', { container: 'HLS', url });
    }
    Hls = ctor;
  } catch (e) {
    if (AppError.is(e)) {
      throw e;
    }
    logger.error('GVH-E-12', 'hls.js dynamic import failed', { url, reason: String(e) });
    throw new AppError('GVH-E-12', { container: 'HLS', url }, { cause: e });
  }

  if (!Hls.isSupported()) {
    throw new AppError('GVH-E-12', { container: 'HLS', url });
  }

  const instance = new Hls({
    enableWorker: true,
    lowLatencyMode: false,
    capLevelToPlayerSize: true,
    maxBufferLength: 30,
  });

  const handle: HlsHandle = {
    lastError: null,
    destroy(): void {
      try {
        instance.destroy();
      } catch (e) {
        logger.warn('hls destroy failed', { reason: String(e) });
      }
    },
  };

  instance.on('hlsError', (_event: string, data: HlsErrorData) => {
    if (data.fatal !== true) {
      return;
    }
    const message = data.details ?? data.reason ?? data.type ?? 'HLS fatal error';
    handle.lastError = message;
    logger.error('GVH-E-13', 'hls fatal error', { url, message });
    onFatalError(message);
    handle.destroy();
  });

  instance.loadSource(url);
  instance.attachMedia(element);

  return handle;
}

/**
 * 不加载 hls.js 的轻量能力探测（通过 canPlayType）。
 * 注意：仅表示「浏览器原生可能支持 HLS」，不代表 hls.js 可用。
 */
export function isHlsJsLikelySupported(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const element = document.createElement('video');
    return element.canPlayType('application/vnd.apple.mpegurl') !== '';
  } catch {
    return false;
  }
}
