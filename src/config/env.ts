/**
 * 运行环境探测（架构 §11.1）。
 *
 * 边界：只读取浏览器 API，不发起请求，不订阅事件（订阅由 hooks 层负责）。
 */

import type { EnvInfo } from '@/domain/types';

/** 简化 UA：只保留「浏览器名 主版本 / 平台 主版本」 */
function simplifyUserAgent(ua: string): { browser: string; platform: string } {
  const browserMatchers: ReadonlyArray<readonly [RegExp, string]> = [
    [/Edg\/(\d+)/, 'Edge'],
    [/OPR\/(\d+)/, 'Opera'],
    [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
    [/Chrome\/(\d+)/, 'Chrome'],
    [/Firefox\/(\d+)/, 'Firefox'],
    [/Version\/(\d+).*Safari/, 'Safari'],
  ];

  let browser = 'Unknown';
  for (const [pattern, name] of browserMatchers) {
    const match = ua.match(pattern);
    if (match?.[1] !== undefined) {
      browser = `${name} ${match[1]}`;
      break;
    }
  }

  let platform = 'Unknown';
  const android = ua.match(/Android (\d+)/);
  const ios = ua.match(/OS (\d+)_/);
  const windows = ua.match(/Windows NT (\d+\.\d+)/);
  const mac = ua.match(/Mac OS X (\d+[._]\d+)/);
  if (android?.[1] !== undefined) {
    platform = `Android ${android[1]}`;
  } else if (ios?.[1] !== undefined) {
    platform = `iOS ${ios[1]}`;
  } else if (windows?.[1] !== undefined) {
    platform = `Windows ${windows[1]}`;
  } else if (mac?.[1] !== undefined) {
    platform = `macOS ${mac[1].replace('_', '.')}`;
  } else if (/Linux/.test(ua)) {
    platform = 'Linux';
  }

  return { browser, platform };
}

/** 是否支持 CSS 100dvh */
function detectDvhSupport(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') {
    return false;
  }
  return CSS.supports('height', '100dvh');
}

/**
 * 采集当前运行环境信息。
 * 在 SSR / 测试环境缺失 `navigator` 时返回安全默认值。
 */
export function getEnvInfo(): EnvInfo {
  const nav: Navigator | undefined =
    typeof navigator === 'undefined' ? undefined : navigator;
  const ua = nav?.userAgent ?? '';
  const { browser, platform } = simplifyUserAgent(ua);

  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isTouch =
    nav !== undefined &&
    (nav.maxTouchPoints > 0 ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches));

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    platform,
    browser,
    isAndroid,
    isIOS,
    isTouch,
    online: nav?.onLine ?? true,
    reducedMotion,
    supportsDvh: detectDvhSupport(),
  };
}

/** 当前是否在线（缺失 navigator 时视为在线） */
export function isOnline(): boolean {
  if (typeof navigator === 'undefined') {
    return true;
  }
  return navigator.onLine;
}

/** 是否为安卓设备 */
export function isAndroidEnv(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  return /Android/i.test(navigator.userAgent);
}
