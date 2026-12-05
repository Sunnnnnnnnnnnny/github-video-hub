import { useCallback, useEffect, useRef } from 'react';

/** 长按判定阈值（ms），UI 设计 §6.14 固定 500ms */
export const LONG_PRESS_DURATION_MS = 500;

/** 判定为「移动而非长按」的位移阈值（px），超过则取消长按 */
const MOVE_CANCEL_THRESHOLD_PX = 10;

export interface UseLongPressOptions {
  /** 长按触发回调 */
  onLongPress: () => void;
  /** 普通点击回调（未达到长按时触发） */
  onClick?: () => void;
  /** 长按阈值（ms），默认 {@link LONG_PRESS_DURATION_MS} */
  durationMs?: number;
  /** 是否启用（桌面端可传 false，仅用右键菜单） */
  enabled?: boolean;
}

export interface LongPressHandlers {
  onPointerDown: (event: React.PointerEvent) => void;
  onPointerMove: (event: React.PointerEvent) => void;
  onPointerUp: (event: React.PointerEvent) => void;
  onPointerCancel: (event: React.PointerEvent) => void;
  onPointerLeave: (event: React.PointerEvent) => void;
  onContextMenu: (event: React.MouseEvent) => void;
}

/**
 * 长按手势 hook（安卓卡片操作菜单）。
 *
 * **实现要点**：
 * - 只响应主指针（`isPrimary`），避免多指误触
 * - 指针位移超过 10px 视为滚动，**取消**长按（否则列表滚动时会误弹菜单）
 * - 长按触发后置 `firedRef`，使随后的 `click` 不再触发 `onClick`
 * - 同时提供 `onContextMenu`：桌面端右键走同一菜单，且在触摸长按时阻止系统菜单
 *
 * @param options 长按回调与配置
 * @returns 可直接展开到元素上的事件处理器
 */
export function useLongPress({
  onLongPress,
  onClick,
  durationMs = LONG_PRESS_DURATION_MS,
  enabled = true,
}: UseLongPressOptions): LongPressHandlers {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);

  const callbacksRef = useRef({ onLongPress, onClick });
  callbacksRef.current = { onLongPress, onClick };

  const clearTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent): void => {
      if (!enabled) {
        return;
      }
      // 只认主指针；鼠标只认左键
      if (!event.isPrimary) {
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }

      firedRef.current = false;
      pointerIdRef.current = event.pointerId;
      startPosRef.current = { x: event.clientX, y: event.clientY };

      clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        firedRef.current = true;
        callbacksRef.current.onLongPress();
      }, durationMs);
    },
    [clearTimer, durationMs, enabled],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent): void => {
      if (timerRef.current === null) {
        return;
      }
      const start = startPosRef.current;
      if (start === null) {
        return;
      }
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      // 位移过大视为列表滚动，取消长按
      if (Math.hypot(dx, dy) > MOVE_CANCEL_THRESHOLD_PX) {
        clearTimer();
      }
    },
    [clearTimer],
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent): void => {
      if (pointerIdRef.current !== event.pointerId) {
        return;
      }
      pointerIdRef.current = null;
      startPosRef.current = null;

      const wasLongPress = firedRef.current;
      const hadTimer = timerRef.current !== null;
      clearTimer();

      if (wasLongPress) {
        // 长按已触发，不再走点击逻辑
        return;
      }
      if (hadTimer && enabled) {
        callbacksRef.current.onClick?.();
      }
    },
    [clearTimer, enabled],
  );

  const handlePointerCancel = useCallback(
    (_event: React.PointerEvent): void => {
      pointerIdRef.current = null;
      startPosRef.current = null;
      clearTimer();
    },
    [clearTimer],
  );

  const handleContextMenu = useCallback(
    (event: React.MouseEvent): void => {
      if (!enabled) {
        return;
      }
      // 长按已由 onLongPress 处理，阻止系统上下文菜单重复弹出
      if (firedRef.current) {
        event.preventDefault();
        return;
      }
      // 桌面右键：复用同一菜单。
      // React 的 onContextMenu 是 MouseEvent（无 pointerType），
      // 触摸长按已在上方 firedRef 分支拦截，此处到达即为鼠标右键。
      event.preventDefault();
      callbacksRef.current.onLongPress();
    },
    [enabled],
  );

  return {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerCancel,
    onPointerLeave: handlePointerCancel,
    onContextMenu: handleContextMenu,
  };
}
