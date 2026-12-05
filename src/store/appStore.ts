/**
 * Zustand 全局 store（架构 §8.1）。
 *
 * 关键约定：
 * - `statusMap` 存在 store 层，**不写回 `Video` 对象**
 * - `sources` / `statusMap` / `filters` 只在实际变化时替换引用
 * - 单源失败只更新该源，不动其他源与当前筛选（不升级原则）
 */

import { create } from 'zustand';
import type {
  AppView,
  FilterState,
  ListMode,
  PlaybackRate,
  PlayerPrefs,
  PresentedError,
  SourceEntry,
  SourceFormat,
  SourceRef,
  StatusOverride,
  Toast,
  VideoStatus,
} from '@/domain/types';
import { DEFAULT_FILTER_STATE } from '@/filter/filterEngine';
import { MAX_TOASTS } from '@/config/constants';
import { logger } from '@/config/logger';
import { AppError } from '@/error/errors';
import { presentError } from '@/error/errorCatalog';
import {
  clearAllGvhKeys,
  loadPersistedState,
  saveSources,
  saveUiPrefs,
} from '@/storage/sourceStore';
import { canAddSource, createEmptyEntry, findSourceById } from '@/sources/sourceManager';
import { parseSourceInput } from '@/github/sourceInputParser';
import {
  loadSampleSource,
  loadSource,
  loadStaticSample,
  reloadSource,
} from '@/services/sourceLoader';

export type SourceLoadStatus = 'idle' | 'loading' | 'success' | 'error';

export interface AppState {
  // ── 数据域 ──
  sources: SourceEntry[];
  activeSourceId: string | 'ALL' | null;
  statusMap: Record<string, StatusOverride>;
  /**
   * 每源的 `ParseResult.ignoredCount`。
   *
   * `Playlist`（types.ts，9 个字段）不含该字段，`SourceEntry` 同样不含，
   * 故与 `statusMap` 一样存在 store 层，不写回数据模型。
   */
  ignoredCountMap: Record<string, number>;
  currentVideoId: string | null;
  resumeTime: number | null;

  // ── UI 域 ──
  query: string;
  debouncedQuery: string;
  filters: FilterState;
  view: AppView;
  listMode: ListMode;
  filterSheetOpen: boolean;
  sidebarCollapsed: boolean;
  sourceInputDraft: string;
  listScrollTop: number;
  playerPrefs: PlayerPrefs;
  toasts: Toast[];

  // ── 存储域 ──
  storageAvailable: boolean;
  hydrated: boolean;

  // ── 动作 ──
  hydrate(): void;
  addSource(input: string): Promise<void>;
  reloadSource(sourceId: string): Promise<void>;
  removeSource(sourceId: string): void;
  setActiveSource(id: string | 'ALL'): void;
  switchSourceFormat(sourceId: string, format: SourceFormat): Promise<void>;
  loadSample(index?: number): Promise<void>;
  loadStaticSampleSource(): void;
  selectVideo(videoId: string | null): void;
  retryVideo(videoId: string): Promise<void>;
  updateVideoStatus(videoId: string, status: VideoStatus, reason: string | null): void;
  resetSourceStatuses(sourceId: string): void;
  clearAllLocalData(): void;

  setQuery(q: string): void;
  setDebouncedQuery(q: string): void;
  setFilters(f: FilterState): void;
  resetFilters(): void;
  setView(v: AppView): void;
  setListMode(m: ListMode): void;
  setFilterSheetOpen(open: boolean): void;
  setSidebarCollapsed(c: boolean): void;
  setSourceInputDraft(v: string): void;
  setListScrollTop(top: number): void;
  setPlayerPrefs(p: Partial<PlayerPrefs>): void;
  setResumeTime(t: number | null): void;
  pushToast(presented: PresentedError, videoId?: string): void;
  dismissToast(id: string): void;
}

const DEFAULT_PLAYER_PREFS: PlayerPrefs = { volume: 1, muted: false, rate: 1 };

let toastSeq = 0;

function nextToastId(): string {
  toastSeq += 1;
  return `toast-${Date.now()}-${toastSeq}`;
}

/** 持久化 UI 偏好（失败仅记录日志） */
function persistUi(state: AppState): void {
  if (!state.storageAvailable) return;
  const result = saveUiPrefs({
    activeSourceId: state.activeSourceId,
    listMode: state.listMode,
    sidebarCollapsed: state.sidebarCollapsed,
  });
  if (!result.ok && result.error !== null) {
    logger.error('GVH-E-19', 'saveUiPrefs failed', { reason: result.error.message });
  }
}

/** 持久化源列表 */
function persistSources(state: AppState): void {
  if (!state.storageAvailable) return;
  const result = saveSources(state.sources.map((e) => e.source));
  if (!result.ok && result.error !== null) {
    logger.error('GVH-E-19', 'saveSources failed', { reason: result.error.message });
  }
}

/**
 * 更新某源的 `ignoredCount`（引用未变时返回原对象，避免无谓重渲染）。
 *
 * `ParseResult.ignoredCount` 无法进 `Playlist`（types.ts 固定 9 字段），
 * 故与 `statusMap` 一样存在 store 层。
 */
function withIgnoredCount(
  map: Readonly<Record<string, number>>,
  sourceId: string,
  count: number,
): Record<string, number> {
  if (map[sourceId] === count) {
    return map as Record<string, number>;
  }
  return { ...map, [sourceId]: count };
}

export const useAppStore = create<AppState>()((set, get) => ({
  // ── 初始状态 ──
  sources: [],
  activeSourceId: null,
  statusMap: {},
  ignoredCountMap: {},
  currentVideoId: null,
  resumeTime: null,

  query: '',
  debouncedQuery: '',
  filters: { ...DEFAULT_FILTER_STATE },
  view: 'list',
  listMode: 'grid',
  filterSheetOpen: false,
  sidebarCollapsed: false,
  sourceInputDraft: '',
  listScrollTop: 0,
  playerPrefs: { ...DEFAULT_PLAYER_PREFS },
  toasts: [],

  storageAvailable: true,
  hydrated: false,

  // ── 存储域 ──
  hydrate(): void {
    const persisted = loadPersistedState();
    const entries: SourceEntry[] = persisted.sources.map((source) =>
      createEmptyEntry(source),
    );
    set({
      sources: entries,
      activeSourceId: persisted.ui.activeSourceId,
      listMode: persisted.ui.listMode,
      sidebarCollapsed: persisted.ui.sidebarCollapsed,
      storageAvailable: persisted.storageAvailable,
      hydrated: true,
    });
    if (persisted.corrupted) {
      get().pushToast(presentError(new AppError('GVH-E-19', { reason: 'corrupted' })));
    } else if (!persisted.storageAvailable) {
      get().pushToast(presentError(new AppError('GVH-E-19', { reason: 'unavailable' })));
    }
  },

  // ── 源管理 ──
  async addSource(input: string): Promise<void> {
    const parsed = parseSourceInput(input);
    if (!parsed.ok) {
      get().pushToast(presentError(parsed.error));
      return;
    }
    const candidate: SourceRef = parsed.descriptor.ref;
    const check = canAddSource(get().sources, candidate);

    if (!check.ok) {
      if (check.code === 'GVH-E-18') {
        // 自动切换到已存在的源
        get().setActiveSource(candidate.sourceId);
      }
      get().pushToast(presentError(new AppError(check.code, { sourceId: candidate.sourceId })));
      return;
    }

    const entry = createEmptyEntry({ ...candidate, addedAt: new Date().toISOString() });
    entry.loadStatus = 'loading';
    set((s) => ({ sources: [...s.sources, entry], activeSourceId: candidate.sourceId }));

    const outcome = await loadSource(input);
    set((s) => ({
      ignoredCountMap: outcome.ok
        ? withIgnoredCount(s.ignoredCountMap, candidate.sourceId, outcome.ignoredCount)
        : s.ignoredCountMap,
      sources: s.sources.map((e) => {
        if (e.source.sourceId !== candidate.sourceId) return e;
        if (outcome.ok) {
          return {
            ...e,
            loadStatus: 'success' as const,
            error: outcome.error,
            playlist: outcome.playlist,
            videos: outcome.videos,
            stale: outcome.stale,
            lastSuccessAt: outcome.stale ? e.lastSuccessAt : new Date().toISOString(),
            alternatives: outcome.alternatives,
            notice: outcome.notice,
            source: { ...e.source, format: inferSourceFormat(outcome.playlist.source) },
          };
        }
        return { ...e, loadStatus: 'error' as const, error: outcome.error };
      }),
    }));

    if (!outcome.ok) {
      get().pushToast(presentError(outcome.error));
    } else if (outcome.error !== null) {
      get().pushToast(presentError(outcome.error));
    }
    persistSources(get());
  },

  async reloadSource(sourceId: string): Promise<void> {
    const entry = findSourceById(get().sources, sourceId);
    if (entry === null) return;

    set((s) => ({
      sources: s.sources.map((e) =>
        e.source.sourceId === sourceId ? { ...e, loadStatus: 'loading' as const } : e,
      ),
    }));

    const outcome = await reloadSource(entry.source, entry.playlist);

    set((s) => ({
      ignoredCountMap: outcome.ok
        ? withIgnoredCount(s.ignoredCountMap, sourceId, outcome.ignoredCount)
        : s.ignoredCountMap,
      sources: s.sources.map((e) => {
        if (e.source.sourceId !== sourceId) return e;
        if (outcome.ok) {
          return {
            ...e,
            loadStatus: 'success' as const,
            error: outcome.error,
            playlist: outcome.playlist,
            videos: outcome.videos,
            stale: outcome.stale,
            lastSuccessAt: outcome.stale ? e.lastSuccessAt : new Date().toISOString(),
            alternatives: outcome.alternatives,
            notice: outcome.notice,
          };
        }
        return { ...e, loadStatus: 'error' as const, error: outcome.error };
      }),
    }));

    // AC-71：源重新加载成功 → 该源所有视频 status 重置为 unknown
    if (outcome.ok && !outcome.stale) {
      get().resetSourceStatuses(sourceId);
    }
    if (!outcome.ok) {
      get().pushToast(presentError(outcome.error));
    }
  },

  removeSource(sourceId: string): void {
    set((s) => {
      const sources = s.sources.filter((e) => e.source.sourceId !== sourceId);
      const activeSourceId =
        s.activeSourceId === sourceId ? (sources[0]?.source.sourceId ?? null) : s.activeSourceId;
      const nextIgnored = { ...s.ignoredCountMap };
      delete nextIgnored[sourceId];
      return { sources, activeSourceId, ignoredCountMap: nextIgnored };
    });
    persistSources(get());
    persistUi(get());
  },

  setActiveSource(id: string | 'ALL'): void {
    set({ activeSourceId: id });
    persistUi(get());
  },

  async switchSourceFormat(sourceId: string, format: SourceFormat): Promise<void> {
    const entry = findSourceById(get().sources, sourceId);
    if (entry === null) return;

    set((s) => ({
      sources: s.sources.map((e) =>
        e.source.sourceId === sourceId ? { ...e, loadStatus: 'loading' as const } : e,
      ),
    }));

    const outcome = await reloadSource(entry.source, entry.playlist, { forceFormat: format });

    set((s) => ({
      ignoredCountMap: outcome.ok
        ? withIgnoredCount(s.ignoredCountMap, sourceId, outcome.ignoredCount)
        : s.ignoredCountMap,
      sources: s.sources.map((e) => {
        if (e.source.sourceId !== sourceId) return e;
        if (outcome.ok) {
          return {
            ...e,
            loadStatus: 'success' as const,
            error: outcome.error,
            playlist: outcome.playlist,
            videos: outcome.videos,
            stale: outcome.stale,
            lastSuccessAt: outcome.stale ? e.lastSuccessAt : new Date().toISOString(),
            alternatives: outcome.alternatives,
            notice: outcome.notice,
          };
        }
        return { ...e, loadStatus: 'error' as const, error: outcome.error };
      }),
    }));

    if (outcome.ok && !outcome.stale) {
      get().resetSourceStatuses(sourceId);
    }
  },

  async loadSample(index = 0): Promise<void> {
    const outcome = await loadSampleSource(index);
    if (!outcome.ok) {
      // 网络示例源失败 → 静态兜底（AC-63）
      get().loadStaticSampleSource();
      return;
    }
    const source = outcome.source;
    const playlist = outcome.playlist;
    const videos = outcome.videos;
    const alternatives = outcome.alternatives;
    const notice = outcome.notice;
    const stale = outcome.stale;
    const error = outcome.error;
    const existing = findSourceById(get().sources, source.sourceId);
    if (existing !== null) {
      set((s) => ({
        ignoredCountMap: withIgnoredCount(
          s.ignoredCountMap,
          source.sourceId,
          outcome.ignoredCount,
        ),
        sources: s.sources.map((e) =>
          e.source.sourceId === source.sourceId
            ? {
                ...e,
                loadStatus: 'success' as const,
                error,
                playlist,
                videos,
                stale,
                lastSuccessAt: new Date().toISOString(),
                alternatives,
                notice,
              }
            : e,
        ),
        activeSourceId: source.sourceId,
      }));
      return;
    }
    const entry: SourceEntry = {
      source,
      loadStatus: 'success',
      error,
      playlist,
      videos,
      stale,
      lastSuccessAt: new Date().toISOString(),
      alternatives,
      notice,
    };
    set((s) => ({
      sources: [...s.sources, entry],
      activeSourceId: source.sourceId,
      ignoredCountMap: withIgnoredCount(
        s.ignoredCountMap,
        source.sourceId,
        outcome.ignoredCount,
      ),
    }));
    persistSources(get());
  },

  loadStaticSampleSource(): void {
    const outcome = loadStaticSample();
    const source = outcome.source;
    const existing = findSourceById(get().sources, source.sourceId);
    if (existing !== null) {
      set((s) => ({
        ignoredCountMap: withIgnoredCount(
          s.ignoredCountMap,
          source.sourceId,
          outcome.ignoredCount,
        ),
        sources: s.sources.map((e) =>
          e.source.sourceId === source.sourceId
            ? {
                ...e,
                loadStatus: 'success' as const,
                error: null,
                playlist: outcome.playlist,
                videos: outcome.videos,
                stale: false,
                lastSuccessAt: new Date().toISOString(),
              }
            : e,
        ),
        activeSourceId: source.sourceId,
      }));
      return;
    }
    const entry: SourceEntry = {
      source,
      loadStatus: 'success',
      error: null,
      playlist: outcome.playlist,
      videos: outcome.videos,
      stale: false,
      lastSuccessAt: new Date().toISOString(),
      alternatives: [],
      notice: null,
    };
    set((s) => ({
      sources: [...s.sources, entry],
      activeSourceId: source.sourceId,
      ignoredCountMap: withIgnoredCount(
        s.ignoredCountMap,
        source.sourceId,
        outcome.ignoredCount,
      ),
    }));
    persistSources(get());
  },

  // ── 播放 ──
  selectVideo(videoId: string | null): void {
    set({ currentVideoId: videoId, resumeTime: null });
  },

  async retryVideo(videoId: string): Promise<void> {
    // 实际重试由 PlayerHost 通过 controller.retry() 执行；
    // 此处仅清除该视频的失败 status，让 UI 回到 unknown。
    set((s) => {
      const next = { ...s.statusMap };
      delete next[videoId];
      return { statusMap: next };
    });
    await Promise.resolve();
  },

  updateVideoStatus(videoId: string, status: VideoStatus, reason: string | null): void {
    set((s) => {
      const existing = s.statusMap[videoId];
      if (
        existing !== undefined &&
        existing.status === status &&
        existing.statusReason === reason
      ) {
        return {};
      }
      return {
        statusMap: {
          ...s.statusMap,
          [videoId]: { status, statusReason: reason, updatedAt: new Date().toISOString() },
        },
      };
    });
  },

  resetSourceStatuses(sourceId: string): void {
    set((s) => {
      const ids = new Set<string>();
      for (const entry of s.sources) {
        if (entry.source.sourceId !== sourceId) continue;
        for (const video of entry.videos) {
          ids.add(video.id);
        }
      }
      if (ids.size === 0) return {};
      const next: Record<string, StatusOverride> = {};
      let changed = false;
      for (const [id, override] of Object.entries(s.statusMap)) {
        if (ids.has(id)) {
          changed = true;
          continue;
        }
        next[id] = override;
      }
      return changed ? { statusMap: next } : {};
    });
  },

  clearAllLocalData(): void {
    clearAllGvhKeys();
    set({
      sources: [],
      activeSourceId: null,
      statusMap: {},
      ignoredCountMap: {},
      currentVideoId: null,
      resumeTime: null,
      query: '',
      debouncedQuery: '',
      filters: { ...DEFAULT_FILTER_STATE },
      toasts: [],
      listScrollTop: 0,
    });
  },

  // ── UI ──
  setQuery(q: string): void {
    set({ query: q });
  },

  setDebouncedQuery(q: string): void {
    set({ debouncedQuery: q });
  },

  setFilters(f: FilterState): void {
    set({ filters: f });
  },

  resetFilters(): void {
    set({ filters: { ...DEFAULT_FILTER_STATE } });
  },

  setView(v: AppView): void {
    set({ view: v });
  },

  setListMode(m: ListMode): void {
    set({ listMode: m });
    persistUi(get());
  },

  setFilterSheetOpen(open: boolean): void {
    set({ filterSheetOpen: open });
  },

  setSidebarCollapsed(c: boolean): void {
    set({ sidebarCollapsed: c });
    persistUi(get());
  },

  setSourceInputDraft(v: string): void {
    set({ sourceInputDraft: v });
  },

  setListScrollTop(top: number): void {
    set({ listScrollTop: top });
  },

  setPlayerPrefs(p: Partial<PlayerPrefs>): void {
    set((s) => ({ playerPrefs: { ...s.playerPrefs, ...p } }));
  },

  setResumeTime(t: number | null): void {
    set({ resumeTime: t });
  },

  pushToast(presented: PresentedError, videoId?: string): void {
    const toast: Toast = {
      id: nextToastId(),
      presented,
      ...(videoId !== undefined ? { videoId } : {}),
      createdAt: Date.now(),
    };
    set((s) => ({ toasts: [...s.toasts, toast].slice(-MAX_TOASTS) }));
  },

  dismissToast(id: string): void {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

/** 由 playlist 推断源形态（供 UI 展示） */
function inferSourceFormat(source: SourceRef): SourceFormat {
  return source.format;
}

/** 便捷：读取当前完整状态（测试与非 React 环境用） */
export function getAppState(): AppState {
  return useAppStore.getState();
}

/** 重置 store（测试用） */
export function resetAppStore(): void {
  useAppStore.setState({
    sources: [],
    activeSourceId: null,
    statusMap: {},
    ignoredCountMap: {},
    currentVideoId: null,
    resumeTime: null,
    query: '',
    debouncedQuery: '',
    filters: { ...DEFAULT_FILTER_STATE },
    view: 'list',
    listMode: 'grid',
    filterSheetOpen: false,
    sidebarCollapsed: false,
    sourceInputDraft: '',
    listScrollTop: 0,
    playerPrefs: { ...DEFAULT_PLAYER_PREFS },
    toasts: [],
    storageAvailable: true,
    hydrated: false,
  });
}

export type { PlaybackRate };
