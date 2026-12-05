import { ChevronLeft, PanelRightClose, PanelRightOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { IconButton } from '@/ui/common/primitives';
import { PlayerControls } from '@/ui/player/PlayerControls';
import type { PlayerControllerLike } from '@/ui/player/PlayerControls';
import { VideoElement } from '@/ui/player/VideoElement';
import { FormatBadge, SourceLabel, StatusBadge } from '@/ui/list/StatusBadge';
import type {
  ErrorAction,
  PlaybackRate,
  PlayerCallbacks,
  PlayerController,
  PresentedError,
  Video,
} from '@/domain/types';

/** 播放器面板文案常量 */
export const PLAYER_HOST_LABELS = {
  back: '返回列表',
  noVideo: '选择一个视频开始播放',
  collapsePanel: '折叠播放器面板',
  expandPanel: '展开播放器面板',
  infoTitle: '播放信息',
  rateSheetTitle: '选择倍速',
} as const;

/** 控制条自动隐藏延迟（ms）——UI 设计 §10.5 */
const CONTROLS_AUTO_HIDE_MS = 3000;

export interface PlayerHostProps {
  /** 当前视频；null 时显示占位 */
  video: Video | null;
  /**
   * controller 工厂（依赖注入，见 VideoElement 的说明）。
   * 由 `App.tsx` 传入 `createPlayerController`，UI 层不直接 import。
   */
  createController: (element: HTMLVideoElement, callbacks: PlayerCallbacks) => PlayerController;
  /** status 变化回调 */
  onStatusChange: (videoId: string, status: Video['status'], reason: string | null) => void;
  /** 播放开始回调 */
  onPlaying: (videoId: string) => void;
  /** 错误回调 */
  onError: (videoId: string, error: Parameters<PlayerCallbacks['onError']>[1], resumeTime: number | null) => void;
  /** 当前错误（已呈现） */
  error: PresentedError | null;
  /** 错误动作回调 */
  onErrorAction: (action: ErrorAction) => void;
  /** 是否正在重试 */
  retrying: boolean;
  /** 当前倍速 */
  rate: PlaybackRate;
  /** 倍速变化回调 */
  onRateChange: (rate: PlaybackRate) => void;
  /** 播放器面板是否折叠（桌面端；AC-72 裁决新增能力） */
  panelCollapsed: boolean;
  /** 折叠/展开回调 */
  onTogglePanelCollapsed: () => void;
  /** 安卓端返回列表回调 */
  onBack: () => void;
  /** 是否为安卓端 */
  isMobile: boolean;
}

/**
 * 播放器容器。
 *
 * **全局唯一实例（架构 §4.23 D-07）**：由 `AppShell` 只渲染一次，
 * 桌面/安卓通过 CSS 显隐切换呈现位置，**不得**在 DesktopLayout / MobileLayout
 * 各写一份 —— 否则子树卸载会丢失播放进度（AC-78/79）。
 *
 * @param props 视频、controller 工厂与各回调
 */
export function PlayerHost({
  video,
  createController,
  onStatusChange,
  onPlaying,
  onError,
  error,
  onErrorAction,
  retrying,
  rate,
  onRateChange,
  panelCollapsed,
  onTogglePanelCollapsed,
  onBack,
  isMobile,
}: PlayerHostProps): ReactNode {
  const [controller, setController] = useState<PlayerController | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const hideTimerRef = useRef<number | null>(null);

  const resetAutoHide = useCallback((): void => {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
    }
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, CONTROLS_AUTO_HIDE_MS);
  }, []);

  useEffect(() => {
    resetAutoHide();
    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, [resetAutoHide]);

  // 切换视频时重置瞬时态
  useEffect(() => {
    setCurrentTime(0);
    setDuration(video?.duration ?? null);
    setIsPlaying(false);
  }, [video?.id, video?.duration]);

  const handleControllerReady = useCallback((next: PlayerController | null): void => {
    setController(next);
  }, []);

  const handleTimeUpdate = useCallback((time: number, nextDuration: number | null): void => {
    setCurrentTime(time);
    setDuration(nextDuration);
  }, []);

  const handleTogglePlay = useCallback((): void => {
    controller?.togglePlay();
    setIsPlaying((prev) => !prev);
    resetAutoHide();
  }, [controller, resetAutoHide]);

  const handleToggleMute = useCallback((): void => {
    controller?.toggleMute();
    setMuted((prev) => !prev);
    resetAutoHide();
  }, [controller, resetAutoHide]);

  const handleToggleFullscreen = useCallback((): void => {
    void controller?.toggleFullscreen();
    setIsFullscreen((prev) => !prev);
    resetAutoHide();
  }, [controller, resetAutoHide]);

  const handleSingleTap = useCallback((): void => {
    setControlsVisible((prev) => !prev);
  }, []);

  const handleOpenRateSheet = useCallback((): void => {
    // v1.0：倍速切换直接循环，避免额外 BottomSheet 依赖
    const rates: PlaybackRate[] = [0.5, 0.75, 1, 1.25, 1.5, 2];
    const index = rates.indexOf(rate);
    const next = rates[(index + 1) % rates.length];
    if (next !== undefined) {
      onRateChange(next);
    }
  }, [onRateChange, rate]);

  const controllerLike: PlayerControllerLike | null = controller;

  /**
   * 桌面端折叠态（**CSS 显隐，绝不条件渲染**）。
   *
   * ## 为什么不能用提前 return（修复 P0：违反 D-07）
   *
   * 原实现在折叠时 `return` 一个只含展开按钮的 `<aside>`，导致 `<VideoElement>`
   * / `<video>` **被卸载**（实测折叠后 `videoCount` 由 1 → 0）。
   * 这直接违反架构 D-07 / §5.2「布局切换用 CSS 显隐，**绝不用条件渲染**
   * → 否则丢播放进度与滚动位置」，也违反 AC-78/AC-79。
   *
   * 现在改为**单一返回**：`<VideoElement>` 始终挂载，折叠时仅给主体加 `hidden`
   * （`display:none`）。浏览器对 `display:none` 的媒体元素**仍继续播放**，
   * 因此播放不中断、进度不丢失 —— 这正是 D-07 要的语义。
   */
  const collapsed = !isMobile && panelCollapsed;

  return (
    <aside
      aria-label="播放器"
      className={
        collapsed
          ? 'flex h-full w-12 shrink-0 flex-col items-center gap-2 border-l border-[var(--gvh-border)] bg-[var(--gvh-surface)] py-3'
          : 'flex h-full w-full shrink-0 flex-col bg-[var(--gvh-bg)] md:w-[480px]'
      }
      onPointerMove={collapsed ? undefined : resetAutoHide}
    >
      {/* 折叠态：只露出窄条展开按钮 */}
      {collapsed ? (
        <IconButton
          icon={<PanelRightOpen size={20} strokeWidth={2} aria-hidden="true" />}
          label={PLAYER_HOST_LABELS.expandPanel}
          aria-expanded={false}
          onClick={onTogglePanelCollapsed}
        />
      ) : null}

      {/*
        播放器主体：折叠时 `hidden`（display:none）但**保持挂载**。
        注意 `hidden` 只是视觉隐藏 —— 媒体元素在其下继续播放。
      */}
      <div className={collapsed ? 'hidden' : 'flex h-full w-full min-w-0 flex-col'}>
        {/* 视频区 */}
        <div className="relative flex-1 bg-black">
          {video !== null ? (
            <VideoElement
              video={video}
              createController={createController}
              onPlaying={onPlaying}
              onStatusChange={onStatusChange}
              onError={onError}
              onTimeUpdate={handleTimeUpdate}
              onControllerReady={handleControllerReady}
              onToggleFullscreen={handleToggleFullscreen}
              onSingleTap={handleSingleTap}
              onBufferingChange={setIsBuffering}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center px-6 text-center">
              <p className="text-[14px] leading-[20px] text-[var(--gvh-text-muted)]">
                {PLAYER_HOST_LABELS.noVideo}
              </p>
            </div>
          )}

          {/* 安卓返回按钮 */}
          {isMobile ? (
            <div className="absolute left-2 top-[calc(var(--safe-top)+8px)] z-10">
              <IconButton
                variant="overlay"
                icon={<ChevronLeft size={22} strokeWidth={2} aria-hidden="true" />}
                label={PLAYER_HOST_LABELS.back}
                onClick={onBack}
              />
            </div>
          ) : null}

          {/* 控制条（绝对定位在视频区底部） */}
          {video !== null ? (
            <div className="absolute inset-x-0 bottom-0">
              <PlayerControls
                controller={controllerLike}
                isPlaying={isPlaying}
                isBuffering={isBuffering}
                currentTime={currentTime}
                duration={duration}
                muted={muted}
                isFullscreen={isFullscreen}
                rate={rate}
                visible={controlsVisible}
                error={error}
                retrying={retrying}
                onErrorAction={onErrorAction}
                onTogglePlay={handleTogglePlay}
                onToggleMute={handleToggleMute}
                onToggleFullscreen={handleToggleFullscreen}
                onOpenRateSheet={handleOpenRateSheet}
              />
            </div>
          ) : null}
        </div>

        {/* 播放信息区 */}
        {video !== null ? (
          <div className="shrink-0 border-t border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <StatusBadge status={video.status} />
                <FormatBadge format={video.containerFormat} />
              </div>
              {!isMobile ? (
                <IconButton
                  icon={<PanelRightClose size={20} strokeWidth={2} aria-hidden="true" />}
                  label={PLAYER_HOST_LABELS.collapsePanel}
                  aria-expanded
                  onClick={onTogglePanelCollapsed}
                />
              ) : null}
            </div>

            <h2 className="line-clamp-2 text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)] [overflow-wrap:anywhere]">
              {video.title}
            </h2>

            {video.description !== null ? (
              <p className="mt-1 line-clamp-3 text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
                {video.description}
              </p>
            ) : null}

            <div className="mt-2 flex items-center gap-2">
              <SourceLabel owner={video.source.owner} repo={video.source.repo} />
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
