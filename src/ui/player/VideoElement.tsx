import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef } from 'react';

import type { PlayerCallbacks, PlayerController, Video } from '@/domain/types';

/** 双击判定窗口（ms）——自实现，不用 `dblclick`（架构 §5.9） */
const DOUBLE_TAP_WINDOW_MS = 300;

/** 判定为「移动而非点击」的位移阈值（px） */
const TAP_MOVE_THRESHOLD_PX = 12;

export interface VideoElementProps {
  /** 当前视频；null 时不加载 */
  video: Video | null;
  /**
   * controller 工厂。
   *
   * **依赖注入（架构 §13.4 冲突的解决）**：UI 层被禁止 import
   * `@/player/videoPlayerController`，因此由 `App.tsx` 传入
   * `createPlayerController`。UI 层不造替代实现。
   */
  createController: (element: HTMLVideoElement, callbacks: PlayerCallbacks) => PlayerController;
  /** 播放回调 */
  onPlaying: (videoId: string) => void;
  /** status 变化回调 */
  onStatusChange: (videoId: string, status: Video['status'], reason: string | null) => void;
  /** 错误回调 */
  onError: (videoId: string, error: Parameters<PlayerCallbacks['onError']>[1], resumeTime: number | null) => void;
  /** 时间更新回调（高频，调用方自行节流） */
  onTimeUpdate?: (currentTime: number, duration: number | null) => void;
  /** controller 就绪回调（供 PlayerControls 使用） */
  onControllerReady: (controller: PlayerController | null) => void;
  /** 双击/双点全屏回调 */
  onToggleFullscreen: () => void;
  /** 单击回调（切换控制条显隐） */
  onSingleTap?: () => void;
  /** 缓冲状态变化回调（由原生 waiting/playing/canplay 事件驱动） */
  onBufferingChange?: (isBuffering: boolean) => void;
}

/**
 * `<video>` 元素 + controller 绑定。
 *
 * **硬约束**：
 * - `playsInline` + `preload="metadata"`（**禁止 `autoPlay`**，AC-80）
 * - **禁止设 `crossOrigin`** —— 否则无 CORS 头的第三方视频会从可播变成 CORS 失败
 * - 画面区 `touch-action: none`（手势不被浏览器接管）
 * - 双击全屏用 `pointerup` + 300ms 窗口**自实现**，不用 `dblclick`
 * - `<video>` 全局唯一（由 AppShell 保证只渲染一个 PlayerHost）
 *
 * @param props 视频、controller 工厂与回调
 */
export function VideoElement({
  video,
  createController,
  onPlaying,
  onStatusChange,
  onError,
  onTimeUpdate,
  onControllerReady,
  onToggleFullscreen,
  onSingleTap,
  onBufferingChange,
}: VideoElementProps): ReactNode {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controllerRef = useRef<PlayerController | null>(null);
  const lastTapTimeRef = useRef<number>(0);
  const tapStartPosRef = useRef<{ x: number; y: number } | null>(null);

  // 回调用 ref 持有，避免 controller 因回调引用变化而重建
  const callbacksRef = useRef({
    onPlaying,
    onStatusChange,
    onError,
    onTimeUpdate,
    onControllerReady,
  });
  callbacksRef.current = {
    onPlaying,
    onStatusChange,
    onError,
    onTimeUpdate,
    onControllerReady,
  };

  // 创建 controller（只创建一次，元素不变则不重建）
  useEffect(() => {
    const element = videoRef.current;
    if (element === null) {
      return;
    }

    const controller = createController(element, {
      onStatusChange: (videoId, status, reason) => {
        callbacksRef.current.onStatusChange(videoId, status, reason);
      },
      onError: (videoId, error, resumeTime) => {
        callbacksRef.current.onError(videoId, error, resumeTime);
      },
      onPlaying: (videoId) => {
        callbacksRef.current.onPlaying(videoId);
      },
      onTimeUpdate: (currentTime, duration) => {
        callbacksRef.current.onTimeUpdate?.(currentTime, duration);
      },
    });

    controllerRef.current = controller;
    callbacksRef.current.onControllerReady(controller);

    return () => {
      controllerRef.current = null;
      callbacksRef.current.onControllerReady(null);
      controller.destroy();
    };
  }, [createController]);

  // 切换视频：交给 controller 加载
  useEffect(() => {
    const controller = controllerRef.current;
    if (controller === null || video === null) {
      return;
    }
    void controller.load(video);
  }, [video]);

  const handlePointerDown = useCallback((event: React.PointerEvent): void => {
    tapStartPosRef.current = { x: event.clientX, y: event.clientY };
  }, []);

  const handlePointerUp = useCallback(
    (event: React.PointerEvent): void => {
      const start = tapStartPosRef.current;
      tapStartPosRef.current = null;
      if (start === null) {
        return;
      }
      // 位移过大视为拖动，不算点击
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_MOVE_THRESHOLD_PX) {
        return;
      }

      const now = Date.now();
      if (now - lastTapTimeRef.current <= DOUBLE_TAP_WINDOW_MS) {
        // 双击：全屏
        lastTapTimeRef.current = 0;
        onToggleFullscreen();
        return;
      }

      lastTapTimeRef.current = now;
      onSingleTap?.();
    },
    [onSingleTap, onToggleFullscreen],
  );

  return (
    <video
      ref={videoRef}
      // 硬约束：playsInline + preload=metadata，禁止 autoPlay，禁止 crossOrigin
      playsInline
      preload="metadata"
      className="h-full w-full bg-black object-contain"
      style={{ touchAction: 'none' }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onWaiting={() => onBufferingChange?.(true)}
      onPlaying={() => onBufferingChange?.(false)}
      onCanPlay={() => onBufferingChange?.(false)}
      onPause={() => onBufferingChange?.(false)}
      aria-label={video !== null ? video.title : undefined}
    />
  );
}
