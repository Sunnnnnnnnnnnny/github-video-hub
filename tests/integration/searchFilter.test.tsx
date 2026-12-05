/**
 * 集成测试三：搜索筛选联动与条件保持。
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAppStore, resetAppStore } from '@/store/appStore';
import {
  selectActiveFilterCount,
  selectBaseVideos,
  selectTagOptions,
  selectVisibleVideos,
} from '@/store/selectors';
import { DEFAULT_FILTER_STATE } from '@/filter/filterEngine';
import { buildFilterChips, countActiveFilters } from '@/filter/filterEngine';
import { highlightSegments } from '@/search/searchEngine';
import { createEmptyEntry } from '@/sources/sourceManager';
import type { FilterState } from '@/domain/types';
import { makeSource, makeVideo } from '@tests/mocks/fixtures';

const sourceA = makeSource({ sourceId: 'aaaaaaaaaaaaaaaa' });
const sourceB = makeSource({ sourceId: 'bbbbbbbbbbbbbbbb' });

const videos = [
  makeVideo({ id: '0000000000000001', title: 'Big Buck Bunny', tags: ['动画'], duration: 30, containerFormat: 'mp4', source: sourceA }),
  makeVideo({ id: '0000000000000002', title: 'Echo Here We Are', tags: ['音乐'], duration: 600, containerFormat: 'webm', source: sourceA }),
  makeVideo({ id: '0000000000000003', title: 'Sintel 动画', tags: ['动画', 'blender'], duration: 1500, containerFormat: 'mp4', source: sourceB }),
  makeVideo({ id: '0000000000000004', title: '未知时长', tags: ['测试'], duration: null, containerFormat: 'hls', source: sourceB }),
];

function seedStore(): void {
  const entryA = createEmptyEntry(sourceA);
  entryA.loadStatus = 'success';
  entryA.videos = videos.filter((v) => v.source.sourceId === sourceA.sourceId);

  const entryB = createEmptyEntry(sourceB);
  entryB.loadStatus = 'success';
  entryB.videos = videos.filter((v) => v.source.sourceId === sourceB.sourceId);

  useAppStore.setState({ sources: [entryA, entryB], activeSourceId: 'ALL' });
}

beforeEach(() => {
  resetAppStore();
  seedStore();
});

afterEach(() => {
  resetAppStore();
});

describe('搜索筛选联动', () => {
  it('搜索 + 筛选 AND 联动', () => {
    const state = useAppStore.getState();
    useAppStore.getState().setDebouncedQuery('动画');
    useAppStore.getState().setFilters({ ...DEFAULT_FILTER_STATE, formats: ['mp4'] });

    const visible = selectVisibleVideos(useAppStore.getState());
    // v1（Big Buck Bunny，标签「动画」，mp4）与 v3（Sintel 动画，标签「动画」，mp4）
    expect(visible.videos).toHaveLength(2);
    expect(visible.tokens).toEqual(['动画']);
    expect(state.sources).toHaveLength(2);
  });

  it('多词 AND', () => {
    useAppStore.getState().setDebouncedQuery('big buck');
    expect(selectVisibleVideos(useAppStore.getState()).videos).toHaveLength(1);

    useAppStore.getState().setDebouncedQuery('big echo');
    expect(selectVisibleVideos(useAppStore.getState()).videos).toHaveLength(0);
  });

  it('命中计数 N / M（AC-46）', () => {
    useAppStore.getState().setDebouncedQuery('动画');
    const visible = selectVisibleVideos(useAppStore.getState());
    expect(visible.hitCount).toBe(2);
    expect(visible.totalCount).toBe(4);
    expect(visible.allCount).toBe(4);
  });

  it('五维筛选全部生效', () => {
    useAppStore.getState().setFilters({
      sourceIds: [sourceA.sourceId],
      tags: ['动画'],
      formats: ['mp4'],
      status: 'all',
      duration: 'lt1m',
    });
    const visible = selectVisibleVideos(useAppStore.getState());
    expect(visible.videos).toHaveLength(1);
    expect(visible.videos[0]?.title).toBe('Big Buck Bunny');
  });

  it('duration=null 在非 all 时被排除（AC-50）', () => {
    useAppStore.getState().setFilters({ ...DEFAULT_FILTER_STATE, duration: 'gt20m' });
    const visible = selectVisibleVideos(useAppStore.getState());
    expect(visible.videos.every((v) => v.duration !== null)).toBe(true);
  });

  it('AC-51 进入播放页返回后条件保持', () => {
    useAppStore.getState().setQuery('动画');
    useAppStore.getState().setDebouncedQuery('动画');
    useAppStore.getState().setFilters({ ...DEFAULT_FILTER_STATE, formats: ['mp4'] });
    useAppStore.getState().selectVideo('0000000000000003');
    useAppStore.getState().setView('player');

    // 返回列表
    useAppStore.getState().setView('list');
    const state = useAppStore.getState();
    expect(state.query).toBe('动画');
    expect(state.debouncedQuery).toBe('动画');
    expect(state.filters.formats).toEqual(['mp4']);
    expect(selectVisibleVideos(state).videos).toHaveLength(2);
  });

  it('AC-78 跨断点切换条件不丢失', () => {
    useAppStore.getState().setDebouncedQuery('动画');
    useAppStore.getState().setListMode('list');
    useAppStore.getState().setSidebarCollapsed(true);
    const state = useAppStore.getState();
    expect(state.debouncedQuery).toBe('动画');
    expect(state.listMode).toBe('list');
    expect(state.sidebarCollapsed).toBe(true);
  });

  it('切换源后条件保持', () => {
    useAppStore.getState().setDebouncedQuery('动画');
    useAppStore.getState().setActiveSource(sourceA.sourceId);
    const state = useAppStore.getState();
    expect(state.debouncedQuery).toBe('动画');
    expect(selectBaseVideos(state)).toHaveLength(2);
  });

  it('resetFilters 恢复默认', () => {
    useAppStore.getState().setFilters({ ...DEFAULT_FILTER_STATE, tags: ['动画'] });
    useAppStore.getState().resetFilters();
    const state = useAppStore.getState();
    expect(state.filters).toEqual(DEFAULT_FILTER_STATE);
    expect(selectVisibleVideos(state).videos).toHaveLength(4);
  });

  it('chips 可单个移除', () => {
    const filters: FilterState = { ...DEFAULT_FILTER_STATE, tags: ['动画', '音乐'] };
    useAppStore.getState().setFilters(filters);
    const chips = buildFilterChips(filters, [sourceA, sourceB]);
    expect(chips).toHaveLength(2);
    const afterRemove = chips[0]?.onRemove();
    expect(afterRemove?.tags).toEqual(['音乐']);
    useAppStore.getState().setFilters(afterRemove ?? DEFAULT_FILTER_STATE);
    expect(useAppStore.getState().filters.tags).toEqual(['音乐']);
  });

  it('计数与 chips 数量一致', () => {
    const filters: FilterState = {
      sourceIds: [sourceA.sourceId],
      tags: ['动画'],
      formats: ['mp4'],
      status: 'broken_only',
      duration: 'lt1m',
    };
    useAppStore.getState().setFilters(filters);
    expect(selectActiveFilterCount(useAppStore.getState())).toBe(5);
    expect(countActiveFilters(filters)).toBe(5);
    expect(buildFilterChips(filters, [sourceA, sourceB])).toHaveLength(5);
  });

  it('标签选项随当前源变化', () => {
    useAppStore.getState().setActiveSource(sourceA.sourceId);
    const options = selectTagOptions(useAppStore.getState());
    expect(options.map((o) => o.tag).sort()).toEqual(['动画', '音乐']);

    useAppStore.getState().setActiveSource('ALL');
    const allOptions = selectTagOptions(useAppStore.getState());
    expect(allOptions.length).toBeGreaterThan(2);
  });

  it('搜索高亮片段拼接等于原文（无 innerHTML）', () => {
    const segments = highlightSegments('Big Buck Bunny', ['buck']);
    expect(segments.map((s) => s.text).join('')).toBe('Big Buck Bunny');
    expect(segments.some((s) => s.hit)).toBe(true);
  });

  it('status 覆盖参与筛选', () => {
    useAppStore.getState().updateVideoStatus('0000000000000001', 'link_broken', '失效');
    useAppStore.getState().setFilters({ ...DEFAULT_FILTER_STATE, status: 'broken_only' });
    const visible = selectVisibleVideos(useAppStore.getState());
    expect(visible.videos).toHaveLength(1);
    expect(visible.videos[0]?.status).toBe('link_broken');
  });

  it('status 覆盖不写回 Video 对象', () => {
    useAppStore.getState().updateVideoStatus('0000000000000001', 'playable', null);
    const state = useAppStore.getState();
    const visible = selectVisibleVideos(state);
    expect(visible.videos.find((v) => v.id === '0000000000000001')?.status).toBe('playable');
    const original = state.sources[0]?.videos[0];
    expect(original?.status).toBe('unknown');
  });

  it('isEmpty / isFiltered 正确', () => {
    expect(selectVisibleVideos(useAppStore.getState()).isFiltered).toBe(false);
    useAppStore.getState().setDebouncedQuery('zzz');
    const visible = selectVisibleVideos(useAppStore.getState());
    expect(visible.isEmpty).toBe(true);
    expect(visible.isFiltered).toBe(true);
  });

  it('resetSourceStatuses 清除该源 status', () => {
    useAppStore.getState().updateVideoStatus('0000000000000001', 'link_broken', '失效');
    useAppStore.getState().updateVideoStatus('0000000000000003', 'cors_blocked', '跨域');
    useAppStore.getState().resetSourceStatuses(sourceA.sourceId);
    const state = useAppStore.getState();
    expect(state.statusMap['0000000000000001']).toBeUndefined();
    expect(state.statusMap['0000000000000003']?.status).toBe('cors_blocked');
  });

  it('query 与 debouncedQuery 分离', () => {
    useAppStore.getState().setQuery('动');
    expect(useAppStore.getState().query).toBe('动');
    expect(useAppStore.getState().debouncedQuery).toBe('');
    useAppStore.getState().setDebouncedQuery('动');
    expect(useAppStore.getState().debouncedQuery).toBe('动');
  });

  it('listScrollTop 保持', () => {
    useAppStore.getState().setListScrollTop(1234);
    useAppStore.getState().setView('player');
    useAppStore.getState().setView('list');
    expect(useAppStore.getState().listScrollTop).toBe(1234);
  });

  it('playerPrefs 合并更新', () => {
    useAppStore.getState().setPlayerPrefs({ volume: 0.5 });
    useAppStore.getState().setPlayerPrefs({ muted: true });
    const prefs = useAppStore.getState().playerPrefs;
    expect(prefs.volume).toBe(0.5);
    expect(prefs.muted).toBe(true);
    expect(prefs.rate).toBe(1);
  });

  it('toasts 队列上限 3 条', () => {
    for (let i = 0; i < 5; i += 1) {
      useAppStore.getState().pushToast({
        code: 'GVH-E-01',
        title: 't',
        message: 'm',
        actions: ['retry'],
        retryable: true,
        severity: 'error',
        presentation: 'toast',
      });
    }
    expect(useAppStore.getState().toasts).toHaveLength(3);
  });

  it('dismissToast 移除指定 toast', () => {
    useAppStore.getState().pushToast({
      code: 'GVH-E-01',
      title: 't',
      message: 'm',
      actions: ['retry'],
      retryable: true,
      severity: 'error',
      presentation: 'toast',
    });
    const id = useAppStore.getState().toasts[0]?.id ?? '';
    useAppStore.getState().dismissToast(id);
    expect(useAppStore.getState().toasts).toHaveLength(0);
  });
});
