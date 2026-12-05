/**
 * 筛选引擎（架构 §4.16 / F-09）。
 *
 * 五维筛选（源/标签/格式/状态/时长区间），与搜索 AND；标签选项统计。
 * 边界：不排序；不持久化；不修改入参。
 */

import type {
  ContainerFormat,
  DurationRangeKey,
  FilterChip,
  FilterState,
  FormatFilterKey,
  SourceRef,
  StatusFilterKey,
  TagOption,
  Video,
  VideoStatus,
} from '@/domain/types';
import { BROKEN_STATUSES, PLAYABLE_STATUSES } from '@/domain/types';
import { MAX_TAG_OPTIONS } from '@/config/constants';

export const DEFAULT_FILTER_STATE: FilterState = Object.freeze({
  sourceIds: [],
  tags: [],
  formats: [],
  status: 'all',
  duration: 'all',
}) as FilterState;

/** 时长区间语义（AC-50：5to20m 为闭区间 [300,1200]） */
function matchDuration(duration: number | null, key: DurationRangeKey): boolean {
  if (key === 'all') return true;
  if (duration === null) return false; // 非 all 时 null 一律排除
  switch (key) {
    case 'lt1m':
      return duration >= 0 && duration < 60;
    case '1to5m':
      return duration >= 60 && duration < 300;
    case '5to20m':
      return duration >= 300 && duration <= 1200;
    case 'gt20m':
      return duration > 1200;
    default:
      return true;
  }
}

/** 格式维度语义 */
function matchFormat(container: ContainerFormat, keys: readonly FormatFilterKey[]): boolean {
  if (keys.length === 0) return true;
  for (const key of keys) {
    if (key === 'mp4' && container === 'mp4') return true;
    if (key === 'webm' && container === 'webm') return true;
    if (key === 'hls' && container === 'hls') return true;
    if (
      key === 'other' &&
      (container === 'ogg' || container === 'mov' || container === 'mkv' || container === 'unknown')
    ) {
      return true;
    }
  }
  return false;
}

/** 状态维度语义（AC-49） */
function matchStatus(status: VideoStatus, key: StatusFilterKey): boolean {
  if (key === 'all') return true;
  if (key === 'playable_only') {
    return (PLAYABLE_STATUSES as readonly string[]).includes(status);
  }
  return (BROKEN_STATUSES as readonly string[]).includes(status);
}

/** 应用五维筛选（AND） */
export function applyFilters(videos: readonly Video[], filters: FilterState): Video[] {
  const sourceSet = new Set(filters.sourceIds);
  const tagSet = new Set(filters.tags.map((t) => t.toLowerCase()));

  return videos.filter((video) => {
    if (sourceSet.size > 0 && !sourceSet.has(video.source.sourceId)) {
      return false;
    }
    if (tagSet.size > 0) {
      const hasIntersection = video.tags.some((t) => tagSet.has(t.toLowerCase()));
      if (!hasIntersection) return false;
    }
    if (!matchFormat(video.containerFormat, filters.formats)) {
      return false;
    }
    if (!matchStatus(video.status, filters.status)) {
      return false;
    }
    if (!matchDuration(video.duration, filters.duration)) {
      return false;
    }
    return true;
  });
}

/** 是否有任何筛选条件生效 */
export function isFilterActive(filters: FilterState): boolean {
  return (
    filters.sourceIds.length > 0 ||
    filters.tags.length > 0 ||
    filters.formats.length > 0 ||
    filters.status !== 'all' ||
    filters.duration !== 'all'
  );
}

/** 生效的筛选条件数量（chips 计数用） */
export function countActiveFilters(filters: FilterState): number {
  let count = filters.sourceIds.length + filters.tags.length + filters.formats.length;
  if (filters.status !== 'all') count += 1;
  if (filters.duration !== 'all') count += 1;
  return count;
}

/** 标签选项：按出现次数降序、次数相同按字母序；最多 limit 个 */
export function collectTagOptions(
  videos: readonly Video[],
  limit: number = MAX_TAG_OPTIONS,
): TagOption[] {
  const counts = new Map<string, number>();
  for (const video of videos) {
    for (const tag of video.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const options: TagOption[] = Array.from(counts.entries()).map(([tag, count]) => ({
    tag,
    count,
  }));
  options.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.tag.localeCompare(b.tag);
  });
  return options.slice(0, limit);
}

const DURATION_LABELS: Readonly<Record<DurationRangeKey, string>> = {
  all: '全部时长',
  lt1m: '1 分钟以内',
  '1to5m': '1–5 分钟',
  '5to20m': '5–20 分钟',
  gt20m: '20 分钟以上',
};

const STATUS_LABELS_MAP: Readonly<Record<StatusFilterKey, string>> = {
  all: '全部状态',
  playable_only: '仅可播放',
  broken_only: '仅失效',
};

const FORMAT_LABELS: Readonly<Record<FormatFilterKey, string>> = {
  mp4: 'MP4',
  webm: 'WebM',
  hls: 'HLS',
  other: '其他格式',
};

/** chips 展示用：把 FilterState 展开为可单个移除的条目 */
export function buildFilterChips(
  filters: FilterState,
  sources: readonly SourceRef[],
): FilterChip[] {
  const chips: FilterChip[] = [];

  for (const sourceId of filters.sourceIds) {
    const source = sources.find((s) => s.sourceId === sourceId);
    const label = source !== undefined ? `${source.owner}/${source.repo}` : sourceId;
    chips.push({
      key: `source:${sourceId}`,
      label: `源：${label}`,
      onRemove: () => ({
        ...filters,
        sourceIds: filters.sourceIds.filter((id) => id !== sourceId),
      }),
    });
  }

  for (const tag of filters.tags) {
    chips.push({
      key: `tag:${tag}`,
      label: `标签：${tag}`,
      onRemove: () => ({
        ...filters,
        tags: filters.tags.filter((t) => t !== tag),
      }),
    });
  }

  for (const format of filters.formats) {
    chips.push({
      key: `format:${format}`,
      label: `格式：${FORMAT_LABELS[format]}`,
      onRemove: () => ({
        ...filters,
        formats: filters.formats.filter((f) => f !== format),
      }),
    });
  }

  if (filters.status !== 'all') {
    chips.push({
      key: `status:${filters.status}`,
      label: `状态：${STATUS_LABELS_MAP[filters.status]}`,
      onRemove: () => ({ ...filters, status: 'all' }),
    });
  }

  if (filters.duration !== 'all') {
    chips.push({
      key: `duration:${filters.duration}`,
      label: `时长：${DURATION_LABELS[filters.duration]}`,
      onRemove: () => ({ ...filters, duration: 'all' }),
    });
  }

  return chips;
}
