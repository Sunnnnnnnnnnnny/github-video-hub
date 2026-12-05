/**
 * GitHub Video Hub —— Service Worker 模板（PWA 离线应用壳）。
 *
 * ## 构建方式
 *
 * 本文件是**模板**，不是可直接运行的脚本：`vite.config.ts` 的 `swPlugin()`
 * 在 `generateBundle` 阶段把下方两个常量里的**占位符**（见 `CACHE_VERSION` 与
 * `PRECACHE_URLS` 的定义）替换成真实值，并产出 `dist/sw.js`：
 *
 * - 缓存版本号 → 由「预缓存清单 + index.html 内容 + 模板内容」的 SHA-256 前 12 位得出
 * - 预缓存清单 → 本次构建的同源应用壳 URL 数组（JSON）
 *
 * ## 缓存策略（保守档：只缓存应用壳）
 *
 * | 请求 | 行为 |
 * | --- | --- |
 * | 同源 GET、且 `destination` 属于应用壳（document / script / style / manifest / image / font / worker） | **network-first**：先走网络，成功即写入缓存；网络失败回退缓存（离线可用） |
 * | 跨源（`api.github.com` / `raw.githubusercontent.com` / 视频直链） | **完全不拦截**（不调用 `respondWith`），浏览器原样透传 |
 * | 带 `Range` 头的请求 | **完全不拦截**（视频分片请求必须原样透传） |
 * | 非 GET | **完全不拦截** |
 *
 * 「完全不拦截」意味着请求的 `credentials` / `cache` 模式与没有 SW 时**逐字节相同**：
 * 应用现有 `credentials: 'omit'` + `cache: 'no-store'` 语义、GitHub 限流降级链路、
 * `<video>` 的 Range 行为均不受影响（架构 D-07 / D-08）。
 *
 * ## 更新策略（不打断播放）
 *
 * **刻意不调用 `skipWaiting()` / `clients.claim()`**：新版本 SW 进入 waiting 态，
 * 正在播放的视频与当前页面**不受任何影响**；待所有标签页关闭后（下次启动）才激活，
 * 并在 `activate` 里清理旧版本缓存。
 *
 * @module src/pwa/sw-template
 */

/* global self, caches, fetch, URL, console */

const CACHE_PREFIX = 'gvh-shell-';
const CACHE_VERSION = '__GVH_SW_VERSION__';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;

/** 本次构建的同源应用壳资源（由 swPlugin 注入） */
// eslint-disable-next-line no-undef -- 构建期占位符，swPlugin 会替换为 JSON 数组字面量
const PRECACHE_URLS = __GVH_PRECACHE_MANIFEST__;

/** 属于应用壳的 `request.destination` 集合；空串覆盖 `fetch()` 发起的同源请求 */
const APP_SHELL_DESTINATIONS = new Set([
  '',
  'document',
  'script',
  'style',
  'manifest',
  'image',
  'font',
  'worker',
]);

/** 导航兜底资源（离线时 `start_url` / 任意 hash 路由都回退到它） */
const NAVIGATION_FALLBACK_URL = '/index.html';

/**
 * 是否属于应由 SW 处理的**同源应用壳**请求。
 *
 * 返回 `false` 时调用方**不得**调用 `event.respondWith()`，
 * 请求将完全绕过 SW（保持现有网络语义）。
 *
 * @param {Request} request 原始请求
 * @returns {boolean} true 表示交给 SW 处理
 */
function isAppShellRequest(request) {
  if (request.method !== 'GET') {
    return false;
  }
  // Range 请求（视频分片）必须透传，否则 seek / seekable 会异常
  if (request.headers.has('range')) {
    return false;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    // GitHub API / raw 配置 / 视频直链全部跨源：零拦截、零缓存
    return false;
  }
  // SW 自身脚本不缓存（浏览器更新检查需要拿到最新字节）
  if (url.pathname === '/sw.js') {
    return false;
  }
  const destination = request.destination;
  if (destination === 'video' || destination === 'audio' || destination === 'track') {
    return false;
  }
  if (request.mode === 'navigate') {
    return true;
  }
  return APP_SHELL_DESTINATIONS.has(destination);
}

/**
 * 安装期预缓存：逐个抓取，单个失败不阻断安装。
 *
 * 用 `cache: 'reload'` 绕过 HTTP 缓存，保证拿到当前构建的最新字节。
 *
 * @returns {Promise<void>}
 */
async function precacheAppShell() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    PRECACHE_URLS.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response.ok && response.status === 200 && response.type === 'basic') {
          await cache.put(url, response.clone());
        }
      } catch (e) {
        // 单个资源缺失不应让整次安装失败（否则 SW 永远装不上）
        console.debug('[gvh][sw] precache skipped', url, String(e));
      }
    }),
  );
}

/** 激活期清理旧版本缓存 */
async function cleanupOldCaches() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)),
  );
}

/**
 * 应用壳请求处理：**network-first + 缓存兜底**。
 *
 * 关键点：`fetch(request)` 直接透传**原始 Request 对象**，不重新构造，
 * 因此 `credentials` / `cache` / `redirect` 等模式与无 SW 时一致。
 *
 * @param {Request} request 原始请求
 * @returns {Promise<Response>}
 */
async function handleAppShell(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok && response.status === 200 && response.type === 'basic') {
      try {
        await cache.put(request, response.clone());
      } catch (e) {
        // 极少数响应（如 Vary: *）不可入缓存，忽略即可
        console.debug('[gvh][sw] cache put skipped', String(e));
      }
    }
    return response;
  } catch (e) {
    const cached = await cache.match(request);
    if (cached !== undefined) {
      return cached;
    }
    if (request.mode === 'navigate') {
      const fallback = await cache.match(NAVIGATION_FALLBACK_URL);
      if (fallback !== undefined) {
        return fallback;
      }
    }
    throw e;
  }
}

self.addEventListener('install', (event) => {
  // 注意：不调用 skipWaiting()，避免打断正在播放的视频（AC-78 / AC-79）
  event.waitUntil(precacheAppShell());
});

self.addEventListener('activate', (event) => {
  // 注意：不调用 clients.claim()，当前页面继续由旧版本（或无 SW）控制
  event.waitUntil(cleanupOldCaches());
});

self.addEventListener('fetch', (event) => {
  if (!isAppShellRequest(event.request)) {
    // 不 respondWith → 浏览器按原语义处理该请求（零影响）
    return;
  }
  event.respondWith(handleAppShell(event.request));
});
