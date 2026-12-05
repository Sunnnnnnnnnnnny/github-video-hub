/**
 * 安全：恶意 fixture 的真实断言（AC-88 / AC-89）。
 *
 * 用 `tests/mocks/handlers.ts` 里的 `xss.json` / `dangerous-url.json`
 * 走**完整解析链路**（loadSource → parser → normalizer → schema），
 * 断言：
 * - 标题中的 `<img src=x onerror=alert(1)>` 原样保留为**纯字符串数据**（不产生 HTML）
 * - `javascript:` / `data:` URL 被 URL 校验链拦截，进 `rejected[]` 且**不产生 Video**
 *
 * 注：MSW node server 只拦截 vitest 内请求，不拦截 Playwright 浏览器流量；
 * E2E 侧的 AC-88/89 断言的是「DOM 中不存在注入节点」，依赖应用自身实现。
 * 本文件提供领域层的**正向**覆盖，避免安全用例空跑。
 */

import { describe, expect, it, beforeEach } from 'vitest';
import { http, HttpResponse } from 'msw';
import {
  server,
  FIXTURE_DANGEROUS_URL,
  FIXTURE_XSS_TITLE,
} from '@tests/mocks/handlers';
import { loadSource } from '@/services/sourceLoader';

const OWNER = 'mediaelement';
const REPO = 'mediaelement-files';
const REF = 'master';

describe('AC-88 标题中的 HTML 载荷以纯文本数据保留', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('恶意 title 原样进入 Video.title，不被转义或剥离', async () => {
    const outcome = await loadSource(
      `https://github.com/${OWNER}/${REPO}/blob/${REF}/xss.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    expect(outcome.videos).toHaveLength(1);
    const title = outcome.videos[0]?.title ?? '';
    // 载荷完整保留为字符串 —— 渲染层用 React 文本节点，天然不执行
    expect(title).toContain('<img');
    expect(title).toContain('onerror=alert(1)');
    expect(title).toBe(FIXTURE_XSS_TITLE);
  });

  it('Video 对象不含任何 HTML 字段（数据结构层无 HTML 概念）', async () => {
    const outcome = await loadSource(
      `https://github.com/${OWNER}/${REPO}/blob/${REF}/xss.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    const video = outcome.videos[0];
    expect(video).toBeDefined();
    if (video === undefined) return;
    // url / thumbnail 仍是合法 https，未被载荷污染
    expect(video.url.startsWith('https://')).toBe(true);
    expect(video.thumbnail === null || video.thumbnail.startsWith('https://')).toBe(true);
  });
});

describe('AC-89 危险协议 URL 被 URL 校验链拦截', () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it('javascript: / data: 条目进 rejected[]，不产生 Video，不发起请求', async () => {
    // 只拦截媒体直链（RegExp 路径），避免遮蔽 handlers.ts 里的 dangerous-url.json fixture
    let mediaRequests = 0;
    server.use(
      http.get(
        /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/.+\.(mp4|webm|ogv|mov|mkv|m3u8)$/,
        () => {
          mediaRequests += 1;
          return HttpResponse.arrayBuffer(new Uint8Array(10).buffer, {
            headers: { 'Content-Type': 'video/mp4' },
          });
        },
      ),
    );

    const outcome = await loadSource(
      `https://github.com/${OWNER}/${REPO}/blob/${REF}/dangerous-url.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    // 只有对照组（正常 https）成为视频
    expect(outcome.videos).toHaveLength(1);
    expect(outcome.videos[0]?.title).toBe('正常条目（对照组）');

    // 两个危险条目被拒绝
    expect(outcome.playlist.rejected).toHaveLength(2);
    const reasons = outcome.playlist.rejected.map((r) => r.reason).join('\n');
    expect(reasons).toContain('协议');

    // 没有任何视频 URL 落到危险协议上
    for (const video of outcome.videos) {
      expect(video.url.toLowerCase().startsWith('javascript:')).toBe(false);
      expect(video.url.toLowerCase().startsWith('data:')).toBe(false);
      expect(video.url.startsWith('https://')).toBe(true);
    }

    // 危险 URL 从未触发媒体请求
    expect(mediaRequests).toBe(0);
  });

  it('rejected.raw 保留原始危险 URL 供诊断（纯文本，不渲染）', async () => {
    const outcome = await loadSource(
      `https://github.com/${OWNER}/${REPO}/blob/${REF}/dangerous-url.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    const rawText = outcome.playlist.rejected
      .map((r) => JSON.stringify(r.raw))
      .join('\n');
    expect(rawText).toContain(FIXTURE_DANGEROUS_URL);
  });
});
