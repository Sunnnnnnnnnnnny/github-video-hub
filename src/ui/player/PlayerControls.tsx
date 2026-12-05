import {
  CircleAlert,
  Maximize,
  Minimize,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useId } from 'react';

import {
  DURATION_UNKNOWN,
  IconButton,
  Spinner,
  formatDuration,
  formatTimePair,
} from '@/ui/common/primitives';
import { ERROR_ACTION_LABELS } from '@/error/errorCatalog';
import type { ErrorAction, PlaybackRate, PresentedError } from '@/domain/types';

/** 播放控制条文案常量 */
export const PLAYER_LABELS = {
  play: '播放',
  pause: '暂停',
  mute: '静音',
  unmute: '取消静音',
  fullscreen: '全屏',
  exitFullscreen: '退出全屏',
  rate: '倍速',
  progress: '播放进度',
  retrying: '正在重试…',
  tapToPlay: '点击播放',
  buffering: '缓冲中',
} as const;

/** 键盘步进（秒）——UI 设计 §10.4 */
const KEY_STEP_SMALL = 5;
const KEY_STEP_LARGE = 30;

/** 进度条视觉高度（px）；命中区由 ::before 上下各扩 20px 达到 44px */
const PROGRESS_VISUAL_HEIGHT = 4;

/** 进度条命中区外扩量（px） */
const PROGRESS_HIT_EXPAND = 20;

export interface PlayerControlsProps {
  /** 播放器 controller */
  controller: PlayerControllerLike | null;
  /** 是否正在播放 */
  isPlaying: boolean;
  /** 是否缓冲中 */
  isBuffering: boolean;
  /** 当前播放位置（秒） */
  currentTime: number;
  /** 总时长（秒）；未知为 null */
  duration: number | null;
  /** 是否静音 */
  muted: boolean;
  /** 是否全屏 */
  isFullscreen: boolean;
  /** 当前倍速 */
  rate: PlaybackRate;
  /** 是否显示控制条（自动隐藏） */
  visible: boolean;
  /** 当前错误（已呈现）；null 时不显示错误条 */
  error: PresentedError | null;
  /** 是否正在重试 */
  retrying: boolean;
  /** 错误动作回调 */
  onErrorAction: (action: ErrorAction) => void;
  /** 播放/暂停切换 */
  onTogglePlay: () => void;
  /** 静音切换 */
  onToggleMute: () => void;
  /** 全屏切换 */
  onToggleFullscreen: () => void;
  /** 打开倍速选择 */
  onOpenRateSheet: () => void;
}

/** controller 的最小子集（UI 只用到这些方法） */
export interface PlayerControllerLike {
  seek(seconds: number): void;
  seekBy(deltaSeconds: number): void;
  togglePlay(): void;
  toggleMute(): void;
  toggleFullscreen(): Promise<void>;
}

/**
 * 播放控制条。
 *
 * **进度条硬约束（AC-42/43/87）**：
 * - `role="slider"` + 键盘可调（←/→ 5s、PageUp/PageDown 30s、Home/End）
 * - `aria-valuetext` 用 `mm:ss / mm:ss`
 * - **时长未知时显示 `--:-- / --:--`，绝不出现 `NaN`**
 * - 触摸命中区 44px（视觉仅 4px，用 `::before` 上下各扩 20px）
 *
 * @param props 播放状态与回调
 */
export function PlayerControls({
  controller,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  muted,
  isFullscreen,
  rate,
  visible,
  error,
  retrying,
  onErrorAction,
  onTogglePlay,
  onToggleMute,
  onToggleFullscreen,
  onOpenRateSheet,
}: PlayerControlsProps): ReactNode {
  const sliderId = useId();
  const errorId = useId();

  const safeDuration = duration !== null && Number.isFinite(duration) && duration > 0 ? duration : null;
  const safeCurrent = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
  const progressPercent =
    safeDuration !== null ? Math.min(100, (safeCurrent / safeDuration) * 100) : 0;

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent): void => {
      if (controller === null) {
        return;
      }
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          controller.seekBy(-KEY_STEP_SMALL);
          break;
        case 'ArrowRight':
          event.preventDefault();
          controller.seekBy(KEY_STEP_SMALL);
          break;
        case 'PageDown':
          event.preventDefault();
          controller.seekBy(-KEY_STEP_LARGE);
          break;
        case 'PageUp':
          event.preventDefault();
          controller.seekBy(KEY_STEP_LARGE);
          break;
        case 'Home':
          event.preventDefault();
          controller.seek(0);
          break;
        case 'End':
          event.preventDefault();
          if (safeDuration !== null) {
            controller.seek(safeDuration);
          }
          break;
        default:
          break;
      }
    },
    [controller, safeDuration],
  );

  const handleSliderClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>): void => {
      if (controller === null || safeDuration === null) {
        return;
      }
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) {
        return;
      }
      const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      controller.seek(ratio * safeDuration);
    },
    [controller, safeDuration],
  );

  return (
    <div className="flex w-full flex-col">
      {/* 错误条：位于控制条上方 */}
      {error !== null ? (
        <div
          id={errorId}
          role="alert"
          aria-live="assertive"
          className="flex min-h-[48px] w-full items-center gap-2 border-l-4 border-l-[var(--gvh-danger)] bg-[rgba(127,29,29,0.92)] px-3 py-2"
        >
          <CircleAlert
            size={20}
            strokeWidth={2}
            aria-hidden="true"
            className="shrink-0 text-[#fecaca]"
          />
          <span className="line-clamp-2 min-w-0 flex-1 text-[14px] leading-[20px] text-white">
            {retrying ? PLAYER_LABELS.retrying : error.message}
          </span>
          <div className="flex shrink-0 gap-2">
            {error.actions.slice(0, 2).map((action) => (
              <button
                key={action}
                type="button"
                aria-busy={retrying && action === 'retry' ? 'true' : undefined}
                onClick={() => onErrorAction(action)}
                className="flex min-h-touch min-w-[72px] items-center justify-center gap-1 rounded-lg bg-white/15 px-3 text-[14px] leading-[20px] text-white focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)]"
              >
                {retrying && action === 'retry' ? <Spinner size={16} /> : null}
                {ERROR_ACTION_LABELS[action]}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* 控制条主体 */}
      <div
        className={`flex w-full flex-col gap-1 bg-black/70 px-3 pb-[calc(8px+var(--safe-bottom))] pt-2 transition-opacity motion-reduce:transition-none ${
          visible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        style={{ touchAction: 'manipulation' }}
      >
        {/* 进度条：视觉 4px，命中区 44px */}
        <div
          id={sliderId}
          role="slider"
          tabIndex={0}
          aria-label={PLAYER_LABELS.progress}
          aria-valuemin={0}
          aria-valuemax={safeDuration ?? 0}
          aria-valuenow={Math.round(safeCurrent)}
          aria-valuetext={formatTimePair(safeCurrent, safeDuration)}
          onKeyDown={handleKeyDown}
          onClick={handleSliderClick}
          className="gvh-progress relative w-full cursor-pointer focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)]"
          style={{ height: `${PROGRESS_VISUAL_HEIGHT}px` }}
        >
          <div className="h-full w-full rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-[var(--gvh-brand)]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* 按钮行 */}
        <div className="flex items-center gap-2">
          <IconButton
            variant="overlay"
            icon={
              isBuffering ? (
                <Spinner size={16} />
              ) : isPlaying ? (
                <Pause size={22} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Play size={22} strokeWidth={2} aria-hidden="true" />
              )
            }
            label={isPlaying ? PLAYER_LABELS.pause : PLAYER_LABELS.play}
            loading={isBuffering}
            onClick={onTogglePlay}
          />

          <IconButton
            variant="overlay"
            icon={
              muted ? (
                <VolumeX size={22} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Volume2 size={22} strokeWidth={2} aria-hidden="true" />
              )
            }
            label={muted ? PLAYER_LABELS.unmute : PLAYER_LABELS.mute}
            pressed={muted}
            onClick={onToggleMute}
          />

          {/* 时间显示：未知时 --:-- / --:-- */}
          <span className="ml-1 text-[13px] leading-[18px] tabular-nums text-white">
            {formatDuration(safeCurrent)} /{' '}
            {safeDuration !== null ? formatDuration(safeDuration) : DURATION_UNKNOWN}
          </span>

          <span className="flex-1" />

          <button
            type="button"
            aria-label={PLAYER_LABELS.rate}
            onClick={onOpenRateSheet}
            className="flex min-h-touch min-w-touch items-center justify-center rounded-full bg-black/55 px-2 text-[13px] leading-[18px] font-semibold text-white hover:bg-black/75 focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)]"
          >
            {rate}×
          </button>

          <IconButton
            variant="overlay"
            icon={
              isFullscreen ? (
                <Minimize size={22} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Maximize size={22} strokeWidth={2} aria-hidden="true" />
              )
            }
            label={isFullscreen ? PLAYER_LABELS.exitFullscreen : PLAYER_LABELS.fullscreen}
            onClick={onToggleFullscreen}
          />
        </div>
      </div>

      {/* 进度条命中区外扩样式（44px 触摸热区） */}
      <style>{`
        .gvh-progress::before {
          content: '';
          position: absolute;
          left: 0;
          right: 0;
          top: -${PROGRESS_HIT_EXPAND}px;
          bottom: -${PROGRESS_HIT_EXPAND}px;
        }
      `}</style>
    </div>
  );
}
