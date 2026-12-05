/**
 * MSW handlers（架构 §11.1 / T01 DoD ⑩）。
 *
 * 覆盖三类端点：raw / api.github.com / 视频直链 的成功与各类失败。
 */

import { http, HttpResponse, delay } from 'msw';
import type { DefaultBodyType } from 'msw';
import { setupServer } from 'msw/node';

export const RAW_BASE = 'https://raw.githubusercontent.com';
export const API_BASE = 'https://api.github.com';

/** 测试用仓库 */
export const TEST_OWNER = 'mediaelement';
export const TEST_REPO = 'mediaelement-files';
export const TEST_REF = 'master';

/** 合法 JSON 播放列表 */
export const FIXTURE_JSON = JSON.stringify({
  title: '测试播放列表',
  videos: [
    {
      title: 'Big Buck Bunny',
      url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.mp4`,
      thumbnail: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.jpg`,
      duration: 60,
      tags: ['动画', '示例'],
      size: 5_510_872,
    },
    {
      title: 'Echo',
      url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
      duration: '01:00',
      tags: ['音乐'],
      size: 5_360_323,
    },
  ],
});

/** 合法 M3U */
export const FIXTURE_M3U = [
  '#EXTM3U',
  '#EXTINF:60,Big Buck Bunny',
  `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.mp4`,
  '#EXTINF:60,Echo',
  `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
  '',
].join('\n');

/** 合法 Markdown */
export const FIXTURE_MARKDOWN = [
  '# 测试源',
  '',
  '## 动画短片',
  '',
  `[Big Buck Bunny](${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.mp4)`,
  '',
  '![封面](https://example.com/cover.jpg)',
  '',
  '```',
  `[代码块内不应提取](${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/ignored.mp4)`,
  '```',
  '',
  '[非视频链接](https://example.com/page.html)',
  '',
].join('\n');

/** LFS 指针内容 */
export const FIXTURE_LFS_POINTER = [
  'version https://git-lfs.github.com/spec/v1',
  'oid sha256:0123456789abcdef',
  'size 5510872',
  '',
].join('\n');

/** 目录条目 */
export const FIXTURE_DIRECTORY = [
  {
    name: 'big_buck_bunny.mp4',
    path: 'big_buck_bunny.mp4',
    size: 5_510_872,
    type: 'file',
    download_url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.mp4`,
  },
  {
    name: 'echo-hereweare.mp4',
    path: 'echo-hereweare.mp4',
    size: 5_360_323,
    type: 'file',
    download_url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
  },
  {
    name: 'small.mp4',
    path: 'small.mp4',
    size: 130,
    type: 'file',
    download_url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/small.mp4`,
  },
  {
    name: 'subdir',
    path: 'subdir',
    size: 0,
    type: 'dir',
    download_url: null,
  },
  {
    name: 'README.md',
    path: 'README.md',
    size: 1024,
    type: 'file',
    download_url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/README.md`,
  },
];

/** 请求计数器（供「仅 1 次请求」类断言） */
export const requestCounts = {
  raw: 0,
  api: 0,
  media: 0,
  head: 0,
  reset(): void {
    this.raw = 0;
    this.api = 0;
    this.media = 0;
    this.head = 0;
  },
};

/** 文本类扩展名（走文本响应） */
const TEXT_EXT = /\.(json|m3u8?|md|markdown|txt)$/i;

/**
 * 安全 fixture（AC-88 / AC-89）。
 *
 * - `xss.json` 的视频 title 含 `<img src=x onerror=alert(1)>` —— 断言以纯文本渲染、不执行
 * - `dangerous-url.json` 的视频 url 为 `javascript:alert(1)` —— 断言被 URL 校验链拦截
 *
 * 注：MSW 的 node server 只拦截 vitest（jsdom）内的请求，**不拦截 Playwright 浏览器流量**。
 * 因此这两条 fixture 服务于 `tests/unit` / `tests/integration` 的真实断言；
 * E2E 的 AC-88/89 依赖应用自身的安全实现（见 `src/domain/schema.ts` 的 URL 链）。
 */
export const FIXTURE_XSS_TITLE = '<img src=x onerror=alert(1)>';

export const FIXTURE_XSS_JSON = JSON.stringify({
  title: 'XSS 测试源',
  videos: [
    {
      title: FIXTURE_XSS_TITLE,
      url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.mp4`,
      duration: 60,
      tags: ['安全'],
    },
  ],
});

export const FIXTURE_DANGEROUS_URL = 'javascript:alert(1)';

export const FIXTURE_DANGEROUS_JSON = JSON.stringify({
  title: '危险 URL 测试源',
  videos: [
    {
      title: 'javascript 协议条目',
      url: FIXTURE_DANGEROUS_URL,
      duration: 60,
    },
    {
      title: 'data 协议条目',
      url: 'data:text/html,<script>alert(1)</script>',
      duration: 60,
    },
    {
      title: '正常条目（对照组）',
      url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
      duration: 60,
    },
  ],
});

export const handlers = [
  // ── raw：playlist.json ──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/playlist.json`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text(FIXTURE_JSON, {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  // ── raw：playlist.m3u ──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/playlist.m3u`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text(FIXTURE_M3U, {
      headers: { 'Content-Type': 'application/vnd.apple.mpegurl' },
    });
  }),

  // ── raw：README.md ──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/README.md`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text(FIXTURE_MARKDOWN, {
      headers: { 'Content-Type': 'text/markdown' },
    });
  }),

  // ── raw：LFS 指针文件 ──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/small.mp4`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text(FIXTURE_LFS_POINTER, {
      headers: { 'Content-Type': 'text/plain' },
    });
  }),

  // ── raw：404 ──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/missing.json`, () => {
    requestCounts.raw += 1;
    return new HttpResponse('Not Found', { status: 404 });
  }),

  // ── raw：非法 JSON ──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/broken.json`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text('{ "videos": [ ', {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  // ── raw：超大文件 ──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/huge.json`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text('x'.repeat(6 * 1024 * 1024), {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  // ── raw：二进制（非文本类）──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/blob.bin`, () => {
    requestCounts.raw += 1;
    return HttpResponse.arrayBuffer(new Uint8Array([1, 2, 3]).buffer, {
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  }),

  // ── raw：慢响应（超时测试）──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/slow.json`, async () => {
    requestCounts.raw += 1;
    await delay(30_000);
    return HttpResponse.text(FIXTURE_JSON, {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  // ── raw：安全 fixture（AC-88 XSS 标题）──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/xss.json`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text(FIXTURE_XSS_JSON, {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  // ── raw：安全 fixture（AC-89 javascript: / data: URL）──
  http.get(`${RAW_BASE}/:owner/:repo/:ref/dangerous-url.json`, () => {
    requestCounts.raw += 1;
    return HttpResponse.text(FIXTURE_DANGEROUS_JSON, {
      headers: { 'Content-Type': 'application/json' },
    });
  }),

  // ── raw：HEAD 探测（probeService 步骤 1）──
  http.head(`${RAW_BASE}/:owner/:repo/:ref/:file`, ({ params }) => {
    requestCounts.head += 1;
    const file = String(params['file'] ?? '');
    if (file === 'missing.mp4') {
      return new HttpResponse(null, { status: 404 });
    }
    return new HttpResponse(null, {
      status: 200,
      headers: { 'Content-Type': 'video/mp4' },
    });
  }),

  // ── raw：通用 GET（视频直链 / 未知文件）──
  // 返回 text / arrayBuffer 的联合，显式标注为 DefaultBodyType 以满足 MSW resolver 签名
  http.get(`${RAW_BASE}/:owner/:repo/:ref/:file`, ({ params }): HttpResponse<DefaultBodyType> => {
    const file = String(params['file'] ?? '');
    if (TEXT_EXT.test(file)) {
      requestCounts.raw += 1;
      return HttpResponse.text('{}', { headers: { 'Content-Type': 'application/json' } });
    }
    requestCounts.media += 1;
    return HttpResponse.arrayBuffer(new Uint8Array(200).buffer, {
      headers: { 'Content-Type': 'video/mp4' },
    });
  }),

  // ── contents API ──
  http.get(`${API_BASE}/repos/:owner/:repo/contents/:path*`, () => {
    requestCounts.api += 1;
    return HttpResponse.json(FIXTURE_DIRECTORY, {
      headers: {
        'X-RateLimit-Remaining': '59',
        'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + 3600),
      },
    });
  }),

  // ── 仓库信息 API ──
  http.get(`${API_BASE}/repos/:owner/:repo`, () => {
    requestCounts.api += 1;
    return HttpResponse.json({ default_branch: TEST_REF });
  }),
];

/** MSW server 实例 */
export const server = setupServer(...handlers);
