import { expect, test } from '@playwright/test';

import { installStableRoutes } from './routes';

/**
 * 安卓端 E2E（视口 360×800 + 旋转）。
 *
 * 覆盖：AC-73（底部导航 + 顶部搜索栏）、AC-74（320px 无横向滚动/溢出）、
 * AC-75（可点击区域 ≥44×44）、AC-79（旋转不中断播放）、
 * AC-80（playsInline，不自动全屏）。
 *
 * 前置：`playwright.config.ts` 的 `webServer` 需已启动应用（A 路负责）。
 */

const ANDROID_VIEWPORT = { width: 360, height: 800 };

test.describe('安卓端布局与交互', () => {
  test.beforeEach(async ({ page }) => {
    // QA-D-04：确定性拦截层，避免真实网络导致 CI flaky
    await installStableRoutes(page);
    await page.setViewportSize(ANDROID_VIEWPORT);
    await page.goto('/');
  });

  test('E2E-M-01 AC-73 底部导航 56px/3 项可见，顶部有搜索栏', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: '主导航' });
    await expect(nav).toBeVisible();

    const navBox = await nav.boundingBox();
    expect(navBox).not.toBeNull();
    // 高 56px（+ 安全区，CI 无刘海时即 56）
    expect(navBox!.height).toBeGreaterThanOrEqual(56);

    // 3 项
    const items = nav.getByRole('button');
    await expect(items).toHaveCount(3);

    // 固定在底部
    const viewportHeight = ANDROID_VIEWPORT.height;
    expect(navBox!.y + navBox!.height).toBeGreaterThanOrEqual(viewportHeight - 1);

    // 顶部搜索栏
    await expect(page.getByRole('searchbox', { name: '搜索视频' }).first()).toBeVisible();

    // 列表为单列或双列
    const cards = page.locator('[data-video-card]');
    if ((await cards.count()) >= 2) {
      const xs = await cards.evaluateAll((elements) =>
        elements.map((el) => Math.round(el.getBoundingClientRect().x)),
      );
      const distinctColumns = new Set(xs).size;
      expect(distinctColumns).toBeLessThanOrEqual(2);
    }
  });

  test('E2E-M-02 AC-74 320px 视口无横向滚动、无溢出', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.waitForTimeout(200);

    // 无横向滚动条
    const hasHorizontalScroll = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(hasHorizontalScroll).toBe(false);

    // 无元素溢出视口右边界
    const overflowing = await page.evaluate(() => {
      const viewportWidth = document.documentElement.clientWidth;
      const offenders: string[] = [];
      document.querySelectorAll('body *').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          return;
        }
        if (rect.right > viewportWidth + 1) {
          offenders.push(
            `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`,
          );
        }
      });
      return offenders.slice(0, 5);
    });
    expect(overflowing).toEqual([]);
  });

  test('E2E-M-03 AC-75 所有可点击元素命中区 ≥44×44', async ({ page }) => {
    const undersized = await page.evaluate(() => {
      const MIN = 44;
      const TOLERANCE = 0.5;
      const offenders: Array<{ name: string; w: number; h: number }> = [];

      document
        .querySelectorAll('button, a[href], input[type="checkbox"], input[type="radio"], [role="button"], [role="slider"]')
        .forEach((el) => {
          const rect = el.getBoundingClientRect();
          // 跳过不可见元素
          if (rect.width === 0 || rect.height === 0) {
            return;
          }
          const style = window.getComputedStyle(el);
          if (style.visibility === 'hidden' || style.display === 'none') {
            return;
          }

          // 伪元素外扩的命中区（::before / ::after）也要计入
          let hitWidth = rect.width;
          let hitHeight = rect.height;
          for (const pseudo of ['::before', '::after']) {
            const ps = window.getComputedStyle(el, pseudo);
            const content = ps.content;
            if (content === 'none' || content === '') {
              continue;
            }
            const minW = parseFloat(ps.minWidth);
            const minH = parseFloat(ps.minHeight);
            if (!Number.isNaN(minW)) {
              hitWidth = Math.max(hitWidth, minW);
            }
            if (!Number.isNaN(minH)) {
              hitHeight = Math.max(hitHeight, minH);
            }
          }

          if (hitWidth < MIN - TOLERANCE || hitHeight < MIN - TOLERANCE) {
            offenders.push({
              name:
                el.getAttribute('aria-label') ??
                el.textContent?.trim().slice(0, 20) ??
                el.tagName.toLowerCase(),
              w: Math.round(hitWidth),
              h: Math.round(hitHeight),
            });
          }
        });
      return offenders;
    });

    expect(undersized).toEqual([]);
  });

  test('E2E-M-04 AC-79 旋转屏幕播放不中断、进度不丢失', async ({ page }) => {
    const cards = page.locator('[data-video-card]:not([data-broken="true"])');
    if ((await cards.count()) === 0) {
      test.skip(true, '列表为空，跳过旋转播放验证');
    }

    await cards.first().click();

    const video = page.locator('video');
    await expect(video).toBeVisible();

    // 播放 2 秒后记录进度
    await page.waitForTimeout(2000);
    const timeBefore = await video.evaluate((el) => (el as HTMLVideoElement).currentTime);

    // 竖 → 横
    await page.setViewportSize({ width: 800, height: 360 });
    await page.waitForTimeout(500);

    // <video> 仍是同一个元素（未被卸载重建）
    await expect(page.locator('video')).toHaveCount(1);

    const timeAfter = await video.evaluate((el) => (el as HTMLVideoElement).currentTime);
    // 偏差 ≤ 1s
    expect(Math.abs(timeAfter - timeBefore)).toBeLessThanOrEqual(1);

    // 横屏下播放器占据全宽
    const box = await video.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(800 - 2);
  });

  test('E2E-M-05 AC-80 内联播放，不自动强制全屏', async ({ page }) => {
    const cards = page.locator('[data-video-card]:not([data-broken="true"])');
    if ((await cards.count()) === 0) {
      test.skip(true, '列表为空，跳过内联播放验证');
    }

    await cards.first().click();

    const video = page.locator('video');
    await expect(video).toBeVisible();

    // playsInline 属性存在
    const playsInline = await video.evaluate(
      (el) => (el as HTMLVideoElement).playsInline,
    );
    expect(playsInline).toBe(true);

    // 禁止 autoPlay（硬约束）
    const hasAutoPlay = await video.evaluate((el) =>
      el.hasAttribute('autoplay'),
    );
    expect(hasAutoPlay).toBe(false);

    // 禁止 crossOrigin（否则无 CORS 头的第三方视频会从可播变成 CORS 失败）
    const hasCrossOrigin = await video.evaluate((el) =>
      el.hasAttribute('crossorigin'),
    );
    expect(hasCrossOrigin).toBe(false);

    // 未进入全屏
    const isFullscreen = await page.evaluate(() => document.fullscreenElement !== null);
    expect(isFullscreen).toBe(false);
  });

  test('E2E-M-06 AC-80 全局唯一 <video> 元素', async ({ page }) => {
    const cards = page.locator('[data-video-card]:not([data-broken="true"])');
    if ((await cards.count()) === 0) {
      test.skip(true, '列表为空，跳过全局唯一 <video> 验证');
    }

    // 必须先选中一个视频：PlayerHost 是 `{video !== null ? <VideoElement/> : ...}`，
    // 初始无选中视频时**本就不存在 <video>**，直接断言 count=1 会恒失败。
    // 与 E2E-M-04 / E2E-M-05 保持一致的前置。
    await cards.first().click();
    await expect(page.locator('video')).toBeVisible();

    // 桌面/安卓布局同时挂载时也必须只有一个 <video>
    await expect(page.locator('video')).toHaveCount(1);
  });
});
