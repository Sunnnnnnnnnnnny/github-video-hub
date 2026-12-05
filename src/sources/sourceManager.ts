/**
 * 多源管理纯逻辑（架构 §4.19 / F-11）。
 *
 * 边界：纯函数，不改 store；不做 IO；不负责加载。
 */

import type { SourceEntry, SourceRef, Video } from '@/domain/types';
import { MAX_SOURCES } from '@/config/constants';

export { MAX_SOURCES };

export type AddSourceCheck =
  | { ok: true }
  | { ok: false; code: 'GVH-E-17' | 'GVH-E-18'; existing?: SourceEntry };

/**
 * 顺序：先判重复（E-18），再判上限（E-17）。示例源不占配额。
 */
export function canAddSource(
  entries: readonly SourceEntry[],
  candidate: SourceRef,
): AddSourceCheck {
  const existing = findSourceById(entries, candidate.sourceId);
  if (existing !== null) {
    return { ok: false, code: 'GVH-E-18', existing };
  }
  if (candidate.isSample) {
    return { ok: true };
  }
  if (countUserSources(entries) >= MAX_SOURCES) {
    return { ok: false, code: 'GVH-E-17' };
  }
  return { ok: true };
}

/** 按 sourceId 查找 */
export function findSourceById(
  entries: readonly SourceEntry[],
  sourceId: string,
): SourceEntry | null {
  for (const entry of entries) {
    if (entry.source.sourceId === sourceId) {
      return entry;
    }
  }
  return null;
}

/** 「全部源」聚合：仅包含 loadStatus==='success' 的源，按 addedAt 升序平铺 */
export function aggregateVideos(entries: readonly SourceEntry[]): Video[] {
  const successful = entries
    .filter((e) => e.loadStatus === 'success')
    .slice()
    .sort((a, b) => Date.parse(a.source.addedAt) - Date.parse(b.source.addedAt));
  const result: Video[] = [];
  for (const entry of successful) {
    for (const video of entry.videos) {
      result.push(video);
    }
  }
  return result;
}

/** 用户源数量（isSample 不计） */
export function countUserSources(entries: readonly SourceEntry[]): number {
  let count = 0;
  for (const entry of entries) {
    if (!entry.source.isSample) {
      count += 1;
    }
  }
  return count;
}

/** 排序：示例源置顶，其余按 addedAt 降序 */
export function sortSources(entries: readonly SourceEntry[]): SourceEntry[] {
  return [...entries].sort((a, b) => {
    if (a.source.isSample !== b.source.isSample) {
      return a.source.isSample ? -1 : 1;
    }
    return Date.parse(b.source.addedAt) - Date.parse(a.source.addedAt);
  });
}

/** 构造一个空 SourceEntry（供 store 与测试复用） */
export function createEmptyEntry(source: SourceRef): SourceEntry {
  return {
    source,
    loadStatus: 'idle',
    error: null,
    playlist: null,
    videos: [],
    stale: false,
    lastSuccessAt: null,
    alternatives: [],
    notice: null,
  };
}
