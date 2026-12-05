import { Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { IconButton } from '@/ui/common/primitives';

/** 搜索框文案常量 */
export const SEARCH_LABELS = {
  ariaLabel: '搜索视频',
  placeholder: '搜索标题或标签',
  clear: '清空搜索',
  shortcutHint: '/',
  hitCountTemplate: (hit: number, total: number): string => `${hit} / ${total}`,
} as const;

/** 输入框最大长度（UI 设计 §6.17） */
const MAX_QUERY_LENGTH = 100;

export interface SearchBoxProps {
  /** 当前查询词（立即受控） */
  query: string;
  /** 查询词变化回调 */
  onQueryChange: (query: string) => void;
  /** 命中数 */
  hitCount: number;
  /** 总数 */
  totalCount: number;
  /** 是否为安卓端（决定尺寸与是否渲染快捷键提示） */
  isMobile: boolean;
  /** 是否显示命中计数（侧栏内显示；TopBar 内由外部标题行承载） */
  showHitCount?: boolean;
  /** 额外 className */
  className?: string;
}

/**
 * 搜索框。
 *
 * **无障碍**：`role="searchbox"` + `aria-label` + `aria-describedby` 指向命中计数；
 * 命中计数 `aria-live="polite"`，且只在**防抖后**的 `hitCount` 变化时更新，
 * 避免逐字符播报（UI 设计 §6.17）。
 *
 * **快捷键**：`/` 聚焦输入框（由 `useKeyboardShortcuts` 在 App 层注册，
 * 本组件通过 `data-search-input` 暴露选择器）。输入框聚焦时快捷键不触发。
 *
 * @param props 查询词、计数与回调
 */
export function SearchBox({
  query,
  onQueryChange,
  hitCount,
  totalCount,
  isMobile,
  showHitCount = true,
  className = '',
}: SearchBoxProps): ReactNode {
  const inputId = useId();
  const hitCountId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  /**
   * 本地草稿：输入框**立即**反映用户键入，不等父级重渲染。
   *
   * ## 为什么需要（修复 E2E-A-05 吞字）
   *
   * 原实现是纯受控 `value={query}`。`query` 来自 store，`onChange → setQuery`
   * 再经 React 重渲染回写输入框。当连续快速键入（`page.keyboard.type('test')`
   * 零延迟连发 4 次）时，若下一次按键先于上一次的重渲染提交，React 会用**陈旧的
   * `query`** 覆写 DOM value，把已键入的字符冲掉 —— 实测稳定卡在首字符 `"t"`，
   * 8 次重复运行 5 通过 / 3 失败（典型竞态，非确定性）。
   *
   * 改为「本地草稿 + 外部变更同步」：键入时先写本地 state（同步生效），
   * 只有当 `query` 相对**上次由本组件发出的值**发生变化时，才视为外部改动
   * （清空按钮、切换源等）并回灌草稿。这样既不丢字，也不破坏外部控制。
   */
  const [draft, setDraft] = useState(query);
  /** 上次由本组件发出的值，用于区分「外部改动」与「自己刚发出的回声」 */
  const emittedRef = useRef(query);

  useEffect(() => {
    if (query !== emittedRef.current) {
      emittedRef.current = query;
      setDraft(query);
    }
  }, [query]);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>): void => {
      const next = event.target.value.slice(0, MAX_QUERY_LENGTH);
      setDraft(next);
      emittedRef.current = next;
      onQueryChange(next);
    },
    [onQueryChange],
  );

  const handleClear = useCallback((): void => {
    setDraft('');
    emittedRef.current = '';
    onQueryChange('');
    // 清空后焦点回到输入框（UI 设计 §6.17）
    inputRef.current?.focus();
  }, [onQueryChange]);

  // `/` 快捷键聚焦：监听全局 keydown，但输入框聚焦时不处理
  useEffect(() => {
    if (isMobile) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== '/') {
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobile]);

  const isEmpty = draft.length === 0;
  const heightClass = isMobile ? 'h-touch' : 'h-10';

  return (
    <search role="search" className={`w-full ${className}`.trim()}>
      <div className="relative flex items-center">
        <Search
          size={18}
          strokeWidth={2}
          aria-hidden="true"
          className="pointer-events-none absolute left-3 text-[var(--gvh-text-muted)]"
        />
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          role="searchbox"
          inputMode="search"
          enterKeyHint="search"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          maxLength={MAX_QUERY_LENGTH}
          data-search-input=""
          aria-label={SEARCH_LABELS.ariaLabel}
          aria-describedby={showHitCount ? hitCountId : undefined}
          placeholder={SEARCH_LABELS.placeholder}
          value={draft}
          onChange={handleChange}
          className={`w-full min-w-0 ${heightClass} rounded-lg border border-[var(--gvh-border-control)] bg-[var(--gvh-surface-2)] pl-9 pr-11 text-[14px] leading-[20px] text-[var(--gvh-text)] placeholder:text-[var(--gvh-text-muted)] focus:border-[var(--gvh-brand)] focus:outline-none focus:shadow-[var(--gvh-focus-ring)]`}
        />

        {/* 清除按钮（非空时）/ 快捷键提示（空且桌面端） */}
        <div className="absolute right-1 flex items-center">
          {isEmpty && !isMobile ? (
            <kbd
              aria-hidden="true"
              className="pointer-events-none flex h-5 w-5 items-center justify-center rounded-[4px] bg-[var(--gvh-surface-3)] text-[12px] text-[var(--gvh-text-muted)]"
            >
              {SEARCH_LABELS.shortcutHint}
            </kbd>
          ) : null}
          {!isEmpty ? (
            <IconButton
              icon={<X size={16} strokeWidth={2} aria-hidden="true" />}
              label={SEARCH_LABELS.clear}
              onClick={handleClear}
              className="rounded-full"
            />
          ) : null}
        </div>
      </div>

      {showHitCount ? (
        <p
          id={hitCountId}
          aria-live="polite"
          className="mt-1 text-[12px] leading-[16px] tabular-nums text-[var(--gvh-text-muted)]"
        >
          {SEARCH_LABELS.hitCountTemplate(hitCount, totalCount)}
        </p>
      ) : null}
    </search>
  );
}
