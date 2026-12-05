/**
 * AC-66、AC-67、AC-69：多源管理纯逻辑。
 */

import { describe, expect, it } from 'vitest';
import {
  MAX_SOURCES,
  aggregateVideos,
  canAddSource,
  countUserSources,
  createEmptyEntry,
  findSourceById,
  sortSources,
} from '@/sources/sourceManager';
import type { SourceEntry } from '@/domain/types';
import { makeSource, makeVideo } from '@tests/mocks/fixtures';

function entry(
  sourceId: string,
  opts: { isSample?: boolean; addedAt?: string; loadStatus?: SourceEntry['loadStatus'] } = {},
): SourceEntry {
  const source = makeSource({
    sourceId,
    isSample: opts.isSample ?? false,
    addedAt: opts.addedAt ?? '2026-01-01T00:00:00.000Z',
  });
  const e = createEmptyEntry(source);
  e.loadStatus = opts.loadStatus ?? 'success';
  if (e.loadStatus === 'success') {
    e.videos = [makeVideo({ id: `v-${sourceId}`, source })];
  }
  return e;
}

describe('canAddSource', () => {
  it('AC-66 重复源 → GVH-E-18 + existing', () => {
    const entries = [entry('aaaaaaaaaaaaaaaa')];
    const candidate = makeSource({ sourceId: 'aaaaaaaaaaaaaaaa' });
    const result = canAddSource(entries, candidate);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('GVH-E-18');
    expect(result.existing?.source.sourceId).toBe('aaaaaaaaaaaaaaaa');
  });

  it('AC-67 达到 20 上限 → GVH-E-17', () => {
    const entries = Array.from({ length: MAX_SOURCES }, (_, i) =>
      entry(`src${String(i).padStart(13, '0')}`),
    );
    const result = canAddSource(entries, makeSource({ sourceId: 'newonesourceid01' }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('GVH-E-17');
  });

  it('AC-67 未达上限 → ok', () => {
    const entries = Array.from({ length: MAX_SOURCES - 1 }, (_, i) =>
      entry(`src${String(i).padStart(13, '0')}`),
    );
    expect(canAddSource(entries, makeSource({ sourceId: 'newonesourceid01' })).ok).toBe(true);
  });

  it('示例源不占配额', () => {
    const entries = Array.from({ length: MAX_SOURCES }, (_, i) =>
      entry(`src${String(i).padStart(13, '0')}`),
    );
    const candidate = makeSource({ sourceId: 'sampleid0000001', isSample: true });
    expect(canAddSource(entries, candidate).ok).toBe(true);
  });

  it('先判重复再判上限', () => {
    const entries = Array.from({ length: MAX_SOURCES }, (_, i) =>
      entry(`src${String(i).padStart(13, '0')}`),
    );
    const existing = entries[0];
    expect(existing).toBeDefined();
    if (existing === undefined) return;
    const result = canAddSource(entries, existing.source);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('GVH-E-18');
  });

  it('MAX_SOURCES = 20', () => {
    expect(MAX_SOURCES).toBe(20);
  });
});

describe('findSourceById', () => {
  it('命中', () => {
    const entries = [entry('aaaaaaaaaaaaaaaa'), entry('bbbbbbbbbbbbbbbb')];
    expect(findSourceById(entries, 'bbbbbbbbbbbbbbbb')?.source.sourceId).toBe(
      'bbbbbbbbbbbbbbbb',
    );
  });

  it('未命中返回 null', () => {
    expect(findSourceById([entry('aaaaaaaaaaaaaaaa')], 'zzz')).toBeNull();
  });
});

describe('aggregateVideos', () => {
  it('AC-69 仅聚合 success 源，按 addedAt 升序', () => {
    const entries = [
      entry('later00000000001', { addedAt: '2026-02-01T00:00:00.000Z' }),
      entry('earlier0000000001', { addedAt: '2026-01-01T00:00:00.000Z' }),
      entry('failed00000000001', { loadStatus: 'error' }),
      entry('loading0000000001', { loadStatus: 'loading' }),
    ];
    const videos = aggregateVideos(entries);
    expect(videos).toHaveLength(2);
    expect(videos[0]?.source.sourceId).toBe('earlier0000000001');
    expect(videos[1]?.source.sourceId).toBe('later00000000001');
  });

  it('空数组', () => {
    expect(aggregateVideos([])).toEqual([]);
  });

  it('idle 源不参与聚合', () => {
    expect(aggregateVideos([entry('idle0000000000001', { loadStatus: 'idle' })])).toEqual([]);
  });
});

describe('countUserSources / sortSources', () => {
  it('示例源不计入', () => {
    const entries = [
      entry('user0000000000001'),
      entry('sample00000000001', { isSample: true }),
    ];
    expect(countUserSources(entries)).toBe(1);
  });

  it('示例源置顶，其余按 addedAt 降序', () => {
    const entries = [
      entry('old00000000000001', { addedAt: '2026-01-01T00:00:00.000Z' }),
      entry('new00000000000001', { addedAt: '2026-03-01T00:00:00.000Z' }),
      entry('sample00000000001', { isSample: true, addedAt: '2026-02-01T00:00:00.000Z' }),
    ];
    const sorted = sortSources(entries);
    expect(sorted[0]?.source.isSample).toBe(true);
    expect(sorted[1]?.source.sourceId).toBe('new00000000000001');
    expect(sorted[2]?.source.sourceId).toBe('old00000000000001');
  });

  it('不修改入参', () => {
    const entries = [entry('a000000000000001'), entry('b000000000000001')];
    const copy = [...entries];
    sortSources(entries);
    expect(entries).toEqual(copy);
  });
});

describe('createEmptyEntry', () => {
  it('初始状态为 idle', () => {
    const e = createEmptyEntry(makeSource());
    expect(e.loadStatus).toBe('idle');
    expect(e.error).toBeNull();
    expect(e.playlist).toBeNull();
    expect(e.videos).toEqual([]);
    expect(e.stale).toBe(false);
    expect(e.lastSuccessAt).toBeNull();
    expect(e.alternatives).toEqual([]);
    expect(e.notice).toBeNull();
  });
});
