import { useSyncExternalStore } from 'react';

import type { BreakpointInfo } from '@/domain/types';

/**
 * 断点阈值（px）。与架构 §5.1 / PRD §7.1 严格一致。
 *
 * - `base`  : < 360（超小屏）
 * - `xs`    : 360–599（安卓竖屏主区间）
 * - `sm`    : 600–899（小平板 / 安卓横屏）
 * - `md`    : 900–1023（桌面折叠侧栏）
 * - `lg`    : >= 1024（桌面完整布局）
 */
const BREAKPOINT_XS = 360;
const BREAKPOINT_SM = 600;
const BREAKPOINT_MD = 900;
const BREAKPOINT_LG = 1024;

/** 桌面/安卓行为分叉的判定阈值（架构 §5.1） */
const DESKTOP_MIN_WIDTH = 900;

/** 安卓横屏判定阈值（高度） */
const SHORT_VIEWPORT_MAX_HEIGHT = 480;

/** matchMedia 查询串：每个断点一条，便于独立订阅 */
const MEDIA_QUERIES = {
  xs: `(min-width: ${BREAKPOINT_XS}px)`,
  sm: `(min-width: ${BREAKPOINT_SM}px)`,
  md: `(min-width: ${BREAKPOINT_MD}px)`,
  lg: `(min-width: ${BREAKPOINT_LG}px)`,
  shortViewport: `(max-height: ${SHORT_VIEWPORT_MAX_HEIGHT - 1}px)`,
} as const;

type QueryKey = keyof typeof MEDIA_QUERIES;

/**
 * 单例订阅：所有 `useBreakpoint()` 调用共享同一批 matchMedia 监听器，
 * 避免 N 个组件重复注册（架构 §8.2「Hook 全局订阅，单例」）。
 */
const listeners = new Set<() => void>();
const mediaQueryLists = new Map<QueryKey, MediaQueryList>();
let subscribed = false;

/** SSR / 测试环境下的兜底（无 matchMedia 时返回 false） */
function safeMatchMedia(query: string): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }
  try {
    return window.matchMedia(query);
  } catch {
    return null;
  }
}

function handleChange(): void {
  listeners.forEach((listener) => {
    listener();
  });
}

function ensureSubscribed(): void {
  if (subscribed || typeof window === 'undefined') {
    return;
  }
  subscribed = true;

  (Object.keys(MEDIA_QUERIES) as QueryKey[]).forEach((key) => {
    const mql = safeMatchMedia(MEDIA_QUERIES[key]);
    if (mql === null) {
      return;
    }
    mediaQueryLists.set(key, mql);
    mql.addEventListener('change', handleChange);
  });

  // 视口尺寸变化会改变 width/height/isLandscape，matchMedia 覆盖不到 resize
  window.addEventListener('resize', handleChange, { passive: true });
  window.addEventListener('orientationchange', handleChange, { passive: true });
}

function subscribe(listener: () => void): () => void {
  ensureSubscribed();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 读取视口尺寸；不可用时回退到 0（调用方据此走 base 断点） */
function readViewport(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 0, height: 0 };
  }
  return { width: window.innerWidth, height: window.innerHeight };
}

/**
 * 快照缓存：`useSyncExternalStore` 要求 `getSnapshot` 在值未变时返回**同一引用**，
 * 否则会陷入无限重渲染。因此按「尺寸 + 各查询命中位」做键缓存。
 */
let cachedKey = '';
let cachedInfo: BreakpointInfo = computeBreakpointInfo();

function matchesQuery(key: QueryKey): boolean {
  const mql = mediaQueryLists.get(key);
  if (mql !== undefined) {
    return mql.matches;
  }
  // 无 matchMedia 时用宽度/高度自行判定，保证纯逻辑可测
  const { width, height } = readViewport();
  switch (key) {
    case 'xs':
      return width >= BREAKPOINT_XS;
    case 'sm':
      return width >= BREAKPOINT_SM;
    case 'md':
      return width >= BREAKPOINT_MD;
    case 'lg':
      return width >= BREAKPOINT_LG;
    case 'shortViewport':
      return height < SHORT_VIEWPORT_MAX_HEIGHT;
    default:
      return false;
  }
}

function resolveName(width: number): BreakpointInfo['name'] {
  if (width >= BREAKPOINT_LG) {
    return 'lg';
  }
  if (width >= BREAKPOINT_MD) {
    return 'md';
  }
  if (width >= BREAKPOINT_SM) {
    return 'sm';
  }
  if (width >= BREAKPOINT_XS) {
    return 'xs';
  }
  return 'base';
}

function computeBreakpointInfo(): BreakpointInfo {
  const { width, height } = readViewport();
  return {
    name: resolveName(width),
    width,
    height,
    isDesktop: width >= DESKTOP_MIN_WIDTH,
    isMobile: width < DESKTOP_MIN_WIDTH,
    isShortViewport: matchesQuery('shortViewport'),
    isLandscape: width > height,
  };
}

function getSnapshot(): BreakpointInfo {
  const { width, height } = readViewport();
  const key = `${width}x${height}`;
  if (key !== cachedKey) {
    cachedKey = key;
    cachedInfo = computeBreakpointInfo();
  }
  return cachedInfo;
}

/** 服务端渲染 / 预渲染兜底：固定返回 base 断点，保证引用稳定 */
const SERVER_SNAPSHOT: BreakpointInfo = {
  name: 'base',
  width: 0,
  height: 0,
  isDesktop: false,
  isMobile: true,
  isShortViewport: false,
  isLandscape: false,
};

function getServerSnapshot(): BreakpointInfo {
  return SERVER_SNAPSHOT;
}

/**
 * 断点信息 hook。
 *
 * **使用边界（架构 §5.1）**：仅用于**行为分叉**（虚拟滚动列数、播放器呈现形态、
 * 是否挂载 BottomSheet、是否启用快捷键）。**不得**用于决定「渲染哪套布局」——
 * 布局一律由 CSS media query 决定，避免 JS 滞后一帧造成闪烁。
 *
 * @returns 当前断点信息；引用在视口未变时保持稳定
 */
export function useBreakpoint(): BreakpointInfo {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** 导出阈值供测试与虚拟滚动列数计算复用 */
export const BREAKPOINT_THRESHOLDS = {
  xs: BREAKPOINT_XS,
  sm: BREAKPOINT_SM,
  md: BREAKPOINT_MD,
  lg: BREAKPOINT_LG,
  desktopMinWidth: DESKTOP_MIN_WIDTH,
  shortViewportMaxHeight: SHORT_VIEWPORT_MAX_HEIGHT,
} as const;
