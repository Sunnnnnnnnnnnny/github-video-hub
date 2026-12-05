/**
 * AC-65、AC-70、AC-91、AC-92：本地持久化。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_UI_PREFS,
  STORAGE_KEYS,
  clearAllGvhKeys,
  estimateGvhBytes,
  isStorageAvailable,
  loadPersistedState,
  resetMemoryFallback,
  saveSources,
  saveUiPrefs,
} from '@/storage/sourceStore';
import { makeSource } from '@tests/mocks/fixtures';

beforeEach(() => {
  window.localStorage.clear();
  resetMemoryFallback();
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  resetMemoryFallback();
});

describe('isStorageAvailable', () => {
  it('AC-70 正常环境可用', () => {
    expect(isStorageAvailable()).toBe(true);
  });

  it('探测键用完即删', () => {
    isStorageAvailable();
    expect(window.localStorage.getItem('gvh.__probe')).toBeNull();
  });

  it('AC-70 setItem 抛错 → 不可用', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(isStorageAvailable()).toBe(false);
  });
});

describe('loadPersistedState', () => {
  it('AC-65 无数据时返回默认值', () => {
    const state = loadPersistedState();
    expect(state.sources).toEqual([]);
    expect(state.ui).toEqual(DEFAULT_UI_PREFS);
    expect(state.corrupted).toBe(false);
  });

  it('AC-65 正常读取', () => {
    const source = makeSource();
    window.localStorage.setItem(
      STORAGE_KEYS.sources,
      JSON.stringify({ version: 1, sources: [source] }),
    );
    window.localStorage.setItem(
      STORAGE_KEYS.ui,
      JSON.stringify({
        version: 1,
        prefs: { activeSourceId: source.sourceId, listMode: 'list', sidebarCollapsed: true },
      }),
    );
    const state = loadPersistedState();
    expect(state.sources).toHaveLength(1);
    expect(state.sources[0]?.sourceId).toBe(source.sourceId);
    expect(state.ui.activeSourceId).toBe(source.sourceId);
    expect(state.ui.listMode).toBe('list');
    expect(state.ui.sidebarCollapsed).toBe(true);
    expect(state.corrupted).toBe(false);
  });

  it('AC-91 JSON 损坏 → corrupted + 重置', () => {
    window.localStorage.setItem(STORAGE_KEYS.sources, '{ broken');
    const state = loadPersistedState();
    expect(state.corrupted).toBe(true);
    expect(state.sources).toEqual([]);
    expect(window.localStorage.getItem(STORAGE_KEYS.sources)).toBeNull();
  });

  it('AC-91 version 不匹配 → corrupted', () => {
    window.localStorage.setItem(
      STORAGE_KEYS.sources,
      JSON.stringify({ version: 2, sources: [] }),
    );
    expect(loadPersistedState().corrupted).toBe(true);
  });

  it('AC-91 sources 非数组 → corrupted', () => {
    window.localStorage.setItem(
      STORAGE_KEYS.sources,
      JSON.stringify({ version: 1, sources: 'x' }),
    );
    expect(loadPersistedState().corrupted).toBe(true);
  });

  it('AC-91 顶层非对象 → corrupted', () => {
    window.localStorage.setItem(STORAGE_KEYS.sources, JSON.stringify([1, 2]));
    expect(loadPersistedState().corrupted).toBe(true);
  });

  it('AC-91 数组内非法项被丢弃（不进内存）', () => {
    const valid = makeSource();
    window.localStorage.setItem(
      STORAGE_KEYS.sources,
      JSON.stringify({ version: 1, sources: [valid, { bogus: true }, null] }),
    );
    const state = loadPersistedState();
    expect(state.sources).toHaveLength(1);
    expect(state.corrupted).toBe(false);
  });

  it('AC-91 UI 偏好非法值回退默认', () => {
    window.localStorage.setItem(
      STORAGE_KEYS.ui,
      JSON.stringify({
        version: 1,
        prefs: { activeSourceId: 123, listMode: 'bogus', sidebarCollapsed: 'yes' },
      }),
    );
    const state = loadPersistedState();
    expect(state.ui.activeSourceId).toBeNull();
    expect(state.ui.listMode).toBe('grid');
    expect(state.ui.sidebarCollapsed).toBe(false);
  });

  it('UI JSON 损坏 → corrupted', () => {
    window.localStorage.setItem(STORAGE_KEYS.ui, '{');
    expect(loadPersistedState().corrupted).toBe(true);
  });
});

describe('saveSources / saveUiPrefs', () => {
  it('AC-65 写入成功', () => {
    const source = makeSource();
    const result = saveSources([source]);
    expect(result.ok).toBe(true);
    expect(result.error).toBeNull();
    const raw = window.localStorage.getItem(STORAGE_KEYS.sources);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw ?? '{}')).toEqual({ version: 1, sources: [source] });
  });

  it('写入前结构校验：非法源被拒绝', () => {
    const result = saveSources([{ bogus: true } as never]);
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('GVH-E-19');
  });

  it('AC-70 容量守卫：>100KB 拒绝写入', () => {
    const huge = makeSource({ input: 'x'.repeat(60_000) });
    const result = saveSources([huge, huge, huge, huge]);
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('GVH-E-19');
  });

  it('QuotaExceededError → GVH-E-19', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    const result = saveSources([makeSource()]);
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('GVH-E-19');
  });

  it('UI 偏好写入', () => {
    const result = saveUiPrefs({
      activeSourceId: 'ALL',
      listMode: 'list',
      sidebarCollapsed: true,
    });
    expect(result.ok).toBe(true);
    const raw = window.localStorage.getItem(STORAGE_KEYS.ui);
    expect(JSON.parse(raw ?? '{}').prefs.activeSourceId).toBe('ALL');
  });
});

describe('estimateGvhBytes / clearAllGvhKeys', () => {
  it('只统计 gvh.* 键', () => {
    window.localStorage.setItem('other.key', 'x'.repeat(1000));
    saveSources([makeSource()]);
    const bytes = estimateGvhBytes();
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(10_000);
  });

  it('AC-92 仅删除 gvh. 前缀键', () => {
    window.localStorage.setItem('other.key', 'keep');
    window.localStorage.setItem('gvh.sources.v1', '{}');
    window.localStorage.setItem('gvh.ui.v1', '{}');
    window.localStorage.setItem('gvh.other', 'x');
    clearAllGvhKeys();
    expect(window.localStorage.getItem('other.key')).toBe('keep');
    expect(window.localStorage.getItem('gvh.sources.v1')).toBeNull();
    expect(window.localStorage.getItem('gvh.ui.v1')).toBeNull();
    expect(window.localStorage.getItem('gvh.other')).toBeNull();
  });

  it('空存储返回 0', () => {
    expect(estimateGvhBytes()).toBe(0);
  });
});

describe('隐私模式降级', () => {
  it('AC-70 localStorage 不可用时降级为内存态', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(isStorageAvailable()).toBe(false);
    const state = loadPersistedState();
    expect(state.storageAvailable).toBe(false);
    // 仍可写入内存态
    const result = saveSources([makeSource()]);
    expect(result.ok).toBe(true);
  });
});

describe('STORAGE_KEYS', () => {
  it('仅 gvh. 前缀', () => {
    for (const key of Object.values(STORAGE_KEYS)) {
      expect(key.startsWith('gvh.')).toBe(true);
    }
    expect(STORAGE_KEYS.sources).toBe('gvh.sources.v1');
    expect(STORAGE_KEYS.ui).toBe('gvh.ui.v1');
  });
});
