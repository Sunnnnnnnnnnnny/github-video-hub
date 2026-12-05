import { useCallback, useEffect } from 'react';

import type { AppView } from '@/domain/types';

/** hash → view 的映射表（架构 §5.3） */
const HASH_TO_VIEW: Readonly<Record<string, AppView>> = {
  '': 'list',
  '#/': 'list',
  '#/list': 'list',
  '#/sources': 'sources',
  '#/me': 'me',
  '#/player': 'player',
};

/** view → hash 的映射表（写回时使用） */
const VIEW_TO_HASH: Readonly<Record<AppView, string>> = {
  list: '#/list',
  sources: '#/sources',
  me: '#/me',
  player: '#/player',
};

/** 非法 hash 时回退到的默认视图 */
const FALLBACK_VIEW: AppView = 'list';

/**
 * 把 hash 字符串解析为视图。
 *
 * @param hash `window.location.hash`，可为空字符串
 * @returns 对应视图；未识别时返回 {@link FALLBACK_VIEW}
 */
export function parseHashToView(hash: string): AppView {
  const normalized = hash.trim().toLowerCase();
  return HASH_TO_VIEW[normalized] ?? FALLBACK_VIEW;
}

/**
 * 把视图转换为目标 hash。
 *
 * @param view 目标视图
 * @returns 写入 `location.hash` 的字符串
 */
export function viewToHash(view: AppView): string {
  return VIEW_TO_HASH[view];
}

export interface UseHashViewOptions {
  /** 当前视图（来自 store） */
  view: AppView;
  /** 视图变化的回调（写回 store） */
  onViewChange: (view: AppView) => void;
}

export interface UseHashViewResult {
  /** 编程式切换视图（同时写 hash，使安卓返回键可回退） */
  navigate: (view: AppView) => void;
}

/**
 * hash ↔ view 双向同步。
 *
 * - 用户点浏览器/安卓返回键 → `hashchange` → `onViewChange`
 * - 代码调用 `navigate` → 写 hash → `hashchange` → `onViewChange`
 *
 * **安卓返回键支持**：播放页/源页/我的页都对应独立 hash，
 * 因此系统返回键能自然回退到列表页，而不会直接退出应用（架构 §5.3）。
 *
 * @param options 当前视图与变更回调
 * @returns `navigate` 函数
 */
export function useHashView({ view, onViewChange }: UseHashViewOptions): UseHashViewResult {
  // hash → view：监听 hashchange（覆盖返回键与手动改 hash 两种来源）
  useEffect(() => {
    const handleHashChange = (): void => {
      const next = parseHashToView(window.location.hash);
      onViewChange(next);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, [onViewChange]);

  // view → hash：store 侧视图变化时同步 hash（replace，避免污染历史栈）
  useEffect(() => {
    const target = viewToHash(view);
    if (window.location.hash === target) {
      return;
    }
    window.history.replaceState(null, '', target);
  }, [view]);

  const navigate = useCallback((next: AppView): void => {
    const target = viewToHash(next);
    if (window.location.hash === target) {
      // hash 已是目标值时 hashchange 不会触发，需直接通知
      onViewChange(next);
      return;
    }
    // push 而非 replace：让返回键有可回退的历史记录
    window.history.pushState(null, '', target);
    onViewChange(next);
  }, [onViewChange]);

  return { navigate };
}
