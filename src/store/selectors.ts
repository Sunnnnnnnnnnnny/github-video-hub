/**
 * 派生数据计算（架构 §8.3）。
 *
 * 全部为纯函数；**不在 zustand selector 内创建新引用**——
 * 使用方必须订阅原始引用后在 `useMemo` 中调用本模块。
 */

import type {
  Counts,
  FilterState,
  SourceRef,
  StatusOverride,
  TagOption,
  Video,
  VisibleVideos,
} from '@/domain/types';
import { BROKEN_STATUSES } from '@/domain/types';
import { aggregateVideos, findSourceById } from '@/sources/sourceManager';
import { searchVideos } from '@/search/searchEngine';
import { applyFilters, collectTagOptions, isFilterActive } from '@/filter/filterEngine';
import type { AppState } from '@/store/appStore';

type SourcesSlice = Pick<AppState, 'sources' | 'activeSourceId'>;

/** 基础视频集：当前源 or 全部源聚合 */
export function selectBaseVideos(s: SourcesSlice): Video[] {
  if (s.activeSourceId === 'ALL' || s.activeSourceId === null) {
    return aggregateVideos(s.sources);
  }
  const entry = findSourceById(s.sources, s.activeSourceId);
  if (entry === null || entry.loadStatus !== 'success') {
    return [];
  }
  return entry.videos;
}

/** 合并 statusMap 覆盖（不写回 Video 对象） */
function mergeStatuses(
  videos: readonly Video[],
  statusMap: Readonly<Record<string, StatusOverride>>,
): Video[] {
  const keys = Object.keys(statusMap);
  if (keys.length === 0) {
    return videos as Video[];
  }
  let changed = false;
  const merged = videos.map((video) => {
    const override = statusMap[video.id];
    if (override === undefined) {
      return video;
    }
    changed = true;
    return {
      ...video,
      status: override.status,
      statusReason: override.statusReason,
    };
  });
  return changed ? merged : (videos as Video[]);
}

/** 搜索（不含 status 合并） */
export function selectSearched(
  s: Pick<AppState, 'sources' | 'activeSourceId' | 'debouncedQuery'>,
): { videos: Video[]; hitCount: number; totalCount: number; tokens: string[] } {
  const base = selectBaseVideos(s);
  return searchVideos(base, s.debouncedQuery);
}

/** 搜索 + 筛选 + status 合并（最终列表） */
export function selectVisibleVideos(
  s: Pick<AppState, 'sources' | 'activeSourceId' | 'debouncedQuery' | 'filters' | 'statusMap'>,
): VisibleVideos {
  const base = selectBaseVideos(s);
  const allCount = base.length;

  // 顺序：搜索 → status 合并 → 筛选（筛选的 status 维度必须看到覆盖后的值）
  const searched = searchVideos(base, s.debouncedQuery);
  const merged = mergeStatuses(searched.videos, s.statusMap);
  const videos = applyFilters(merged, s.filters);

  return {
    videos,
    hitCount: searched.hitCount,
    totalCount: searched.totalCount,
    allCount,
    tokens: searched.tokens,
    isEmpty: videos.length === 0,
    isFiltered: isFilterActive(s.filters) || searched.tokens.length > 0,
  };
}

/** 标签选项（按出现次数降序，≤30） */
export function selectTagOptions(s: SourcesSlice): TagOption[] {
  return collectTagOptions(selectBaseVideos(s));
}

/** 源选项（筛选面板的「源」维度） */
export function selectSourceOptions(s: Pick<AppState, 'sources'>): SourceRef[] {
  return s.sources.map((entry) => entry.source);
}

/** 当前视频（含 status 覆盖） */
export function selectCurrentVideo(
  s: Pick<AppState, 'sources' | 'currentVideoId' | 'statusMap'>,
): Video | null {
  if (s.currentVideoId === null) {
    return null;
  }
  const all = aggregateVideos(s.sources);
  const found = all.find((v) => v.id === s.currentVideoId);
  if (found === undefined) {
    return null;
  }
  const override = s.statusMap[found.id];
  if (override === undefined) {
    return found;
  }
  return { ...found, status: override.status, statusReason: override.statusReason };
}

/** 计数：源数量（不含示例）、失效视频数 */
export function selectCounts(
  s: Pick<AppState, 'sources' | 'statusMap'>,
): Counts {
  let userSourceCount = 0;
  let brokenCount = 0;
  for (const entry of s.sources) {
    if (!entry.source.isSample) {
      userSourceCount += 1;
    }
  }
  const brokenSet = new Set<string>(BROKEN_STATUSES);
  for (const override of Object.values(s.statusMap)) {
    if (brokenSet.has(override.status)) {
      brokenCount += 1;
    }
  }
  return { userSourceCount, brokenCount };
}

/** 生效的筛选条件数（供 UI 显示 chips 数量） */
export function selectActiveFilterCount(s: Pick<AppState, 'filters'>): number {
  const f: FilterState = s.filters;
  let count = f.sourceIds.length + f.tags.length + f.formats.length;
  if (f.status !== 'all') count += 1;
  if (f.duration !== 'all') count += 1;
  return count;
}

/** 当前源条目 */
export function selectActiveSource(
  s: Pick<AppState, 'sources' | 'activeSourceId'>,
): AppState['sources'][number] | null {
  if (s.activeSourceId === null || s.activeSourceId === 'ALL') {
    return null;
  }
  return findSourceById(s.sources, s.activeSourceId);
}

/**
 * 某源的 `ignoredCount`（被忽略的非视频链接 + 格式不受支持的条目）。
 *
 * 该值不在 `Playlist` 内（types.ts 固定 9 字段），存于 store 层 `ignoredCountMap`。
 */
export function selectIgnoredCount(
  s: Pick<AppState, 'ignoredCountMap'>,
  sourceId: string | null,
): number {
  if (sourceId === null) {
    return 0;
  }
  return s.ignoredCountMap[sourceId] ?? 0;
}
