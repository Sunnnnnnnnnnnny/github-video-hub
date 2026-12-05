import { useEffect, useState } from 'react';

/**
 * 通用防抖 hook。
 *
 * 用于搜索框：`query` 立即受控（保证输入框即时响应），
 * `debouncedQuery` 延迟后参与昂贵的派生计算（架构 §8.2 / UI §6.17）。
 *
 * @param value 待防抖的值
 * @param delayMs 延迟毫秒数；搜索场景固定 200ms
 * @returns 延迟后的值；`value` 变化后经过 `delayMs` 才更新
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}

/** 搜索防抖的固定延迟（ms），与 UI 设计 §6.17 一致 */
export const SEARCH_DEBOUNCE_MS = 200;
