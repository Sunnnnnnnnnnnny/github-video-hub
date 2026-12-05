import { CircleAlert, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import { Button, Spinner } from '@/ui/common/primitives';

/** 源输入框文案常量 */
export const SOURCE_INPUT_LABELS = {
  ariaLabel: 'GitHub 源地址',
  placeholder: '粘贴 GitHub 仓库或文件链接',
  load: '加载',
  loading: '加载中',
  clear: '清空输入',
} as const;

/** 输入最大长度（UI 设计 §6.11） */
const MAX_INPUT_LENGTH = 2048;

export interface SourceInputProps {
  /** 输入草稿（受控，来自 store） */
  draft: string;
  /** 草稿变化回调 */
  onDraftChange: (value: string) => void;
  /** 提交回调；返回错误文案（已填充），成功返回 null */
  onSubmit: (input: string) => Promise<string | null>;
  /** 是否为安卓端（决定高度与按钮布局） */
  isMobile: boolean;
  /** 外部注入的错误文案（来自 store / errorCatalog） */
  externalError?: string | null;
  /** 额外 className */
  className?: string;
}

/**
 * 源输入框 + 加载按钮。
 *
 * **软键盘处理（架构 §5.7）**：
 * - 提交后调用 `blur()` 收起软键盘
 * - 键盘弹出时通过 `scrollIntoView({ block: 'nearest' })` 保证输入框可见
 *
 * **无障碍**：`<label>` 为 `VisuallyHidden`；错误时 `aria-invalid="true"` +
 * `aria-describedby` 指向错误文案；错误容器 `role="alert"`。
 *
 * @param props 草稿、提交回调与布局参数
 */
export function SourceInput({
  draft,
  onDraftChange,
  onSubmit,
  isMobile,
  externalError = null,
  className = '',
}: SourceInputProps): ReactNode {
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const error = externalError ?? localError;

  const handleSubmit = useCallback(async (): Promise<void> => {
    const trimmed = draft.trim();
    if (trimmed.length === 0) {
      return;
    }

    setSubmitting(true);
    setLocalError(null);

    // 提交后收起软键盘（架构 §5.7）
    inputRef.current?.blur();

    try {
      const message = await onSubmit(trimmed);
      if (message !== null) {
        setLocalError(message);
      }
    } finally {
      setSubmitting(false);
    }
  }, [draft, onSubmit]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>): void => {
      if (event.key !== 'Enter') {
        return;
      }
      event.preventDefault();
      void handleSubmit();
    },
    [handleSubmit],
  );

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>): void => {
      onDraftChange(event.target.value.slice(0, MAX_INPUT_LENGTH));
      if (localError !== null) {
        setLocalError(null);
      }
    },
    [localError, onDraftChange],
  );

  // 软键盘弹出时保证输入框可见（visualViewport 变化触发）
  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null || viewport === undefined) {
      return;
    }
    const handleResize = (): void => {
      inputRef.current?.scrollIntoView({ block: 'nearest' });
    };
    viewport.addEventListener('resize', handleResize);
    return () => {
      viewport.removeEventListener('resize', handleResize);
    };
  }, []);

  const inputHeight = isMobile ? 'h-touch' : 'h-10';
  const radius = isMobile ? 'rounded-xl' : 'rounded-lg';

  return (
    <form
      className={`w-full ${className}`.trim()}
      onSubmit={(event) => {
        event.preventDefault();
        void handleSubmit();
      }}
    >
      <div className={isMobile ? 'flex flex-col gap-2' : 'flex items-start gap-2'}>
        <div className="relative min-w-0 flex-1">
          <label htmlFor={inputId} className="sr-only">
            {SOURCE_INPUT_LABELS.ariaLabel}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="url"
            inputMode="url"
            enterKeyHint="go"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            maxLength={MAX_INPUT_LENGTH}
            aria-label={SOURCE_INPUT_LABELS.ariaLabel}
            aria-invalid={error !== null ? 'true' : undefined}
            aria-describedby={error !== null ? errorId : undefined}
            aria-busy={submitting ? 'true' : undefined}
            readOnly={submitting}
            placeholder={SOURCE_INPUT_LABELS.placeholder}
            value={draft}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className={`w-full min-w-0 ${inputHeight} ${radius} border bg-[var(--gvh-surface-2)] pl-3 pr-10 text-[14px] leading-[20px] text-[var(--gvh-text)] placeholder:text-[var(--gvh-text-muted)] focus:outline-none focus:shadow-[var(--gvh-focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 ${
              error !== null
                ? 'border-[var(--gvh-danger)] bg-[rgba(248,113,113,0.08)]'
                : 'border-[var(--gvh-border-control)] focus:border-[var(--gvh-brand)]'
            }`}
          />
          {submitting ? (
            <span className="absolute right-3 top-1/2 -translate-y-1/2">
              <Spinner size={16} />
            </span>
          ) : null}
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          icon={<Plus size={18} strokeWidth={2} aria-hidden="true" />}
          className={isMobile ? 'w-full' : 'min-w-[64px]'}
        >
          {SOURCE_INPUT_LABELS.load}
        </Button>
      </div>

      {error !== null ? (
        <p
          id={errorId}
          role="alert"
          className="mt-1.5 flex items-start gap-1 text-[12px] leading-[16px] text-[var(--gvh-danger)]"
        >
          <CircleAlert
            size={14}
            strokeWidth={2}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <span className="min-w-0 break-words">{error}</span>
        </p>
      ) : null}
    </form>
  );
}
