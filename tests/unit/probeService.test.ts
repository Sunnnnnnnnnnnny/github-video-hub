/**
 * 诊断阶梯：7 种 outcome。
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse, delay } from 'msw';
import { diagnoseMediaUrl } from '@/services/probeService';
import { RAW_BASE, server } from '@tests/mocks/handlers';

afterEach(() => {
  server.resetHandlers();
  vi.restoreAllMocks();
});

describe('diagnoseMediaUrl', () => {
  it('offline：navigator.onLine === false', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const result = await diagnoseMediaUrl('https://x/a.mp4');
    expect(result.outcome).toBe('offline');
    expect(result.errorCode).toBe('GVH-E-01');
    expect(result.suggestedStatus).toBe('unknown');
  });

  it('reachable：2xx + 非 LFS', async () => {
    server.use(
      http.head('https://probe.test/a.mp4', () => new HttpResponse(null, { status: 200 })),
      http.get('https://probe.test/a.mp4', () =>
        HttpResponse.arrayBuffer(new Uint8Array(200).buffer, {
          headers: { 'Content-Type': 'video/mp4' },
        }),
      ),
    );
    const result = await diagnoseMediaUrl('https://probe.test/a.mp4');
    expect(result.outcome).toBe('reachable');
    expect(result.isLfsPointer).toBe(false);
    expect(result.suggestedStatus).toBe('playable');
  });

  it('not_found：404', async () => {
    server.use(
      http.head('https://probe.test/404.mp4', () => new HttpResponse(null, { status: 404 })),
    );
    const result = await diagnoseMediaUrl('https://probe.test/404.mp4');
    expect(result.outcome).toBe('not_found');
    expect(result.httpStatus).toBe(404);
    expect(result.suggestedStatus).toBe('link_broken');
    expect(result.errorCode).toBe('GVH-E-10');
  });

  it('not_found：410', async () => {
    server.use(
      http.head('https://probe.test/410.mp4', () => new HttpResponse(null, { status: 410 })),
    );
    const result = await diagnoseMediaUrl('https://probe.test/410.mp4');
    expect(result.outcome).toBe('not_found');
  });

  it('forbidden：403（非限流）', async () => {
    server.use(
      http.head('https://probe.test/403.mp4', () => new HttpResponse(null, { status: 403 })),
    );
    const result = await diagnoseMediaUrl('https://probe.test/403.mp4');
    expect(result.outcome).toBe('forbidden');
    expect(result.suggestedStatus).toBe('link_broken');
  });

  it('lfs_pointer：2xx + LFS 前缀', async () => {
    server.use(
      http.head('https://probe.test/lfs.mp4', () => new HttpResponse(null, { status: 200 })),
      http.get('https://probe.test/lfs.mp4', () =>
        HttpResponse.text('version https://git-lfs.github.com/spec/v1\noid sha256:x\n'),
      ),
    );
    const result = await diagnoseMediaUrl('https://probe.test/lfs.mp4');
    expect(result.outcome).toBe('lfs_pointer');
    expect(result.isLfsPointer).toBe(true);
    expect(result.suggestedStatus).toBe('lfs_unavailable');
    expect(result.errorCode).toBe('GVH-E-15');
  });

  it('cors_blocked：HEAD 抛错但 no-cors 可达', async () => {
    server.use(
      http.head('https://probe.test/cors.mp4', () => HttpResponse.error()),
      http.get('https://probe.test/cors.mp4', () => new HttpResponse(null, { status: 200 })),
    );
    const result = await diagnoseMediaUrl('https://probe.test/cors.mp4');
    expect(result.outcome).toBe('cors_blocked');
    expect(result.suggestedStatus).toBe('cors_blocked');
    expect(result.errorCode).toBe('GVH-E-11');
  });

  it('offline：两次 fetch 均网络失败', async () => {
    server.use(
      http.head('https://probe.test/down.mp4', () => HttpResponse.error()),
      http.get('https://probe.test/down.mp4', () => HttpResponse.error()),
    );
    const result = await diagnoseMediaUrl('https://probe.test/down.mp4');
    expect(result.outcome).toBe('offline');
  });

  it('timeout：HEAD 超时', async () => {
    server.use(
      http.head('https://probe.test/slow.mp4', async () => {
        await delay(5_000);
        return new HttpResponse(null, { status: 200 });
      }),
    );
    const result = await diagnoseMediaUrl('https://probe.test/slow.mp4', { timeoutMs: 50 });
    expect(result.outcome).toBe('timeout');
    expect(result.errorCode).toBe('GVH-E-02');
  }, 20_000);

  it('timeout：no-cors 超时', async () => {
    server.use(
      http.head('https://probe.test/slow2.mp4', () => HttpResponse.error()),
      http.get('https://probe.test/slow2.mp4', async () => {
        await delay(5_000);
        return new HttpResponse(null, { status: 200 });
      }),
    );
    const result = await diagnoseMediaUrl('https://probe.test/slow2.mp4', { timeoutMs: 50 });
    expect(result.outcome).toBe('timeout');
  }, 20_000);

  it('5xx 保守视为 not_found', async () => {
    server.use(
      http.head('https://probe.test/500.mp4', () => new HttpResponse(null, { status: 500 })),
    );
    const result = await diagnoseMediaUrl('https://probe.test/500.mp4');
    expect(result.outcome).toBe('not_found');
  });

  it('不缓存：每次都重新探测', async () => {
    let count = 0;
    server.use(
      http.head('https://probe.test/nc.mp4', () => {
        count += 1;
        return new HttpResponse(null, { status: 404 });
      }),
    );
    await diagnoseMediaUrl('https://probe.test/nc.mp4');
    await diagnoseMediaUrl('https://probe.test/nc.mp4');
    expect(count).toBe(2);
  });

  it('正常播放路径无额外请求（仅 2xx 时才 Range）', async () => {
    let getCount = 0;
    server.use(
      http.head('https://probe.test/n.mp4', () => new HttpResponse(null, { status: 200 })),
      http.get('https://probe.test/n.mp4', () => {
        getCount += 1;
        return HttpResponse.arrayBuffer(new Uint8Array(10).buffer);
      }),
    );
    await diagnoseMediaUrl('https://probe.test/n.mp4');
    expect(getCount).toBe(1);
  });

  it('raw 域名可诊断', async () => {
    const result = await diagnoseMediaUrl(
      `${RAW_BASE}/mediaelement/mediaelement-files/master/small.mp4`,
    );
    expect(result.outcome).toBe('lfs_pointer');
  });
});
