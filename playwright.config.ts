/**
 * Playwright E2E 配置（架构 §11.1 / T01 DoD）。
 *
 * 三个 project：
 * - `desktop` 1440×900 —— 侧边栏 + ≥3 列网格 + 播放器同屏
 * - `mobile`  360×800  —— 安卓视口，`hasTouch` + `isMobile`
 * - `a11y`    复用 desktop 视口 —— axe-core 扫描
 *
 * 各 spec 内部会用 `page.setViewportSize()` 自行切视口（含 320px 与旋转），
 * 因此 project 只负责提供 `baseURL` 与设备能力（触摸 / UA）。
 *
 * `webServer` 启动 `vite preview`（需先 `npm run build`），
 * 这样 E2E 跑的是真实产物（含 CSP 与 manualChunks 分包），而非 dev 模式。
 */

import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  // 单条用例上限 60s；整轮 E2E 允许 15 分钟
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: true,
  forbidOnly: process.env['CI'] !== undefined,
  retries: process.env['CI'] !== undefined ? 1 : 0,
  workers: process.env['CI'] !== undefined ? 1 : undefined,
  reporter: process.env['CI'] !== undefined ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    // 统一：失败即截图便于定位
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: ['**/mobile.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'mobile',
      testMatch: '**/mobile.spec.ts',
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 360, height: 800 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'a11y',
      testMatch: '**/a11y.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: {
    // 复用已构建产物，避免 E2E 跑到 dev 模式（dev 无 CSP）。
    //
    // **`reuseExistingServer` 保持 `true`（主理人裁决，撤回此前的 `false` 修正）**：
    // 曾改为 `false` 以根治「改完 src 不 rebuild 就跑 E2E 会命中旧产物」这个陷阱
    // （本项目因此踩坑 4 次）。但 `false` 引入更严重的问题：`--repeat-each=N` 会让
    // Playwright 多次启停 webServer，而 `vite preview --strictPort` 在端口被占用时
    // 直接退出，导致后续轮次 `net::ERR_CONNECTION_REFUSED` —— 实测 `--repeat-each=3`
    // 时 a11y project 7 项全部连接失败。**稳定性优先于根治陈旧产物**。
    //
    // 陈旧产物问题改由两层防护兜住：
    // 1. `E2E-S-18`（CSP）已加守卫：读磁盘 `dist/index.html` 判断产物本身有无 CSP，
    //    把「构建缺陷」与「命中陈旧 preview」分成两条不同的诊断信息（见 security.spec.ts）。
    // 2. 团队约定：改完 `src/` 必须先 `npm run build` 再跑 E2E。
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort --host 127.0.0.1`,
    url: BASE_URL,
    reuseExistingServer: process.env['CI'] === undefined,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
