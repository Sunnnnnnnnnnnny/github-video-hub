/**
 * 本地持久化（架构 §4.18 / F-14）。
 *
 * 边界：**只持久化源描述符与 UI 偏好**；不缓存视频内容与解析结果；
 * 不写 `gvh.` 以外的键；不读取其他键。
 *
 * 本文件是全应用**唯一**允许访问 `localStorage` 的模块（ESLint 豁免）。
 */

import type {
  AppError as AppErrorShape,
  ListMode,
  PersistedState,
  SourceRef,
  StorageResult,
  UiPrefs,
} from '@/domain/types';
import {
  MAX_SOURCE_REF_BYTES,
  MAX_STORAGE_BYTES,
  STORAGE_KEYS,
  STORAGE_PREFIX,
  STORAGE_VERSION,
} from '@/config/constants';
import { validateSourceRef } from '@/domain/schema';
import { AppError } from '@/error/errors';
import { logger } from '@/config/logger';

export { STORAGE_KEYS };

/** 默认 UI 偏好 */
export const DEFAULT_UI_PREFS: UiPrefs = Object.freeze({
  activeSourceId: null,
  listMode: 'grid',
  sidebarCollapsed: false,
});

/** 内存态兜底（localStorage 不可用时） */
const memoryFallback = new Map<string, string>();

/** 取得 storage 句柄（不可用返回 null） */
function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    const storage = window.localStorage;
    if (storage === null || storage === undefined) {
      return null;
    }
    return storage;
  } catch (e) {
    logger.warn('localStorage access threw', { reason: String(e) });
    return null;
  }
}

/** 写一个探测键再删除；抛错 → 不可用（AC-70） */
export function isStorageAvailable(): boolean {
  const storage = getStorage();
  if (storage === null) {
    return false;
  }
  try {
    storage.setItem(STORAGE_KEYS.probe, '1');
    storage.removeItem(STORAGE_KEYS.probe);
    return true;
  } catch (e) {
    logger.warn('localStorage probe failed', { reason: String(e) });
    return false;
  }
}

/** 原始读（优先 localStorage，回退内存态） */
function rawGet(key: string): string | null {
  const storage = getStorage();
  if (storage !== null) {
    try {
      return storage.getItem(key);
    } catch (e) {
      logger.warn('localStorage getItem failed', { key, reason: String(e) });
    }
  }
  return memoryFallback.get(key) ?? null;
}

/** 原始写 */
function rawSet(key: string, value: string): void {
  const storage = getStorage();
  if (storage !== null) {
    storage.setItem(key, value);
    return;
  }
  memoryFallback.set(key, value);
}

/** 原始删 */
function rawRemove(key: string): void {
  const storage = getStorage();
  if (storage !== null) {
    try {
      storage.removeItem(key);
      return;
    } catch (e) {
      logger.warn('localStorage removeItem failed', { key, reason: String(e) });
    }
  }
  memoryFallback.delete(key);
}

/** 统计 gvh.* 键占用的字节数（UTF-16 近似：字符数 × 2） */
export function estimateGvhBytes(): number {
  const storage = getStorage();
  let total = 0;
  if (storage !== null) {
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key === null || !key.startsWith(STORAGE_PREFIX)) continue;
        const value = storage.getItem(key) ?? '';
        total += (key.length + value.length) * 2;
      }
      return total;
    } catch (e) {
      logger.warn('estimateGvhBytes failed', { reason: String(e) });
    }
  }
  for (const [key, value] of memoryFallback.entries()) {
    if (key.startsWith(STORAGE_PREFIX)) {
      total += (key.length + value.length) * 2;
    }
  }
  return total;
}

/** 读取并校验 sources */
function readSources(): { sources: SourceRef[]; corrupted: boolean } {
  const raw = rawGet(STORAGE_KEYS.sources);
  if (raw === null) {
    return { sources: [], corrupted: false };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    logger.warn('sources storage JSON parse failed', { reason: String(e) });
    return { sources: [], corrupted: true };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { sources: [], corrupted: true };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj['version'] !== STORAGE_VERSION || !Array.isArray(obj['sources'])) {
    return { sources: [], corrupted: true };
  }
  const sources: SourceRef[] = [];
  let droppedCount = 0;
  for (const item of obj['sources']) {
    const check = validateSourceRef(item);
    if (check.ok) {
      sources.push(check.ref);
    } else {
      droppedCount += 1;
    }
  }
  if (droppedCount > 0) {
    logger.warn('dropped invalid source refs from storage', { droppedCount });
  }
  return { sources, corrupted: false };
}

/** 读取并校验 UI 偏好 */
function readUiPrefs(): { ui: UiPrefs; corrupted: boolean } {
  const raw = rawGet(STORAGE_KEYS.ui);
  if (raw === null) {
    return { ui: { ...DEFAULT_UI_PREFS }, corrupted: false };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    logger.warn('ui storage JSON parse failed', { reason: String(e) });
    return { ui: { ...DEFAULT_UI_PREFS }, corrupted: true };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ui: { ...DEFAULT_UI_PREFS }, corrupted: true };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj['version'] !== STORAGE_VERSION) {
    return { ui: { ...DEFAULT_UI_PREFS }, corrupted: true };
  }
  const prefs = obj['prefs'];
  if (typeof prefs !== 'object' || prefs === null || Array.isArray(prefs)) {
    return { ui: { ...DEFAULT_UI_PREFS }, corrupted: true };
  }
  const p = prefs as Record<string, unknown>;
  const activeSourceId = p['activeSourceId'];
  const listMode = p['listMode'];
  const sidebarCollapsed = p['sidebarCollapsed'];

  const ui: UiPrefs = {
    activeSourceId:
      typeof activeSourceId === 'string' || activeSourceId === null ? activeSourceId : null,
    listMode: listMode === 'list' || listMode === 'grid' ? (listMode as ListMode) : 'grid',
    sidebarCollapsed: sidebarCollapsed === true,
  };
  return { ui, corrupted: false };
}

/** 读取全部持久化状态；损坏时重置为默认 */
export function loadPersistedState(): PersistedState {
  const storageAvailable = isStorageAvailable();
  const { sources, corrupted: sourcesCorrupted } = readSources();
  const { ui, corrupted: uiCorrupted } = readUiPrefs();
  const corrupted = sourcesCorrupted || uiCorrupted;

  if (corrupted) {
    logger.warn('persisted state corrupted, reset to defaults', {
      sourcesCorrupted,
      uiCorrupted,
    });
    rawRemove(STORAGE_KEYS.sources);
    rawRemove(STORAGE_KEYS.ui);
  }

  return { sources, ui, storageAvailable, corrupted };
}

function storageError(reason: string, context: Record<string, unknown> = {}): AppErrorShape {
  logger.error('GVH-E-19', reason, context);
  return new AppError('GVH-E-19', { reason, ...context });
}

/** 写入源列表（含结构校验与容量守卫） */
export function saveSources(sources: readonly SourceRef[]): StorageResult {
  const valid: SourceRef[] = [];
  for (const source of sources) {
    const check = validateSourceRef(source);
    if (!check.ok) {
      return { ok: false, error: storageError('invalid source ref', { reason: check.reason }) };
    }
    const serialized = JSON.stringify(check.ref);
    if (serialized.length * 2 > MAX_SOURCE_REF_BYTES) {
      return { ok: false, error: storageError('source ref too large', { sourceId: source.sourceId }) };
    }
    valid.push(check.ref);
  }

  const payload = JSON.stringify({ version: STORAGE_VERSION, sources: valid });
  const projected = estimateGvhBytes() + payload.length * 2;
  if (projected > MAX_STORAGE_BYTES) {
    return { ok: false, error: storageError('storage capacity guard triggered', { projected }) };
  }

  try {
    rawSet(STORAGE_KEYS.sources, payload);
    return { ok: true, error: null };
  } catch (e) {
    return {
      ok: false,
      error: storageError('setItem failed', { reason: String(e) }),
    };
  }
}

/** 写入 UI 偏好 */
export function saveUiPrefs(prefs: UiPrefs): StorageResult {
  const payload = JSON.stringify({ version: STORAGE_VERSION, prefs });
  const projected = estimateGvhBytes() + payload.length * 2;
  if (projected > MAX_STORAGE_BYTES) {
    return { ok: false, error: storageError('storage capacity guard triggered', { projected }) };
  }
  try {
    rawSet(STORAGE_KEYS.ui, payload);
    return { ok: true, error: null };
  } catch (e) {
    return { ok: false, error: storageError('setItem failed', { reason: String(e) }) };
  }
}

/** 仅删除 `gvh.` 前缀键（AC-92） */
export function clearAllGvhKeys(): void {
  const storage = getStorage();
  if (storage !== null) {
    const keysToDelete: string[] = [];
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key !== null && key.startsWith(STORAGE_PREFIX)) {
          keysToDelete.push(key);
        }
      }
    } catch (e) {
      logger.warn('clearAllGvhKeys enumerate failed', { reason: String(e) });
    }
    for (const key of keysToDelete) {
      rawRemove(key);
    }
  }
  memoryFallback.clear();
}

/** 仅用于测试：清空内存态兜底 */
export function resetMemoryFallback(): void {
  memoryFallback.clear();
}
