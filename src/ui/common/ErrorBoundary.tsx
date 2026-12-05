import { ServerCrash } from 'lucide-react';
import type { ErrorInfo, ReactNode } from 'react';
import { Component } from 'react';

import { Button } from '@/ui/common/primitives';

/** 错误边界文案常量 */
export const ERROR_BOUNDARY_LABELS = {
  rootTitle: '应用遇到了问题',
  rootSubtitle: '错误码 GVH-E-00',
  copyDiagnostic: '复制诊断信息',
  reload: '重新加载页面',
  listTitle: '列表加载出错',
  playerTitle: '播放器出错',
  retry: '重试',
  copied: '已复制',
} as const;

/** 错误边界层级（架构 §6.6 三层复用） */
export type ErrorBoundaryLevel = 'root' | 'list' | 'player';

export interface ErrorBoundaryProps {
  /** 层级：决定视觉与动作 */
  level: ErrorBoundaryLevel;
  /** 子元素 */
  children: ReactNode;
  /** 「重试」回调（list / player 层级） */
  onRetry?: () => void;
  /** 「复制诊断信息」回调 */
  onCopyDiagnostic?: (diagnostic: string) => void;
}

interface ErrorBoundaryState {
  /** 捕获到的错误 */
  error: Error | null;
  /** 组件栈（用于诊断） */
  componentStack: string;
}

/**
 * 渲染异常边界（必须是 class 组件）。
 *
 * **硬约束**：
 * - **永不白屏**（PRD §8.2.5）
 * - 不自动重试（避免错误循环）
 * - **不吞异常**：`componentDidCatch` 中通过 `console.error` 上报
 * - `role="alert"` + `aria-live="assertive"`
 *
 * @param props 层级、子元素与回调
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    error: null,
    componentStack: '',
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // 不吞异常：显式上报，便于排查
    console.error('[GVH-E-00] React render error', error, errorInfo.componentStack);
    this.setState({ componentStack: errorInfo.componentStack ?? '' });
  }

  private readonly handleRetry = (): void => {
    this.setState({ error: null, componentStack: '' });
    this.props.onRetry?.();
  };

  private readonly handleReload = (): void => {
    window.location.reload();
  };

  private readonly handleCopyDiagnostic = (): void => {
    const { error, componentStack } = this.state;
    const diagnostic = [
      'GVH-E-00',
      error?.message ?? '',
      error?.stack ?? '',
      componentStack,
    ]
      .filter((line) => line.length > 0)
      .join('\n');
    this.props.onCopyDiagnostic?.(diagnostic);
  };

  public override render(): ReactNode {
    const { error } = this.state;
    const { level, children } = this.props;

    if (error === null) {
      return children;
    }

    const isRoot = level === 'root';
    const title = isRoot
      ? ERROR_BOUNDARY_LABELS.rootTitle
      : level === 'list'
        ? ERROR_BOUNDARY_LABELS.listTitle
        : ERROR_BOUNDARY_LABELS.playerTitle;

    return (
      <div
        role="alert"
        aria-live="assertive"
        className={`flex flex-col items-center justify-center gap-3 px-6 text-center ${
          isRoot ? 'min-h-dvh py-12' : 'h-full py-10'
        }`}
      >
        <ServerCrash
          size={isRoot ? 48 : 40}
          strokeWidth={2}
          aria-hidden="true"
          className="text-[var(--gvh-danger)]"
        />
        <h1
          className={`font-bold text-[var(--gvh-text)] ${
            isRoot ? 'text-[30px] leading-[38px]' : 'text-[18px] leading-[26px]'
          }`}
        >
          {title}
        </h1>
        <p className="text-[14px] leading-[20px] text-[var(--gvh-text-secondary)]">
          {ERROR_BOUNDARY_LABELS.rootSubtitle}
        </p>

        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Button variant="secondary" onClick={this.handleCopyDiagnostic}>
            {ERROR_BOUNDARY_LABELS.copyDiagnostic}
          </Button>
          {isRoot ? (
            <Button variant="primary" onClick={this.handleReload}>
              {ERROR_BOUNDARY_LABELS.reload}
            </Button>
          ) : (
            <Button variant="primary" onClick={this.handleRetry}>
              {ERROR_BOUNDARY_LABELS.retry}
            </Button>
          )}
        </div>
      </div>
    );
  }
}
