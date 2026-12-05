/**
 * 应用装配（架构 §4.24 / §8）。
 *
 * 本文件是**唯一**允许同时 import 基础设施层（`@/player`、`@/services`）与 UI 层
 * （`@/ui`）的组件 —— 架构 §13.4 的 eslint 规则禁止 `src/ui/**` 直接 import
 * `@/player/videoPlayerController`，因此 `<PlayerHost>` 通过 `createController`
 * **依赖注入**拿到工厂函数，由本文件装配。
 *
 * 硬约束：
 * - `<PlayerHost>` 与 `<video>` 全局唯一，由 `<AppShell>` 只渲染一次（CSS 显隐切换）
 * - 派生数据（搜索/筛选/计数）一律走 `selectors` 纯函数 + `useMemo`，
 *   **不得**在 zustand selector 里直接调用（会破坏引用相等）
 * - `statusMap` 只存 store，不写回 `Video` 对象
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { shallow } from 'zustand/shallow';
import type {
  AppError as AppErrorShape,
  AppView,
  ErrorAction,
  FilterState,
  PlayerCallbacks,
  PlayerController,
  PlaybackRate,
  SourceFormat,
  VideoStatus,
} from '@/domain/types';
import { APP_NAME, MAX_SOURCES } from '@/config/constants';
import { getEnvInfo } from '@/config/env';
import { AppError } from '@/error/errors';
import { presentError } from '@/error/errorCatalog';
import type { PresentedError } from '@/domain/types';
import { parseSourceInput } from '@/github/sourceInputParser';
import { createPlayerController } from '@/player/videoPlayerController';
import { countUnsupportedFormatRejections } from '@/domain/normalizer';
import { useAppStore } from '@/store/appStore';
import {
  selectActiveFilterCount,
  selectActiveSource,
  selectCounts,
  selectCurrentVideo,
  selectIgnoredCount,
  selectSourceOptions,
  selectTagOptions,
  selectVisibleVideos,
} from '@/store/selectors';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { SEARCH_DEBOUNCE_MS, useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useHashView } from '@/hooks/useHashView';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { AppShell } from '@/ui/layout/AppShell';
import { BottomNav } from '@/ui/layout/BottomNav';
import { Sidebar } from '@/ui/layout/Sidebar';
import { TopBar } from '@/ui/layout/TopBar';
import { BottomSheet } from '@/ui/common/BottomSheet';
import { ToastHost } from '@/ui/common/ToastHost';
import { FilterChips, FilterPanel } from '@/ui/filter/FilterPanel';
import { EmptyState, ParseDetailPanel } from '@/ui/list/ListStates';
import { VideoGrid } from '@/ui/list/VideoGrid';
import { PlayerHost } from '@/ui/player/PlayerHost';
import { SearchBox } from '@/ui/search/SearchBox';
import { SettingsView } from '@/ui/settings/SettingsView';
import { SourceInput } from '@/ui/source/SourceInput';
import { SourceList } from '@/ui/source/SourceList';
import { SAMPLE_STATIC_NOTICE } from '@/sources/sampleSources';

/**
 * 观测列表容器宽度（虚拟滚动列数依赖它）。
 *
 * **单 ref 单节点**：列表区是全局唯一实例（架构 §5.2 / §5.8），跨断点只靠 CSS 换位置，
 * 因此只需观测一个节点。
 *
 * 历史教训：早期把列表区分别塞进桌面/安卓两套布局，于是用「双 ref + 按 isMobile 选一个」
 * 绕过 —— 结果是列表被渲染了两次（`getByTestId('video-grid').count() === 2`），
 * 且隐藏节点 `clientWidth` 为 0 会让列数算错。单实例后两个问题同时消失。
 */
function useContainerWidth(): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }
    setWidth(element.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry !== undefined) {
        setWidth(Math.round(entry.contentRect.width));
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return [ref, width];
}

/** 复制诊断信息到剪贴板（失败静默降级） */
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // 剪贴板不可用（隐私模式 / 非安全上下文）：不阻断主流程
  }
}

export function App(): ReactNode {
  const breakpoint = useBreakpoint();
  const isMobile = breakpoint.isMobile;

  // ── store 订阅 ──
  // 一次性取全量 state 并用 shallow 比较：actions 在 zustand 中引用恒定，
  // 逐个订阅 action 纯属样板；shallow 保证只有实际变化的字段才触发重渲染。
  const {
    sources,
    activeSourceId,
    statusMap,
    ignoredCountMap,
    currentVideoId,
    query,
    debouncedQuery,
    filters,
    view,
    listMode,
    filterSheetOpen,
    sidebarCollapsed,
    sourceInputDraft,
    listScrollTop,
    playerPrefs,
    toasts,
    hydrated,
    hydrate,
    addSource,
    reloadSource,
    removeSource,
    setActiveSource,
    switchSourceFormat,
    loadSample,
    selectVideo,
    retryVideo,
    updateVideoStatus,
    clearAllLocalData,
    setQuery,
    setDebouncedQuery,
    setFilters,
    resetFilters,
    setView,
    setFilterSheetOpen,
    setSidebarCollapsed,
    setSourceInputDraft,
    setListScrollTop,
    setPlayerPrefs,
    setResumeTime,
    pushToast,
    dismissToast,
  } = useAppStore((s) => s, shallow);

  // ── 本地 UI 状态（不进 store：瞬时、与持久化无关）──
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [playerError, setPlayerError] = useState<PresentedError | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [detailSourceId, setDetailSourceId] = useState<string | null>(null);
  const [sourceSheetOpen, setSourceSheetOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [listRef, containerWidth] = useContainerWidth();

  /**
   * 当前播放控制器引用（AC-76 快捷键需要它触达 `<video>`）。
   *
   * controller 由 B 路的 `VideoElement` 创建，App 层拿不到实例；唯一入口是本文件提供的
   * `createController` 工厂 —— 在工厂里捕获引用即可，无需改动 UI 层。
   */
  const controllerRef = useRef<PlayerController | null>(null);

  const createController = useCallback(
    (element: HTMLVideoElement, callbacks: PlayerCallbacks): PlayerController => {
      const controller = createPlayerController(element, callbacks);
      controllerRef.current = controller;
      // destroy 时清空引用，避免快捷键作用在已销毁的控制器上
      const originalDestroy = controller.destroy;
      controller.destroy = (): void => {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
        originalDestroy();
      };
      return controller;
    },
    [],
  );

  // ── 派生数据（纯函数 selector + useMemo）──
  const visible = useMemo(
    () => selectVisibleVideos({ sources, activeSourceId, debouncedQuery, filters, statusMap }),
    [sources, activeSourceId, debouncedQuery, filters, statusMap],
  );
  const tagOptions = useMemo(() => selectTagOptions({ sources, activeSourceId }), [sources, activeSourceId]);
  const sourceOptions = useMemo(() => selectSourceOptions({ sources }), [sources]);
  const counts = useMemo(() => selectCounts({ sources, statusMap }), [sources, statusMap]);
  const currentVideo = useMemo(
    () => selectCurrentVideo({ sources, currentVideoId, statusMap }),
    [sources, currentVideoId, statusMap],
  );
  const activeSource = useMemo(
    () => selectActiveSource({ sources, activeSourceId }),
    [sources, activeSourceId],
  );
  const activeFilterCount = useMemo(() => selectActiveFilterCount({ filters }), [filters]);

  /** 解析详情面板的数据源（当前查看的源，缺省为激活源） */
  const detailEntry = useMemo(() => {
    const id = detailSourceId ?? (typeof activeSourceId === 'string' ? activeSourceId : null);
    if (id === null) {
      return null;
    }
    return sources.find((entry) => entry.source.sourceId === id) ?? null;
  }, [sources, detailSourceId, activeSourceId]);

  const detailUnsupportedCount = useMemo(() => {
    const rejected = detailEntry?.playlist?.rejected ?? [];
    return countUnsupportedFormatRejections(rejected);
  }, [detailEntry]);

  const detailIgnoredCount = useMemo(
    () => selectIgnoredCount({ ignoredCountMap }, detailEntry?.source.sourceId ?? null),
    [ignoredCountMap, detailEntry],
  );

  // ── 生命周期 ──
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  // 首次访问自动加载静态示例（零网络依赖，v1.0 最低交付要求）
  useEffect(() => {
    if (!hydrated) {
      return;
    }
    if (useAppStore.getState().sources.length === 0) {
      useAppStore.getState().loadStaticSampleSource();
    }
  }, [hydrated]);

  const debounced = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  useEffect(() => {
    setDebouncedQuery(debounced);
  }, [debounced, setDebouncedQuery]);

  /**
   * 软键盘是否展开（PRD §7.3：输入框聚焦时页面不得被软键盘顶乱）。
   *
   * 判定：`visualViewport.height` 显著小于 `window.innerHeight` 即视为键盘展开。
   * 阈值取 150px —— 避开移动端地址栏伸缩造成的高度抖动（通常 <100px）。
   *
   * **只产出布尔值**：`AppShell` 自己已在监听 `visualViewport` 写 `--gvh-kb-inset`，
   * 此处不重复写 CSS 变量，避免两处状态打架。
   */
  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null || viewport === undefined) {
      return;
    }
    const update = (): void => {
      setKeyboardOpen(window.innerHeight - viewport.height > 150);
    };
    update();
    viewport.addEventListener('resize', update);
    return () => {
      viewport.removeEventListener('resize', update);
    };
  }, []);

  const { navigate } = useHashView({ view, onViewChange: setView });

  // ── 处理器 ──
  const handleSubmitSource = useCallback(
    async (input: string): Promise<string | null> => {
      const parsed = parseSourceInput(input);
      if (!parsed.ok) {
        return presentError(parsed.error).message;
      }
      await addSource(input);
      return null;
    },
    [addSource],
  );

  const handlePlay = useCallback(
    (videoId: string): void => {
      setPlayerError(null);
      selectVideo(videoId);
      if (isMobile) {
        navigate('player');
      }
    },
    [selectVideo, isMobile, navigate],
  );

  /** 卡片菜单：v1.0 无独立菜单组件，统一落到「该视频所属源的解析详情」 */
  const handleOpenMenu = useCallback(
    (videoId: string): void => {
      for (const entry of sources) {
        if (entry.videos.some((v) => v.id === videoId)) {
          setDetailSourceId(entry.source.sourceId);
          return;
        }
      }
    },
    [sources],
  );

  const handleStatusChange = useCallback(
    (videoId: string, status: VideoStatus, reason: string | null): void => {
      updateVideoStatus(videoId, status, reason);
      if (status === 'playable') {
        setPlayerError(null);
      }
    },
    [updateVideoStatus],
  );

  const handlePlaying = useCallback((): void => {
    setPlayerError(null);
  }, []);

  const handlePlayerError = useCallback(
    (videoId: string, error: AppErrorShape, resumeTime: number | null): void => {
      setResumeTime(resumeTime);
      setPlayerError(presentError(error));
      pushToast(presentError(error), videoId);
    },
    [setResumeTime, pushToast],
  );

  const handleErrorAction = useCallback(
    (action: ErrorAction): void => {
      switch (action) {
        case 'retry':
        case 'check_link':
          if (currentVideoId !== null) {
            setRetrying(true);
            void retryVideo(currentVideoId).finally(() => {
              setRetrying(false);
            });
          }
          break;
        case 'copy_url':
          if (currentVideo !== null) {
            void copyText(currentVideo.url);
          }
          break;
        case 'copy_diagnostic':
          void copyText(new AppError('GVH-E-00', {}).toDiagnosticString(getEnvInfo()));
          break;
        case 'load_sample':
          void loadSample();
          break;
        case 'manage_sources':
          navigate('sources');
          break;
        case 'view_detail':
        case 'view_rejected':
          setDetailSourceId(
            typeof activeSourceId === 'string' ? activeSourceId : (sources[0]?.source.sourceId ?? null),
          );
          break;
        case 'dismiss':
          setPlayerError(null);
          break;
        default:
          break;
      }
    },
    [currentVideoId, currentVideo, retryVideo, loadSample, navigate, activeSourceId, sources],
  );

  const handleToastAction = useCallback(
    (toastId: string, action: ErrorAction): void => {
      dismissToast(toastId);
      handleErrorAction(action);
    },
    [dismissToast, handleErrorAction],
  );

  const handleRateChange = useCallback(
    (rate: PlaybackRate): void => {
      setPlayerPrefs({ rate });
    },
    [setPlayerPrefs],
  );

  const handleCopySourceUrl = useCallback((sourceId: string): void => {
    const entry = useAppStore.getState().sources.find((e) => e.source.sourceId === sourceId);
    if (entry !== undefined) {
      void copyText(entry.source.input);
    }
  }, []);

  const handleSwitchFormat = useCallback(
    (sourceId: string, entryName: string): void => {
      void switchSourceFormat(sourceId, entryName as SourceFormat);
    },
    [switchSourceFormat],
  );

  const handleLoadSample = useCallback((): void => {
    void loadSample();
  }, [loadSample]);

  const handleClearData = useCallback((): void => {
    clearAllLocalData();
    setDetailSourceId(null);
    setPlayerError(null);
  }, [clearAllLocalData]);

  const handleDiagnostic = useCallback((): void => {
    void copyText(new AppError('GVH-E-00', {}).toDiagnosticString(getEnvInfo()));
  }, []);

  // ── 快捷键（仅桌面端；输入框聚焦时由 hook 内部失效）──
  // AC-76：空格 / K 播放暂停、M 静音、/ 聚焦搜索、Esc 关闭抽屉。
  // 播放控制通过 controllerRef 触达 <video>：controller 由 VideoElement 创建，
  // App 层只能通过自己提供的 createController 工厂捕获引用。
  useKeyboardShortcuts({
    enabled: !isMobile,
    shortcuts: [
      { key: ' ', onTrigger: () => controllerRef.current?.togglePlay() },
      { key: 'k', onTrigger: () => controllerRef.current?.togglePlay() },
      { key: 'm', onTrigger: () => controllerRef.current?.toggleMute() },
      {
        key: '/',
        onTrigger: () => {
          document.querySelector<HTMLInputElement>('[role="searchbox"]')?.focus();
        },
      },
      { key: 'Escape', onTrigger: () => setFilterSheetOpen(false) },
    ],
  });

  // ── 源管理节点（桌面侧边栏与安卓「源」页共用）──
  // 必须在 listContent 之前定义并 memo 化：sources 视图分支要引用它们，
  // 而 listContent 的 useMemo 依赖数组需要引用稳定的节点。
  const sourceList: ReactNode = useMemo(
    () => (
      <SourceList
        entries={sources}
        activeSourceId={activeSourceId}
        allVideoCount={visible.allCount}
        userSourceCount={counts.userSourceCount}
        onSelectSource={(id: string | 'ALL') => setActiveSource(id)}
        onRetry={(id: string) => void reloadSource(id)}
        onViewDetail={(id: string) => setDetailSourceId(id)}
        onCopyUrl={handleCopySourceUrl}
        onSwitchFormat={handleSwitchFormat}
        onDelete={(id: string) => removeSource(id)}
      />
    ),
    [
      sources,
      activeSourceId,
      visible.allCount,
      counts.userSourceCount,
      setActiveSource,
      reloadSource,
      handleCopySourceUrl,
      handleSwitchFormat,
      removeSource,
    ],
  );

  const sourceInput: ReactNode = useMemo(
    () => (
      <SourceInput
        draft={sourceInputDraft}
        onDraftChange={setSourceInputDraft}
        onSubmit={handleSubmitSource}
        isMobile={isMobile}
      />
    ),
    [sourceInputDraft, setSourceInputDraft, handleSubmitSource, isMobile],
  );

  // ── 主内容区（桌面 / 安卓共用同一份内容节点）──
  const listContent: ReactNode = useMemo(() => {
    if (view === 'me') {
      return (
        <SettingsView
          onClearData={handleClearData}
          onLoadSample={handleLoadSample}
          onCopyDiagnostic={handleDiagnostic}
          diagnostic={new AppError('GVH-E-00', {}).toDiagnosticString(getEnvInfo())}
          sourceCount={counts.userSourceCount}
          brokenCount={counts.brokenCount}
        />
      );
    }

    // PRD §7.2：安卓底部导航 3 项为「列表 / 源 / 我的」。「源」页顶部常驻输入框（裁决 4）。
    if (view === 'sources') {
      return (
        <div className="flex h-full min-w-0 flex-col overflow-y-auto">
          <div className="border-b border-[var(--gvh-border)] p-4">{sourceInput}</div>
          <div className="min-h-0 flex-1 p-4">{sourceList}</div>
        </div>
      );
    }

    if (visible.isEmpty) {
      const variant =
        sources.length === 0
          ? 'no-source'
          : visible.isFiltered
            ? debouncedQuery.length > 0
              ? 'search'
              : 'filter'
            : 'no-video';
      return (
        <EmptyState
          variant={variant}
          query={debouncedQuery}
          filterCount={activeFilterCount}
          rejectedReasons={activeSource?.playlist?.rejected.map((r) => r.reason) ?? []}
          onAddSource={() => setSourceSheetOpen(true)}
          onLoadSample={handleLoadSample}
          onClearSearch={() => setQuery('')}
          onResetFilters={resetFilters}
          onViewDetail={() => setDetailSourceId(activeSource?.source.sourceId ?? null)}
          onManageSources={() => navigate('sources')}
        />
      );
    }

    return (
      <VideoGrid
        videos={visible.videos}
        containerWidth={containerWidth}
        isDesktop={!isMobile}
        isListMode={listMode === 'list'}
        activeVideoId={currentVideoId}
        onPlay={handlePlay}
        onOpenMenu={handleOpenMenu}
        scrollTop={listScrollTop}
        onScrollTopChange={setListScrollTop}
      />
    );
  }, [
    view, visible, sources.length, debouncedQuery, activeFilterCount, activeSource,
    counts, containerWidth, isMobile, listMode, currentVideoId, listScrollTop,
    handlePlay, handleOpenMenu, handleLoadSample, handleClearData, handleDiagnostic,
    setQuery, resetFilters, navigate, setListScrollTop,
    sourceList, sourceInput,
  ]);

  const searchBox: ReactNode = (
    <SearchBox
      query={query}
      onQueryChange={setQuery}
      hitCount={visible.hitCount}
      totalCount={visible.totalCount}
      isMobile={isMobile}
    />
  );

  const filterPanel: ReactNode = (
    <FilterPanel
      filters={filters}
      onFiltersChange={(next: FilterState) => setFilters(next)}
      onReset={resetFilters}
      sourceOptions={sourceOptions}
      tagOptions={tagOptions}
      resultCount={visible.videos.length}
    />
  );

  /**
   * ★ 列表区：**全局唯一实例**（架构 §5.2 / §5.8）。
   *
   * 交给 `<AppShell listArea>` 后，桌面为 `[sidebar][list][player]`、
   * 安卓为 `[topBar][list][bottomNav]`，跨断点只靠 CSS 换位置、绝不卸载，
   * 因此滚动位置与播放进度不丢失（AC-78/79）。
   *
   * 「数据可能已过期」提示、筛选 chips 与搜索框只属于**列表**视图；
   * 「源」与「我的」视图不显示它们，避免把无关信息压在页面顶部。
   */
  const listArea: ReactNode = (
    <div className="flex h-full min-w-0 flex-col">
      {view === 'list' && activeSource !== null &&
      (activeSource.stale || activeSource.notice !== null) ? (
        <p className="border-b border-[var(--gvh-border)] px-4 py-2 text-[12px] leading-[16px] text-[var(--gvh-warning)]">
          {activeSource.notice ?? SAMPLE_STATIC_NOTICE}
        </p>
      ) : null}
      {view === 'list' && activeFilterCount > 0 ? (
        <FilterChips
          filters={filters}
          onFiltersChange={setFilters}
          onReset={resetFilters}
          sourceOptions={sourceOptions}
        />
      ) : null}
      {/* 搜索框单实例：不再同时传给 Sidebar 与 TopBar（那会产生 2 个 role="searchbox"） */}
      {view === 'list' ? (
        <div className="border-b border-[var(--gvh-border)] px-4 py-3">{searchBox}</div>
      ) : null}
      <div ref={listRef} className="min-h-0 flex-1">
        {listContent}
      </div>
    </div>
  );

  /** 桌面侧边栏（响应式显隐由 `Sidebar` 自身承担） */
  const sidebarNode: ReactNode = (
    <Sidebar
      collapsed={sidebarCollapsed}
      onToggleCollapsed={() => setSidebarCollapsed(!sidebarCollapsed)}
      sourceInput={sourceInput}
      sourceList={sourceList}
      filterPanel={filterPanel}
      onOpenSettings={() => navigate('me')}
    />
  );

  /** 安卓顶部栏（不再接收 searchBox，避免重复实例） */
  const topBarNode: ReactNode = (
    <TopBar
      onAddSource={() => setSourceSheetOpen(true)}
      keyboardOpen={keyboardOpen}
    />
  );

  /** 安卓底部导航 */
  const bottomNavNode: ReactNode = (
    <BottomNav
      currentView={view}
      onNavigate={(next: AppView) => navigate(next)}
      keyboardOpen={keyboardOpen}
    />
  );

  const playerHost: ReactNode = (
    <PlayerHost
      video={currentVideo}
      createController={createController}
      onStatusChange={handleStatusChange}
      onPlaying={handlePlaying}
      onError={handlePlayerError}
      error={playerError}
      onErrorAction={handleErrorAction}
      retrying={retrying}
      rate={playerPrefs.rate}
      onRateChange={handleRateChange}
      panelCollapsed={panelCollapsed}
      onTogglePanelCollapsed={() => setPanelCollapsed((prev) => !prev)}
      onBack={() => navigate('list')}
      isMobile={isMobile}
    />
  );

  return (
    <>
      <title>{APP_NAME}</title>
      <AppShell
        sidebar={sidebarNode}
        topBar={topBarNode}
        bottomNav={bottomNavNode}
        listArea={listArea}
        playerHost={playerHost}
        toastHost={
          <ToastHost
            toasts={toasts}
            onDismiss={dismissToast}
            onAction={handleToastAction}
            isPlayerView={view === 'player'}
            isMobile={isMobile}
          />
        }
        playerOverlayVisible={view === 'player'}
        keyboardOpen={keyboardOpen}
      />

      {/* 解析详情（桌面 / 安卓统一弹层） */}
      <ParseDetailPanel
        open={detailSourceId !== null && detailEntry !== null}
        onClose={() => setDetailSourceId(null)}
        total={detailEntry?.playlist?.videoCount ?? 0}
        rejected={detailEntry?.playlist?.rejected ?? []}
        warnings={detailEntry?.playlist?.warnings ?? []}
        ignoredCount={detailIgnoredCount}
        unsupportedFormatCount={detailUnsupportedCount}
      />

      {/* 安卓：添加源抽屉 */}
      <BottomSheet
        open={sourceSheetOpen}
        title="添加源"
        onClose={() => setSourceSheetOpen(false)}
      >
        {sourceInput}
        <p className="mt-2 text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">
          已添加 {counts.userSourceCount} / {MAX_SOURCES} 个源
        </p>
      </BottomSheet>

      {/* 安卓：筛选抽屉 */}
      <BottomSheet
        open={filterSheetOpen}
        title="筛选"
        onClose={() => setFilterSheetOpen(false)}
      >
        {filterPanel}
      </BottomSheet>
    </>
  );
}

export default App;
