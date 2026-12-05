import {
  CircleCheck,
  Film,
  FilterX,
  FolderPlus,
  Layers,
  SearchX,
  ServerCrash,
  TriangleAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';

import { Button, IconButton } from '@/ui/common/primitives';
import { ERROR_ACTION_LABELS } from '@/error/errorCatalog';
import type { ErrorAction, ErrorCode, PresentedError, RejectedItem } from '@/domain/types';

/**
 * 空态 / 骨架屏 / 错误态文案常量（架构 §6.7：本文件顶部集中管理）。
 *
 * i18n 预留：以 `as const` 对象组织。
 */
export const LIST_LABELS = {
  loadingAriaLabel: '正在加载视频列表',
  emptyNoSourceTitle: '还没有添加视频源',
  emptyNoSourceDesc: '粘贴 GitHub 仓库或文件链接即可开始',
  emptyNoSourcePrimary: '添加源',
  emptyNoSourceSecondary: '加载示例源',
  emptyNoVideoTitle: '未找到可播放的视频',
  emptyNoVideoDetail: '查看解析详情',
  emptyNoVideoSecondary: '加载示例源',
  emptySearchTitle: '没有匹配的视频',
  emptySearchDescPrefix: '关键词：',
  emptySearchPrimary: '清空搜索',
  emptyFilterTitle: '没有符合筛选条件的视频',
  emptyFilterDescPrefix: '已应用',
  emptyFilterDescSuffix: '个筛选条件',
  emptyFilterPrimary: '重置筛选',
  emptyNoUsableSourceTitle: '还没有可用的源',
  emptyNoUsableSourceDesc: '现有源均加载失败',
  emptyNoUsableSourcePrimary: '管理源',
  emptyNoUsableSourceSecondary: '加载示例源',
  errorCodePrefix: '错误码',
  noRejected: '没有被跳过的条目',
  parseDetailTitle: '解析详情',
  parseDetailClose: '关闭',
  rawDataSummary: '原始数据',
  truncated: '…（已截断）',
  sampleStaticNotice:
    '内置示例源暂时无法加载。你可以稍后重试，或先粘贴任意 GitHub 仓库链接继续使用。',
  staleNotice: '数据可能已过期（GitHub 访问受限）',
  staleRetry: '重试',
} as const;

/**
 * 错误动作 → 按钮变体。
 *
 * **文案一律取自 `errorCatalog` 的 `ERROR_ACTION_LABELS`**（本组件不硬编码），
 * 此处只负责决定按钮的视觉变体与是否渲染。
 */
const ACTION_VARIANTS: Readonly<
  Record<ErrorAction, 'primary' | 'secondary' | 'danger' | null>
> = {
  retry: 'primary',
  load_sample: 'secondary',
  copy_diagnostic: 'secondary',
  view_detail: 'secondary',
  delete_source: 'danger',
  check_link: 'secondary',
  manage_sources: 'secondary',
  view_rejected: 'secondary',
  copy_url: 'secondary',
  copy_source_url: 'secondary',
  view_supported_formats: 'secondary',
  dismiss: null,
};

/** 单条 `raw` 序列化后的字符上限（UI 设计 §6.16.4） */
const RAW_TRUNCATE_LIMIT = 2000;

/** 错误码 → 图标（UI 设计 §6.16.3） */
function resolveErrorIcon(code: ErrorCode): ReactNode {
  if (code === 'GVH-E-01') {
    return <WifiOff size={48} strokeWidth={2} aria-hidden="true" />;
  }
  if (code === 'GVH-E-00') {
    return <ServerCrash size={48} strokeWidth={2} aria-hidden="true" />;
  }
  return <TriangleAlert size={48} strokeWidth={2} aria-hidden="true" />;
}

export interface ListSkeletonProps {
  /** 网格列数（决定骨架数量 = lanes × 3） */
  lanes: number;
  /** 行数，默认 3 */
  rows?: number;
  /** 单张骨架高度（px），与真实卡片一致 */
  cardHeight: number;
}

/**
 * 列表骨架屏。
 *
 * 数量 = `lanes × rows`（桌面最多 5×3=15 张；安卓 2×3=6 张；base 1×4=4 张）。
 * 动效 shimmer（1400ms linear），`prefers-reduced-motion` 下由全局 CSS 归零。
 *
 * @param props 列数、行数与卡片高度
 */
export function ListSkeleton({ lanes, rows = 3, cardHeight }: ListSkeletonProps): ReactNode {
  const count = Math.max(1, lanes) * Math.max(1, rows);
  const items = Array.from({ length: count }, (_, index) => index);

  return (
    <div
      aria-busy="true"
      aria-label={LIST_LABELS.loadingAriaLabel}
      className="grid gap-4 p-4"
      style={{ gridTemplateColumns: `repeat(${Math.max(1, lanes)}, minmax(0, 1fr))` }}
    >
      {items.map((index) => (
        <div
          key={index}
          aria-hidden="true"
          className="rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)] overflow-hidden"
          style={{ height: `${cardHeight}px` }}
        >
          <div className="aspect-video w-full bg-[var(--gvh-surface-2)] animate-pulse motion-reduce:animate-none" />
          <div className="p-3 space-y-2">
            <div className="h-3 w-full rounded bg-[var(--gvh-surface-2)] animate-pulse motion-reduce:animate-none" />
            <div className="h-3 w-[70%] rounded bg-[var(--gvh-surface-2)] animate-pulse motion-reduce:animate-none" />
            <div className="h-2.5 w-[50%] rounded bg-[var(--gvh-surface-2)] animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** 空态变体（UI 设计 §6.16.2 的四类 + 「全部源无可用源」） */
export type EmptyVariant = 'no-source' | 'no-video' | 'search' | 'filter' | 'no-usable-source';

export interface EmptyStateProps {
  /** 空态变体 */
  variant: EmptyVariant;
  /** 搜索词（`search` 变体使用，纯文本渲染） */
  query?: string;
  /** 筛选条件数量（`filter` 变体使用） */
  filterCount?: number;
  /** 前 5 条拒绝原因（`no-video` 变体使用） */
  rejectedReasons?: readonly string[];
  /** 「添加源」回调 */
  onAddSource?: () => void;
  /** 「加载示例源」回调 */
  onLoadSample?: () => void;
  /** 「清空搜索」回调 */
  onClearSearch?: () => void;
  /** 「重置筛选」回调 */
  onResetFilters?: () => void;
  /** 「查看解析详情」回调 */
  onViewDetail?: () => void;
  /** 「管理源」回调 */
  onManageSources?: () => void;
}

/**
 * 列表空态。
 *
 * `role="status"` + `aria-live="polite"`，让读屏在列表由非空变空时播报。
 * 所有来自仓库的文本（query / rejectedReasons）一律纯文本渲染。
 *
 * @param props 变体与各动作回调
 */
export function EmptyState({
  variant,
  query = '',
  filterCount = 0,
  rejectedReasons = [],
  onAddSource,
  onLoadSample,
  onClearSearch,
  onResetFilters,
  onViewDetail,
  onManageSources,
}: EmptyStateProps): ReactNode {
  const config = resolveEmptyConfig(variant);

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex max-w-[320px] flex-col items-center gap-3 py-10 text-center"
    >
      <div className="text-[var(--gvh-text-muted)]">{config.icon}</div>
      <h2 className="text-[20px] leading-[28px] font-semibold text-[var(--gvh-text)]">
        {config.title}
      </h2>

      {config.showQuery ? (
        <p className="text-[14px] leading-[20px] text-[var(--gvh-text-secondary)]">
          {LIST_LABELS.emptySearchDescPrefix}
          {query}
        </p>
      ) : null}

      {config.showFilterCount ? (
        <p className="text-[14px] leading-[20px] text-[var(--gvh-text-secondary)]">
          {LIST_LABELS.emptyFilterDescPrefix} {filterCount} {LIST_LABELS.emptyFilterDescSuffix}
        </p>
      ) : null}

      {config.description !== null ? (
        <p className="text-[14px] leading-[20px] text-[var(--gvh-text-secondary)]">
          {config.description}
        </p>
      ) : null}

      {config.showRejected && rejectedReasons.length > 0 ? (
        <ul className="w-full space-y-1 text-left">
          {rejectedReasons.slice(0, 5).map((reason, index) => (
            <li
              key={index}
              className="truncate text-[12px] leading-[16px] text-[var(--gvh-text-muted)]"
            >
              {reason}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-2 flex w-full flex-col gap-2">
        {config.primary !== null && config.primaryHandler !== null ? (
          <Button
            variant="primary"
            className="min-w-[160px]"
            onClick={config.primaryHandler({ onAddSource, onClearSearch, onResetFilters, onManageSources, onViewDetail })}
          >
            {config.primary}
          </Button>
        ) : null}
        {config.secondary !== null && config.secondaryHandler !== null ? (
          <Button
            variant="secondary"
            className="min-w-[160px]"
            onClick={config.secondaryHandler({ onLoadSample, onViewDetail })}
          >
            {config.secondary}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

interface EmptyConfig {
  icon: ReactNode;
  title: string;
  description: string | null;
  showQuery: boolean;
  showFilterCount: boolean;
  showRejected: boolean;
  primary: string | null;
  secondary: string | null;
  primaryHandler: ((handlers: PrimaryHandlers) => (() => void) | undefined) | null;
  secondaryHandler: ((handlers: SecondaryHandlers) => (() => void) | undefined) | null;
}

interface PrimaryHandlers {
  onAddSource?: () => void;
  onClearSearch?: () => void;
  onResetFilters?: () => void;
  onManageSources?: () => void;
  onViewDetail?: () => void;
}

interface SecondaryHandlers {
  onLoadSample?: () => void;
  onViewDetail?: () => void;
}

function resolveEmptyConfig(variant: EmptyVariant): EmptyConfig {
  const base: EmptyConfig = {
    icon: <FolderPlus size={48} strokeWidth={2} aria-hidden="true" />,
    title: '',
    description: null,
    showQuery: false,
    showFilterCount: false,
    showRejected: false,
    primary: null,
    secondary: null,
    primaryHandler: null,
    secondaryHandler: null,
  };

  switch (variant) {
    case 'no-source':
      return {
        ...base,
        icon: <FolderPlus size={48} strokeWidth={2} aria-hidden="true" />,
        title: LIST_LABELS.emptyNoSourceTitle,
        description: LIST_LABELS.emptyNoSourceDesc,
        primary: LIST_LABELS.emptyNoSourcePrimary,
        primaryHandler: (h) => h.onAddSource,
        secondary: LIST_LABELS.emptyNoSourceSecondary,
        secondaryHandler: (h) => h.onLoadSample,
      };
    case 'no-video':
      return {
        ...base,
        icon: <Film size={48} strokeWidth={2} aria-hidden="true" />,
        title: LIST_LABELS.emptyNoVideoTitle,
        showRejected: true,
        primary: LIST_LABELS.emptyNoVideoDetail,
        primaryHandler: (h) => h.onViewDetail,
        secondary: LIST_LABELS.emptyNoVideoSecondary,
        secondaryHandler: (h) => h.onLoadSample,
      };
    case 'search':
      return {
        ...base,
        icon: <SearchX size={48} strokeWidth={2} aria-hidden="true" />,
        title: LIST_LABELS.emptySearchTitle,
        showQuery: true,
        primary: LIST_LABELS.emptySearchPrimary,
        primaryHandler: (h) => h.onClearSearch,
      };
    case 'filter':
      return {
        ...base,
        icon: <FilterX size={48} strokeWidth={2} aria-hidden="true" />,
        title: LIST_LABELS.emptyFilterTitle,
        showFilterCount: true,
        primary: LIST_LABELS.emptyFilterPrimary,
        primaryHandler: (h) => h.onResetFilters,
      };
    case 'no-usable-source':
      return {
        ...base,
        icon: <Layers size={48} strokeWidth={2} aria-hidden="true" />,
        title: LIST_LABELS.emptyNoUsableSourceTitle,
        description: LIST_LABELS.emptyNoUsableSourceDesc,
        primary: LIST_LABELS.emptyNoUsableSourcePrimary,
        primaryHandler: (h) => h.onManageSources,
        secondary: LIST_LABELS.emptyNoUsableSourceSecondary,
        secondaryHandler: (h) => h.onLoadSample,
      };
    default:
      return base;
  }
}

export interface LoadErrorStateProps {
  /** 已填充占位符的错误（来自 `errorCatalog.presentError`） */
  error: PresentedError;
  /** 动作回调；未提供的动作不渲染按钮 */
  onAction?: (action: ErrorAction) => void;
  /** 示例源也失败时展示静态兜底说明（AC-63，永不空白） */
  showStaticNotice?: boolean;
}

/**
 * 源加载失败态。
 *
 * 标题与文案**全部来自 `errorCatalog`**（本组件不硬编码错误提示）。
 * `role="alert"` 让读屏立即播报。
 *
 * @param props 已呈现的错误与动作回调
 */
export function LoadErrorState({
  error,
  onAction,
  showStaticNotice = false,
}: LoadErrorStateProps): ReactNode {
  const actions = error.actions
    .map((action) => ({ action, variant: ACTION_VARIANTS[action] }))
    .filter(
      (entry): entry is { action: ErrorAction; variant: 'primary' | 'secondary' | 'danger' } =>
        entry.variant !== null,
    );

  return (
    <div
      role="alert"
      className="mx-auto flex max-w-[320px] flex-col items-center gap-3 py-10 text-center"
    >
      <div className="text-[var(--gvh-danger)]">{resolveErrorIcon(error.code)}</div>
      <h2 className="text-[20px] leading-[28px] font-semibold text-[var(--gvh-text)]">
        {error.title}
      </h2>
      <p className="line-clamp-4 text-[14px] leading-[20px] text-[var(--gvh-text-secondary)]">
        {error.message}
      </p>
      <p className="text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">
        {LIST_LABELS.errorCodePrefix} {error.code}
      </p>

      {showStaticNotice ? (
        <p className="text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
          {LIST_LABELS.sampleStaticNotice}
        </p>
      ) : null}

      {actions.length > 0 ? (
        <div className="mt-2 flex w-full flex-col gap-2">
          {actions.map(({ action, variant }) => (
            <Button
              key={action}
              variant={variant}
              className="min-w-[160px]"
              onClick={() => onAction?.(action)}
            >
              {ERROR_ACTION_LABELS[action]}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export interface StaleNoticeProps {
  /** 「重试」回调 */
  onRetry?: () => void;
}

/**
 * 限流降级信息条（`stale === true` 时显示，40px 高）。
 *
 * @param props 重试回调
 */
export function StaleNotice({ onRetry }: StaleNoticeProps): ReactNode {
  return (
    <div
      role="status"
      className="flex min-h-[40px] items-center gap-2 border-l-[3px] border-l-[var(--gvh-warning)] bg-[var(--gvh-warning-soft)] px-3"
    >
      <TriangleAlert
        size={16}
        strokeWidth={2}
        aria-hidden="true"
        className="shrink-0 text-[var(--gvh-warning)]"
      />
      <span className="flex-1 text-[12px] leading-[16px] text-[var(--gvh-text)]">
        {LIST_LABELS.staleNotice}
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-touch min-w-touch px-2 text-[12px] leading-[16px] text-[var(--gvh-brand)] focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring-inset)]"
      >
        {LIST_LABELS.staleRetry}
      </button>
    </div>
  );
}

export interface ParseDetailPanelProps {
  /** 是否打开 */
  open: boolean;
  /** 关闭回调 */
  onClose: () => void;
  /** 条目总数 */
  total: number;
  /** 被跳过的条目 */
  rejected: readonly RejectedItem[];
  /** 警告列表 */
  warnings: readonly string[];
  /** 被忽略的链接数量 */
  ignoredCount: number;
  /**
   * 其中「是视频但格式不支持」的数量（主理人裁决 2 的两分法）。
   *
   * 裁决后 `.flv` / `.mpd` 等**同时**计入 `rejected[]` 与 `ignoredCount`，
   * 两个集合**不再互斥**。若调用方能提供该值，副标题会分项展示；
   * 未提供时使用中性措辞，**不谎称**两个数字互斥。
   */
  unsupportedFormatCount?: number;
}

/**
 * 解析详情面板（PRD F-04、AC-15、AC-29）。
 *
 * **安全硬约束**：
 * - `raw` 一律 `JSON.stringify` 后作为 **React 文本节点**渲染
 * - **禁止** `innerHTML` / `dangerouslySetInnerHTML` / `DOMParser` / `eval`
 * - `raw` 中的 URL 一律纯文本展示，**不渲染 `<a href>`**
 * - 单条序列化超过 2000 字符时截断
 *
 * @param props 打开状态、条目与关闭回调
 */
export function ParseDetailPanel({
  open,
  onClose,
  total,
  rejected,
  warnings,
  ignoredCount,
  unsupportedFormatCount,
}: ParseDetailPanelProps): ReactNode {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // 打开时把焦点移入关闭按钮；Esc 关闭
  useEffect(() => {
    if (!open) {
      return;
    }
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--gvh-scrim)] p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[80vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl bg-[var(--gvh-surface-2)] shadow-[var(--gvh-shadow-lg)]">
        <header className="flex items-start gap-3 border-b border-[var(--gvh-border)] p-4">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-[18px] leading-[26px] font-semibold text-[var(--gvh-text)]"
            >
              {LIST_LABELS.parseDetailTitle}
            </h2>
            <p className="mt-1 text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">
              {renderParseSummary(total, rejected.length, ignoredCount, unsupportedFormatCount)}
            </p>
          </div>
          <IconButton
            icon={<X size={20} strokeWidth={2} aria-hidden="true" />}
            label={LIST_LABELS.parseDetailClose}
            onClick={onClose}
          />
        </header>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {warnings.length > 0 ? (
            <section aria-label="警告">
              <ul className="space-y-1.5">
                {warnings.slice(0, 50).map((warning, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-1.5 text-[13px] leading-[18px] text-[var(--gvh-warning)]"
                  >
                    <TriangleAlert
                      size={14}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="mt-0.5 shrink-0"
                    />
                    <span className="min-w-0 break-words">{warning}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-label="被跳过的条目">
            {rejected.length === 0 ? (
              <div className="flex items-center gap-2 text-[var(--gvh-success)]">
                <CircleCheck size={20} strokeWidth={2} aria-hidden="true" />
                <span className="text-[14px] leading-[20px]">{LIST_LABELS.noRejected}</span>
              </div>
            ) : (
              <ul className="space-y-3">
                {rejected.map((item, index) => (
                  <li
                    key={`${item.index}-${index}`}
                    className="rounded-lg border border-[var(--gvh-border)] p-3"
                  >
                    <div className="flex items-start gap-2">
                      <span className="w-8 shrink-0 text-[12px] leading-[20px] tabular-nums text-[var(--gvh-text-muted)]">
                        {item.index}
                      </span>
                      <span className="min-w-0 flex-1 break-words text-[14px] leading-[20px] text-[var(--gvh-text)]">
                        {item.reason}
                      </span>
                    </div>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[12px] leading-[16px] text-[var(--gvh-brand)]">
                        {LIST_LABELS.rawDataSummary}
                      </summary>
                      <pre className="mt-2 max-h-[160px] overflow-auto rounded-lg bg-[var(--gvh-bg)] p-2 font-mono text-[12px] leading-[18px] text-[var(--gvh-text-secondary)]">
                        {serializeRaw(item.raw)}
                      </pre>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * 生成解析详情副标题。
 *
 * **为什么不用「A 个被跳过，B 个非视频被忽略」的旧措辞**：
 * 主理人裁决 2 之后，`.flv` / `.mpd` 等「是视频但不支持」的条目
 * **同时**计入 `rejected[]` 与 `ignoredCount`，两个集合不再互斥。
 * 旧措辞会把这些条目错误地归类为「非视频链接」，并让两个数字看起来可相加。
 *
 * @param total 条目总数
 * @param rejectedCount 被跳过条目数
 * @param ignoredCount 被忽略链接数
 * @param unsupportedFormatCount 其中「是视频但格式不支持」的数量；未知则省略分项
 * @returns 副标题文本
 */
function renderParseSummary(
  total: number,
  rejectedCount: number,
  ignoredCount: number,
  unsupportedFormatCount: number | undefined,
): string {
  const parts = [`共 ${total} 个条目`, `${rejectedCount} 个被跳过（原因见下）`];

  if (unsupportedFormatCount !== undefined) {
    // 有精确分项：明确区分「视频但播不了」与「根本不是视频」
    const nonVideoCount = Math.max(0, ignoredCount - unsupportedFormatCount);
    if (unsupportedFormatCount > 0) {
      parts.push(`${unsupportedFormatCount} 个视频格式不受支持`);
    }
    if (nonVideoCount > 0) {
      parts.push(`${nonVideoCount} 个非视频链接被忽略`);
    }
  } else if (ignoredCount > 0) {
    // 无精确分项：用中性措辞，不谎称互斥、不误标类别
    parts.push(`另有 ${ignoredCount} 个链接未纳入播放列表`);
  }

  return parts.join('，');
}

/**
 * 把 `raw` 序列化为纯文本（带截断保护）。
 *
 * `JSON.stringify` 对循环引用会抛错，这里用 try/catch 兜底，绝不让面板崩溃。
 *
 * @param raw 任意原始内容
 * @returns 可安全作为文本节点渲染的字符串
 */
function serializeRaw(raw: unknown): string {
  let text: string;
  try {
    text = JSON.stringify(raw, null, 2) ?? String(raw);
  } catch {
    return '[无法序列化的内容]';
  }
  if (text.length <= RAW_TRUNCATE_LIMIT) {
    return text;
  }
  return `${text.slice(0, RAW_TRUNCATE_LIMIT)}${LIST_LABELS.truncated}`;
}
