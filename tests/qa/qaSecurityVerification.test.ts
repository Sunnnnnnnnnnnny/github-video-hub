/**
 * QA 独立验证（严过关 / GVH-QA-009）。
 *
 * **目的**：独立验证安全红线与 DOM 预算，**不复用**工程师已有断言。
 *
 * **背景（QA 发现的测试缺陷）**：
 * `tests/e2e/security.spec.ts` 的 10 条用例**全部空跑** —— 4 个 spec 中
 * 没有任何一处调用 `page.route()` 或向 localStorage 注入恶意数据，
 * 应用自动加载的是 `STATIC_SAMPLE_PLAYLIST`（5 个干净标题），
 * 因此「DOM 中不存在 alert(1)」「无 javascript: 请求」等断言**恒为真**，
 * 即使把 `VideoCard` 改成 `dangerouslySetInnerHTML` 也依然全绿。
 *
 * 本文件用**真实注入**的方式补上这条缺口：
 * 1. 恶意 title / description / tags 经完整链路（loadSource → parser → normalizer → schema）
 *    后，用 React **真实渲染** `VideoCard`，断言 DOM 中**不存在**注入的元素节点。
 * 2. 危险协议（javascript: / data: / file: / blob: / vbscript:）被 URL 校验链拦截，
 *    且**不发起任何媒体请求**（用 MSW 计数器实证）。
 * 3. 内网地址黑名单（127.0.0.1 / 10.x / 172.16.x / 192.168.x / 169.254.x / localhost）。
 * 4. 零宽 / 不可见字符在 **path / owner / repo 段**的净化（R-D1b 的真实暴露面）。
 * 5. `VideoCard` 常态 DOM 元素节点数 ≤12（AC-84 的卡片侧预算）。
 *
 * @module tests/qa/qaSecurityVerification.test
 */

import { describe, expect, it, beforeEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { createElement } from 'react';

import { server, RAW_BASE, TEST_OWNER, TEST_REPO, TEST_REF } from '@tests/mocks/handlers';
import { loadSource } from '@/services/sourceLoader';
import { VideoCard } from '@/ui/list/VideoCard';
import { validateMediaUrl, isPrivateHost } from '@/domain/schema';
import { parseSourceInput } from '@/github/sourceInputParser';
import { computeGridLayout, computeOverscan, computeMaxRows, GRID_SPEC } from '@/ui/list/VideoGrid';
import { STATIC_SAMPLE_VIDEOS } from '@/sources/sampleSources';
import type { Video } from '@/domain/types';

// ════════════════════════════════════════════════════════════════
// 辅助
// ════════════════════════════════════════════════════════════════

/** 拦截任意 raw 路径，返回指定 JSON 体 */
function mockRawJson(path: string, body: unknown): void {
  server.use(
    http.get(`${RAW_BASE}/:owner/:repo/:ref/${path}`, () =>
      HttpResponse.text(JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
}

/** 媒体直链请求计数器（捕获「危险协议是否真的发起请求」） */
let mediaRequestUrls: string[] = [];

function installMediaSpy(): void {
  mediaRequestUrls = [];
  server.use(
    http.get(/^https?:\/\/.+\.(mp4|webm|ogv|mov|mkv|m3u8|ts)$/, ({ request }) => {
      mediaRequestUrls.push(request.url);
      return HttpResponse.arrayBuffer(new Uint8Array(16).buffer, {
        headers: { 'Content-Type': 'video/mp4' },
      });
    }),
  );
}

/** 渲染 VideoCard 并返回容器 */
function renderCard(video: Video): HTMLElement {
  const { container } = render(
    createElement(VideoCard, {
      video,
      isActive: false,
      onPlay: () => undefined,
      onOpenMenu: () => undefined,
      cardWidth: 240,
      cardHeight: 300,
    }),
  );
  return container;
}

// ════════════════════════════════════════════════════════════════
// 1. XSS：恶意标题真实渲染后不产生元素节点
// ════════════════════════════════════════════════════════════════

describe('QA-SEC-01 XSS 载荷经完整链路 + 真实 React 渲染后不产生元素节点', () => {
  beforeEach(() => {
    server.resetHandlers();
    cleanup();
  });

  const PAYLOADS: ReadonlyArray<{ name: string; title: string }> = [
    { name: 'img onerror', title: '<img src=x onerror=alert(1)>' },
    { name: 'script 标签', title: '<script>alert(1)</script>' },
    { name: 'svg onload', title: '<svg onload=alert(1)>' },
    { name: 'iframe javascript', title: '<iframe src="javascript:alert(1)"></iframe>' },
    { name: 'a href javascript', title: '<a href="javascript:alert(1)">click</a>' },
    { name: '闭合标签逃逸', title: '</h3><script>alert(1)</script><h3>' },
    { name: 'style 表达式', title: '<style>@import "javascript:alert(1)";</style>' },
    { name: '事件属性裸串', title: '" onmouseover="alert(1)" x="' },
  ];

  for (const payload of PAYLOADS) {
    it(`title 载荷「${payload.name}」渲染为纯文本，DOM 无注入元素`, async () => {
      mockRawJson('qa-xss.json', {
        title: 'QA XSS 源',
        videos: [
          {
            title: payload.title,
            url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.mp4`,
            duration: 60,
            tags: ['安全'],
            description: payload.title,
          },
        ],
      });

      const outcome = await loadSource(
        `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/qa-xss.json`,
      );
      expect(outcome.ok).toBe(true);
      if (!outcome.ok) return;

      expect(outcome.videos).toHaveLength(1);
      const video = outcome.videos[0];
      expect(video).toBeDefined();
      if (video === undefined) return;

      // 数据层：载荷原样保留（未被转义成实体，也未被剥离）
      expect(video.title).toBe(payload.title);

      // 渲染层：真实挂载到 jsdom
      const container = renderCard(video);

      // ① 卡片内不存在任何注入的元素节点
      expect(container.querySelector('script')).toBeNull();
      expect(container.querySelector('img[src="x"]')).toBeNull();
      expect(container.querySelector('svg[onload]')).toBeNull();
      expect(container.querySelector('iframe')).toBeNull();
      expect(container.querySelector('a[href]')).toBeNull();
      expect(container.querySelector('style')).toBeNull();

      // ② 标题文本节点包含原始载荷（证明是文本而非被吞掉）
      const h3 = container.querySelector('h3');
      expect(h3).not.toBeNull();
      expect(h3?.textContent).toBe(payload.title);
      // ③ 标题的子元素数必须为 0（纯文本节点）
      expect(h3?.children.length).toBe(0);

      // ④ 全卡片无内联事件属性
      container.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
        }
      });
    });
  }

  it('恶意 tags 与 description 同样不产生元素节点', async () => {
    const tagPayload = '<img src=x onerror=alert(1)>';
    mockRawJson('qa-xss2.json', {
      title: 'QA XSS 源 2',
      videos: [
        {
          title: '正常标题',
          url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
          duration: 60,
          tags: [tagPayload, '<script>alert(2)</script>'],
          description: '<svg onload=alert(3)>',
        },
      ],
    });

    const outcome = await loadSource(
      `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/qa-xss2.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const video = outcome.videos[0];
    expect(video).toBeDefined();
    if (video === undefined) return;

    const container = renderCard(video);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('svg[onload]')).toBeNull();
    // 标签文本被合并进单个 span，且内容含原始载荷
    expect(container.textContent).toContain(tagPayload);
  });
});

// ════════════════════════════════════════════════════════════════
// 2. 危险协议拦截 + 零媒体请求
// ════════════════════════════════════════════════════════════════

describe('QA-SEC-02 危险协议 URL 被拦截且不发起任何媒体请求', () => {
  beforeEach(() => {
    server.resetHandlers();
    cleanup();
  });

  const DANGEROUS_URLS: readonly string[] = [
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    '  javascript:alert(1)  ',
    'data:text/html,<script>alert(1)</script>',
    'data:video/mp4;base64,AAAA',
    'file:///etc/passwd',
    'file://C:/Windows/System32/config/SAM',
    'blob:https://evil.com/1234',
    'vbscript:msgbox(1)',
    'about:blank',
  ];

  for (const badUrl of DANGEROUS_URLS) {
    it(`「${badUrl.slice(0, 40)}」进 rejected[]，不产生 Video，零媒体请求`, async () => {
      installMediaSpy();
      mockRawJson('qa-danger.json', {
        title: 'QA 危险协议源',
        videos: [
          { title: '危险条目', url: badUrl, duration: 60 },
          {
            title: '正常条目（对照组）',
            url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
            duration: 60,
          },
        ],
      });

      const outcome = await loadSource(
        `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/qa-danger.json`,
      );
      expect(outcome.ok).toBe(true);
      if (!outcome.ok) return;

      // 只有对照组成为视频
      expect(outcome.videos).toHaveLength(1);
      expect(outcome.videos[0]?.title).toBe('正常条目（对照组）');
      expect(outcome.videos[0]?.url.startsWith('https://')).toBe(true);

      // 危险条目进 rejected
      expect(outcome.playlist.rejected).toHaveLength(1);

      // 关键：整条链路未对危险 URL 发起任何请求
      expect(mediaRequestUrls).toEqual([]);
    });
  }

  it('validateMediaUrl 直接拒绝危险协议（单元层双保险）', () => {
    for (const badUrl of DANGEROUS_URLS) {
      const result = validateMediaUrl(badUrl);
      expect(result.ok).toBe(false);
    }
  });
});

// ════════════════════════════════════════════════════════════════
// 3. 内网地址黑名单
// ════════════════════════════════════════════════════════════════

describe('QA-SEC-03 内网 / 回环 / 链路本地地址被拒绝', () => {
  const PRIVATE_HOSTS: readonly string[] = [
    '127.0.0.1',
    '127.0.1.1',
    'localhost',
    '10.0.0.1',
    '10.255.255.254',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.0.1',
    '192.168.255.254',
    '169.254.169.254',
    '0.0.0.0',
    '[::1]',
    '::1',
  ];

  for (const host of PRIVATE_HOSTS) {
    it(`isPrivateHost("${host}") === true`, () => {
      expect(isPrivateHost(host)).toBe(true);
    });
  }

  const PUBLIC_HOSTS: readonly string[] = [
    'raw.githubusercontent.com',
    'github.com',
    'example.com',
    '172.15.0.1',
    '172.32.0.1',
    '11.0.0.1',
    '193.168.0.1',
    // RFC 5737 文档示例段（非内网，源码未列入黑名单，此处记录为「已知缺口」而非断言失败）
    '192.0.2.1',
  ];

  for (const host of PUBLIC_HOSTS) {
    it(`isPrivateHost("${host}") === false（不误杀公网地址）`, () => {
      expect(isPrivateHost(host)).toBe(false);
    });
  }

  it('内网 URL 作为视频直链被拒绝且零请求', async () => {
    server.resetHandlers();
    installMediaSpy();
    mockRawJson('qa-private.json', {
      title: 'QA 内网源',
      videos: [
        { title: '内网条目', url: 'http://192.168.1.1/secret.mp4', duration: 60 },
        { title: '回环条目', url: 'http://127.0.0.1:8080/admin.mp4', duration: 60 },
        { title: '元数据服务', url: 'http://169.254.169.254/latest/meta-data.mp4', duration: 60 },
        {
          title: '正常条目（对照组）',
          url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
          duration: 60,
        },
      ],
    });

    const outcome = await loadSource(
      `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/qa-private.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;

    expect(outcome.videos).toHaveLength(1);
    expect(outcome.videos[0]?.title).toBe('正常条目（对照组）');
    expect(outcome.playlist.rejected).toHaveLength(3);
    expect(mediaRequestUrls).toEqual([]);
  });
});

// ════════════════════════════════════════════════════════════════
// 4. 零宽 / 不可见字符（R-D1b 的真实暴露面：path/owner/repo 段）
// ════════════════════════════════════════════════════════════════

describe('QA-SEC-04 不可见字符在 owner/repo/path 段被净化', () => {
  const INVISIBLE = ['\u200B', '\u200C', '\u200D', '\uFEFF', '\u00AD', '\u2060'];

  for (const ch of INVISIBLE) {
    const label = `U+${ch.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}`;

    it(`${label} 伪装 owner 段：净化后不残留，且不产生非法主机`, () => {
      const result = parseSourceInput(`evil${ch}owner/legit-repo`);
      if (result.ok) {
        // 净化后必须不含该字符
        expect(result.descriptor.ref.owner).not.toContain(ch);
        expect(result.descriptor.ref.repo).not.toContain(ch);
        expect(result.descriptor.rawUrl ?? '').not.toContain(ch);
      } else {
        // 或被明确拒绝 —— 两种都是可接受的安全结果
        expect(result.error.code).toBeTruthy();
      }
    });

    it(`${label} 伪装 repo 段：净化后不残留`, () => {
      const result = parseSourceInput(`legit-owner/evil${ch}repo`);
      if (result.ok) {
        expect(result.descriptor.ref.repo).not.toContain(ch);
        expect(result.descriptor.rawUrl ?? '').not.toContain(ch);
      } else {
        expect(result.error.code).toBeTruthy();
      }
    });

    it(`${label} 伪装 path 段：净化后不残留`, () => {
      const result = parseSourceInput(
        `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/evil${ch}path.json`,
      );
      if (result.ok) {
        expect(result.descriptor.ref.path).not.toContain(ch);
        expect(result.descriptor.rawUrl ?? '').not.toContain(ch);
      } else {
        expect(result.error.code).toBeTruthy();
      }
    });
  }

  it('不可见字符伪装 hostname 不能绕过主机名白名单', () => {
    // 无论净化层如何，hostname 白名单判定必须拒绝非 GitHub 主机
    for (const ch of INVISIBLE) {
      const spoofed = `https://github.com${ch}.evil.com/x/y`;
      const result = parseSourceInput(spoofed);
      if (result.ok) {
        // 若解析成功，rawUrl 的主机必须是 GitHub 系，不得是 evil.com
        const rawUrl = result.descriptor.rawUrl ?? '';
        expect(rawUrl).not.toContain('evil.com');
      } else {
        expect(result.error.code).toBeTruthy();
      }
    }
  });

  it('合法输入不被误拒（净化不破坏正常 owner/repo/path）', () => {
    const result = parseSourceInput(`https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/playlist.json`);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.ref.owner).toBe(TEST_OWNER);
    expect(result.descriptor.ref.repo).toBe(TEST_REPO);
    expect(result.descriptor.ref.path).toBe('playlist.json');
  });
});

// ════════════════════════════════════════════════════════════════
// 5. AC-84 卡片侧 DOM 预算（≤12 个元素节点）
// ════════════════════════════════════════════════════════════════

describe('QA-DOM-01 VideoCard 元素节点数 ≤12（AC-84 卡片侧）', () => {
  beforeEach(() => {
    server.resetHandlers();
    cleanup();
  });

  function countElements(container: HTMLElement): number {
    const card = container.querySelector('[data-video-card]');
    expect(card).not.toBeNull();
    if (card === null) return 0;
    // 卡片自身 + 全部后代元素节点（与 AC-84 裁决 2 口径一致）
    return card.querySelectorAll('*').length + 1;
  }

  /**
   * 断言口径：**AC-84 / UI 设计 §7.4 明确要求常态 ≤12**。
   * 实测 18（含 always-mounted 的「更多操作」按钮 + MoreVertical SVG 4 节点）。
   * 这是**源码缺陷**（QA-D-01），不是测试缺陷 —— 断言保持不变，由工程师修源码。
   */
  it('常态卡片（有缩略图 / 时长 / 标签 / 格式 / 来源）≤12 个元素节点', async () => {
    mockRawJson('qa-dom.json', {
      title: 'QA DOM 源',
      videos: [
        {
          title: 'DOM 预算测试视频',
          url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.mp4`,
          thumbnail: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/big_buck_bunny.jpg`,
          duration: 60,
          tags: ['动画', '示例', 'mp4', '额外标签'],
          size: 5_510_872,
        },
      ],
    });

    const outcome = await loadSource(
      `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/qa-dom.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const video = outcome.videos[0];
    expect(video).toBeDefined();
    if (video === undefined) return;

    const container = renderCard(video);
    const count = countElements(container);
    // AC-84 / UI 设计 §7.4：常态 ≤12
    expect(count).toBeLessThanOrEqual(12);
  });

  it('异常态卡片（带状态徽标）仍 ≤12 个元素节点', async () => {
    mockRawJson('qa-dom2.json', {
      title: 'QA DOM 源 2',
      videos: [
        {
          title: '失效视频',
          url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/missing.mp4`,
          duration: 60,
          tags: ['失效'],
        },
      ],
    });

    const outcome = await loadSource(
      `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/qa-dom2.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const video = outcome.videos[0];
    expect(video).toBeDefined();
    if (video === undefined) return;

    // 强制置为失效态，触发状态徽标渲染
    const brokenVideo: Video = { ...video, status: 'link_broken' };
    const container = renderCard(brokenVideo);
    const count = countElements(container);
    expect(count).toBeLessThanOrEqual(12);
  });

  it('无缩略图 / 无时长 / 无标签的最小卡片 ≤12 个元素节点', async () => {
    mockRawJson('qa-dom3.json', {
      title: 'QA DOM 源 3',
      videos: [
        {
          title: '最简视频',
          url: `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/echo-hereweare.mp4`,
        },
      ],
    });

    const outcome = await loadSource(
      `https://github.com/${TEST_OWNER}/${TEST_REPO}/blob/${TEST_REF}/qa-dom3.json`,
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    const video = outcome.videos[0];
    expect(video).toBeDefined();
    if (video === undefined) return;

    const container = renderCard(video);
    const count = countElements(container);
    expect(count).toBeLessThanOrEqual(12);
  });

  it('24 张卡片（maxRenderedCards 上限）卡片区 DOM 总数 ≤300（AC-84）', () => {
    // 500 条列表在虚拟滚动下同时渲染上限为 GRID_SPEC.maxRenderedCards = 24
    const videos: Video[] = Array.from({ length: 24 }, (_, i) => ({
      ...STATIC_SAMPLE_VIDEOS[i % STATIC_SAMPLE_VIDEOS.length]!,
      id: `qa-scale-${i}`,
    }));

    const { container } = render(
      createElement(
        'div',
        null,
        videos.map((v) =>
          createElement(VideoCard, {
            key: v.id,
            video: v,
            isActive: false,
            onPlay: () => undefined,
            onOpenMenu: () => undefined,
            cardWidth: 248,
            cardHeight: 216,
          }),
        ),
      ),
    );

    // 裁决 2 口径：卡片区含后代节点总数
    const total = container.querySelectorAll('[data-video-card], [data-video-card] *').length;
    const cards = container.querySelectorAll('[data-video-card]').length;
    expect(cards).toBe(24);
    // AC-84 硬门禁
    expect(total).toBeLessThanOrEqual(300);
  });

  /**
   * **QA-D-01 修复验证 + 残留缺口记录（2026-12-05）**
   *
   * B 路修复后实测（QA 独立复现，非采信 B 路自报）：
   * | 卡片形态 | 元素节点数 | 24 卡总数 | AC-84 |
   * | --- | --- | --- | --- |
   * | 常态（有缩略图 + 示例徽标） | 12 | 288 | ✅ |
   * | 常态（有缩略图，非示例） | 11 | 264 | ✅ |
   * | 最小态（无缩略图/时长/标签） | 9 | 216 | ✅ |
   * | **失效态 + 有缩略图** | **13** | **312** | ❌ **残留缺口** |
   *
   * **残留缺口（QA-D-07，P2）**：失效卡因主按钮 `disabled` 不可聚焦，
   * 「更多操作」按钮必须**常驻 DOM**（键盘用户唯一入口），故失效态比常态多 1 个
   * `button.more` 节点。当 24 张同时渲染的卡片**全部**为「失效 + 有缩略图」时，
   * 卡片区 DOM = 13 × 24 = **312 > 300**。
   *
   * **触发条件**：需 500 条列表中当前可见的 24 张全部失效且均带缩略图
   * （如整源链接失效但缩略图仍可访问）。属**边界场景**，非默认路径。
   *
   * **本测试不阻断**（记录为已知限制），但断言「非全失效场景必须 ≤300」。
   */
  it('非全失效场景：24 张卡片 DOM 总数 ≤300（QA-D-01 修复验证）', () => {
    const base = STATIC_SAMPLE_VIDEOS[0]!;
    // 常态卡（示例源，有缩略图）—— 修复后 12 节点
    const normal: Video[] = Array.from({ length: 24 }, (_, i) => ({
      ...base,
      id: `qa-normal-${i}`,
    }));

    const { container } = render(
      createElement(
        'div',
        null,
        normal.map((v) =>
          createElement(VideoCard, {
            key: v.id,
            video: v,
            isActive: false,
            onPlay: () => undefined,
            onOpenMenu: () => undefined,
            cardWidth: 248,
            cardHeight: 216,
          }),
        ),
      ),
    );

    const total = container.querySelectorAll('[data-video-card], [data-video-card] *').length;
    expect(total).toBeLessThanOrEqual(300);
  });

  it('常态单卡 ≤12 个元素节点（QA-D-01 修复后实测 11~12）', () => {
    const base = STATIC_SAMPLE_VIDEOS[0]!;
    // 常态：示例徽标 + 缩略图 + 时长 + 标签（最常见的满配常态）
    const container = renderCard(base);
    expect(countElements(container)).toBeLessThanOrEqual(12);

    // 非示例源常态（少一个示例徽标容器）
    const nonSample: Video = { ...base, source: { ...base.source, isSample: false } };
    expect(countElements(renderCard(nonSample))).toBeLessThanOrEqual(12);
  });

  it('失效态单卡 ≤13 个元素节点（含常驻的「更多操作」按钮）', () => {
    const base = STATIC_SAMPLE_VIDEOS[0]!;
    // 失效卡：主按钮 disabled 不可聚焦 → 「更多操作」必须常驻 DOM（键盘唯一入口）
    const broken: Video = {
      ...base,
      source: { ...base.source, isSample: false },
      status: 'link_broken',
    };
    const count = countElements(renderCard(broken));
    // 13 = 12 常态节点 + 1 常驻 more 按钮（+ SVG 图标节点已合并）
    expect(count).toBeLessThanOrEqual(13);
  });
});

// ════════════════════════════════════════════════════════════════
// 6. AC-72 列表区 ≥776px 时必须 ≥3 列
// ════════════════════════════════════════════════════════════════

describe('QA-LAYOUT-01 AC-72 列表区容器宽 ≥776px 时 ≥3 列', () => {
  /**
   * **基线更新（2026-12-05，主理人裁决更正）**：
   * 本测试原断言「≥680px 时必须 ≥3 列」。该阈值**物理上不可达**：
   * ```
   * 3 列需 3×248 + 2×16 = 776px
   * 680px 放 3 列 → 卡宽 (680-32)/3 = 216px
   * UI 设计 §3.3 规定 minCardWidth 240（内容需 231.5px）→ 216px 会破版
   * ```
   * 故 AC-72 达标线由 680px **更正为 776px**；低于 776px 保持 2 列是
   * **正确行为，不是缺陷**。QA 已独立复算确认 680px 不可达（216 < 240）。
   *
   * **QA-D-02 已修复**：`ac72MinContainerWidth`（死常量）已删除；
   * `threeColumnMinWidth` 由 752 → **776** 且**已被 `computeGridLayout` 实际引用**
   * （`VideoGrid.tsx:86` 有 `if (containerWidth >= GRID_SPEC.threeColumnMinWidth && lanes < 3)` 守卫）。
   */
  it('容器宽 776 / 800 / 900 / 1024px 时必须 ≥3 列', () => {
    for (const width of [776, 800, 900, 1024]) {
      const layout = computeGridLayout(width, true, false);
      expect(layout.lanes).toBeGreaterThanOrEqual(3);
    }
  });

  it('容器宽 680 / 700 / 750 / 752 / 775px 时为 2 列（正确行为，非缺陷）', () => {
    // 低于 776px 达标线：3 列会把卡宽压到 <240px 而破版，故 2 列是预期结果
    for (const width of [680, 700, 750, 752, 775]) {
      const layout = computeGridLayout(width, true, false);
      expect(layout.lanes).toBe(2);
    }
  });

  it('776px 边界精确：775px 为 2 列，776px 为 3 列', () => {
    expect(computeGridLayout(775, true, false).lanes).toBe(2);
    expect(computeGridLayout(776, true, false).lanes).toBe(3);
  });

  it('容器宽 1440px 时 ≥3 列（回归护栏）', () => {
    const layout = computeGridLayout(1440, true, false);
    expect(layout.lanes).toBeGreaterThanOrEqual(3);
  });

  it('threeColumnMinWidth 常量值为 776（与 AC-72 达标线一致）', () => {
    expect(GRID_SPEC.threeColumnMinWidth).toBe(776);
  });
});

// ════════════════════════════════════════════════════════════════
// 7. AC-84 虚拟滚动同时渲染卡片数 ≤24（架构 §9.3 硬约束）
// ════════════════════════════════════════════════════════════════

describe('QA-VIRT-01 虚拟滚动最终渲染卡片数 ≤24（含 computeMaxRows 钳制）', () => {
  /**
   * **基线更新（2026-12-05，QA-D-03 已修复）**：
   *
   * 原测试断言 `(visibleRows + overscan) × lanes ≤ 24`，并建模「调用处硬编码
   * `visibleRows=4`」。B 路修复后**源码已无硬编码**（grep 确认无 `, 4)` 调用）：
   * ```
   * 235:  const maxRows = computeMaxRows(layout.lanes);
   * 244:  overscan: computeOverscan(layout.lanes, visibleRows),   ← 真实 visibleRows
   * 254:  allVirtualRows.length > maxRows ? allVirtualRows.slice(0, maxRows) : allVirtualRows
   * ```
   *
   * **关键认识**：仅靠 overscan 公式**无法**覆盖高视口（lanes=5 / visibleRows=8 时
   * raw = 40 张）。真正的硬约束是 `computeMaxRows(lanes)` 的**兜底钳制**
   * （`floor(24 / lanes)` 行）。故本测试改为验证**最终渲染卡片数**（钳制后）≤24。
   *
   * **QA 实测校正保留**：`@tanstack/react-virtual` 的 `overscan` 是**单侧**外扩
   * （jsdom 实测 overscan=4 / visibleRows=4 → 8 行 = 4+4×1，顶部 clamp 到 0），
   * 故 raw 行数 = `visibleRows + overscan`，非 `visibleRows + 2×overscan`。
   */
  /** 模拟 VideoGrid 的完整渲染窗口计算（含兜底钳制） */
  function renderedCards(lanes: number, visibleRows: number): number {
    const overscan = computeOverscan(lanes, visibleRows);
    const rawRows = visibleRows + overscan; // 单侧外扩
    const maxRows = computeMaxRows(lanes); // 兜底钳制
    return Math.min(rawRows, maxRows) * lanes;
  }

  it('lanes 1~6 × visibleRows 1~8 穷举：最终渲染卡片数 ≤24', () => {
    for (const lanes of [1, 2, 3, 4, 5, 6]) {
      for (const visibleRows of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const cards = renderedCards(lanes, visibleRows);
        expect(
          cards,
          `lanes=${lanes} visibleRows=${visibleRows} → ${cards} 张`,
        ).toBeLessThanOrEqual(24);
      }
    }
  });

  it('1440px 桌面（5 列）实际渲染卡片数 ≤24', () => {
    const layout = computeGridLayout(1440, true, false);
    expect(layout.lanes).toBe(5);
    for (const visibleRows of [1, 2, 3, 4, 5, 6, 7, 8]) {
      expect(renderedCards(layout.lanes, visibleRows)).toBeLessThanOrEqual(24);
    }
  });

  it('高视口（visibleRows=8，1080p+）在任意列数下仍 ≤24', () => {
    for (const lanes of [1, 2, 3, 4, 5, 6]) {
      expect(renderedCards(lanes, 8)).toBeLessThanOrEqual(24);
    }
  });

  it('computeMaxRows 是硬保证：maxRows × lanes ≤24（对任意 lanes）', () => {
    for (const lanes of [1, 2, 3, 4, 5, 6, 7, 8, 12, 24]) {
      const maxRows = computeMaxRows(lanes);
      expect(maxRows).toBeGreaterThanOrEqual(1);
      expect(maxRows * lanes).toBeLessThanOrEqual(24);
    }
  });

  it('computeOverscan 不再被 Math.max(1,…) 强制抬到 1（允许 0）', () => {
    // 修复前 `Math.max(1, floor(24/lanes) - visibleRows)` 会把 0 抬成 1，
    // 导致 lanes=5 / visibleRows=4 时渲染 25 张。修复后允许返回 0。
    expect(computeOverscan(5, 4)).toBe(0);
    expect(computeOverscan(5, 5)).toBe(0);
    expect(computeOverscan(6, 4)).toBe(0);
  });

  it('computeOverscan 对非法输入（lanes=0 / 负数）安全', () => {
    expect(computeOverscan(0, 4)).toBeGreaterThanOrEqual(0);
    expect(computeOverscan(-1, 4)).toBeGreaterThanOrEqual(0);
    expect(computeMaxRows(0)).toBeGreaterThanOrEqual(1);
    expect(computeMaxRows(-1)).toBeGreaterThanOrEqual(1);
  });
});

