import { PanelLeftClose, PanelLeftOpen, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { useId } from 'react';

import { IconButton } from '@/ui/common/primitives';

/** 侧边栏文案常量 */
export const SIDEBAR_LABELS = {
  ariaLabel: '侧边栏',
  brand: 'Video Hub',
  toggleCollapse: '折叠侧边栏',
  toggleExpand: '展开侧边栏',
  settings: '我的',
  sourcesSection: '源',
} as const;

/** lg 断点侧栏宽度（px） */
export const SIDEBAR_WIDTH = 264;

/** md 断点折叠态宽度（px） */
export const SIDEBAR_COLLAPSED_WIDTH = 64;

export interface SidebarProps {
  /** 是否折叠（md 断点可折叠） */
  collapsed: boolean;
  /** 折叠/展开回调 */
  onToggleCollapsed: () => void;
  /** 源输入区 */
  sourceInput: ReactNode;
  /** 源列表区 */
  sourceList: ReactNode;
  /**
   * 搜索框（**可选**）。
   *
   * 传 `undefined` 时不渲染「搜索」区块 —— 搜索框改为由 `AppShell` 的
   * `listArea` 槽位单实例承载，避免 `Sidebar` 与 `TopBar` 同时挂载导致
   * 出现 2 个 `role="searchbox"`（E2E strict mode violation）。
   */
  searchBox?: ReactNode;
  /** 筛选面板 */
  filterPanel: ReactNode;
  /** 进入「我的」页 */
  onOpenSettings: () => void;
}

/**
 * 桌面侧边栏。
 *
 * **区块顺序（UI 设计 §6.9）**：① 品牌头 → ② SourceInput → ③ 源列表 →
 * ④ SearchBox → ⑤ FilterPanel（折叠区）→ ⑥ 底部设置入口。
 *
 * **无障碍**：`<aside aria-label="侧边栏">`；区块用 `<section aria-labelledby>`；
 * 折叠按钮 `aria-expanded` + `aria-controls`。
 *
 * **硬约束**：独立滚动（`overflow-y-auto`）；折叠态下焦点环需 `overflow: visible`
 * 不被裁切。
 *
 * @param props 折叠状态与各区块节点
 */
export function Sidebar({
  collapsed,
  onToggleCollapsed,
  sourceInput,
  sourceList,
  searchBox,
  filterPanel,
  onOpenSettings,
}: SidebarProps): ReactNode {
  const contentId = useId();
  const sourcesSectionId = useId();

  // 折叠态（md 断点）：仅 4 个 IconButton
  if (collapsed) {
    return (
      <aside
        aria-label={SIDEBAR_LABELS.ariaLabel}
        className="hidden h-full shrink-0 flex-col items-center gap-2 overflow-visible border-r border-[var(--gvh-border)] bg-[var(--gvh-surface)] py-3 md:flex"
        style={{ width: `${SIDEBAR_COLLAPSED_WIDTH}px` }}
      >
        <IconButton
          icon={<PanelLeftOpen size={20} strokeWidth={2} aria-hidden="true" />}
          label={SIDEBAR_LABELS.toggleExpand}
          aria-expanded={false}
          aria-controls={contentId}
          onClick={onToggleCollapsed}
        />
        {/* 当前源以 24px 圆点指示 */}
        <span
          aria-hidden="true"
          className="my-2 h-6 w-6 rounded-full bg-[var(--gvh-brand)]"
        />
        <span className="flex-1" />
        <IconButton
          icon={<Settings size={20} strokeWidth={2} aria-hidden="true" />}
          label={SIDEBAR_LABELS.settings}
          onClick={onOpenSettings}
        />
      </aside>
    );
  }

  return (
    <aside
      aria-label={SIDEBAR_LABELS.ariaLabel}
      id={contentId}
      className="hidden h-full shrink-0 flex-col gap-5 overflow-y-auto border-r border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-4 md:flex"
      style={{ width: `${SIDEBAR_WIDTH}px` }}
    >
      {/* ① 品牌头 */}
      <header className="flex h-11 shrink-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="h-6 w-6 shrink-0 rounded-md bg-[var(--gvh-brand)]"
        />
        <span className="min-w-0 flex-1 truncate text-[16px] font-semibold text-[var(--gvh-text)]">
          {SIDEBAR_LABELS.brand}
        </span>
        <IconButton
          icon={<PanelLeftClose size={20} strokeWidth={2} aria-hidden="true" />}
          label={SIDEBAR_LABELS.toggleCollapse}
          aria-expanded
          aria-controls={contentId}
          onClick={onToggleCollapsed}
        />
      </header>

      {/* ② 源输入 */}
      <section aria-label="添加源">{sourceInput}</section>

      {/* ③ 源列表 */}
      <section aria-labelledby={sourcesSectionId}>
        <span id={sourcesSectionId} className="sr-only">
          {SIDEBAR_LABELS.sourcesSection}
        </span>
        {sourceList}
      </section>

      {/*
        ④ 搜索（可选）：单实例化后由 `AppShell` 的 `listArea` 槽位承载。
        用 `!= null` 同时排除 `undefined` 与显式 `null` ——
        否则调用方传 `searchBox={null}` 会留下一个空的 `<section aria-label="搜索">`。
      */}
      {searchBox != null ? <section aria-label="搜索">{searchBox}</section> : null}

      {/* ⑤ 筛选（折叠区） */}
      <section aria-label="筛选">{filterPanel}</section>

      {/* ⑥ 底部设置入口 */}
      <footer className="mt-auto flex shrink-0 items-center gap-2 border-t border-[var(--gvh-border)] pt-3">
        <IconButton
          icon={<Settings size={20} strokeWidth={2} aria-hidden="true" />}
          label={SIDEBAR_LABELS.settings}
          onClick={onOpenSettings}
        />
        <span className="text-[14px] leading-[20px] text-[var(--gvh-text-secondary)]">
          {SIDEBAR_LABELS.settings}
        </span>
      </footer>
    </aside>
  );
}
