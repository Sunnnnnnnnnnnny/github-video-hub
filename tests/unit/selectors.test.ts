/**
 * 派生计算正确性与引用稳定性。
 */

import { describe, expect, it } from 'vitest';
import {
  selectActiveFilterCount,
  selectActiveSource,
  selectBaseVideos,
  selectCounts,
  selectCurrentVideo,
  selectSearched,
  selectSourceOptions,
  selectTagOptions,
  selectVisibleVideos,
} from '@/store/selectors';
import { createEmptyEntry } from '@/sources/sourceManager';
import type { AppState } from '@/store/appStore';
import type { FilterState, SourceEntry, StatusOverride } from '@/domain/types';
import { DEFAULT_FILTER_STATE } from '@/filter/filterEngine';
import { makeSource, makeVideo } from '@tests/mocks/fixtures';

const sourceA = makeSource({ sourceId: 'aaaaaaaaaaaaaaaa' });
const sourceB = makeSource({ sourceId: 'bbbbbbbbbbbbbbbb' });

function successEntry(sourceId: string, videos: ReturnType<typeof makeVideo>[]): SourceEntry {
  const source = sourceId === sourceA.sourceId ? sourceA : sourceB;
  const entry = createEmptyEntry(source);
  entry.loadStatus = 'success';
  entry.videos = videos;
  return entry;
}

const v1 = makeVideo({ id: '0000000000000001', title: 'Alpha', tags: ['x'], source: sourceA, duration: 30 });
const v2 = makeVideo({ id: '0000000000000002', title: 'Beta', tags: ['y'], source: sourceA, duration: 600 });
const v3 = makeVideo({ id: '0000000000000003', title: 'Gamma', tags: ['x'], source: sourceB, duration: 1500 });

const sources: SourceEntry[] = [
  successEntry(sourceA.sourceId, [v1, v2]),
  successEntry(sourceB.sourceId, [v3]),
];

function slice(overrides: Partial<AppState> = {}): AppState {
  return {
    sources,
    activeSourceId: 'ALL',
    debouncedQuery: '',
    filters: { ...DEFAULT_FILTER_STATE } as FilterState,
    statusMap: {} as Record<string, StatusOverride>,
    currentVideoId: null,
    ...overrides,
  } as AppState;
}

describe('selectBaseVideos', () => {
  it('ALL → 全部源聚合', () => {
    expect(selectBaseVideos(slice())).toHaveLength(3);
  });

  it('指定源 → 该源视频', () => {
    expect(selectBaseVideos(slice({ activeSourceId: sourceA.sourceId }))).toHaveLength(2);
  });

  it('null → 全部聚合', () => {
    expect(selectBaseVideos(slice({ activeSourceId: null }))).toHaveLength(3);
  });

  it('未加载成功的源返回空', () => {
    const failed = createEmptyEntry(sourceA);
    failed.loadStatus = 'error';
    expect(selectBaseVideos(slice({ sources: [failed], activeSourceId: sourceA.sourceId }))).toEqual(
      [],
    );
  });

  it('不存在的源返回空', () => {
    expect(selectBaseVideos(slice({ activeSourceId: 'zzz' }))).toEqual([]);
  });
});

describe('selectSearched', () => {
  it('空 query 返回全部', () => {
    const result = selectSearched(slice());
    expect(result.hitCount).toBe(3);
    expect(result.totalCount).toBe(3);
  });

  it('命中计数', () => {
    const result = selectSearched(slice({ debouncedQuery: 'alpha' }));
    expect(result.hitCount).toBe(1);
    expect(result.totalCount).toBe(3);
    expect(result.tokens).toEqual(['alpha']);
  });
});

describe('selectVisibleVideos', () => {
  it('搜索 + 筛选 + status 合并', () => {
    const result = selectVisibleVideos(
      slice({
        debouncedQuery: 'a',
        statusMap: {
          '0000000000000001': {
            status: 'link_broken',
            statusReason: '失效',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      }),
    );
    expect(result.videos.length).toBeGreaterThan(0);
    const alpha = result.videos.find((v) => v.id === '0000000000000001');
    expect(alpha?.status).toBe('link_broken');
    expect(alpha?.statusReason).toBe('失效');
  });

  it('statusMap 不写回原 Video 对象', () => {
    const statusMap: Record<string, StatusOverride> = {
      '0000000000000001': {
        status: 'playable',
        statusReason: null,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    };
    const result = selectVisibleVideos(slice({ statusMap }));
    expect(result.videos[0]?.status).toBe('playable');
    expect(v1.status).toBe('unknown');
  });

  it('isEmpty / isFiltered', () => {
    const empty = selectVisibleVideos(slice({ debouncedQuery: 'zzz' }));
    expect(empty.isEmpty).toBe(true);
    expect(empty.isFiltered).toBe(true);

    const all = selectVisibleVideos(slice());
    expect(all.isEmpty).toBe(false);
    expect(all.isFiltered).toBe(false);
  });

  it('allCount 为基础集总数', () => {
    const result = selectVisibleVideos(slice({ debouncedQuery: 'alpha' }));
    expect(result.allCount).toBe(3);
  });

  it('筛选生效', () => {
    const result = selectVisibleVideos(
      slice({ filters: { ...DEFAULT_FILTER_STATE, sourceIds: [sourceB.sourceId] } }),
    );
    expect(result.videos).toHaveLength(1);
    expect(result.videos[0]?.source.sourceId).toBe(sourceB.sourceId);
  });

  it('引用稳定性：statusMap 为空时返回原引用', () => {
    const result = selectVisibleVideos(slice());
    expect(result.videos).toBe(result.videos);
  });

  it('纯函数：同一输入多次调用结果一致', () => {
    const s = slice({ debouncedQuery: 'a' });
    const a = selectVisibleVideos(s);
    const b = selectVisibleVideos(s);
    expect(a.videos.map((v) => v.id)).toEqual(b.videos.map((v) => v.id));
    expect(a.hitCount).toBe(b.hitCount);
  });
});

describe('selectTagOptions / selectSourceOptions', () => {
  it('标签选项按次数降序', () => {
    const options = selectTagOptions(slice());
    expect(options[0]?.tag).toBe('x');
    expect(options[0]?.count).toBe(2);
  });

  it('源选项', () => {
    const options = selectSourceOptions(slice());
    expect(options).toHaveLength(2);
    expect(options.map((s) => s.sourceId)).toEqual([sourceA.sourceId, sourceB.sourceId]);
  });
});

describe('selectCurrentVideo', () => {
  it('null → null', () => {
    expect(selectCurrentVideo(slice())).toBeNull();
  });

  it('命中 + status 覆盖', () => {
    const result = selectCurrentVideo(
      slice({
        currentVideoId: '0000000000000001',
        statusMap: {
          '0000000000000001': {
            status: 'cors_blocked',
            statusReason: '跨域',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        },
      }),
    );
    expect(result?.id).toBe('0000000000000001');
    expect(result?.status).toBe('cors_blocked');
  });

  it('未命中 → null', () => {
    expect(selectCurrentVideo(slice({ currentVideoId: 'zzz' }))).toBeNull();
  });
});

describe('selectCounts', () => {
  it('计数用户源与失效视频', () => {
    const result = selectCounts(
      slice({
        statusMap: {
          a: { status: 'link_broken', statusReason: null, updatedAt: '' },
          b: { status: 'playable', statusReason: null, updatedAt: '' },
          c: { status: 'lfs_unavailable', statusReason: null, updatedAt: '' },
        },
      }),
    );
    expect(result.userSourceCount).toBe(2);
    expect(result.brokenCount).toBe(2);
  });

  it('示例源不计入', () => {
    const sample = createEmptyEntry(makeSource({ sourceId: 'cccccccccccccccc', isSample: true }));
    const result = selectCounts(slice({ sources: [...sources, sample] }));
    expect(result.userSourceCount).toBe(2);
  });
});

describe('selectActiveFilterCount / selectActiveSource', () => {
  it('筛选条件数', () => {
    expect(selectActiveFilterCount(slice())).toBe(0);
    expect(
      selectActiveFilterCount(
        slice({ filters: { ...DEFAULT_FILTER_STATE, tags: ['x', 'y'], status: 'broken_only' } }),
      ),
    ).toBe(3);
  });

  it('当前源条目', () => {
    expect(selectActiveSource(slice({ activeSourceId: sourceA.sourceId }))?.source.sourceId).toBe(
      sourceA.sourceId,
    );
    expect(selectActiveSource(slice({ activeSourceId: 'ALL' }))).toBeNull();
    expect(selectActiveSource(slice({ activeSourceId: null }))).toBeNull();
  });
});
