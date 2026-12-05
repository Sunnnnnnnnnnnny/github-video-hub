/**
 * 播放与控制（架构 §4.12 / F-06 / F-07）。
 *
 * 边界：不直接改 store（通过 `onStatusChange` 回调上抛）；不创建 DOM（元素由 UI 传入）；
 * 不做自动播放；不记录播放历史。
 */

import type {
  HlsHandle,
  PlaybackRate,
  PlayerCallbacks,
  PlayerController,
  Video,
  VideoStatus,
} from '@/domain/types';
import {
  PLAYER_AUTO_RETRY,
  RESUME_TOLERANCE_SECONDS,
  STALLED_THRESHOLD_MS,
  TIME_UPDATE_THROTTLE_MS,
} from '@/config/constants';
import { PLAYBACK_RATES } from '@/domain/types';
import { AppError, isAbortError } from '@/error/errors';
import { logger } from '@/config/logger';
import { getEnvInfo } from '@/config/env';
import { detectFormatSupport } from '@/player/formatSupport';
import { attachHls } from '@/player/hlsAdapter';
import { defaultProbeService, type ProbeService } from '@/services/probeService';

export { PLAYBACK_RATES };
export type { PlaybackRate };

/** HLS 适配器接口（依赖注入） */
export interface HlsAdapter {
  attach(
    element: HTMLVideoElement,
    url: string,
    onFatalError: (message: string) => void,
  ): Promise<HlsHandle>;
}

/** 默认 HLS 适配器 */
const defaultHlsAdapter: HlsAdapter = {
  attach: attachHls,
};

/** MediaError code 常量 */
const MEDIA_ERR_NETWORK = 2;
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

export interface PlayerDeps {
  probe?: ProbeService;
  hls?: HlsAdapter;
}

/**
 * 创建播放器控制器。
 */
export function createPlayerController(
  element: HTMLVideoElement,
  callbacks: PlayerCallbacks,
  deps: PlayerDeps = {},
): PlayerController {
  const probe = deps.probe ?? defaultProbeService;
  const hlsAdapter = deps.hls ?? defaultHlsAdapter;

  let currentVideo: Video | null = null;
  let hlsHandle: HlsHandle | null = null;
  let lastStableTime = 0;
  let resumeTime: number | null = null;
  let lastTimeUpdateAt = 0;
  let stalledTimer: ReturnType<typeof setTimeout> | null = null;
  let autoRetryUsed = 0;
  let destroyed = false;
  let pendingResume: number | null = null;

  // ── 事件处理器 ──────────────────────────────────────────────

  const emitStatus = (status: VideoStatus, reason: string | null): void => {
    if (currentVideo === null || destroyed) return;
    callbacks.onStatusChange(currentVideo.id, status, reason);
  };

  const emitError = (error: AppError, time: number | null): void => {
    if (currentVideo === null || destroyed) return;
    callbacks.onError(currentVideo.id, error, time);
  };

  const clearStalledTimer = (): void => {
    if (stalledTimer !== null) {
      clearTimeout(stalledTimer);
      stalledTimer = null;
    }
  };

  const onLoadedMetadata = (): void => {
    if (destroyed) return;
    emitStatus('playable', null);
    if (pendingResume !== null) {
      const target = pendingResume;
      pendingResume = null;
      const duration = Number.isFinite(element.duration) ? element.duration : null;
      if (duration === null || target < duration) {
        try {
          element.currentTime = target;
        } catch (e) {
          logger.warn('resume seek failed', { reason: String(e) });
        }
      }
    }
  };

  const onCanPlay = (): void => {
    if (destroyed) return;
    emitStatus('playable', null);
  };

  const onPlaying = (): void => {
    if (destroyed || currentVideo === null) return;
    clearStalledTimer();
    emitStatus('playable', null);
    callbacks.onPlaying(currentVideo.id);
  };

  const onTimeUpdate = (): void => {
    if (destroyed) return;
    const now = Date.now();
    if (now - lastTimeUpdateAt < TIME_UPDATE_THROTTLE_MS) {
      return;
    }
    lastTimeUpdateAt = now;
    lastStableTime = element.currentTime;
    const duration = Number.isFinite(element.duration) ? element.duration : null;
    callbacks.onTimeUpdate?.(element.currentTime, duration);
  };

  const onRateChange = (): void => {
    callbacks.onRateChange?.(element.playbackRate);
  };

  const onVolumeChange = (): void => {
    callbacks.onVolumeChange?.(element.volume, element.muted);
  };

  const onFullscreenChange = (): void => {
    const isFullscreen =
      typeof document !== 'undefined' && document.fullscreenElement === element;
    callbacks.onFullscreenChange?.(isFullscreen);
  };

  const onStalled = (): void => {
    if (destroyed) return;
    clearStalledTimer();
    stalledTimer = setTimeout(() => {
      if (destroyed) return;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (!offline) {
        return;
      }
      // 离线：只提示不重试（保持当前 status）
      emitError(
        new AppError('GVH-E-13', {
          reason: '网络中断',
          url: currentVideo?.url ?? null,
          resumeTime: lastStableTime,
        }),
        lastStableTime,
      );
    }, STALLED_THRESHOLD_MS);
  };

  /** 自动重试（仅 code 2/3，立即，1 次） */
  const attemptAutoRetry = (): void => {
    if (autoRetryUsed >= PLAYER_AUTO_RETRY) {
      return;
    }
    autoRetryUsed += 1;
    resumeTime = lastStableTime;
    pendingResume = lastStableTime;
    try {
      element.load();
    } catch (e) {
      logger.warn('auto retry load failed', { reason: String(e) });
    }
  };

  const onError = (): void => {
    if (destroyed || currentVideo === null) return;
    const mediaError = element.error;
    const code = mediaError?.code ?? 0;
    const url = currentVideo.url;
    resumeTime = lastStableTime;

    if (code === MEDIA_ERR_SRC_NOT_SUPPORTED) {
      void handleSrcNotSupported(url);
      return;
    }

    if (code === MEDIA_ERR_NETWORK) {
      // 立即自动重试 1 次并恢复进度
      if (autoRetryUsed < PLAYER_AUTO_RETRY) {
        attemptAutoRetry();
        return;
      }
      emitStatus('link_broken', '播放中网络错误');
      emitError(
        new AppError('GVH-E-13', { reason: '网络错误', url, resumeTime }),
        resumeTime,
      );
      return;
    }

    if (code === MEDIA_ERR_DECODE) {
      if (autoRetryUsed < PLAYER_AUTO_RETRY) {
        attemptAutoRetry();
        return;
      }
      emitStatus('format_incompatible', '解码失败');
      emitError(new AppError('GVH-E-13', { reason: '解码失败', url, resumeTime }), resumeTime);
      return;
    }

    // 未知错误
    emitError(new AppError('GVH-E-13', { reason: '未知播放错误', url, resumeTime }), resumeTime);
  };

  /** SRC_NOT_SUPPORTED：跑探测阶梯 */
  const handleSrcNotSupported = async (url: string): Promise<void> => {
    let diagnosis;
    try {
      diagnosis = await probe.diagnose(url);
    } catch (e) {
      if (isAbortError(e)) return;
      logger.error('GVH-E-00', 'probe diagnose threw', { url, reason: String(e) });
      emitStatus('format_incompatible', '格式不兼容');
      emitError(new AppError('GVH-E-12', { container: currentVideo?.containerFormat ?? 'unknown', url }), resumeTime);
      return;
    }

    if (destroyed || currentVideo === null) return;

    if (diagnosis.outcome === 'not_found' || diagnosis.outcome === 'forbidden') {
      emitStatus('link_broken', diagnosis.detail);
      emitError(
        new AppError('GVH-E-10', { status: diagnosis.httpStatus, url }, {
          httpStatus: diagnosis.httpStatus ?? undefined,
        }),
        resumeTime,
      );
      return;
    }

    if (diagnosis.outcome === 'lfs_pointer') {
      emitStatus('lfs_unavailable', '该文件通过 Git LFS 存储，无法直接播放');
      emitError(new AppError('GVH-E-15', { url }), resumeTime);
      return;
    }

    if (diagnosis.outcome === 'cors_blocked') {
      emitStatus('cors_blocked', '该视频受跨域限制，无法在线播放');
      emitError(new AppError('GVH-E-11', { url }), resumeTime);
      return;
    }

    if (diagnosis.outcome === 'reachable') {
      emitStatus('format_incompatible', '容器或编码不受支持');
      emitError(
        new AppError('GVH-E-12', {
          container: currentVideo.containerFormat,
          url,
        }),
        resumeTime,
      );
      return;
    }

    // offline / timeout：保持 unknown + 错误条
    emitError(
      new AppError(diagnosis.errorCode, { url, detail: diagnosis.detail }),
      resumeTime,
    );
  };

  // ── 事件绑定 ────────────────────────────────────────────────

  element.addEventListener('loadedmetadata', onLoadedMetadata);
  element.addEventListener('canplay', onCanPlay);
  element.addEventListener('playing', onPlaying);
  element.addEventListener('timeupdate', onTimeUpdate);
  element.addEventListener('ratechange', onRateChange);
  element.addEventListener('volumechange', onVolumeChange);
  element.addEventListener('stalled', onStalled);
  element.addEventListener('error', onError);
  if (typeof document !== 'undefined') {
    document.addEventListener('fullscreenchange', onFullscreenChange);
  }

  const detachHls = (): void => {
    if (hlsHandle !== null) {
      try {
        hlsHandle.destroy();
      } catch (e) {
        logger.warn('hls destroy failed', { reason: String(e) });
      }
      hlsHandle = null;
    }
  };

  const unbind = (): void => {
    element.removeEventListener('loadedmetadata', onLoadedMetadata);
    element.removeEventListener('canplay', onCanPlay);
    element.removeEventListener('playing', onPlaying);
    element.removeEventListener('timeupdate', onTimeUpdate);
    element.removeEventListener('ratechange', onRateChange);
    element.removeEventListener('volumechange', onVolumeChange);
    element.removeEventListener('stalled', onStalled);
    element.removeEventListener('error', onError);
    if (typeof document !== 'undefined') {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    }
    clearStalledTimer();
  };

  // ── 控制器接口 ──────────────────────────────────────────────

  const controller: PlayerController = {
    get element(): HTMLVideoElement {
      return element;
    },

    async load(video: Video): Promise<void> {
      if (destroyed) return;
      currentVideo = video;
      autoRetryUsed = 0;
      lastStableTime = 0;
      resumeTime = null;
      pendingResume = null;
      clearStalledTimer();
      detachHls();

      const env = getEnvInfo();
      const support = detectFormatSupport(video, env);

      if (support.knownUnsupported || support.strategy === 'none') {
        emitStatus('format_incompatible', support.codecHint);
        emitError(
          new AppError('GVH-E-12', { container: support.codecHint, url: video.url }),
          null,
        );
        return;
      }

      if (support.strategy === 'hlsjs') {
        try {
          hlsHandle = await hlsAdapter.attach(element, video.url, (message) => {
            if (destroyed || currentVideo === null) return;
            emitStatus('format_incompatible', message);
            emitError(
              new AppError('GVH-E-13', { reason: message, url: video.url }),
              lastStableTime,
            );
          });
        } catch (e) {
          if (isAbortError(e)) return;
          emitStatus('format_incompatible', 'HLS 不可用');
          emitError(AppError.from(e, 'GVH-E-12'), null);
        }
        return;
      }

      element.src = video.url;
      try {
        element.load();
      } catch (e) {
        logger.warn('element.load failed', { reason: String(e) });
      }
    },

    togglePlay(): void {
      if (element.paused) {
        void controller.play();
      } else {
        controller.pause();
      }
    },

    async play(): Promise<void> {
      try {
        await element.play();
      } catch (e) {
        if (e instanceof Error && e.name === 'NotAllowedError') {
          // 自动播放策略拦截：不抛错，UI 显示「点击播放」
          logger.debug('autoplay blocked', { url: currentVideo?.url ?? null });
          return;
        }
        logger.warn('play rejected', { reason: String(e) });
      }
    },

    pause(): void {
      element.pause();
    },

    seek(seconds: number): void {
      if (!Number.isFinite(seconds)) return;
      const duration = Number.isFinite(element.duration) ? element.duration : null;
      const target =
        duration === null ? Math.max(0, seconds) : Math.min(Math.max(0, seconds), duration);
      try {
        element.currentTime = target;
      } catch (e) {
        logger.warn('seek failed', { reason: String(e) });
      }
    },

    seekBy(deltaSeconds: number): void {
      controller.seek(element.currentTime + deltaSeconds);
    },

    setVolume(volume: number): void {
      const clamped = Math.min(1, Math.max(0, volume));
      element.volume = clamped;
      // 设置音量时自动取消静音（AC-38）
      if (clamped > 0 && element.muted) {
        element.muted = false;
      }
    },

    setMuted(muted: boolean): void {
      element.muted = muted;
    },

    toggleMute(): void {
      element.muted = !element.muted;
    },

    setRate(rate: PlaybackRate): void {
      if (!(PLAYBACK_RATES as readonly number[]).includes(rate)) {
        return;
      }
      element.playbackRate = rate;
    },

    async toggleFullscreen(): Promise<void> {
      if (typeof document === 'undefined') return;
      try {
        if (document.fullscreenElement === element) {
          await document.exitFullscreen();
          return;
        }
        await element.requestFullscreen();
        // 仅在已处于全屏时尝试锁定横屏；失败静默忽略
        try {
          const orientation = screen.orientation as unknown as {
            lock?: (mode: string) => Promise<void>;
          };
          await orientation.lock?.('landscape');
        } catch {
          // WebView 未必支持，静默忽略
        }
      } catch (e) {
        logger.warn('fullscreen toggle failed', { reason: String(e) });
      }
    },

    async retry(): Promise<void> {
      if (destroyed || currentVideo === null) return;
      const target = resumeTime ?? lastStableTime;
      pendingResume = target > 0 ? target : null;
      detachHls();
      const video = currentVideo;
      const env = getEnvInfo();
      const support = detectFormatSupport(video, env);
      if (support.strategy === 'hlsjs') {
        try {
          hlsHandle = await hlsAdapter.attach(element, video.url, (message) => {
            emitStatus('format_incompatible', message);
          });
        } catch (e) {
          emitError(AppError.from(e, 'GVH-E-12'), pendingResume);
        }
        return;
      }
      element.src = video.url;
      try {
        element.load();
      } catch (e) {
        logger.warn('retry load failed', { reason: String(e) });
      }
    },

    getResumeTime(): number | null {
      return resumeTime;
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      detachHls();
      unbind();
      currentVideo = null;
    },
  };

  return controller;
}

/** 进度恢复允许偏差（供测试断言 AC-60） */
export const RESUME_TOLERANCE = RESUME_TOLERANCE_SECONDS;
