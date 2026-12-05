import { CircleAlert, Info, TriangleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';

import { IconButton } from '@/ui/common/primitives';
import { ERROR_ACTION_LABELS } from '@/error/errorCatalog';
import type { ErrorAction, ErrorSeverity, Toast } from '@/domain/types';

/** Toast 文案常量 */
export const TOAST_LABELS = {
  close: '关闭提示',
  containerAriaLabel: '系统提示',
} as const;

/** 最多同时显示条数（架构 §4.24） */
const MAX_TOASTS = 3;

/** 各 severity 的自动消失时长（ms）——UI 设计 §6.2 */
const AUTO_DISMISS_MS: Readonly<Record<ErrorSeverity, number>> = {
  info: 4000,
  warning: 6000,
  error: 8000,
};

export interface ToastHostProps {
  /** Toast 队列（调用方已限制 ≤3 条） */
  toasts: readonly Toast[];
  /** 关闭回调 */
  onDismiss: (id: string) => void;
  /** 动作回调 */
  onAction: (toastId: string, action: ErrorAction) => void;
  /** 是否处于安卓播放页（决定顶部偏移，避开左上返回按钮） */
  isPlayerView: boolean;
  /** 是否为安卓端 */
  isMobile: boolean;
}

/**
 * 非模态 Toast 队列。
 *
 * **硬约束**：
 * - 最多 3 条，超出丢弃最旧（调用方 slice(-3)）
 * - 容器 `pointer-events: none`（不拦截点击），单条 `pointer-events: auto`
 * - `aria-live="polite"`；error 级额外 `role="alert"`
 * - **不得使用模态遮罩**（PRD §8.2.6）
 * - 安卓播放页 `top: calc(var(--safe-top) + 60px)`，避开左上返回按钮
 *
 * **安全**：`title` / `message` 一律纯文本渲染，不渲染 `<a href>`。
 *
 * @param props Toast 队列与回调
 */
export function ToastHost({
  toasts,
  onDismiss,
  onAction,
  isPlayerView,
  isMobile,
}: ToastHostProps): ReactNode {
  const visible = toasts.slice(-MAX_TOASTS);

  const topOffset = resolveTopOffset(isMobile, isPlayerView);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="false"
      aria-label={TOAST_LABELS.containerAriaLabel}
      className="pointer-events-none fixed inset-x-0 z-[50] flex flex-col gap-2 px-3 md:inset-x-auto md:right-4 md:w-[360px] md:px-0"
      style={{ top: topOffset }}
    >
      {visible.map((toast) => (
        <ToastItem
          key={toast.id}
          toast={toast}
          onDismiss={onDismiss}
          onAction={onAction}
        />
      ))}
    </div>
  );
}

/**
 * 计算 Toast 容器顶部偏移。
 *
 * - 桌面：16px
 * - 安卓列表/源/我的页：`safe-top + 56px + 8px`（TopBar 下方）
 * - 安卓播放页：`safe-top + 60px`（避开左上返回按钮，UI 设计 §9.2 修正）
 */
function resolveTopOffset(isMobile: boolean, isPlayerView: boolean): string {
  if (!isMobile) {
    return '16px';
  }
  if (isPlayerView) {
    return 'calc(var(--safe-top) + 60px)';
  }
  return 'calc(var(--safe-top) + 64px)';
}

interface ToastItemProps {
  /** Toast 数据 */
  toast: Toast;
  /** 关闭回调 */
  onDismiss: (id: string) => void;
  /** 动作回调 */
  onAction: (toastId: string, action: ErrorAction) => void;
}

/**
 * 单条 Toast。
 *
 * hover 或键盘焦点在 Toast 内时**暂停计时**（UI 设计 §6.2）。
 *
 * @param props Toast 数据与回调
 */
function ToastItem({ toast, onDismiss, onAction }: ToastItemProps): ReactNode {
  const [paused, setPaused] = useState(false);
  const { presented } = toast;
  const severity = presented.severity;
  const duration = AUTO_DISMISS_MS[severity];

  useEffect(() => {
    if (paused) {
      return;
    }
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, duration);
    return () => {
      window.clearTimeout(timer);
    };
  }, [duration, onDismiss, paused, toast.id]);

  const handlePause = useCallback((): void => {
    setPaused(true);
  }, []);

  const handleResume = useCallback((): void => {
    setPaused(false);
  }, []);

  const borderClass =
    severity === 'error'
      ? 'border-[var(--gvh-danger)]'
      : severity === 'warning'
        ? 'border-[var(--gvh-warning)]'
        : 'border-[var(--gvh-border-control)]';

  return (
    <div
      role={severity === 'error' ? 'alert' : undefined}
      onPointerEnter={handlePause}
      onPointerLeave={handleResume}
      onFocusCapture={handlePause}
      onBlurCapture={handleResume}
      className={`pointer-events-auto flex min-h-[56px] items-start gap-2 rounded-xl border bg-[var(--gvh-surface-2)] p-3 shadow-[var(--gvh-shadow-lg)] ${borderClass}`}
    >
      <span className="mt-0.5 shrink-0">{renderSeverityIcon(severity)}</span>

      <div className="min-w-0 flex-1">
        <p className="text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)]">
          {presented.title}
        </p>
        <p className="line-clamp-2 text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
          {presented.message}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {presented.actions.slice(0, 1).map((action) => (
          <button
            key={action}
            type="button"
            onClick={() => onAction(toast.id, action)}
            className="min-h-touch px-2 text-[13px] leading-[18px] text-[var(--gvh-brand)] focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)]"
          >
            {ERROR_ACTION_LABELS[action]}
          </button>
        ))}
        <IconButton
          icon={<X size={16} strokeWidth={2} aria-hidden="true" />}
          label={TOAST_LABELS.close}
          onClick={() => onDismiss(toast.id)}
        />
      </div>
    </div>
  );
}

/**
 * 按 severity 渲染 20px 语义图标。
 *
 * @param severity 错误严重级别
 */
function renderSeverityIcon(severity: ErrorSeverity): ReactNode {
  switch (severity) {
    case 'error':
      return (
        <CircleAlert
          size={20}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[var(--gvh-danger)]"
        />
      );
    case 'warning':
      return (
        <TriangleAlert
          size={20}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[var(--gvh-warning)]"
        />
      );
    case 'info':
    default:
      return (
        <Info
          size={20}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[var(--gvh-info)]"
        />
      );
  }
}
