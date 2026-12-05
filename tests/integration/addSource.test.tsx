/**
 * 集成测试一：添加源到列表展示全链路（MSW）。
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { useAppStore, resetAppStore } from '@/store/appStore';
import { selectBaseVideos, selectVisibleVideos } from '@/store/selectors';
import { loadSource, loadStaticSample, reloadSource } from '@/services/sourceLoader';
import { STATIC_SAMPLE_PLAYLIST } from '@/sources/sampleSources';
import { API_BASE, RAW_BASE, requestCounts, server } from '@tests/mocks/handlers';

beforeEach(() => {
  resetAppStore();
  requestCounts.reset();
  window.localStorage.clear();
});

afterEach(() => {
  server.resetHandlers();
});

describe('添加源到列表展示全链路', () => {
  it('文件类源：parseSourceInput → fetchRaw → 解析 → 归一 → store', async () => {
    const outcome = await loadSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json',
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.videos.length).toBeGreaterThan(0);
    expect(outcome.playlist.schemaVersion).toBe('1.0');
    expect(outcome.playlist.videoCount).toBe(outcome.videos.length);
    expect(outcome.videos.every((v) => v.status === 'unknown')).toBe(true);
    expect(outcome.source.kind).toBe('file');
    expect(outcome.source.format).toBe('unknown');
    expect(requestCounts.raw).toBe(1);
  });

  it('目录类源：contents API → 形态识别 → 目录视频解析', async () => {
    let apiCount = 0;
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () => {
        apiCount += 1;
        return HttpResponse.json([
          {
            name: 'big_buck_bunny.mp4',
            path: 'big_buck_bunny.mp4',
            size: 5_510_872,
            type: 'file',
            download_url: `${RAW_BASE}/mediaelement/mediaelement-files/master/big_buck_bunny.mp4`,
          },
          {
            name: 'echo-hereweare.webm',
            path: 'echo-hereweare.webm',
            size: 3_389_922,
            type: 'file',
            download_url: `${RAW_BASE}/mediaelement/mediaelement-files/master/echo-hereweare.webm`,
          },
        ]);
      }),
    );
    const outcome = await loadSource('mediaelement/mediaelement-files@master');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.source.kind).toBe('directory');
    expect(outcome.videos).toHaveLength(2);
    expect(outcome.videos.every((v) => v.containerFormat !== 'unknown')).toBe(true);
    expect(outcome.videos.map((v) => v.title).sort()).toEqual([
      'big buck bunny',
      'echo hereweare',
    ]);
    expect(apiCount).toBe(1);
  });

  it('目录多形态：JSON 优先 + alternatives（AC-24）', async () => {
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () =>
        HttpResponse.json([
          {
            name: 'playlist.json',
            path: 'playlist.json',
            size: 100,
            type: 'file',
            download_url: `${RAW_BASE}/mediaelement/mediaelement-files/master/playlist.json`,
          },
          {
            name: 'a.mp4',
            path: 'a.mp4',
            size: 5_000_000,
            type: 'file',
            download_url: `${RAW_BASE}/mediaelement/mediaelement-files/master/a.mp4`,
          },
        ]),
      ),
    );
    const outcome = await loadSource('mediaelement/mediaelement-files@master');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.alternatives.length).toBeGreaterThan(0);
    expect(outcome.notice).toContain('检测到多种源形态');
  });

  it('限流降级：contents API 403 → raw 候选命中', async () => {
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () =>
        new HttpResponse('rate limited', {
          status: 403,
          headers: {
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + 3600),
          },
        }),
      ),
    );
    const outcome = await loadSource('mediaelement/mediaelement-files@master');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.notice).toContain('已回退为文件直链读取');
    expect(outcome.stale).toBe(false);
  });

  it('限流降级：候选未命中 + 有上次结果 → stale', async () => {
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () =>
        new HttpResponse('rate limited', {
          status: 403,
          headers: { 'X-RateLimit-Remaining': '0' },
        }),
      ),
      http.get(`${RAW_BASE}/:owner/:repo/:ref/:file`, () =>
        new HttpResponse('nope', { status: 404 }),
      ),
    );
    const previous = STATIC_SAMPLE_PLAYLIST;
    const parsed = await import('@/github/sourceInputParser');
    const p = parsed.parseSourceInput('mediaelement/mediaelement-files@master');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    const outcome = await reloadSource(p.descriptor.ref, previous);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.stale).toBe(true);
    expect(outcome.notice).toBe('数据可能已过期');
  });

  it('限流降级：候选未命中 + 无上次结果 → GVH-E-03', async () => {
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () =>
        new HttpResponse('rate limited', {
          status: 403,
          headers: { 'X-RateLimit-Remaining': '0' },
        }),
      ),
      http.get(`${RAW_BASE}/:owner/:repo/:ref/:file`, () =>
        new HttpResponse('nope', { status: 404 }),
      ),
    );
    const outcome = await loadSource('mediaelement/mediaelement-files@master');
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error.code).toBe('GVH-E-03');
  });

  it('非法 JSON → GVH-E-06', async () => {
    const outcome = await loadSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/broken.json',
    );
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error.code).toBe('GVH-E-06');
  });

  it('404 → GVH-E-04', async () => {
    const outcome = await loadSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/missing.json',
    );
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error.code).toBe('GVH-E-04');
  });

  it('非法输入 → GVH-E-20 且不发起请求', async () => {
    const outcome = await loadSource('https://example.com/a.json');
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error.code).toBe('GVH-E-20');
    expect(requestCounts.raw).toBe(0);
    expect(requestCounts.api).toBe(0);
  });

  it('store.addSource 全链路', async () => {
    await useAppStore.getState().addSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json',
    );
    const state = useAppStore.getState();
    expect(state.sources).toHaveLength(1);
    expect(state.sources[0]?.loadStatus).toBe('success');
    expect(state.sources[0]?.videos.length).toBeGreaterThan(0);
    expect(state.activeSourceId).toBe(state.sources[0]?.source.sourceId);

    const visible = selectVisibleVideos(state);
    expect(visible.videos.length).toBeGreaterThan(0);
    expect(visible.isEmpty).toBe(false);
  });

  it('store.addSource 重复源 → GVH-E-18 + 自动切换', async () => {
    const input =
      'https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json';
    await useAppStore.getState().addSource(input);
    await useAppStore.getState().addSource(input);
    const state = useAppStore.getState();
    expect(state.sources).toHaveLength(1);
    expect(state.toasts.some((t) => t.presented.code === 'GVH-E-18')).toBe(true);
  });

  it('store.loadStaticSampleSource 零网络依赖', () => {
    requestCounts.reset();
    useAppStore.getState().loadStaticSampleSource();
    const state = useAppStore.getState();
    expect(state.sources).toHaveLength(1);
    expect(state.sources[0]?.videos).toHaveLength(5);
    expect(selectBaseVideos(state)).toHaveLength(5);
    expect(requestCounts.raw).toBe(0);
    expect(requestCounts.api).toBe(0);
  });

  it('loadStaticSample 同步永不失败', () => {
    const outcome = loadStaticSample();
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.videos).toHaveLength(5);
    expect(outcome.playlist.schemaVersion).toBe('1.0');
    expect(outcome.stale).toBe(false);
  });

  it('store.removeSource', async () => {
    await useAppStore.getState().addSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json',
    );
    const sourceId = useAppStore.getState().sources[0]?.source.sourceId ?? '';
    useAppStore.getState().removeSource(sourceId);
    expect(useAppStore.getState().sources).toHaveLength(0);
    expect(useAppStore.getState().activeSourceId).toBeNull();
  });

  it('store.reloadSource 成功后重置该源 status（AC-71）', async () => {
    await useAppStore.getState().addSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json',
    );
    const state = useAppStore.getState();
    const sourceId = state.sources[0]?.source.sourceId ?? '';
    const videoId = state.sources[0]?.videos[0]?.id ?? '';
    useAppStore.getState().updateVideoStatus(videoId, 'link_broken', '失效');
    expect(useAppStore.getState().statusMap[videoId]?.status).toBe('link_broken');

    await useAppStore.getState().reloadSource(sourceId);
    expect(useAppStore.getState().statusMap[videoId]).toBeUndefined();
  });

  it('hydrate 从 localStorage 恢复源', async () => {
    await useAppStore.getState().addSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json',
    );
    const sourceId = useAppStore.getState().sources[0]?.source.sourceId ?? '';
    resetAppStore();
    useAppStore.getState().hydrate();
    const state = useAppStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.sources).toHaveLength(1);
    expect(state.sources[0]?.source.sourceId).toBe(sourceId);
    expect(state.sources[0]?.loadStatus).toBe('idle');
  });

  it('LFS 疑似条目被确认（目录源）', async () => {
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () =>
        HttpResponse.json([
          {
            name: 'small.mp4',
            path: 'small.mp4',
            size: 130,
            type: 'file',
            download_url: `${RAW_BASE}/mediaelement/mediaelement-files/master/small.mp4`,
          },
        ]),
      ),
      http.get(`${RAW_BASE}/mediaelement/mediaelement-files/master/small.mp4`, () =>
        HttpResponse.text('version https://git-lfs.github.com/spec/v1\noid sha256:x\n'),
      ),
    );
    const outcome = await loadSource('mediaelement/mediaelement-files@master');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const lfs = outcome.videos.find((v) => v.url.includes('small.mp4'));
    expect(lfs?.status).toBe('lfs_unavailable');
    expect(lfs?.statusReason).toContain('Git LFS');
  });

  it('全部条目被拒 → GVH-E-16', async () => {
    server.use(
      http.get(`${RAW_BASE}/:owner/:repo/:ref/empty.json`, () =>
        HttpResponse.text(JSON.stringify({ videos: [{ title: 'no url' }] }), {
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    const outcome = await loadSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/empty.json',
    );
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.error.code).toBe('GVH-E-16');
  });

  it('部分条目被拒 → GVH-E-07 提示但 ok=true', async () => {
    server.use(
      http.get(`${RAW_BASE}/:owner/:repo/:ref/partial.json`, () =>
        HttpResponse.text(
          JSON.stringify({
            videos: [
              { title: 'A', url: 'https://cdn.example.com/a.mp4' },
              { title: 'B' },
            ],
          }),
          { headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    const outcome = await loadSource(
      'https://github.com/mediaelement/mediaelement-files/blob/master/partial.json',
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.videos).toHaveLength(1);
    expect(outcome.error?.code).toBe('GVH-E-07');
  });
});
