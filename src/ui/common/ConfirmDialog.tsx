import type { ReactNode } from 'react';
import { useCallback, useEffect, useId, useRef } from 'react';

import { Button } from '@/ui/common/primitives';

/** 确认框文案常量 */
export const CONFIRM_LABELS = {
  cancel: '取消',
} as const;

export interface ConfirmDialogProps {
  /** 是否打开 */
  open: boolean;
  /** 标题 */
  title: string;
  /** 正文说明（纯文本） */
  description: string;
  /** 破坏性按钮文字 */
  confirmLabel: string;
  /** 取消回调 */
  onCancel: () => void;
  /** 确认回调 */
  onConfirm: () => void;
  /** 是否为安卓端（动作区纵向堆叠，取消在上） */
  isMobile: boolean;
  /** 是否处理中 */
  busy?: boolean;
}

/**
 * 破坏性操作二次确认框（删除源 / 清除本地数据）。
 *
 * **无障碍硬约束**：
 * - `role="alertdialog"` + `aria-modal="true"`
 * - `aria-labelledby` → 标题 id；`aria-describedby` → 正文 id
 * - 打开时焦点落在**「取消」**按钮（破坏性操作默认焦点**不**落在危险按钮上）
 * - 焦点锁定在对话框内；`Esc` 关闭；关闭后焦点回到触发元素
 *
 * @param props 打开状态、文案与回调
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
  isMobile,
  busy = false,
}: ConfirmDialogProps): ReactNode {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // 打开时记录触发元素；关闭后焦点还原（「取消」按钮由 autoFocus 聚焦）
  useEffect(() => {
    if (!open) {
      return;
    }
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    return () => {
      previousFocusRef.current?.focus();
    };
  }, [open]);

  // Esc 关闭 + 焦点锁定（Tab 循环）
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const container = dialogRef.current;
      if (container === null) {
        return;
      }
      const focusable = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) {
        return;
      }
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
    [onCancel],
  );

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[var(--gvh-scrim)] p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onKeyDown={handleKeyDown}
        className="w-full max-w-[400px] rounded-2xl bg-[var(--gvh-surface-2)] p-6 shadow-[var(--gvh-shadow-lg)]"
      >
        <h2
          id={titleId}
          className="text-[18px] leading-[26px] font-semibold text-[var(--gvh-text)]"
        >
          {title}
        </h2>
        <p
          id={descriptionId}
          className="mt-2 line-clamp-4 text-[14px] leading-[20px] text-[var(--gvh-text-secondary)]"
        >
          {description}
        </p>

        {/* 动作区：桌面右对齐（取消在左）；安卓纵向堆叠（取消在上，防误触） */}
        <div
          className={`mt-6 flex gap-2 ${
            isMobile ? 'flex-col' : 'flex-row justify-end'
          }`}
        >
          <Button
            variant="secondary"
            onClick={onCancel}
            autoFocus
            className={isMobile ? 'w-full' : ''}
          >
            {CONFIRM_LABELS.cancel}
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            loading={busy}
            className={isMobile ? 'w-full' : ''}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
