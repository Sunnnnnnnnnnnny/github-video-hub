/**
 * 集成测试二：播放与错误回退（模拟 MediaError）。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { createPlayerController } from '@/player/videoPlayerController';
import { useAppStore, resetAppStore } from '@/store/appStore';
import { selectCurrentVideo } from '@/store/selectors';
import { server } from '@tests/mocks/handlers';
import type { AppError as AppErrorShape, PlayerCallbacks, ProbeDiagnosis, Video } from '@/domain/types';
import { makeSource, makeVideo } from '@tests/mocks/fixtures';

const source = makeSource();
const video: Video = makeVideo({
  id: '0000000000000001',
  url: 'https://cdn.example.com/a.mp4',
  source,
});

interface Harness {
  element: HTMLVideoElement;
  callbacks: PlayerCallbacks;
  statuses: Array<{ id: string; status: string; reason: string | null }>;
  errors: Array<{ id: string; error: AppErrorShape; resumeTime: number | null }>;
  playing: string[];
  controller: ReturnType<typeof createPlayerController>;
}

function createHarness(
  probeDiagnosis?: Partial<ProbeDiagnosis>,
): Harness {
  const element = document.createElement('video');
  document.body.appendChild(element);
  const statuses: Harness['statuses'] = [];
  const errors: Harness['errors'] = [];
  const playing: string[] = [];

  const callbacks: PlayerCallbacks = {
    onStatusChange: (id, status, reason) => statuses.push({ id, status, reason }),
    onError: (id, error, resumeTime) => errors.push({ id, error, resumeTime }),
    onPlaying: (id) => playing.push(id),
  };

  const controller = createPlayerController(element, callbacks, {
    probe: {
      diagnose: (): Promise<ProbeDiagnosis> =>
        Promise.resolve({
          outcome: 'reachable',
          httpStatus: 200,
          isLfsPointer: false,
          suggestedStatus: 'playable',
          errorCode: 'GVH-E-10',
          detail: 'ok',
          ...probeDiagnosis,
        }),
    },
    hls: {
      attach: () =>
        Promise.resolve({
          destroy: (): void => undefined,
          lastError: null,
        }),
    },
  });

  return { element, callbacks, statuses, errors, playing, controller };
}

function setMediaError(element: HTMLVideoElement, code: number): void {
  Object.defineProperty(element, 'error', {
    configurable: true,
    value: { code, message: `MediaError ${code}` },
  });
  element.dispatchEvent(new Event('error'));
}

beforeEach(() => {
  resetAppStore();
});

afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('播放与错误回退', () => {
  it('loadedmetadata → playable', async () => {
    const h = createHarness();
    await h.controller.load(video);
    h.element.dispatchEvent(new Event('loadedmetadata'));
    expect(h.statuses.some((s) => s.status === 'playable')).toBe(true);
    h.controller.destroy();
  });

  it('playing → playable + onPlaying', async () => {
    const h = createHarness();
    await h.controller.load(video);
    h.element.dispatchEvent(new Event('playing'));
    expect(h.playing).toContain(video.id);
    expect(h.statuses.some((s) => s.status === 'playable')).toBe(true);
    h.controller.destroy();
  });

  it('SRC_NOT_SUPPORTED + 探测 404 → link_broken + GVH-E-10', async () => {
    const h = createHarness({ outcome: 'not_found', httpStatus: 404, suggestedStatus: 'link_broken' });
    await h.controller.load(video);
    setMediaError(h.element, 4);
    await vi.waitFor(() => {
      expect(h.statuses.some((s) => s.status === 'link_broken')).toBe(true);
    });
    expect(h.errors[0]?.error.code).toBe('GVH-E-10');
    h.controller.destroy();
  });

  it('SRC_NOT_SUPPORTED + 探测 LFS → lfs_unavailable + GVH-E-15', async () => {
    const h = createHarness({ outcome: 'lfs_pointer', isLfsPointer: true, suggestedStatus: 'lfs_unavailable' });
    await h.controller.load(video);
    setMediaError(h.element, 4);
    await vi.waitFor(() => {
      expect(h.statuses.some((s) => s.status === 'lfs_unavailable')).toBe(true);
    });
    expect(h.errors[0]?.error.code).toBe('GVH-E-15');
    h.controller.destroy();
  });

  it('SRC_NOT_SUPPORTED + 探测 CORS → cors_blocked + GVH-E-11', async () => {
    const h = createHarness({ outcome: 'cors_blocked', suggestedStatus: 'cors_blocked' });
    await h.controller.load(video);
    setMediaError(h.element, 4);
    await vi.waitFor(() => {
      expect(h.statuses.some((s) => s.status === 'cors_blocked')).toBe(true);
    });
    expect(h.errors[0]?.error.code).toBe('GVH-E-11');
    h.controller.destroy();
  });

  it('SRC_NOT_SUPPORTED + 探测 reachable → format_incompatible + GVH-E-12', async () => {
    const h = createHarness({ outcome: 'reachable', suggestedStatus: 'playable' });
    await h.controller.load(video);
    setMediaError(h.element, 4);
    await vi.waitFor(() => {
      expect(h.statuses.some((s) => s.status === 'format_incompatible')).toBe(true);
    });
    expect(h.errors[0]?.error.code).toBe('GVH-E-12');
    h.controller.destroy();
  });

  it('MEDIA_ERR_NETWORK 首次 → 自动重试 1 次（不立即报错）', async () => {
    const h = createHarness();
    await h.controller.load(video);
    const loadSpy = vi.spyOn(h.element, 'load');
    setMediaError(h.element, 2);
    expect(loadSpy).toHaveBeenCalledTimes(1);
    expect(h.errors).toHaveLength(0);
    h.controller.destroy();
  });

  it('MEDIA_ERR_NETWORK 第二次 → link_broken + GVH-E-13', async () => {
    const h = createHarness();
    await h.controller.load(video);
    setMediaError(h.element, 2);
    setMediaError(h.element, 2);
    expect(h.statuses.some((s) => s.status === 'link_broken')).toBe(true);
    expect(h.errors[0]?.error.code).toBe('GVH-E-13');
    h.controller.destroy();
  });

  it('MEDIA_ERR_DECODE 第二次 → format_incompatible', async () => {
    const h = createHarness();
    await h.controller.load(video);
    setMediaError(h.element, 3);
    setMediaError(h.element, 3);
    expect(h.statuses.some((s) => s.status === 'format_incompatible')).toBe(true);
    h.controller.destroy();
  });

  it('AC-60 进度保留：retry() 后 currentTime 恢复偏差 ≤2s', async () => {
    const h = createHarness();
    await h.controller.load(video);

    Object.defineProperty(h.element, 'currentTime', { writable: true, value: 42 });
    h.element.dispatchEvent(new Event('timeupdate'));
    await new Promise((r) => setTimeout(r, 300));
    h.element.dispatchEvent(new Event('timeupdate'));

    setMediaError(h.element, 2);
    expect(h.controller.getResumeTime()).toBe(42);

    await h.controller.retry();
    h.element.dispatchEvent(new Event('loadedmetadata'));
    expect(Math.abs(h.element.currentTime - 42)).toBeLessThanOrEqual(2);
    h.controller.destroy();
  });

  it('已知不支持的容器 → 直接 format_incompatible（不发请求）', async () => {
    const h = createHarness();
    const flv = makeVideo({ id: '0000000000000002', url: 'https://cdn.example.com/a.flv', containerFormat: 'unknown', mimeType: 'application/octet-stream', source });
    await h.controller.load(flv);
    expect(h.statuses.some((s) => s.status === 'format_incompatible')).toBe(true);
    expect(h.errors[0]?.error.code).toBe('GVH-E-12');
    h.controller.destroy();
  });

  it('HLS 走 hlsAdapter', async () => {
    const attach = vi.fn(() =>
      Promise.resolve({ destroy: (): void => undefined, lastError: null }),
    );
    const element = document.createElement('video');
    const h = createHarness();
    const controller = createPlayerController(
      element,
      h.callbacks,
      {
        probe: { diagnose: () => Promise.resolve({} as ProbeDiagnosis) },
        hls: { attach },
      },
    );
    const hlsVideo = makeVideo({
      id: '0000000000000003',
      url: 'https://cdn.example.com/a.m3u8',
      containerFormat: 'hls',
      mimeType: 'application/vnd.apple.mpegurl',
      source,
    });
    await controller.load(hlsVideo);
    expect(attach).toHaveBeenCalled();
    controller.destroy();
  });

  it('stalled >8s 且离线 → 只提示不重试', async () => {
    vi.useFakeTimers();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const h = createHarness();
    await h.controller.load(video);
    const loadSpy = vi.spyOn(h.element, 'load');
    h.element.dispatchEvent(new Event('stalled'));
    vi.advanceTimersByTime(9_000);
    expect(h.errors.some((e) => e.error.code === 'GVH-E-13')).toBe(true);
    expect(loadSpy).not.toHaveBeenCalled();
    h.controller.destroy();
    vi.useRealTimers();
  });

  it('play() 被 NotAllowedError 拒绝时不抛错', async () => {
    const h = createHarness();
    await h.controller.load(video);
    vi.spyOn(h.element, 'play').mockRejectedValue(
      Object.assign(new Error('blocked'), { name: 'NotAllowedError' }),
    );
    await expect(h.controller.play()).resolves.toBeUndefined();
    h.controller.destroy();
  });

  it('setVolume 自动取消静音（AC-38）', async () => {
    const h = createHarness();
    await h.controller.load(video);
    h.element.muted = true;
    h.controller.setVolume(0.5);
    expect(h.element.volume).toBe(0.5);
    expect(h.element.muted).toBe(false);
    h.controller.destroy();
  });

  it('setVolume 钳制到 0~1', async () => {
    const h = createHarness();
    await h.controller.load(video);
    h.controller.setVolume(2);
    expect(h.element.volume).toBe(1);
    h.controller.setVolume(-1);
    expect(h.element.volume).toBe(0);
    h.controller.destroy();
  });

  it('setRate 仅接受白名单档位', async () => {
    const h = createHarness();
    await h.controller.load(video);
    h.controller.setRate(1.5);
    expect(h.element.playbackRate).toBe(1.5);
    h.controller.setRate(3 as never);
    expect(h.element.playbackRate).toBe(1.5);
    h.controller.destroy();
  });

  it('destroy 后不再触发回调', async () => {
    const h = createHarness();
    await h.controller.load(video);
    h.controller.destroy();
    h.element.dispatchEvent(new Event('loadedmetadata'));
    expect(h.statuses.filter((s) => s.status === 'playable')).toHaveLength(0);
  });

  it('store.updateVideoStatus 写入 statusMap（不写回 Video）', () => {
    useAppStore.getState().updateVideoStatus('v1', 'link_broken', '失效');
    const state = useAppStore.getState();
    expect(state.statusMap['v1']?.status).toBe('link_broken');
    expect(video.status).toBe('unknown');
  });

  it('store 状态不变时不替换 statusMap 引用', () => {
    useAppStore.getState().updateVideoStatus('v1', 'playable', null);
    const before = useAppStore.getState().statusMap;
    useAppStore.getState().updateVideoStatus('v1', 'playable', null);
    expect(useAppStore.getState().statusMap).toBe(before);
  });

  it('selectCurrentVideo 合并 status 覆盖', () => {
    const entry = {
      source,
      loadStatus: 'success' as const,
      error: null,
      playlist: null,
      videos: [video],
      stale: false,
      lastSuccessAt: null,
      alternatives: [],
      notice: null,
    };
    useAppStore.setState({ sources: [entry], currentVideoId: video.id });
    useAppStore.getState().updateVideoStatus(video.id, 'cors_blocked', '跨域');
    const current = selectCurrentVideo(useAppStore.getState());
    expect(current?.status).toBe('cors_blocked');
  });

  it('探测服务异常时降级为 format_incompatible', async () => {
    const element = document.createElement('video');
    const statuses: string[] = [];
    const controller = createPlayerController(
      element,
      {
        onStatusChange: (_id, status) => statuses.push(status),
        onError: () => undefined,
        onPlaying: () => undefined,
      },
      {
        probe: {
          diagnose: () => Promise.reject(new Error('probe boom')),
        },
      },
    );
    await controller.load(video);
    setMediaError(element, 4);
    await vi.waitFor(() => {
      expect(statuses).toContain('format_incompatible');
    });
    controller.destroy();
  });

  it('retryVideo 清除失败 status', async () => {
    useAppStore.getState().updateVideoStatus('v1', 'link_broken', '失效');
    await useAppStore.getState().retryVideo('v1');
    expect(useAppStore.getState().statusMap['v1']).toBeUndefined();
  });

  it('togglePlay 切换播放/暂停', async () => {
    const h = createHarness();
    await h.controller.load(video);
    const pauseSpy = vi.spyOn(h.element, 'pause');
    h.controller.togglePlay();
    h.controller.togglePlay();
    expect(pauseSpy).toHaveBeenCalled();
    h.controller.destroy();
  });

  it('seek / seekBy', async () => {
    const h = createHarness();
    await h.controller.load(video);
    Object.defineProperty(h.element, 'currentTime', { writable: true, value: 0 });
    Object.defineProperty(h.element, 'duration', { writable: true, value: 100 });
    h.controller.seek(50);
    expect(h.element.currentTime).toBe(50);
    h.controller.seekBy(10);
    expect(h.element.currentTime).toBe(60);
    h.controller.seek(200);
    expect(h.element.currentTime).toBe(100);
    h.controller.destroy();
  });

  it('视频探测走真实 probeService（集成）', async () => {
    server.use(
      http.head('https://cdn.example.com/real.mp4', () => new HttpResponse(null, { status: 404 })),
    );
    const { diagnoseMediaUrl } = await import('@/services/probeService');
    const result = await diagnoseMediaUrl('https://cdn.example.com/real.mp4');
    expect(result.outcome).toBe('not_found');
    expect(result.suggestedStatus).toBe('link_broken');
  });
});
