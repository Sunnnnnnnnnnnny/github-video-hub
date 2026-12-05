import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { forwardRef } from 'react';

/**
 * 图标按钮变体（UI 设计 §6.1.1）。
 *
 * - `ghost`   默认，无底色
 * - `surface` 底色 `--gvh-surface-2`
 * - `overlay` 播放器内：`rgba(0,0,0,0.55)` + 白图标
 */
export type IconButtonVariant = 'ghost' | 'surface' | 'overlay';

/** 徽标语义变体（UI 设计 §6.1.3） */
export type BadgeVariant = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

/** 按钮变体（UI 设计 §6.1.2） */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

/** Spinner 尺寸档位（UI 设计 §6.1.4） */
export type SpinnerSize = 16 | 24 | 40;

const ICON_BUTTON_BASE =
  'inline-flex items-center justify-center shrink-0 select-none ' +
  'min-w-touch min-h-touch rounded-lg transition-colors ' +
  'focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)] ' +
  'disabled:opacity-40 disabled:cursor-not-allowed ' +
  'active:scale-[0.94] motion-reduce:transition-none motion-reduce:active:scale-100';

const ICON_BUTTON_VARIANTS: Readonly<Record<IconButtonVariant, string>> = {
  ghost: 'text-[var(--gvh-text-secondary)] hover:bg-[var(--gvh-surface-3)] hover:text-[var(--gvh-text)]',
  surface:
    'bg-[var(--gvh-surface-2)] text-[var(--gvh-text)] hover:bg-[var(--gvh-surface-3)]',
  overlay:
    'rounded-full bg-black/55 text-white hover:bg-black/75',
};

/** hover 样式只在指针设备生效，避免触摸设备 hover 粘住（关键约束） */
const HOVER_CAPABLE = '@media (hover: hover) and (pointer: fine)';

export interface IconButtonProps {
  /** 图标节点（lucide-react 20px） */
  icon: ReactNode;
  /** 无障碍名称；**必填且非空**（UI 设计 §6.1.1） */
  label: string;
  /** 视觉变体 */
  variant?: IconButtonVariant;
  /** 开关型按钮的按下状态（静音、列表/网格切换） */
  pressed?: boolean;
  /** 是否禁用 */
  disabled?: boolean;
  /** 是否加载中（图标替换为 Spinner） */
  loading?: boolean;
  /** 点击回调 */
  onClick?: () => void;
  /** 挂载时自动聚焦（抽屉关闭按钮用） */
  autoFocus?: boolean;
  /** 额外 className */
  className?: string;
  /** 菜单型按钮的 `aria-haspopup` */
  'aria-haspopup'?: 'menu' | 'dialog' | 'listbox' | 'tree' | 'grid' | true;
  /** 折叠型按钮的 `aria-expanded` */
  'aria-expanded'?: boolean;
  /** 折叠型按钮控制的元素 id */
  'aria-controls'?: string;
}

/**
 * 图标按钮。
 *
 * **命中区恒为 44×44**（`min-w-touch min-h-touch`），视觉上由内部 20px 图标
 * + 12px 内边距构成 40×40 的观感。相邻可点元素间距由调用方用 `gap-2` 保证 ≥8px。
 *
 * @param props 图标、无障碍名称与状态
 */
export function IconButton({
  icon,
  label,
  variant = 'ghost',
  pressed,
  disabled = false,
  loading = false,
  onClick,
  className = '',
  autoFocus = false,
  'aria-haspopup': ariaHasPopup,
  'aria-expanded': ariaExpanded,
  'aria-controls': ariaControls,
}: IconButtonProps): ReactNode {
  const isDisabled = disabled || loading;
  const pressedStyle =
    pressed === true
      ? 'bg-[var(--gvh-brand-soft)] text-[var(--gvh-brand)]'
      : '';

  return (
    <button
      type="button"
      aria-label={loading ? `${label}（处理中）` : label}
      aria-pressed={pressed}
      aria-haspopup={ariaHasPopup}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      autoFocus={autoFocus}
      aria-disabled={isDisabled ? 'true' : undefined}
      aria-busy={loading ? 'true' : undefined}
      disabled={isDisabled}
      onClick={onClick}
      data-variant={variant}
      className={`${ICON_BUTTON_BASE} ${ICON_BUTTON_VARIANTS[variant]} ${pressedStyle} ${className}`.trim()}
      style={{ transitionDuration: 'var(--gvh-dur-fast)' }}
    >
      {loading ? <Spinner size={16} label="处理中" /> : icon}
    </button>
  );
}

export interface ButtonProps {
  /** 按钮文字（同时作为无障碍名称） */
  children: ReactNode;
  /** 视觉变体 */
  variant?: ButtonVariant;
  /** 可选前置 18px 图标 */
  icon?: ReactNode;
  /** 是否禁用 */
  disabled?: boolean;
  /** 是否加载中 */
  loading?: boolean;
  /** 点击回调 */
  onClick?: () => void;
  /** 按钮类型 */
  type?: 'button' | 'submit';
  /** 挂载时自动聚焦（确认框的「取消」按钮用） */
  autoFocus?: boolean;
  /** 额外 className */
  className?: string;
}

const BUTTON_VARIANTS: Readonly<Record<ButtonVariant, string>> = {
  primary: 'bg-[var(--gvh-brand-strong)] text-white',
  secondary:
    'bg-transparent text-[var(--gvh-text)] border border-[var(--gvh-border-control)]',
  danger: 'bg-[var(--gvh-danger-strong)] text-white',
  ghost: 'bg-transparent text-[var(--gvh-brand)]',
};

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 select-none ' +
  'min-w-touch min-h-touch md:min-h-[40px] px-4 rounded-xl ' +
  'text-[14px] leading-[20px] font-semibold ' +
  'transition-colors active:scale-[0.98] ' +
  'focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)] ' +
  'disabled:opacity-40 disabled:cursor-not-allowed ' +
  'motion-reduce:transition-none motion-reduce:active:scale-100';

/**
 * 文字按钮。
 *
 * 高度：桌面 40px / 安卓 44px（`min-h-touch` + `md:min-h-[40px]`）。
 * 加载态下前置 Spinner 并锁定最小宽度，避免宽度抖动。
 *
 * @param props 文字、变体与状态
 */
export function Button({
  children,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  onClick,
  type = 'button',
  autoFocus = false,
  className = '',
}: ButtonProps): ReactNode {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      data-variant={variant}
      autoFocus={autoFocus}
      aria-disabled={isDisabled ? 'true' : undefined}
      aria-busy={loading ? 'true' : undefined}
      disabled={isDisabled}
      onClick={onClick}
      className={`${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${className}`.trim()}
      style={{ transitionDuration: 'var(--gvh-dur-fast)' }}
    >
      {loading ? <Spinner size={16} label="处理中" /> : icon}
      <span className={loading ? 'opacity-70' : undefined}>{children}</span>
    </button>
  );
}

export interface BadgeProps {
  /** 徽标文字 */
  children: ReactNode;
  /** 语义变体 */
  variant?: BadgeVariant;
  /** 可选前置 12px 图标 */
  icon?: ReactNode;
  /** 额外 className */
  className?: string;
  /** 徽标元素 id（供 `aria-describedby` 引用） */
  id?: string;
}

const BADGE_VARIANTS: Readonly<Record<BadgeVariant, string>> = {
  neutral: 'bg-[var(--gvh-neutral-soft)] text-[var(--gvh-text-secondary)]',
  brand: 'bg-[var(--gvh-brand-soft)] text-[var(--gvh-brand)]',
  success: 'bg-[var(--gvh-success-soft)] text-[var(--gvh-success)]',
  warning: 'bg-[var(--gvh-warning-soft)] text-[var(--gvh-warning)]',
  danger: 'bg-[var(--gvh-danger-soft)] text-[var(--gvh-danger)]',
  info: 'bg-[var(--gvh-info-soft)] text-[var(--gvh-info)]',
};

/**
 * 纯展示徽标。
 *
 * **无障碍**：默认作为文本节点暴露。只有当相邻文本已表达同样信息时，
 * 调用方才应传 `aria-hidden`（状态徽标**绝不可**隐藏，PRD §9.3）。
 *
 * @param props 文字、变体与可选图标
 */
export function Badge({
  children,
  variant = 'neutral',
  icon,
  className = '',
  id,
}: BadgeProps): ReactNode {
  return (
    <span
      id={id}
      className={`inline-flex items-center gap-1 h-5 px-1.5 rounded-[4px] whitespace-nowrap text-[12px] leading-[16px] font-medium ${BADGE_VARIANTS[variant]} ${className}`.trim()}
    >
      {icon}
      {children}
    </span>
  );
}

export interface SpinnerProps {
  /** 尺寸档位：16（按钮内）/ 24（区块内）/ 40（空态中央） */
  size?: SpinnerSize;
  /** 读屏播报文本，默认「加载中」 */
  label?: string;
  /** 额外 className */
  className?: string;
}

/**
 * 加载指示器。
 *
 * `role="status"` + `aria-live="polite"`；`prefers-reduced-motion` 下
 * 由全局 CSS 把旋转改为脉冲式透明度变化（`src/index.css`，A 路负责）。
 *
 * @param props 尺寸与播报文本
 */
export function Spinner({ size = 16, label = '加载中', className = '' }: SpinnerProps): ReactNode {
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center justify-center text-[var(--gvh-brand)] ${className}`.trim()}
    >
      <Loader2
        size={size}
        strokeWidth={2}
        aria-hidden="true"
        className="animate-spin motion-reduce:animate-none"
      />
      <VisuallyHidden>{label}</VisuallyHidden>
    </span>
  );
}

export interface VisuallyHiddenProps {
  /** 视觉上隐藏但读屏可读的文本 */
  children: ReactNode;
}

/**
 * 视觉隐藏但读屏可读的文本容器。
 *
 * 实现采用「clip 矩形」方案而非 `display:none`，保证读屏仍能访问。
 *
 * @param props 待隐藏的文本
 */
export function VisuallyHidden({ children }: VisuallyHiddenProps): ReactNode {
  return (
    <span
      className="absolute w-px h-px p-0 -m-px overflow-hidden whitespace-nowrap border-0"
      style={{ clip: 'rect(0, 0, 0, 0)' }}
    >
      {children}
    </span>
  );
}

/**
 * 触摸热区外扩包装器。
 *
 * 用 `::before` 伪元素把命中区向外扩展，保证视觉尺寸小于 44px 的元素
 * 仍有 ≥44×44 的可点区域（架构 §5.4）。
 */
export interface TouchTargetProps {
  /** 子元素 */
  children: ReactNode;
  /** 额外 className */
  className?: string;
}

export function TouchTarget({ children, className = '' }: TouchTargetProps): ReactNode {
  return (
    <span
      className={`relative inline-flex items-center before:content-[''] before:absolute before:left-1/2 before:top-1/2 before:min-w-touch before:min-h-touch before:-translate-x-1/2 before:-translate-y-1/2 ${className}`.trim()}
    >
      {children}
    </span>
  );
}

/**
 * `forwardRef` 版本的图标按钮（供 BottomSheet 把手等需要 ref 的场景使用）。
 */
export const IconButtonWithRef = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButtonWithRef(props, ref) {
    const {
      icon,
      label,
      variant = 'ghost',
      pressed,
      disabled = false,
      loading = false,
      onClick,
      className = '',
    } = props;
    const isDisabled = disabled || loading;
    const pressedStyle =
      pressed === true ? 'bg-[var(--gvh-brand-soft)] text-[var(--gvh-brand)]' : '';

    return (
      <button
        ref={ref}
        type="button"
        aria-label={loading ? `${label}（处理中）` : label}
        aria-pressed={pressed}
        aria-disabled={isDisabled ? 'true' : undefined}
        aria-busy={loading ? 'true' : undefined}
        disabled={isDisabled}
        onClick={onClick}
        data-variant={variant}
        className={`${ICON_BUTTON_BASE} ${ICON_BUTTON_VARIANTS[variant]} ${pressedStyle} ${className}`.trim()}
        style={{ transitionDuration: 'var(--gvh-dur-fast)' }}
      >
        {loading ? <Spinner size={16} label="处理中" /> : icon}
      </button>
    );
  },
);

/** 供其他组件复用的 hover 能力媒体查询常量（文档用途） */
export const HOVER_MEDIA_QUERY = HOVER_CAPABLE;

/** 时长未知时的占位文本（AC-42/43/87：绝不出现 NaN） */
export const DURATION_UNKNOWN = '--:--';

/**
 * 把秒数格式化为 `mm:ss` / `hh:mm:ss`。
 *
 * **AC-42/43/87 硬约束**：输入为 `null` / `NaN` / 负数 / 非有限值时，
 * 一律返回 `--:--`，**绝不**产生 `NaN` 或负号。
 *
 * @param seconds 时长（秒，整数）；未知为 `null`
 * @returns 形如 `14:35` / `1:02:03` 的字符串；未知返回 `--:--`
 */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) {
    return DURATION_UNKNOWN;
  }
  if (!Number.isFinite(seconds) || seconds < 0) {
    return DURATION_UNKNOWN;
  }

  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * 生成 `aria-valuetext` 用的时间对文本。
 *
 * @param current 当前播放位置（秒）
 * @param duration 总时长（秒）；未知为 `null`
 * @returns `mm:ss / mm:ss`；未知部分为 `--:--`
 */
export function formatTimePair(
  current: number | null | undefined,
  duration: number | null | undefined,
): string {
  return `${formatDuration(current)} / ${formatDuration(duration)}`;
}
