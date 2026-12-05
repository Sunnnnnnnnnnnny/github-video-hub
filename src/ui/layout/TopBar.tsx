import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';

import { IconButton } from '@/ui/common/primitives';

/** 顶部栏文案常量 */
export const TOP_BAR_LABELS = {
  addSource: '添加源',
  appName: 'Video Hub',
} as const;

export interface TopBarProps {
  /**
   * 搜索框节点（搜索优先，占据主宽度）。
   *
   * **可选**：搜索框改为由 `AppShell` 的 `listArea` 槽位单实例承载后，
   * 此处传 `undefined`，避免与 `Sidebar` 同时挂载产生 2 个 `role="searchbox"`。
   * 省略时仍保留 `flex-1` 占位，保证「添加源」按钮贴右。
   */
  searchBox?: ReactNode;
  /** 「添加源」按钮回调（打开 BottomSheet 内的 SourceInput） */
  onAddSource: () => void;
  /** 软键盘是否弹出 */
  keyboardOpen?: boolean;
}

/**
 * 安卓顶部栏。
 *
 * **主理人裁决新增组件**（架构 §11.1 文件树漏了它，UI 设计需要）。
 *
 * **搜索优先**：搜索框占据主宽度（`flex-1 min-w-0`），
 * 右侧仅一个「添加源」IconButton（点击打开 BottomSheet 内的 `SourceInput`）。
 * `SourceInput` 在「源」页顶部常驻，不在此处重复渲染。
 *
 * **硬约束**：
 * - `sticky top-0`，高 56px + `padding-top: var(--safe-top)`
 * - 「添加源」IconButton 命中区 44×44
 *
 * @param props 搜索框节点与添加源回调
 */
export function TopBar({ searchBox, onAddSource, keyboardOpen = false }: TopBarProps): ReactNode {
  return (
    <header
      data-kb={keyboardOpen ? 'open' : undefined}
      className="sticky top-0 z-[10] flex shrink-0 items-center gap-2 border-b border-[var(--gvh-border)] bg-[var(--gvh-surface)] px-3 pb-2 pt-[calc(var(--safe-top)+8px)] md:hidden"
    >
      {/* 省略 searchBox 时保留 flex-1 占位，保证「添加源」按钮贴右 */}
      <div className="min-w-0 flex-1">{searchBox ?? null}</div>
      <IconButton
        icon={<Plus size={20} strokeWidth={2} aria-hidden="true" />}
        label={TOP_BAR_LABELS.addSource}
        onClick={onAddSource}
      />
    </header>
  );
}
