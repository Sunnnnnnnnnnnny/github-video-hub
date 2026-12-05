/**
 * AC-47~AC-50：筛选。
 */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTER_STATE,
  applyFilters,
  buildFilterChips,
  collectTagOptions,
  countActiveFilters,
  isFilterActive,
} from '@/filter/filterEngine';
import type { FilterState } from '@/domain/types';
import { makeSource, makeVideo } from '@tests/mocks/fixtures';

const sourceA = makeSource({ sourceId: 'aaaaaaaaaaaaaaaa' });
const sourceB = makeSource({ sourceId: 'bbbbbbbbbbbbbbbb' });

const videos = [
  makeVideo({ id: '0000000000000001', duration: 30, containerFormat: 'mp4', tags: ['动画'], source: sourceA, status: 'playable' }),
  makeVideo({ id: '0000000000000002', duration: 120, containerFormat: 'webm', tags: ['音乐'], source: sourceA, status: 'unknown' }),
  makeVideo({ id: '0000000000000003', duration: 600, containerFormat: 'mp4', tags: ['动画', 'blender'], source: sourceB, status: 'link_broken' }),
  makeVideo({ id: '0000000000000004', duration: 1500, containerFormat: 'hls', tags: ['直播'], source: sourceB, status: 'cors_blocked' }),
  makeVideo({ id: '0000000000000005', duration: null, containerFormat: 'ogg', tags: ['未知'], source: sourceB, status: 'lfs_unavailable' }),
  makeVideo({ id: '0000000000000006', duration: 1200, containerFormat: 'mkv', tags: [], source: sourceA, status: 'format_incompatible' }),
];

describe('applyFilters', () => {
  it('AC-47 默认状态返回全部', () => {
    expect(applyFilters(videos, DEFAULT_FILTER_STATE)).toHaveLength(6);
  });

  it('AC-47 源维度筛选', () => {
    const result = applyFilters(videos, { ...DEFAULT_FILTER_STATE, sourceIds: ['aaaaaaaaaaaaaaaa'] });
    expect(result).toHaveLength(3);
    expect(result.every((v) => v.source.sourceId === 'aaaaaaaaaaaaaaaa')).toBe(true);
  });

  it('AC-47 标签维度 OR 语义', () => {
    const result = applyFilters(videos, { ...DEFAULT_FILTER_STATE, tags: ['动画', '音乐'] });
    expect(result).toHaveLength(3);
  });

  it('AC-47 标签大小写不敏感', () => {
    const result = applyFilters(videos, { ...DEFAULT_FILTER_STATE, tags: ['BLENDER'] });
    expect(result).toHaveLength(1);
  });

  it('AC-47 格式维度', () => {
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, formats: ['mp4'] })).toHaveLength(2);
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, formats: ['webm'] })).toHaveLength(1);
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, formats: ['hls'] })).toHaveLength(1);
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, formats: ['other'] })).toHaveLength(2);
    expect(
      applyFilters(videos, { ...DEFAULT_FILTER_STATE, formats: ['mp4', 'webm'] }),
    ).toHaveLength(3);
  });

  it('AC-49 状态分组：playable_only 含 unknown', () => {
    const result = applyFilters(videos, { ...DEFAULT_FILTER_STATE, status: 'playable_only' });
    expect(result.map((v) => v.status).sort()).toEqual(['playable', 'unknown']);
  });

  it('AC-49 状态分组：broken_only 含 4 类失效态', () => {
    const result = applyFilters(videos, { ...DEFAULT_FILTER_STATE, status: 'broken_only' });
    expect(result).toHaveLength(4);
    expect(result.map((v) => v.status).sort()).toEqual([
      'cors_blocked',
      'format_incompatible',
      'lfs_unavailable',
      'link_broken',
    ]);
  });

  it('AC-50 时长区间', () => {
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, duration: 'lt1m' })).toHaveLength(1);
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, duration: '1to5m' })).toHaveLength(1);
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, duration: '5to20m' })).toHaveLength(2);
    expect(applyFilters(videos, { ...DEFAULT_FILTER_STATE, duration: 'gt20m' })).toHaveLength(1);
  });

  it('AC-50 5to20m 为闭区间 [300,1200]', () => {
    const closed = applyFilters(videos, { ...DEFAULT_FILTER_STATE, duration: '5to20m' });
    expect(closed.some((v) => v.duration === 1200)).toBe(true);
    expect(closed.some((v) => v.duration === 600)).toBe(true);
  });

  it('AC-50 duration=null 在非 all 时一律排除', () => {
    for (const duration of ['lt1m', '1to5m', '5to20m', 'gt20m'] as const) {
      const result = applyFilters(videos, { ...DEFAULT_FILTER_STATE, duration });
      expect(result.some((v) => v.duration === null)).toBe(false);
    }
    expect(
      applyFilters(videos, DEFAULT_FILTER_STATE).some((v) => v.duration === null),
    ).toBe(true);
  });

  it('多维度 AND', () => {
    const result = applyFilters(videos, {
      ...DEFAULT_FILTER_STATE,
      sourceIds: ['aaaaaaaaaaaaaaaa'],
      formats: ['mp4'],
      status: 'playable_only',
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.id).toBe('0000000000000001');
  });

  it('不修改入参', () => {
    const copy = [...videos];
    applyFilters(videos, { ...DEFAULT_FILTER_STATE, formats: ['mp4'] });
    expect(videos).toEqual(copy);
  });

  it('空数组输入', () => {
    expect(applyFilters([], DEFAULT_FILTER_STATE)).toEqual([]);
  });
});

describe('isFilterActive / countActiveFilters', () => {
  it('默认状态未激活', () => {
    expect(isFilterActive(DEFAULT_FILTER_STATE)).toBe(false);
    expect(countActiveFilters(DEFAULT_FILTER_STATE)).toBe(0);
  });

  it('各维度激活', () => {
    expect(isFilterActive({ ...DEFAULT_FILTER_STATE, sourceIds: ['a'] })).toBe(true);
    expect(isFilterActive({ ...DEFAULT_FILTER_STATE, tags: ['a'] })).toBe(true);
    expect(isFilterActive({ ...DEFAULT_FILTER_STATE, formats: ['mp4'] })).toBe(true);
    expect(isFilterActive({ ...DEFAULT_FILTER_STATE, status: 'broken_only' })).toBe(true);
    expect(isFilterActive({ ...DEFAULT_FILTER_STATE, duration: 'lt1m' })).toBe(true);
  });

  it('计数正确', () => {
    const filters: FilterState = {
      sourceIds: ['a', 'b'],
      tags: ['x'],
      formats: ['mp4'],
      status: 'broken_only',
      duration: 'lt1m',
    };
    expect(countActiveFilters(filters)).toBe(6);
  });
});

describe('collectTagOptions', () => {
  it('按出现次数降序、次数相同按字母序', () => {
    const options = collectTagOptions(videos);
    expect(options[0]?.tag).toBe('动画');
    expect(options[0]?.count).toBe(2);
    const singles = options.filter((o) => o.count === 1).map((o) => o.tag);
    expect(singles).toEqual([...singles].sort((a, b) => a.localeCompare(b)));
  });

  it('最多 30 个', () => {
    const many = Array.from({ length: 50 }, (_, i) =>
      makeVideo({ id: `00000000000000${String(i).padStart(2, '0')}`, tags: [`t${i}`] }),
    );
    expect(collectTagOptions(many)).toHaveLength(30);
    expect(collectTagOptions(many, 5)).toHaveLength(5);
  });

  it('空视频集返回空', () => {
    expect(collectTagOptions([])).toEqual([]);
  });
});

describe('buildFilterChips', () => {
  it('展开为可单个移除的条目', () => {
    const filters: FilterState = {
      sourceIds: ['aaaaaaaaaaaaaaaa'],
      tags: ['动画'],
      formats: ['mp4'],
      status: 'broken_only',
      duration: 'lt1m',
    };
    const chips = buildFilterChips(filters, [sourceA, sourceB]);
    expect(chips).toHaveLength(5);
    expect(chips[0]?.label).toContain('源：');
    expect(chips[1]?.label).toContain('标签：动画');
    expect(chips[2]?.label).toContain('格式：MP4');
    expect(chips[3]?.label).toContain('状态：仅失效');
    expect(chips[4]?.label).toContain('时长：1 分钟以内');
  });

  it('onRemove 返回移除该条件后的 FilterState', () => {
    const filters: FilterState = {
      ...DEFAULT_FILTER_STATE,
      tags: ['动画', '音乐'],
    };
    const chips = buildFilterChips(filters, []);
    const removed = chips[0]?.onRemove();
    expect(removed?.tags).toEqual(['音乐']);
    expect(filters.tags).toEqual(['动画', '音乐']);
  });

  it('默认状态无 chips', () => {
    expect(buildFilterChips(DEFAULT_FILTER_STATE, [])).toEqual([]);
  });

  it('未知 sourceId 用 id 兜底', () => {
    const chips = buildFilterChips({ ...DEFAULT_FILTER_STATE, sourceIds: ['zzz'] }, []);
    expect(chips[0]?.label).toContain('zzz');
  });
});
