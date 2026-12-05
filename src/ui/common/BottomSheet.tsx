import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { IconButton } from '@/ui/common/primitives';

/** 抽屉文案常量 */
export const BOTTOM_SHEET_LABELS = {
  close: '关闭',
} as const;

/** 下滑关闭的位移阈值（px）——UI 设计 §6.4 */
const DRAG_CLOSE_DISTANCE_PX = 80;

/** 下滑关闭的速度阈值（px/ms） */
const DRAG_CLOSE_VELOCITY = 0.5;

export interface BottomSheetProps {
  /** 是否打开 */
  open: boolean;
  /** 标题 */
  title: string;
  /** 关闭回调 */
  onClose: () => void;
  /** 内容 */
  children: ReactNode;
  /** 是否处理中（内容区显示 Spinner） */
  loading?: boolean;
}

/**
 * 安卓底部抽屉（筛选面板 / 倍速选择 / 添加源 / 长按菜单 / 解析详情）。
 *
 * **无障碍**：`role="dialog"` + `aria-modal="true"` + `aria-labelledby`；
 * 焦点锁定；`Esc` 关闭；关闭后焦点回到触发元素；打开时 `body` 锁定滚动。
 *
 * **手势**：下滑关闭（拖动距离 > 80px 或速度 > 0.5px/ms）。
 * 把手视觉 32×4px，命中区 44×44（用 `::before` 扩大）。
 *
 * @param props 打开状态、标题、内容与回调
 */
export function BottomSheet({
  open,
  title,
  onClose,
  children,
  loading = false,
}: BottomSheetProps): ReactNode {
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);

  const [dragOffset, setDragOffset] = useState(0);

  // 打开时锁定 body 滚动并记录触发元素；关闭后还原
  useEffect(() => {
    if (!open) {
      return;
    }
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const container = sheetRef.current;
      if (container === null) {
        return;
      }
      const focusable = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) {
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    },
    [onClose],
  );

  const handlePointerDown = useCallback((event: React.PointerEvent): void => {
    dragStartRef.current = { y: event.clientY, time: Date.now() };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const handlePointerMove = useCallback((event: React.PointerEvent): void => {
    const start = dragStartRef.current;
    if (start === null) {
      return;
    }
    setDragOffset(Math.max(0, event.clientY - start.y));
  }, []);

  const handlePointerUp = useCallback(
    (event: React.PointerEvent): void => {
      const start = dragStartRef.current;
      dragStartRef.current = null;
      if (start === null) {
        return;
      }
      const distance = Math.max(0, event.clientY - start.y);
      const elapsed = Math.max(1, Date.now() - start.time);
      const velocity = distance / elapsed;

      if (distance > DRAG_CLOSE_DISTANCE_PX || velocity > DRAG_CLOSE_VELOCITY) {
        setDragOffset(0);
        onClose();
        return;
      }
      // 未达阈值：回弹
      setDragOffset(0);
    },
    [onClose],
  );

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col justify-end bg-[var(--gvh-scrim)]"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={handleKeyDown}
        className="flex max-h-[85vh] w-full flex-col rounded-t-2xl bg-[var(--gvh-surface-2)] shadow-[var(--gvh-shadow-lg)]"
        style={{ transform: `translateY(${dragOffset}px)` }}
      >
        {/* 拖拽把手：视觉 32×4px，命中区 44×44（::before 扩大） */}
        <div
          aria-hidden="true"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="gvh-sheet-handle relative flex w-full cursor-grab justify-center pb-2 pt-2"
          style={{ touchAction: 'none' }}
        >
          <span className="h-1 w-8 rounded-full bg-[var(--gvh-surface-3)]" />
        </div>

        {/* 头部 */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--gvh-border)] px-4">
          <h2
            id={titleId}
            className="text-[18px] leading-[26px] font-semibold text-[var(--gvh-text)]"
          >
            {title}
          </h2>
          <IconButton
            icon={<X size={20} strokeWidth={2} aria-hidden="true" />}
            label={BOTTOM_SHEET_LABELS.close}
            autoFocus
            onClick={onClose}
          />
        </header>

        {/* 内容区 */}
        <div
          aria-busy={loading ? 'true' : undefined}
          className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(var(--safe-bottom)+16px)] pt-3"
        >
          {children}
        </div>
      </div>

      <style>{`
        .gvh-sheet-handle::before {
          content: '';
          position: absolute;
          left: 50%;
          top: 50%;
          min-width: 44px;
          min-height: 44px;
          transform: translate(-50%, -50%);
        }
      `}</style>
    </div>
  );
}
