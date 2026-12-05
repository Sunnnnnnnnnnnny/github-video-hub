import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Layers,
  MoreVertical,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useState } from 'react';

import { IconButton, Spinner } from '@/ui/common/primitives';
import type { SourceEntry } from '@/domain/types';

/** 源列表文案常量 */
export const SOURCE_LIST_LABELS = {
  allSources: '全部源',
  sectionTitle: '源',
  quotaTemplate: (count: number, max: number): string => `${count} / ${max}`,
  loading: '加载中…',
  staleSuffix: '数据可能已过期',
  videoCountTemplate: (count: number): string => `${count} 个视频`,
  more: '更多操作',
  menuRetry: '重试',
  menuDetail: '查看详情',
  menuCopyUrl: '复制源地址',
  menuDelete: '删除',
  menuCurrentFormat: (format: string): string => `当前形态：${format}`,
  menuSwitchFormat: (format: string): string => `切换为 ${format}`,
} as const;

/** 源数量上限（PRD F-11） */
const MAX_SOURCES = 20;

/** loadStatus → 16px 状态图标 */
function renderStatusIcon(entry: SourceEntry): ReactNode {
  switch (entry.loadStatus) {
    case 'loading':
      return <Spinner size={16} />;
    case 'success':
      return (
        <CircleCheck
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[var(--gvh-success)]"
        />
      );
    case 'error':
      return (
        <CircleAlert
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[var(--gvh-danger)]"
        />
      );
    case 'idle':
    default:
      return (
        <CircleHelp
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[var(--gvh-text-muted)]"
        />
      );
  }
}

export interface SourceListProps {
  /** 源条目列表 */
  entries: readonly SourceEntry[];
  /** 当前激活源 id；`'ALL'` 表示全部源 */
  activeSourceId: string | 'ALL' | null;
  /** 全部源的视频总数 */
  allVideoCount: number;
  /** 用户源数量（不含示例，用于配额显示） */
  userSourceCount: number;
  /** 切换激活源 */
  onSelectSource: (id: string | 'ALL') => void;
  /** 重试加载 */
  onRetry: (sourceId: string) => void;
  /** 查看详情 */
  onViewDetail: (sourceId: string) => void;
  /** 复制源地址 */
  onCopyUrl: (sourceId: string) => void;
  /** 切换形态 */
  onSwitchFormat: (sourceId: string, entryName: string) => void;
  /** 删除源（调用方负责弹 ConfirmDialog） */
  onDelete: (sourceId: string) => void;
}

/**
 * 源列表（含「全部源」入口）。
 *
 * **无障碍**：`<ul role="list">` + `<li>`；当前源 `aria-current="true"`；
 * 更多按钮 `aria-haspopup="menu"` + `aria-expanded`；菜单 `role="menu"` +
 * `role="menuitem"`。
 *
 * **安全**：owner / repo / path / notice 一律纯文本渲染，不渲染 `<a href>`。
 *
 * @param props 源条目与各动作回调
 */
export function SourceList({
  entries,
  activeSourceId,
  allVideoCount,
  userSourceCount,
  onSelectSource,
  onRetry,
  onViewDetail,
  onCopyUrl,
  onSwitchFormat,
  onDelete,
}: SourceListProps): ReactNode {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const toggleMenu = useCallback((sourceId: string): void => {
    setOpenMenuId((current) => (current === sourceId ? null : sourceId));
  }, []);

  const closeMenu = useCallback((): void => {
    setOpenMenuId(null);
  }, []);

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-[12px] leading-[16px] font-medium uppercase tracking-[0.04em] text-[var(--gvh-text-muted)]">
          {SOURCE_LIST_LABELS.sectionTitle}
        </h2>
        <span className="text-[12px] leading-[16px] tabular-nums text-[var(--gvh-text-muted)]">
          {SOURCE_LIST_LABELS.quotaTemplate(userSourceCount, MAX_SOURCES)}
        </span>
      </div>

      <ul role="list" className="space-y-1">
        {/* 「全部源」入口 */}
        <li>
          <button
            type="button"
            aria-current={activeSourceId === 'ALL' ? 'true' : undefined}
            onClick={() => onSelectSource('ALL')}
            className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 text-left focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring-inset)] ${
              activeSourceId === 'ALL'
                ? 'border-l-[3px] border-l-[var(--gvh-brand)] bg-[var(--gvh-brand-soft)]'
                : 'hover:bg-[var(--gvh-surface-2)]'
            }`}
          >
            <Layers
              size={20}
              strokeWidth={2}
              aria-hidden="true"
              className="shrink-0 text-[var(--gvh-text-secondary)]"
            />
            <span className="min-w-0 flex-1 truncate text-[14px] leading-[20px] text-[var(--gvh-text)]">
              {SOURCE_LIST_LABELS.allSources}
            </span>
            <span className="shrink-0 text-[12px] leading-[16px] tabular-nums text-[var(--gvh-text-muted)]">
              {allVideoCount}
            </span>
          </button>
        </li>

        {entries.map((entry) => {
          const sourceId = entry.source.sourceId;
          const isActive = sourceId === activeSourceId;
          const isMenuOpen = openMenuId === sourceId;
          const isError = entry.loadStatus === 'error';

          return (
            <li key={sourceId} className="relative">
              <div
                className={`flex min-h-[64px] items-center gap-3 rounded-xl px-3 ${
                  isError ? 'bg-[rgba(248,113,113,0.08)]' : ''
                } ${
                  isActive
                    ? 'border-l-[3px] border-l-[var(--gvh-brand)] bg-[var(--gvh-brand-soft)]'
                    : 'hover:bg-[var(--gvh-surface-2)]'
                }`}
              >
                <button
                  type="button"
                  aria-current={isActive ? 'true' : undefined}
                  aria-busy={entry.loadStatus === 'loading' ? 'true' : undefined}
                  onClick={() => onSelectSource(sourceId)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring-inset)]"
                >
                  <span className="shrink-0">{renderStatusIcon(entry)}</span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-[14px] leading-[20px] font-semibold ${
                        isActive ? 'text-[var(--gvh-brand)]' : 'text-[var(--gvh-text)]'
                      }`}
                    >
                      {entry.source.owner}/{entry.source.repo}
                    </span>
                    <span className="block truncate text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">
                      {isError && entry.error !== null
                        ? entry.error.message
                        : entry.loadStatus === 'loading'
                          ? SOURCE_LIST_LABELS.loading
                          : `${entry.source.path.length > 0 ? `${entry.source.path} · ` : ''}${entry.source.format} · ${SOURCE_LIST_LABELS.videoCountTemplate(entry.videos.length)}`}
                      {entry.stale ? (
                        <span className="text-[var(--gvh-warning)]">
                          {' '}
                          · {SOURCE_LIST_LABELS.staleSuffix}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>

                <IconButton
                  icon={<MoreVertical size={20} strokeWidth={2} aria-hidden="true" />}
                  label={SOURCE_LIST_LABELS.more}
                  aria-haspopup="menu"
                  aria-expanded={isMenuOpen}
                  onClick={() => toggleMenu(sourceId)}
                />
              </div>

              {isMenuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-[30] mt-1 w-[200px] rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface-2)] py-1 shadow-[var(--gvh-shadow-md)]"
                >
                  {entry.alternatives.length > 0 ? (
                    <>
                      <p className="px-3 py-1.5 text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">
                        {SOURCE_LIST_LABELS.menuCurrentFormat(entry.source.format)}
                      </p>
                      {entry.alternatives.map((alt) => (
                        <MenuItem
                          key={alt.entryName}
                          label={SOURCE_LIST_LABELS.menuSwitchFormat(alt.format)}
                          onClick={() => {
                            onSwitchFormat(sourceId, alt.entryName);
                            closeMenu();
                          }}
                        />
                      ))}
                    </>
                  ) : null}

                  {isError ? (
                    <MenuItem
                      label={SOURCE_LIST_LABELS.menuRetry}
                      onClick={() => {
                        onRetry(sourceId);
                        closeMenu();
                      }}
                    />
                  ) : null}

                  <MenuItem
                    label={SOURCE_LIST_LABELS.menuDetail}
                    onClick={() => {
                      onViewDetail(sourceId);
                      closeMenu();
                    }}
                  />
                  <MenuItem
                    label={SOURCE_LIST_LABELS.menuCopyUrl}
                    onClick={() => {
                      onCopyUrl(sourceId);
                      closeMenu();
                    }}
                  />
                  <MenuItem
                    label={SOURCE_LIST_LABELS.menuDelete}
                    danger
                    onClick={() => {
                      onDelete(sourceId);
                      closeMenu();
                    }}
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface MenuItemProps {
  /** 菜单项文字 */
  label: string;
  /** 点击回调 */
  onClick: () => void;
  /** 是否为危险操作 */
  danger?: boolean;
}

/**
 * 单个菜单项（高 40px）。
 *
 * @param props 文字、回调与危险标记
 */
function MenuItem({ label, onClick, danger = false }: MenuItemProps): ReactNode {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex min-h-[40px] w-full items-center px-3 text-left text-[14px] leading-[20px] hover:bg-[var(--gvh-surface-3)] focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring-inset)] ${
        danger ? 'text-[var(--gvh-danger)]' : 'text-[var(--gvh-text)]'
      }`}
    >
      {label}
    </button>
  );
}
