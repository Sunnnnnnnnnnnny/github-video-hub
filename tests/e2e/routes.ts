import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Page, Route } from '@playwright/test';

/**
 * E2E 共享拦截层（修复 QA-D-04）。
 *
 * ## 为什么需要
 *
 * 原 4 个 spec **无任何 `page.route()` 拦截**，直接依赖真实网络：
 * - GitHub 限流 / 5xx / 源文件变更 → CI flaky
 * - 真实视频直链加载慢 → 播放类用例超时
 * - 无法构造恶意/边界数据 → 安全用例空跑（QA-D-06）
 *
 * 本模块提供**确定性拦截**：默认阻断全部外部网络，只放行应用自身资源，
 * 让 E2E 在 CI 中可复现。
 *
 * @module tests/e2e/routes
 */

/** 视频直链扩展名 */
const MEDIA_EXTENSIONS = ['.mp4', '.webm', '.ogv', '.mov', '.mkv', '.m3u8', '.ts'];

/**
 * 最小可播放 MP4 桩（H.264 / 160×90 / **60s** / 约 3KB）。
 *
 * ## 为什么不能用空 body（修复 E2E-D-03 等播放类用例恒失败）
 *
 * 早期实现对视频直链返回 `status: 200` + **空 body**。空 body 无法构成可播放源，
 * 实测 `<video>` 状态为 `readyState: 0` / `networkState: 3 (NETWORK_NO_SOURCE)` /
 * `error: 4 (MEDIA_ERR_SRC_NOT_SUPPORTED)`，`play()` 必然 reject
 * （`NotSupportedError: The element has no supported sources.`），
 * `paused` 永远不变 —— 于是 `expect(pausedAfter).not.toBe(pausedBefore)`
 * **在任何实现下都不可能通过**，播放类用例（E2E-D-02 / D-03 / AC-79）全部失去意义。
 *
 * 改用真实字节后 `play()` 可 resolve，播放控制断言才真正验证快捷键与控制器。
 *
 * ## 为什么时长必须是 60s（不能更短）
 *
 * 进度条键盘用例（E2E-A-04 / AC-87）断言 `ArrowRight` 前进 ≥4s、
 * `PageUp/PageDown` 前进 30s。首版桩只有 2s，seek 被 clamp 到片尾，
 * `currentTime` 停在 0/2 导致 `expect(afterRight).toBeGreaterThanOrEqual(before + 4)`
 * 失败。60s 与真实示例视频（实测 `duration: 60.095`）一致，seek 断言有充足余量。
 *
 * 由 `ffmpeg -f lavfi -i color=c=black:s=160x90:r=1:d=60 -c:v libx264
 * -pix_fmt yuv420p -movflags +faststart -an` 生成：1fps 纯黑画面把体积压到约 3KB，
 * 无音轨，`faststart` 保证 moov 前置便于 Range 请求。
 */
const STUB_VIDEO_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  'fixtures',
  'stub.mp4',
);

/** 惰性读取一次桩字节（避免每个请求重复读盘） */
let stubVideoBytes: Buffer | null = null;

function getStubVideoBytes(): Buffer {
  if (stubVideoBytes === null) {
    stubVideoBytes = readFileSync(STUB_VIDEO_PATH);
  }
  return stubVideoBytes;
}

/**
 * 用最小 MP4 桩响应视频请求，**并支持 HTTP Range**。
 *
 * ## 为什么必须支持 Range（否则进度条 seek 断言恒失败）
 *
 * MP4 seek 依赖 HTTP Range：浏览器发 `Range: bytes=start-end`，期望 `206` +
 * `Content-Range`。`route.fulfill` 默认只回 `200` 整包，浏览器拿不到分片 →
 * 实测「`seeking` 事件已触发（1 次）但 `currentTime` 仍为 0」，
 * 于是 E2E-A-04（AC-87 进度条键盘可调）失败。
 *
 * **对照**：旧实现回空 body 时该用例反而「通过」—— 但那是**空跑**：
 * 视频处于 `error: 4 (MEDIA_ERR_SRC_NOT_SUPPORTED)` / `duration: null` /
 * `readyState: 0`，此时 `element.currentTime = 5` 只是把值写进一个**没有可播放源的
 * 死元素**（`seeking` 事件 0 次），断言读到 5 纯属假绿灯。
 *
 * 支持 Range 后，seek 真正作用于可播放媒体，断言才有验证价值。
 *
 * @param route Playwright Route
 */
function fulfillStubVideo(route: Route): Promise<void> {
  const body = getStubVideoBytes();
  const total = body.length;
  const rangeHeader = route.request().headers()['range'];

  if (rangeHeader !== undefined) {
    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    if (match !== null) {
      const rawStart = match[1] ?? '';
      const rawEnd = match[2] ?? '';
      const start = rawStart === '' ? 0 : Number.parseInt(rawStart, 10);
      const end =
        rawEnd === '' ? total - 1 : Math.min(Number.parseInt(rawEnd, 10), total - 1);

      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end) {
        const chunk = body.subarray(start, end + 1);
        return route.fulfill({
          status: 206,
          contentType: 'video/mp4',
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': String(chunk.length),
          },
          body: chunk,
        });
      }
    }
  }

  return route.fulfill({
    status: 200,
    contentType: 'video/mp4',
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(total),
    },
    body,
  });
}

/** 确定性目录条目（引导加载器读取 playlist.json） */
export const STABLE_DIR_ENTRIES = [
  {
    name: 'playlist.json',
    path: 'playlist.json',
    size: 2048,
    type: 'file',
    download_url:
      'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/playlist.json',
  },
];

/** 确定性播放列表（3 个可播视频 + 1 个失效，状态各异） */
export const STABLE_PLAYLIST = {
  title: 'E2E Stable Fixture',
  videos: [
    {
      title: 'Stable Video One',
      url: 'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4',
      duration: 60,
      tags: ['e2e', 'stable'],
    },
    {
      title: 'Stable Video Two',
      url: 'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4',
      duration: 120,
      tags: ['e2e'],
    },
    {
      title: 'Stable Video Three',
      url: 'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm',
      duration: null,
      tags: [],
    },
  ],
};

export interface RouteOptions {
  /** 是否放行真实网络（默认 false：全拦截，保证 CI 可复现） */
  allowRealNetwork?: boolean;
  /** 自定义播放列表（默认 STABLE_PLAYLIST） */
  playlist?: unknown;
  /** 自定义目录条目 */
  dirEntries?: unknown;
}

/**
 * 安装确定性拦截层。
 *
 * 拦截策略：
 * - `api.github.com/repos/**\/contents/**` → 返回目录条目
 * - `api.github.com/**`（其他）→ 返回空对象
 * - `raw.githubusercontent.com/**` 视频直链 → **最小可播放 MP4 字节**（见 `STUB_VIDEO_PATH`）
 * - `raw.githubusercontent.com/**` 配置 → 返回播放列表
 * - 其余外部域名 → 403（让「无第三方请求」类断言可验证）
 *
 * @param page Playwright Page
 * @param options 拦截配置
 */
export async function installStableRoutes(
  page: Page,
  options: RouteOptions = {},
): Promise<void> {
  const {
    playlist = STABLE_PLAYLIST,
    dirEntries = STABLE_DIR_ENTRIES,
  } = options;

  await page.route('**/api.github.com/repos/**/contents/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(dirEntries),
    }),
  );

  await page.route('**/api.github.com/**', (route) => {
    if (route.request().url().includes('/contents/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(dirEntries),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.route('**/raw.githubusercontent.com/**', (route) => {
    const url = route.request().url().toLowerCase();
    if (MEDIA_EXTENSIONS.some((ext) => url.includes(ext))) {
      // 视频直链：返回**真实可播放**的最小 MP4 字节（支持 Range），
      // 否则 play() 必然 reject、seek 无法生效，播放类断言恒失败。
      return fulfillStubVideo(route);
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(playlist),
    });
  });
}

/**
 * 阻断所有未被上面规则覆盖的外部请求。
 *
 * 用于「无第三方域名请求」类断言：任何漏网的外部请求都会被记录并 403。
 *
 * @param page Playwright Page
 * @returns 记录到的被阻断 URL 列表（供断言）
 */
export async function blockUnknownExternal(page: Page): Promise<string[]> {
  const blocked: string[] = [];

  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (
      url.startsWith('data:') ||
      url.startsWith('blob:') ||
      url.startsWith('about:') ||
      url.includes('localhost') ||
      url.includes('127.0.0.1') ||
      url.includes('api.github.com') ||
      url.includes('raw.githubusercontent.com')
    ) {
      return route.continue();
    }
    blocked.push(url);
    return route.fulfill({ status: 403, body: 'blocked by e2e' });
  });

  return blocked;
}
