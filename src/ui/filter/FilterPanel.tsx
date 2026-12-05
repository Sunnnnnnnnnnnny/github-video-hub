import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useMemo, useState } from 'react';

import { IconButton } from '@/ui/common/primitives';
import type {
  DurationRangeKey,
  FilterState,
  FormatFilterKey,
  SourceRef,
  StatusFilterKey,
  TagOption,
} from '@/domain/types';

/** 筛选面板文案常量 */
export const FILTER_LABELS = {
  title: '筛选',
  sourceLegend: '源',
  tagLegend: '标签',
  formatLegend: '格式',
  statusLegend: '状态',
  durationLegend: '时长',
  more: '更多',
  resetAll: '重置全部',
  viewResults: (count: number): string => `查看 ${count} 个结果`,
  removeChip: (label: string): string => `移除筛选：${label}`,
  allSources: '全部源',
} as const;

/** 标签默认显示数量，超出折叠到「更多」（UI 设计 §6.18.1） */
const TAG_VISIBLE_LIMIT = 30;

/** 状态单选项 */
const STATUS_OPTIONS: ReadonlyArray<{ key: StatusFilterKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'playable_only', label: '仅可播放' },
  { key: 'broken_only', label: '仅失效' },
];

/** 时长单选项 */
const DURATION_OPTIONS: ReadonlyArray<{ key: DurationRangeKey; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'lt1m', label: '< 1 分钟' },
  { key: '1to5m', label: '1–5 分钟' },
  { key: '5to20m', label: '5–20 分钟' },
  { key: 'gt20m', label: '> 20 分钟' },
];

/** 格式多选项 */
const FORMAT_OPTIONS: ReadonlyArray<{ key: FormatFilterKey; label: string }> = [
  { key: 'mp4', label: 'MP4' },
  { key: 'webm', label: 'WebM' },
  { key: 'hls', label: 'HLS' },
  { key: 'other', label: '其他' },
];

/** 判定筛选是否处于激活态 */
export function isFilterActive(filters: FilterState): boolean {
  return (
    filters.sourceIds.length > 0 ||
    filters.tags.length > 0 ||
    filters.formats.length > 0 ||
    filters.status !== 'all' ||
    filters.duration !== 'all'
  );
}

/** 在数组中切换某个值的存在性（返回新数组） */
function toggleInArray<T>(list: readonly T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

export interface FilterPanelProps {
  /** 当前筛选状态 */
  filters: FilterState;
  /** 筛选变化回调 */
  onFiltersChange: (filters: FilterState) => void;
  /** 重置全部筛选 */
  onReset: () => void;
  /** 源选项 */
  sourceOptions: readonly SourceRef[];
  /** 标签选项（已按出现次数降序） */
  tagOptions: readonly TagOption[];
  /** 当前结果数量（安卓抽屉底部按钮用） */
  resultCount: number;
  /** 是否为安卓抽屉形态 */
  isSheet?: boolean;
  /** 抽屉形态下的「查看结果」回调 */
  onClose?: () => void;
}

/**
 * 五维筛选面板。
 *
 * **无障碍**：每维度用 `<fieldset>` + `<legend>`；Checkbox / Radio 用原生 input
 * （整行 `label` 包裹，命中区由整行承担）；选项行高 桌面 36px / 安卓 48px。
 *
 * **硬约束**：标签来自仓库内容，一律纯文本渲染；不渲染任何 `<a href>`。
 *
 * @param props 筛选状态、选项与回调
 */
export function FilterPanel({
  filters,
  onFiltersChange,
  onReset,
  sourceOptions,
  tagOptions,
  resultCount,
  isSheet = false,
  onClose,
}: FilterPanelProps): ReactNode {
  const [showAllTags, setShowAllTags] = useState(false);

  const visibleTags = useMemo(
    () => (showAllTags ? tagOptions : tagOptions.slice(0, TAG_VISIBLE_LIMIT)),
    [tagOptions, showAllTags],
  );
  const hiddenTagCount = Math.max(0, tagOptions.length - TAG_VISIBLE_LIMIT);
  const active = isFilterActive(filters);

  const handleSourceToggle = useCallback(
    (sourceId: string): void => {
      onFiltersChange({
        ...filters,
        sourceIds: toggleInArray(filters.sourceIds, sourceId),
      });
    },
    [filters, onFiltersChange],
  );

  const handleTagToggle = useCallback(
    (tag: string): void => {
      onFiltersChange({ ...filters, tags: toggleInArray(filters.tags, tag) });
    },
    [filters, onFiltersChange],
  );

  const handleFormatToggle = useCallback(
    (format: FormatFilterKey): void => {
      onFiltersChange({
        ...filters,
        formats: toggleInArray(filters.formats, format),
      });
    },
    [filters, onFiltersChange],
  );

  const handleStatusChange = useCallback(
    (status: StatusFilterKey): void => {
      onFiltersChange({ ...filters, status });
    },
    [filters, onFiltersChange],
  );

  const handleDurationChange = useCallback(
    (duration: DurationRangeKey): void => {
      onFiltersChange({ ...filters, duration });
    },
    [filters, onFiltersChange],
  );

  const rowHeight = isSheet ? 'min-h-[48px]' : 'min-h-[36px]';

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto">
        {/* ① 源 */}
        <fieldset className="min-w-0">
          <legend className="mb-1 text-[12px] leading-[16px] font-medium uppercase tracking-[0.04em] text-[var(--gvh-text-muted)]">
            {FILTER_LABELS.sourceLegend}
            {filters.sourceIds.length > 0 ? ` ${filters.sourceIds.length}` : ''}
          </legend>
          {sourceOptions.map((source) => (
            <OptionRow
              key={source.sourceId}
              type="checkbox"
              checked={filters.sourceIds.includes(source.sourceId)}
              onChange={() => handleSourceToggle(source.sourceId)}
              rowHeight={rowHeight}
              label={`${source.owner}/${source.repo}`}
            />
          ))}
        </fieldset>

        {/* ② 标签 */}
        <fieldset className="min-w-0">
          <legend className="mb-1 text-[12px] leading-[16px] font-medium uppercase tracking-[0.04em] text-[var(--gvh-text-muted)]">
            {FILTER_LABELS.tagLegend}
            {filters.tags.length > 0 ? ` ${filters.tags.length}` : ''}
          </legend>
          {visibleTags.map((option) => (
            <OptionRow
              key={option.tag}
              type="checkbox"
              checked={filters.tags.includes(option.tag)}
              onChange={() => handleTagToggle(option.tag)}
              rowHeight={rowHeight}
              label={option.tag}
              count={option.count}
            />
          ))}
          {hiddenTagCount > 0 && !showAllTags ? (
            <button
              type="button"
              onClick={() => setShowAllTags(true)}
              className="min-h-touch w-full px-2 text-left text-[13px] leading-[18px] text-[var(--gvh-brand)] focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring-inset)]"
            >
              {FILTER_LABELS.more}（+{hiddenTagCount}）
            </button>
          ) : null}
        </fieldset>

        {/* ③ 格式 */}
        <fieldset className="min-w-0">
          <legend className="mb-1 text-[12px] leading-[16px] font-medium uppercase tracking-[0.04em] text-[var(--gvh-text-muted)]">
            {FILTER_LABELS.formatLegend}
            {filters.formats.length > 0 ? ` ${filters.formats.length}` : ''}
          </legend>
          {FORMAT_OPTIONS.map((option) => (
            <OptionRow
              key={option.key}
              type="checkbox"
              checked={filters.formats.includes(option.key)}
              onChange={() => handleFormatToggle(option.key)}
              rowHeight={rowHeight}
              label={option.label}
            />
          ))}
        </fieldset>

        {/* ④ 状态 */}
        <fieldset className="min-w-0">
          <legend className="mb-1 text-[12px] leading-[16px] font-medium uppercase tracking-[0.04em] text-[var(--gvh-text-muted)]">
            {FILTER_LABELS.statusLegend}
          </legend>
          {STATUS_OPTIONS.map((option) => (
            <OptionRow
              key={option.key}
              type="radio"
              name="gvh-filter-status"
              checked={filters.status === option.key}
              onChange={() => handleStatusChange(option.key)}
              rowHeight={rowHeight}
              label={option.label}
            />
          ))}
        </fieldset>

        {/* ⑤ 时长 */}
        <fieldset className="min-w-0">
          <legend className="mb-1 text-[12px] leading-[16px] font-medium uppercase tracking-[0.04em] text-[var(--gvh-text-muted)]">
            {FILTER_LABELS.durationLegend}
          </legend>
          {DURATION_OPTIONS.map((option) => (
            <OptionRow
              key={option.key}
              type="radio"
              name="gvh-filter-duration"
              checked={filters.duration === option.key}
              onChange={() => handleDurationChange(option.key)}
              rowHeight={rowHeight}
              label={option.label}
            />
          ))}
        </fieldset>
      </div>

      {/* 底部动作区 */}
      <div className="flex shrink-0 gap-2 border-t border-[var(--gvh-border)] p-3">
        <button
          type="button"
          onClick={onReset}
          disabled={!active}
          aria-disabled={!active ? 'true' : undefined}
          className="min-h-touch flex-1 rounded-xl px-4 text-[14px] leading-[20px] font-semibold text-[var(--gvh-brand)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)]"
        >
          {FILTER_LABELS.resetAll}
        </button>
        {isSheet && onClose !== undefined ? (
          <button
            type="button"
            onClick={onClose}
            className="min-h-touch flex-1 rounded-xl bg-[var(--gvh-brand-strong)] px-4 text-[14px] leading-[20px] font-semibold text-white focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)]"
          >
            {FILTER_LABELS.viewResults(resultCount)}
          </button>
        ) : null}
      </div>
    </div>
  );
}

interface OptionRowProps {
  /** 控件类型 */
  type: 'checkbox' | 'radio';
  /** 是否选中 */
  checked: boolean;
  /** 变化回调 */
  onChange: () => void;
  /** 行高 class（桌面 36px / 安卓 48px） */
  rowHeight: string;
  /** 选项文字（纯文本） */
  label: string;
  /** 可选计数 */
  count?: number;
  /** radio 组名 */
  name?: string;
}

/**
 * 单个筛选选项行。
 *
 * 整行 `label` 包裹，命中区由整行承担（Checkbox/Radio 视觉仅 18×18）。
 *
 * @param props 控件类型、选中态与文字
 */
function OptionRow({
  type,
  checked,
  onChange,
  rowHeight,
  label,
  count,
  name,
}: OptionRowProps): ReactNode {
  return (
    <label
      className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 ${rowHeight} ${
        checked
          ? 'bg-[var(--gvh-brand-soft)] text-[var(--gvh-text)]'
          : 'text-[var(--gvh-text-secondary)]'
      } hover:bg-[var(--gvh-surface-2)] focus-within:shadow-[var(--gvh-focus-ring-inset)]`}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="h-[18px] w-[18px] shrink-0 accent-[var(--gvh-brand)]"
      />
      <span className="min-w-0 flex-1 truncate text-[13px] leading-[18px]">{label}</span>
      {count !== undefined ? (
        <span className="shrink-0 text-[12px] leading-[16px] tabular-nums text-[var(--gvh-text-muted)]">
          {count}
        </span>
      ) : null}
    </label>
  );
}

export interface FilterChipDescriptor {
  /** 唯一键 */
  key: string;
  /** 显示文字 */
  label: string;
  /** 移除该条件后的新 FilterState */
  onRemove: () => FilterState;
}

export interface FilterChipsProps {
  /** 当前筛选状态 */
  filters: FilterState;
  /** 筛选变化回调 */
  onFiltersChange: (filters: FilterState) => void;
  /** 重置全部 */
  onReset: () => void;
  /** 源选项（用于把 sourceId 转为 owner/repo 文案） */
  sourceOptions: readonly SourceRef[];
}

/**
 * 筛选 chips 行（列表区标题行下方）。
 *
 * 视觉高 32px，**命中区 44px**（`py-[6px]` 包裹层上下各扩 6px）。
 * `flex-wrap` 换行，不横向滚动。
 *
 * @param props 筛选状态与回调
 */
export function FilterChips({
  filters,
  onFiltersChange,
  onReset,
  sourceOptions,
}: FilterChipsProps): ReactNode {
  const chips = useMemo<FilterChipDescriptor[]>(() => {
    const result: FilterChipDescriptor[] = [];

    for (const sourceId of filters.sourceIds) {
      const source = sourceOptions.find((item) => item.sourceId === sourceId);
      result.push({
        key: `source-${sourceId}`,
        label: source !== undefined ? `${source.owner}/${source.repo}` : sourceId,
        onRemove: () => ({
          ...filters,
          sourceIds: filters.sourceIds.filter((id) => id !== sourceId),
        }),
      });
    }

    for (const tag of filters.tags) {
      result.push({
        key: `tag-${tag}`,
        label: tag,
        onRemove: () => ({
          ...filters,
          tags: filters.tags.filter((item) => item !== tag),
        }),
      });
    }

    for (const format of filters.formats) {
      const option = FORMAT_OPTIONS.find((item) => item.key === format);
      result.push({
        key: `format-${format}`,
        label: option !== undefined ? option.label : format,
        onRemove: () => ({
          ...filters,
          formats: filters.formats.filter((item) => item !== format),
        }),
      });
    }

    if (filters.status !== 'all') {
      const option = STATUS_OPTIONS.find((item) => item.key === filters.status);
      result.push({
        key: `status-${filters.status}`,
        label: option !== undefined ? option.label : filters.status,
        onRemove: () => ({ ...filters, status: 'all' }),
      });
    }

    if (filters.duration !== 'all') {
      const option = DURATION_OPTIONS.find((item) => item.key === filters.duration);
      result.push({
        key: `duration-${filters.duration}`,
        label: option !== undefined ? option.label : filters.duration,
        onRemove: () => ({ ...filters, duration: 'all' }),
      });
    }

    return result;
  }, [filters, sourceOptions]);

  if (chips.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <div
          key={chip.key}
          className="flex items-center gap-1 rounded-full border border-[var(--gvh-border-control)] bg-[var(--gvh-surface-2)] py-[6px] pl-3 pr-1"
        >
          <span className="text-[13px] leading-[18px] text-[var(--gvh-text)]">{chip.label}</span>
          <IconButton
            icon={<X size={14} strokeWidth={2} aria-hidden="true" />}
            label={FILTER_LABELS.removeChip(chip.label)}
            onClick={() => onFiltersChange(chip.onRemove())}
            className="rounded-full"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={onReset}
        className="min-h-touch px-2 text-[13px] leading-[18px] text-[var(--gvh-brand)] focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)]"
      >
        {FILTER_LABELS.resetAll}
      </button>
    </div>
  );
}
