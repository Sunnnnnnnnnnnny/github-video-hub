/**
 * Service Worker 注册（PWA 可安装 + 应用壳离线）。
 *
 * ## 约束
 *
 * - **只在生产构建注册**：`import.meta.env.PROD` 为假（dev / vitest）时直接返回。
 *   dev 模式下 Vite 的模块图带时间戳与 HMR 依赖，缓存会破坏热更新；
 *   测试环境（jsdom）没有 `navigator.serviceWorker`，同样直接返回。
 * - **注册失败静默降级**：任何异常都不得影响应用启动与播放（AC-78 / AC-79）。
 * - **零 DOM**：本模块不创建任何节点（QA-D-07 的 DOM 预算约束）。
 * - **不做 `skipWaiting` / 更新提示**：新版本 SW 等待所有标签页关闭后自然激活，
 *   因此播放中的视频不会被中断。
 *
 * @module pwa/registerServiceWorker
 */

import { logger } from '@/config/logger';

/** SW 脚本地址（由 `vite.config.ts` 的 `swPlugin` 产出到 `dist/sw.js`） */
const SW_URL = '/sw.js';

/** SW 作用域：覆盖整个站点（含 hash 路由） */
const SW_SCOPE = '/';

/** 当前环境是否支持 Service Worker */
function isSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator
  );
}

/** 执行注册；失败只记 debug 日志，绝不抛出 */
function doRegister(): void {
  try {
    void navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE }).then(
      () => {
        logger.debug('service worker registered', { url: SW_URL, scope: SW_SCOPE });
      },
      (e: unknown) => {
        logger.debug('service worker registration failed', { reason: String(e) });
      },
    );
  } catch (e) {
    logger.debug('service worker registration threw', { reason: String(e) });
  }
}

/**
 * 注册 Service Worker（幂等、失败安全）。
 *
 * 延后到 `load` 事件之后注册，避免与首屏资源争抢带宽（AC-82 的 TTI 预算）。
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) {
    return;
  }
  if (!isSupported()) {
    return;
  }
  if (document.readyState === 'complete') {
    doRegister();
    return;
  }
  window.addEventListener('load', doRegister, { once: true });
}
