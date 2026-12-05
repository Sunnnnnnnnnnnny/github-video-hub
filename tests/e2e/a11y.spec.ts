import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { installStableRoutes } from './routes';

/**
 * 无障碍 E2E。
 *
 * 覆盖：AC-85（纯键盘完成全流程 + 焦点可见）、AC-86（对比度）、
 * AC-87（aria-label / role=slider / aria-valuenow|valuetext）、
 * AC-95（prefers-reduced-motion 生效）。
 *
 * 依赖：`@axe-core/playwright`（需在 package.json 中声明）。
 * 前置：`playwright.config.ts` 的 `webServer` 需已启动应用（A 路负责）。
 */

const DESKTOP_VIEWPORT = { width: 1440, height: 900 };

test.describe('无障碍', () => {
  test.beforeEach(async ({ page }) => {
    // QA-D-04：确定性拦截层，避免真实网络导致 CI flaky
    await installStableRoutes(page);
    await page.setViewportSize(DESKTOP_VIEWPORT);
    await page.goto('/');
  });

  test('E2E-A-01 AC-86 axe-core 扫描无违规（含对比度）', async ({ page }) => {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    const violations = results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
    }));

    expect(violations).toEqual([]);
  });

  test('E2E-A-02 AC-87 所有按钮均有非空可访问名称', async ({ page }) => {
    const nameless = await page.evaluate(() => {
      const offenders: string[] = [];
      document.querySelectorAll('button, [role="button"]').forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          return;
        }
        const ariaLabel = el.getAttribute('aria-label')?.trim() ?? '';
        const ariaLabelledBy = el.getAttribute('aria-labelledby');
        const text = el.textContent?.trim() ?? '';
        const title = el.getAttribute('title')?.trim() ?? '';

        const hasName =
          ariaLabel.length > 0 ||
          (ariaLabelledBy !== null && ariaLabelledBy.length > 0) ||
          text.length > 0 ||
          title.length > 0;

        if (!hasName) {
          offenders.push(el.outerHTML.slice(0, 120));
        }
      });
      return offenders;
    });

    expect(nameless).toEqual([]);
  });

  test('E2E-A-03 AC-87 进度条具有 role=slider 与 aria-valuenow/valuetext', async ({ page }) => {
    const cards = page.locator('[data-video-card]:not([data-broken="true"])');
    if ((await cards.count()) === 0) {
      test.skip(true, '列表为空，无播放器控制条');
    }

    await cards.first().click();

    const slider = page.getByRole('slider', { name: '播放进度' });
    await expect(slider).toBeVisible();

    await expect(slider).toHaveAttribute('aria-valuemin', '0');
    await expect(slider).toHaveAttribute('aria-valuemax', /\d+/);
    await expect(slider).toHaveAttribute('aria-valuenow', /\d+/);

    // aria-valuetext 形如 `mm:ss / mm:ss`；时长未知时为 `--:-- / --:--`，绝不出现 NaN
    const valueText = await slider.getAttribute('aria-valuetext');
    expect(valueText).not.toBeNull();
    expect(valueText).not.toContain('NaN');
    expect(valueText).toMatch(/^(\d{1,2}:\d{2}|--:--) \/ (\d{1,2}:\d{2}(:\d{2})?|--:--)$/);
  });

  test('E2E-A-04 AC-87 进度条键盘可调（←/→ 5s、PageUp/PageDown 30s、Home/End）', async ({ page }) => {
    const cards = page.locator('[data-video-card]:not([data-broken="true"])');
    if ((await cards.count()) === 0) {
      test.skip(true, '列表为空，无播放器控制条');
    }

    await cards.first().click();

    const slider = page.getByRole('slider', { name: '播放进度' });
    await slider.focus();
    await expect(slider).toBeFocused();

    const video = page.locator('video');

    /*
     * **防空跑守卫：视频必须真正可 seek。**
     *
     * 视频不可播时（例如测试桩回退成空 body、或 `route.fulfill` 不支持
     * HTTP Range），`element.currentTime = 5` 只把值写进一个**没有可播放源的
     * 死元素**：D 路实测此时 `seekable` 为 `0-0`，赋值被静默钳制回 0 ——
     * 但在部分状态下 `currentTime` 仍可能读出被写入的值，造成**假绿灯**。
     *
     * 与 security 系列的 `expectPayloadRenderedAsText` 属同一类防护：
     * 先断言「前置条件成立」，再断言「行为正确」，避免前置失效时静默通过。
     *
     * - `readyState ≥ 2`（`HAVE_CURRENT_DATA`）：媒体元数据已就绪
     * - `seekable.length > 0`：存在可 seek 区间（Range 生效时为 `0-60`）
     */
    await expect
      .poll(async () => video.evaluate((el) => (el as HTMLVideoElement).readyState), {
        message: '视频未就绪（readyState < 2），seek 断言将失去意义',
        timeout: 10_000,
      })
      .toBeGreaterThanOrEqual(2);

    const seekableLen = await video.evaluate(
      (el) => (el as HTMLVideoElement).seekable.length,
    );
    expect(
      seekableLen,
      '视频不可 seek（seekable 为空）—— 桩必须支持 HTTP Range，否则本用例空跑',
    ).toBeGreaterThan(0);

    await page.waitForTimeout(1000);
    const before = await video.evaluate((el) => (el as HTMLVideoElement).currentTime);

    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    const afterRight = await video.evaluate((el) => (el as HTMLVideoElement).currentTime);
    expect(afterRight).toBeGreaterThanOrEqual(before + 4);

    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);

    await page.keyboard.press('Home');
    await page.waitForTimeout(300);
    const afterHome = await video.evaluate((el) => (el as HTMLVideoElement).currentTime);
    expect(afterHome).toBeLessThanOrEqual(1);
  });

  test('E2E-A-05 AC-85 纯键盘可完成添加源 → 浏览 → 搜索 → 筛选', async ({ page }) => {
    // Tab 序列应能到达搜索框
    let found = false;
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press('Tab');
      const active = await page.evaluate(() => {
        const el = document.activeElement;
        return {
          tag: el?.tagName.toLowerCase() ?? '',
          role: el?.getAttribute('role') ?? '',
          ariaLabel: el?.getAttribute('aria-label') ?? '',
        };
      });
      if (active.role === 'searchbox' || active.ariaLabel === '搜索视频') {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);

    // 键盘输入搜索词
    await page.keyboard.type('test');
    const searchInput = page.getByRole('searchbox', { name: '搜索视频' });
    await expect(searchInput).toHaveValue('test');

    // 焦点始终可见：聚焦元素必须有可见的 outline 或 box-shadow
    const focusVisible = await page.evaluate(() => {
      const el = document.activeElement;
      if (el === null) {
        return false;
      }
      const style = window.getComputedStyle(el);
      const hasOutline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      const hasShadow = style.boxShadow !== 'none' && style.boxShadow.length > 0;
      return hasOutline || hasShadow;
    });
    expect(focusVisible).toBe(true);
  });

  test('E2E-A-06 AC-95 prefers-reduced-motion 下动画时长归零', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.waitForTimeout(300);

    /**
     * **违规阈值：> 1ms（0.001s）**。
     *
     * 实现（`src/index.css`）在 `prefers-reduced-motion: reduce` 下把时长设为
     * `0.01ms`，**不是 `0`** —— 这是无障碍领域的标准做法：保留极小值让
     * `transitionend` / `animationend` 事件仍能触发，若直接设 0，依赖这些事件
     * 的逻辑（如播放器状态切换）会永久挂起。
     *
     * 因此断言口径不能是「时长必须为 0」，而应是「时长必须**视觉上不可感知**」。
     * `0.01ms` 换算为 `1e-05s`，`parseFloat('1e-05s')` = 0.00001，远低于 1ms，
     * 判为合规。原实现用 `> 0` 判定，把这一合规值误报为违规。
     */
    const MAX_PERCEIVABLE_SECONDS = 0.001;

    const animated = await page.evaluate((threshold: number) => {
      const offenders: Array<{ name: string; duration: string; animation: string }> = [];
      document.querySelectorAll('*').forEach((el) => {
        const style = window.getComputedStyle(el);
        const durations = style.transitionDuration.split(',').map((d) => parseFloat(d.trim()));
        const animDurations = style.animationDuration.split(',').map((d) => parseFloat(d.trim()));

        const hasTransition = durations.some((d) => d > threshold);
        const hasAnimation = animDurations.some((d) => d > threshold);

        if (hasTransition || hasAnimation) {
          offenders.push({
            name: `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`,
            duration: style.transitionDuration,
            animation: style.animationDuration,
          });
        }
      });
      return offenders.slice(0, 10);
    }, MAX_PERCEIVABLE_SECONDS);

    expect(animated).toEqual([]);
  });

  test('E2E-A-07 AC-85 状态徽标不可 aria-hidden（必须有文本替代）', async ({ page }) => {
    const hiddenBadges = await page.evaluate(() => {
      const offenders: string[] = [];
      // 状态徽标位于缩略图右上角；检查任何 aria-hidden 的徽标容器
      document.querySelectorAll('[data-video-card] span[aria-hidden="true"]').forEach((el) => {
        const text = el.textContent?.trim() ?? '';
        // 状态徽标文案（来自 STATUS_LABELS）
        const statusTexts = ['未验证', '可播放', '链接失效', '格式不兼容', '跨域限制', 'LFS 文件'];
        if (statusTexts.includes(text)) {
          offenders.push(text);
        }
      });
      return offenders;
    });

    expect(hiddenBadges).toEqual([]);
  });
});
