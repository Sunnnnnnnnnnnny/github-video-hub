/**
 * AC-10~AC-14：源读取（MSW）。
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse, delay } from 'msw';
import {
  fetchHeadBytes,
  fetchRawByCandidates,
  fetchRawContent,
  isLfsPointerText,
  listDirectory,
  readRateLimit,
} from '@/github/githubClient';
import { AppError } from '@/error/errors';
import { parseSourceInput } from '@/github/sourceInputParser';
import {
  API_BASE,
  FIXTURE_LFS_POINTER,
  RAW_BASE,
  requestCounts,
  server,
} from '@tests/mocks/handlers';

function makeDescriptor(input: string) {
  const parsed = parseSourceInput(input);
  if (!parsed.ok) throw new Error('parse failed');
  return parsed.descriptor;
}

beforeEach(() => {
  requestCounts.reset();
});

afterEach(() => {
  server.resetHandlers();
});

describe('fetchRawContent', () => {
  it('AC-10 raw 直读成功且仅 1 次请求', async () => {
    const content = await fetchRawContent(
      `${RAW_BASE}/mediaelement/mediaelement-files/master/playlist.json`,
      'sid',
    );
    expect(requestCounts.raw).toBe(1);
    expect(content.text).toContain('测试播放列表');
    expect(content.baseUrl).toBe(`${RAW_BASE}/mediaelement/mediaelement-files/master/`);
  });

  it('AC-11 404 → GVH-E-04，不自动重试', async () => {
    await expect(
      fetchRawContent(`${RAW_BASE}/mediaelement/mediaelement-files/master/missing.json`, 'sid'),
    ).rejects.toMatchObject({ code: 'GVH-E-04' });
    expect(requestCounts.raw).toBe(1);
  });

  it('AC-12 5MB 上限 → GVH-E-14', async () => {
    await expect(
      fetchRawContent(
        `${RAW_BASE}/mediaelement/mediaelement-files/master/huge.json`,
        'sid',
        { maxBytes: 1024 },
      ),
    ).rejects.toMatchObject({ code: 'GVH-E-14' });
  });

  it('AC-12 非文本类响应 → GVH-E-20', async () => {
    await expect(
      fetchRawContent(`${RAW_BASE}/mediaelement/mediaelement-files/master/blob.bin`, 'sid'),
    ).rejects.toMatchObject({ code: 'GVH-E-20' });
  });

  it('AC-13 超时 → GVH-E-02，自动重试 1 次（共 2 次请求）', async () => {
    let count = 0;
    server.use(
      http.get(`${RAW_BASE}/mediaelement/mediaelement-files/master/slow.json`, async () => {
        count += 1;
        await delay(30_000);
        return HttpResponse.text('{}');
      }),
    );
    await expect(
      fetchRawContent(`${RAW_BASE}/mediaelement/mediaelement-files/master/slow.json`, 'sid', {
        timeoutMs: 50,
      }),
    ).rejects.toMatchObject({ code: 'GVH-E-02' });
    expect(count).toBe(2);
  }, 20_000);

  it('网络错误 → GVH-E-01，自动重试 1 次', async () => {
    let count = 0;
    server.use(
      http.get(`${RAW_BASE}/mediaelement/mediaelement-files/master/net.json`, () => {
        count += 1;
        return HttpResponse.error();
      }),
    );
    await expect(
      fetchRawContent(`${RAW_BASE}/mediaelement/mediaelement-files/master/net.json`, 'sid'),
    ).rejects.toMatchObject({ code: 'GVH-E-01' });
    expect(count).toBe(2);
  });

  it('4xx 不自动重试（仅 1 次请求）', async () => {
    let count = 0;
    server.use(
      http.get(`${RAW_BASE}/mediaelement/mediaelement-files/master/e401.json`, () => {
        count += 1;
        return new HttpResponse('unauthorized', { status: 401 });
      }),
    );
    await expect(
      fetchRawContent(`${RAW_BASE}/mediaelement/mediaelement-files/master/e401.json`, 'sid'),
    ).rejects.toMatchObject({ code: 'GVH-E-05' });
    expect(count).toBe(1);
  });

  it('外部 signal 中止 → AbortError（不包装为 AppError）', async () => {
    const controller = new AbortController();
    const promise = fetchRawContent(
      `${RAW_BASE}/mediaelement/mediaelement-files/master/slow.json`,
      'sid',
      { signal: controller.signal, timeoutMs: 10_000 },
    );
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('listDirectory', () => {
  it('AC-14 contents API 字段完整', async () => {
    const desc = makeDescriptor('mediaelement/mediaelement-files@master');
    const result = await listDirectory(desc);
    expect(result.entries.length).toBeGreaterThan(0);
    const first = result.entries[0];
    expect(first).toBeDefined();
    expect(first?.name).toBe('big_buck_bunny.mp4');
    expect(first?.type).toBe('file');
    expect(first?.size).toBe(5_510_872);
    expect(first?.downloadUrl).toContain('raw.githubusercontent.com');
    expect(result.truncated).toBe(false);
    expect(result.rateLimit.limited).toBe(false);
  });

  it('AC-14 限流 403 + Remaining=0 → GVH-E-03', async () => {
    let count = 0;
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () => {
        count += 1;
        return new HttpResponse('rate limited', {
          status: 403,
          headers: {
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + 3600),
          },
        });
      }),
    );
    const desc = makeDescriptor('mediaelement/mediaelement-files@master');
    await expect(listDirectory(desc)).rejects.toMatchObject({ code: 'GVH-E-03' });
    expect(count).toBe(1);
  });

  it('条目 > 1000 时截断并置 truncated', async () => {
    const many = Array.from({ length: 1200 }, (_, i) => ({
      name: `v${i}.mp4`,
      path: `v${i}.mp4`,
      size: 100,
      type: 'file',
      download_url: `${RAW_BASE}/o/r/master/v${i}.mp4`,
    }));
    server.use(
      http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () =>
        HttpResponse.json(many),
      ),
    );
    const desc = makeDescriptor('mediaelement/mediaelement-files@master');
    const result = await listDirectory(desc);
    expect(result.entries).toHaveLength(1000);
    expect(result.truncated).toBe(true);
  });
});

describe('fetchRawByCandidates', () => {
  it('命中候选文件', async () => {
    const desc = makeDescriptor('mediaelement/mediaelement-files@master');
    const result = await fetchRawByCandidates(desc, ['playlist.json', 'index.json']);
    expect(result).not.toBeNull();
    expect(result?.name).toBe('playlist.json');
    expect(result?.content.text).toContain('测试播放列表');
  });

  it('全部未命中返回 null', async () => {
    server.use(
      http.get(`${RAW_BASE}/:owner/:repo/:ref/:file`, () =>
        new HttpResponse('nope', { status: 404 }),
      ),
    );
    const desc = makeDescriptor('mediaelement/mediaelement-files@master');
    const result = await fetchRawByCandidates(desc, ['nope.json', 'nope2.json']);
    expect(result).toBeNull();
  });
});

describe('fetchHeadBytes', () => {
  it('Range 请求前 N 字节', async () => {
    const text = await fetchHeadBytes(
      `${RAW_BASE}/mediaelement/mediaelement-files/master/small.mp4`,
      200,
    );
    expect(text.startsWith('version https://git-lfs.github.com/spec/v1')).toBe(true);
    expect(isLfsPointerText(text)).toBe(true);
    expect(isLfsPointerText(FIXTURE_LFS_POINTER)).toBe(true);
  });

  it('非 LFS 内容返回 false', async () => {
    expect(isLfsPointerText('hello')).toBe(false);
  });
});

describe('readRateLimit', () => {
  it('解析响应头', () => {
    const headers = new Headers({
      'X-RateLimit-Remaining': '0',
      'X-RateLimit-Reset': '1800000000',
    });
    const info = readRateLimit(headers);
    expect(info.limited).toBe(true);
    expect(info.remaining).toBe(0);
    expect(info.resetAt).toBe(new Date(1_800_000_000 * 1000).toISOString());
  });

  it('缺失响应头时返回 null', () => {
    const info = readRateLimit(new Headers());
    expect(info.limited).toBe(false);
    expect(info.remaining).toBeNull();
    expect(info.resetAt).toBeNull();
  });
});

describe('错误类型', () => {
  it('所有失败均为 AppError', async () => {
    try {
      await fetchRawContent(`${RAW_BASE}/mediaelement/mediaelement-files/master/missing.json`, 's');
      expect.unreachable('should throw');
    } catch (e) {
      expect(AppError.is(e)).toBe(true);
    }
  });

  it('慢响应不阻塞其他测试', async () => {
    server.use(
      http.get(`${RAW_BASE}/o/r/master/x.json`, async () => {
        await delay(1);
        return HttpResponse.text('{}');
      }),
    );
    const content = await fetchRawContent(`${RAW_BASE}/o/r/master/x.json`, 's');
    expect(content.text).toBe('{}');
  });
});
