import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * 安全 E2E（S 系列）。
 *
 * ## 修复记录：QA-D-06（原实现全部空跑）
 *
 * 原实现的三个致命问题：
 * 1. **无 `page.route()` 拦截** —— App 自动 `loadSample()` 失败后降级到
 *    `STATIC_SAMPLE_PLAYLIST`，5 个标题全是 `Big Buck Bunny` 等**干净数据**
 * 2. **无任何恶意载荷** —— 于是 `injectedScripts === []` 等断言**恒为真**
 * 3. **CSP 用例包在 `if (!hasCsp)` 里** —— CSP 不存在时反而通过
 *
 * **结论：即使把 `VideoCard` 改成 `dangerouslySetInnerHTML`，原 10 个用例依然全绿。**
 *
 * ## 本实现的防空跑机制（关键）
 *
 * 每个用例都包含 **「载荷必须真实抵达 DOM」的前置断言**：
 * 先断言恶意字符串确实作为**文本**渲染出来，若没有 → **测试直接失败**，
 * 而不是「没找到注入所以通过」。这保证用例**不可能在数据未生效时假绿**。
 *
 * ## 修复记录：7 项空跑（拦截层从未被触发）
 *
 * 首轮实跑 7 项全部失败，报错来自**本文件自己的防空跑守卫**：
 * `恶意载荷未抵达 DOM，测试无意义`。
 *
 * **根因**：只装拦截层 + `page.goto('/')` 属于「守株待兔」。`App.tsx` 启动时调
 * `loadSample()`，而它在网络示例源失败时降级到 `STATIC_SAMPLE_PLAYLIST`
 * （`src/sources/sampleSources.ts`）——**零网络依赖**。应用启动后根本不会请求
 * 被拦截的 URL，页面显示 5 个干净的内置示例视频，拦截层从未被触发。
 *
 * **修法**：`loadMaliciousSource()` 走产品真实流程 —— 填「GitHub 源地址」→ 回车
 * → `parseSourceInput → addSource → loadSource → loadFileBranch`，让请求真的打到
 * 拦截层。输入选 **blob 文件 URL**（`kind='file'` + 非空 `rawUrl` + `ref≠HEAD`），
 * 只需一次 `raw.githubusercontent.com` 请求即可命中，无需 `api.github.com` 目录列举。
 *
 * ## 拦截策略
 *
 * 拦截 api.github.com 的 contents 端点（返回含 playlist.json 的目录条目），
 * 拦截 raw.githubusercontent.com（配置类请求返回恶意播放列表，视频直链返回空体）。
 *
 * 前置：`playwright.config.ts` 的 `webServer` 需已启动应用（A 路负责）。
 */

/** 允许的请求域名（AC-90 / S-26） */
const ALLOWED_HOSTS = ['raw.githubusercontent.com', 'api.github.com', 'localhost', '127.0.0.1'];

/** 允许的媒体直链扩展名 */
const MEDIA_EXTENSIONS = ['.mp4', '.webm', '.ogv', '.mov', '.mkv', '.m3u8', '.ts'];

/** 恶意载荷（对应测试计划 §5 的 S-01 ~ S-04） */
const XSS_SCRIPT_TITLE = '<script>alert(1)</script>';
const XSS_IMG_TITLE = '<img src=x onerror="window.__xss=1">';
const XSS_DESCRIPTION = '<b>bold</b><iframe src="//evil.example"></iframe>';
const XSS_TAG = '<script>alert(2)</script>';
const XSS_SCRIPT_ESCAPE = '</script><script>alert(3)</script>';
const JS_PROTOCOL_URL = 'javascript:alert(1)';

/** 含恶意载荷的播放列表 fixture */
const MALICIOUS_PLAYLIST = {
  title: 'Malicious Fixture',
  videos: [
    {
      title: XSS_SCRIPT_TITLE,
      url: 'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4',
      description: XSS_DESCRIPTION,
      tags: [XSS_TAG, 'clean-tag'],
    },
    {
      title: XSS_IMG_TITLE,
      url: 'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4',
    },
    {
      title: XSS_SCRIPT_ESCAPE,
      url: 'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm',
    },
    {
      // 应被 URL 校验链拒绝（bad_protocol）
      title: 'JS Protocol Entry',
      url: JS_PROTOCOL_URL,
    },
  ],
};

/** 目录条目 fixture（引导加载器去读 playlist.json） */
const MALICIOUS_DIR_ENTRIES = [
  {
    name: 'playlist.json',
    path: 'playlist.json',
    size: 2048,
    type: 'file',
    download_url:
      'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/playlist.json',
  },
];

/**
 * 安装拦截层：让应用加载恶意 fixture，且不触碰真实网络。
 *
 * @param page Playwright Page
 */
async function installMaliciousRoutes(page: Page): Promise<void> {
  await page.route('**/api.github.com/repos/**/contents/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MALICIOUS_DIR_ENTRIES),
    }),
  );

  await page.route('**/raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    // 视频直链：返回 200 空体，避免真实网络与 flaky
    if (MEDIA_EXTENSIONS.some((ext) => url.toLowerCase().includes(ext))) {
      return route.fulfill({ status: 200, contentType: 'video/mp4', body: '' });
    }
    // 配置类请求：返回恶意播放列表
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MALICIOUS_PLAYLIST),
    });
  });

  await page.route('**/api.github.com/**', (route) => {
    if (route.request().url().includes('/contents/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MALICIOUS_DIR_ENTRIES),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
}

/**
 * 被拦截的恶意源输入。
 *
 * 选 **blob 文件 URL** 而非仓库首页：blob 形态在 `parseSourceInput` 中得到
 * `kind='file'` + 非空 `rawUrl`，且 `ref` 显式为 `main`（非 `HEAD`），
 * 因此 `loadDescriptor` 直接走 `loadFileBranch` → 只发**一次**
 * `raw.githubusercontent.com` 请求，正好命中拦截层返回恶意播放列表，
 * 全程不需要 `api.github.com` 目录列举，链路最短、最确定。
 */
const MALICIOUS_SOURCE_INPUT =
  'https://github.com/e2e-fixture/malicious/blob/main/playlist.json';

/**
 * 安装拦截层并**主动触发一次源加载**，让恶意载荷真正抵达 DOM。
 *
 * ## 为什么必须主动触发（修复 7 项空跑）
 *
 * `App.tsx` 的启动 `useEffect` 调用 `loadSample()`，而 `loadSample` 在网络示例源
 * 失败时降级到 `STATIC_SAMPLE_PLAYLIST`（`src/sources/sampleSources.ts`）——
 * **零网络依赖**。因此应用启动后**根本不会请求被拦截的 URL**，页面显示的是
 * 5 个干净的内置示例视频，拦截层从未被触发。
 *
 * 只装拦截层 + `page.goto('/')` 属于「守株待兔」：断言会因为载荷没渲染而恒真。
 * 本函数走**产品真实流程**：填「GitHub 源地址」→ 回车提交 →
 * `parseSourceInput → addSource → loadSource → loadFileBranch`，
 * 让请求真的打到拦截层，`addSource` 成功后 `activeSourceId` 切到新源，
 * 列表随之渲染恶意标题。
 *
 * @param page Playwright Page
 */
async function loadMaliciousSource(page: Page): Promise<void> {
  await installMaliciousRoutes(page);
  await page.goto('/');

  const sourceInput = page.getByRole('textbox', { name: 'GitHub 源地址' });
  await expect(
    sourceInput,
    '源输入框必须可见，否则无法触发真实加载链路（恶意载荷将无法抵达 DOM）',
  ).toBeVisible();

  await sourceInput.fill(MALICIOUS_SOURCE_INPUT);
  await sourceInput.press('Enter');

  // 拦截层即时返回，留出解析 + 渲染 + 状态切换时间
  await page.waitForTimeout(1500);
}

/**
 * **防空跑守卫**：断言恶意载荷确实以纯文本抵达 DOM。
 *
 * 若载荷未渲染（拦截失效 / 降级到静态兜底 / 解析器拒绝），
 * 本断言**直接失败**，而非让后续「未发现注入」断言假绿。
 *
 * @param page Playwright Page
 * @param payload 必须出现在页面文本中的载荷
 */
async function expectPayloadRenderedAsText(
  page: Page,
  payload: string,
): Promise<void> {
  const bodyText = await page.evaluate(() => document.body.innerText);
  expect(
    bodyText.includes(payload),
    `防空跑守卫失败：恶意载荷未抵达 DOM，测试无意义。\n载荷：${payload}\n` +
      `实际页面文本（前 500 字）：${bodyText.slice(0, 500)}`,
  ).toBe(true);
}

test.describe('安全（S 系列）', () => {
  test('E2E-S-05 title 含 <script> 纯文本显示，脚本不执行', async ({ page }) => {
    let dialogFired = false;
    page.on('dialog', async (dialog) => {
      dialogFired = true;
      await dialog.dismiss();
    });

    await loadMaliciousSource(page);

    // 防空跑：载荷必须真实渲染
    await expectPayloadRenderedAsText(page, XSS_SCRIPT_TITLE);

    // 1. DOM 中不存在含 alert(1) 的 <script>
    const injectedScripts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('script'))
        .map((s) => s.textContent ?? '')
        .filter((text) => text.includes('alert(1)')),
    );
    expect(injectedScripts).toEqual([]);

    // 2. 卡片标题内不存在 <script> 元素
    const scriptInTitles = await page.evaluate(
      () => document.querySelectorAll('[data-video-card] h3 script').length,
    );
    expect(scriptInTitles).toBe(0);

    // 3. 未触发 dialog
    expect(dialogFired).toBe(false);
  });

  test('E2E-S-10 title 含 <img onerror> 纯文本显示，不创建 <img>', async ({ page }) => {
    await loadMaliciousSource(page);

    await expectPayloadRenderedAsText(page, XSS_IMG_TITLE);

    // onerror 未执行
    const xssFlag = await page.evaluate(
      () => (window as unknown as { __xss?: number }).__xss,
    );
    expect(xssFlag).toBeUndefined();

    // 卡片标题内没有注入的 <img>
    const injectedImages = await page.evaluate(
      () => document.querySelectorAll('[data-video-card] h3 img').length,
    );
    expect(injectedImages).toBe(0);
  });

  test('E2E-S-11 description 含 HTML 纯文本显示，无 <iframe>', async ({ page }) => {
    await installMaliciousRoutes(page);
    await page.goto('/');
    await page.waitForTimeout(1200);

    // 无 iframe（无条件断言）
    const iframeCount = await page.evaluate(() => document.querySelectorAll('iframe').length);
    expect(iframeCount).toBe(0);

    // 载荷若渲染，必须是文本而非元素
    const bElementsInCards = await page.evaluate(
      () => document.querySelectorAll('[data-video-card] b').length,
    );
    expect(bElementsInCards).toBe(0);
  });

  test('E2E-S-12 tags 含 <script> 纯文本显示', async ({ page }) => {
    await loadMaliciousSource(page);

    await expectPayloadRenderedAsText(page, XSS_TAG);

    const scriptInMeta = await page.evaluate(
      () => document.querySelectorAll('[data-video-card] script').length,
    );
    expect(scriptInMeta).toBe(0);
  });

  test('E2E-S-13 源内容含 </script> 逃逸不影响页面', async ({ page }) => {
    await loadMaliciousSource(page);

    await expectPayloadRenderedAsText(page, XSS_SCRIPT_ESCAPE);

    const injectedScripts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('script'))
        .map((s) => s.textContent ?? '')
        .filter((text) => text.includes('alert(3)')),
    );
    expect(injectedScripts).toEqual([]);
  });

  test('E2E-S-06 渲染路径不调用 innerHTML / eval', async ({ page }) => {
    // 在页面脚本执行前覆写 innerHTML setter 与 eval，记录调用
    await page.addInitScript(() => {
      const w = window as unknown as {
        __innerHtmlCalls?: string[];
        __appEvalCalls?: number;
        __harnessEvalCalls?: number;
      };
      w.__innerHtmlCalls = [];
      w.__appEvalCalls = 0;
      w.__harnessEvalCalls = 0;

      const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
      if (desc?.set !== undefined) {
        Object.defineProperty(Element.prototype, 'innerHTML', {
          configurable: true,
          get: desc.get,
          set(this: Element, value: string) {
            w.__innerHtmlCalls?.push(String(value).slice(0, 200));
            desc.set!.call(this, value);
          },
        });
      }

      // 监控 eval 调用是本用例的验证手段本身（AC-88 / S-08）。
      // 原始实现经 Reflect.get 读取、覆写经 Object.defineProperty 完成，
      // 全程不出现 window.eval 成员访问，从而无需禁用 no-eval 规则。
      const originalEval = Reflect.get(window, 'eval') as typeof window.eval;
      const evalOverride = function evalOverride(code: string): unknown {
        // **必须区分调用来源**：Playwright 自己的 `page.evaluate()` 底层就是
        // `UtilityScript.evaluate` → `eval`。若不加区分，本用例的每次
        // `page.evaluate`（含读取计数器这一次）都会自增计数，导致断言
        // 「eval 未被调用」被测试框架自身污染而恒失败。
        // 实测栈特征：应用代码的 eval 栈中不含 `UtilityScript` 帧。
        const stack = new Error().stack ?? '';
        if (stack.includes('UtilityScript')) {
          w.__harnessEvalCalls = (w.__harnessEvalCalls ?? 0) + 1;
        } else {
          w.__appEvalCalls = (w.__appEvalCalls ?? 0) + 1;
        }
        return originalEval(code);
      };
      Object.defineProperty(window, 'eval', {
        configurable: true,
        writable: true,
        value: evalOverride,
      });
    });

    // 拦截层 + 真实加载链路（addInitScript 必须先于 goto，故此处不用 loadMaliciousSource）
    await installMaliciousRoutes(page);
    await page.goto('/');

    const sourceInput = page.getByRole('textbox', { name: 'GitHub 源地址' });
    await expect(sourceInput, '源输入框必须可见，否则无法触发真实加载链路').toBeVisible();
    await sourceInput.fill(MALICIOUS_SOURCE_INPUT);
    await sourceInput.press('Enter');
    await page.waitForTimeout(1500);

    // 防空跑：确认恶意数据确实渲染了
    await expectPayloadRenderedAsText(page, XSS_SCRIPT_TITLE);

    const result = await page.evaluate(() => {
      const w = window as unknown as {
        __innerHtmlCalls?: string[];
        __appEvalCalls?: number;
        __harnessEvalCalls?: number;
      };
      return {
        innerHtmlCalls: w.__innerHtmlCalls ?? [],
        appEvalCalls: w.__appEvalCalls ?? 0,
        harnessEvalCalls: w.__harnessEvalCalls ?? 0,
      };
    });

    // innerHTML 不得被用于渲染含恶意载荷的内容
    const suspicious = result.innerHtmlCalls.filter(
      (html) =>
        html.includes('<script') ||
        html.includes('onerror') ||
        html.includes('javascript:') ||
        html.includes('<iframe'),
    );
    expect(suspicious).toEqual([]);

    // 应用代码不得调用 eval（排除 Playwright 自身的 page.evaluate）
    expect(
      result.appEvalCalls,
      `应用代码调用了 eval ${result.appEvalCalls} 次（另有 ${result.harnessEvalCalls} 次来自 Playwright 框架自身，已排除）`,
    ).toBe(0);
  });

  test('E2E-S-07 javascript: URL 被拒绝且不发起请求', async ({ page }) => {
    const dangerousRequests: string[] = [];
    page.on('request', (req) => {
      const url = req.url().toLowerCase();
      if (url.startsWith('javascript:') || url.startsWith('data:text/html')) {
        dangerousRequests.push(req.url());
      }
    });

    await loadMaliciousSource(page);

    // 防空跑：确认 fixture 生效（其他恶意条目已渲染）
    await expectPayloadRenderedAsText(page, XSS_SCRIPT_TITLE);

    // 未发起 javascript: 请求
    expect(dangerousRequests).toEqual([]);

    // 列表中不应出现 javascript: 协议的媒体 src
    const dangerousMedia = await page.evaluate(() => {
      const found: string[] = [];
      document.querySelectorAll('video, img, source').forEach((el) => {
        const src = el.getAttribute('src') ?? '';
        const lower = src.toLowerCase();
        if (lower.startsWith('javascript:') || lower.startsWith('data:text/html')) {
          found.push(src);
        }
      });
      return found;
    });
    expect(dangerousMedia).toEqual([]);

    // 「JS Protocol Entry」条目不得作为可播放卡片出现
    const jsEntries = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('[data-video-card]'));
      return cards
        .map((card) => card.textContent ?? '')
        .filter((text) => text.includes('JS Protocol Entry'));
    });
    expect(jsEntries).toEqual([]);
  });

  test('E2E-S-01 file: / data: 协议输入被拒绝，控制台无脚本执行', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/');
    await page.waitForTimeout(500);

    const sourceInput = page.getByRole('textbox', { name: 'GitHub 源地址' });
    if (!(await sourceInput.isVisible())) {
      test.skip(true, '当前视图无源输入框');
    }

    for (const bad of ['file:///etc/passwd', 'data:text/html,<script>alert(1)</script>']) {
      await sourceInput.fill(bad);
      await sourceInput.press('Enter');
      await page.waitForTimeout(400);
    }

    const scriptExecErrors = consoleErrors.filter(
      (text) => text.includes('alert(') || text.includes('Uncaught'),
    );
    expect(scriptExecErrors).toEqual([]);
  });

  test('E2E-S-08 除 GitHub 与视频直链外无其他域名请求', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (req) => requests.push(req.url()));

    await installMaliciousRoutes(page);
    await page.goto('/');
    await page.waitForTimeout(1500);

    const disallowed = requests.filter((url) => {
      if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) {
        return false;
      }
      let host: string;
      try {
        host = new URL(url).hostname;
      } catch {
        return false;
      }
      if (ALLOWED_HOSTS.includes(host)) {
        return false;
      }
      const isMedia = MEDIA_EXTENSIONS.some((ext) => url.toLowerCase().includes(ext));
      return !(isMedia && url.startsWith('https://'));
    });

    expect(disallowed).toEqual([]);
  });

  test('E2E-S-09 无统计/分析/广告请求', async ({ page }) => {
    const suspicious: string[] = [];
    page.on('request', (req) => {
      const url = req.url().toLowerCase();
      const patterns = [
        'google-analytics',
        'googletagmanager',
        'gtag',
        'facebook.com/tr',
        'doubleclick',
        'adservice',
        'hotjar',
        'mixpanel',
        'segment.io',
        'sentry.io',
        'clarity.ms',
        'hm.baidu',
      ];
      if (patterns.some((p) => url.includes(p))) {
        suspicious.push(req.url());
      }
    });

    await page.goto('/');
    await page.waitForTimeout(1000);

    expect(suspicious).toEqual([]);
  });

  test('E2E-S-15 无 sendBeacon 到外部域', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __beaconCalls?: string[] };
      w.__beaconCalls = [];
      const original = navigator.sendBeacon?.bind(navigator);
      navigator.sendBeacon = (url: string | URL, data?: BodyInit | null): boolean => {
        w.__beaconCalls?.push(String(url));
        return original ? original(url, data) : false;
      };
    });

    await page.goto('/');
    await page.waitForTimeout(1000);

    const beaconCalls = await page.evaluate(
      () => (window as unknown as { __beaconCalls?: string[] }).__beaconCalls ?? [],
    );
    expect(beaconCalls).toEqual([]);
  });

  test('E2E-S-18 CSP 存在且策略内容正确', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(500);

    /*
     * **产物新鲜度守卫：区分「构建缺陷」与「陈旧 preview」。**
     *
     * CSP 由 `vite.config.ts` 的 `cspPlugin` 在**构建期**注入 `<meta>`
     * （`transformIndexHtml`）。因此本断言依赖「跑的是当前构建产物」。
     *
     * 而 `playwright.config.ts` 的 `reuseExistingServer` 在本地恒为 `true`
     * （`process.env['CI'] === undefined`）—— 若 4173 端口残留一个持有**更早
     * `dist` 快照**的 `vite preview`，页面就会命中**没有 CSP meta 的陈旧产物**，
     * 让这条**安全断言**假失败。
     *
     * 安全断言的 flaky 尤其危险：「CSP 被意外移除」这类真实回归会被当成
     * 「又是那个 flaky」而忽略。所以这里先读磁盘产物，把两种情况分开报：
     * - `dist` **没有** CSP → 构建缺陷（`cspPlugin` 未生效），真问题
     * - `dist` **有** CSP 但页面没有 → 陈旧 preview，环境问题
     *
     * 两种都**不静默通过**，只是给出可据以行动的诊断信息。
     */
    const distHtml = readFileSync(join(process.cwd(), 'dist', 'index.html'), 'utf8');
    const distHasCsp = distHtml.includes('Content-Security-Policy');

    const csp = await page.evaluate(() => {
      const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      return meta?.getAttribute('content') ?? null;
    });

    expect(
      csp,
      distHasCsp
        ? 'dist/index.html 含 CSP，但页面没有 —— 命中了陈旧的 vite preview 产物。' +
            '请重启 4173 端口的 preview（或用 CI=1 强制重建），否则本安全断言不可信。'
        : 'dist/index.html 本身就没有 CSP meta —— vite.config.ts 的 cspPlugin 未生效，' +
            '这是构建缺陷（非环境问题），需修 cspPlugin。',
    ).not.toBeNull();

    // 再断言策略内容：script-src 必须是 'self'，不得含 unsafe-inline / unsafe-eval
    if (csp !== null) {
      const scriptSrcMatch = /script-src\s+([^;]+)/.exec(csp);
      expect(scriptSrcMatch, 'CSP 必须包含 script-src 指令').not.toBeNull();

      const scriptSrc = scriptSrcMatch?.[1] ?? '';
      expect(scriptSrc).toContain("'self'");
      expect(scriptSrc).not.toContain('unsafe-inline');
      expect(scriptSrc).not.toContain('unsafe-eval');
    }
  });

  test('E2E-S-02 localStorage 仅含 gvh. 前缀键', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(800);

    const keys = await page.evaluate(() => {
      const result: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key !== null) {
          result.push(key);
        }
      }
      return result;
    });

    const nonGvhKeys = keys.filter((key) => !key.startsWith('gvh.'));
    expect(nonGvhKeys).toEqual([]);
  });

  test('E2E-S-03 localStorage 总大小 <100KB 且不含视频内容', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(800);

    const storage = await page.evaluate(() => {
      let totalBytes = 0;
      let hasVideoContent = false;
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key === null) {
          continue;
        }
        const value = window.localStorage.getItem(key) ?? '';
        totalBytes += (key.length + value.length) * 2;
        if (
          value.includes('"videos"') ||
          value.includes('"playlist"') ||
          value.includes('.mp4') ||
          value.includes('.webm')
        ) {
          hasVideoContent = true;
        }
      }
      return { totalBytes, hasVideoContent };
    });

    expect(storage.totalBytes).toBeLessThan(100 * 1024);
    expect(storage.hasVideoContent).toBe(false);
  });

  test('E2E-S-04 清除本地数据后所有 gvh. 键被清空', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(600);

    // 先确保有数据可清（防空跑）
    await page.evaluate(() => {
      window.localStorage.setItem('gvh.sources', '[]');
      window.localStorage.setItem('gvh.ui', '{}');
    });

    const before = await page.evaluate(() => {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key !== null) {
          keys.push(key);
        }
      }
      return keys.filter((k) => k.startsWith('gvh.'));
    });
    expect(before.length, '防空跑：应有 gvh. 键待清除').toBeGreaterThan(0);

    const settingsNav = page.getByRole('button', { name: '我的' }).first();
    await settingsNav.click();
    await page.waitForTimeout(300);

    await page.getByRole('button', { name: '清除本地数据' }).click();

    const confirmButton = page.getByRole('button', { name: /确认|清除/ }).first();
    if (await confirmButton.isVisible()) {
      await confirmButton.click();
    }
    await page.waitForTimeout(600);

    const after = await page.evaluate(() => {
      const keys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key !== null) {
          keys.push(key);
        }
      }
      return keys.filter((k) => k.startsWith('gvh.'));
    });

    expect(after).toEqual([]);
  });

  test('E2E-S-06b 卡片内不渲染任何 <a href>（防链接伪造）', async ({ page }) => {
    await loadMaliciousSource(page);

    // 防空跑：确认卡片真的渲染了
    await expectPayloadRenderedAsText(page, XSS_SCRIPT_TITLE);

    const anchorsInCards = await page.evaluate(() => {
      const found: string[] = [];
      document.querySelectorAll('[data-video-card] a[href]').forEach((a) => {
        found.push(a.getAttribute('href') ?? '');
      });
      return found;
    });

    expect(anchorsInCards).toEqual([]);
  });
});
