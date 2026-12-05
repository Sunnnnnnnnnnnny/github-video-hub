/**
 * 应用错误类与工厂（架构 §4.17）。
 *
 * 约定（§13.2）：
 * - 只抛 AppError，禁止 `throw new Error('中文文案')`
 * - 上下文放 context，不放 message
 * - AbortError 不算错误（由 signal 触发的中止由调用方直接返回）
 */

import type { AppError as AppErrorShape, EnvInfo, ErrorCode } from '@/domain/types';

/** 可重试的错误码集合（与 errorCatalog 的 retryable 一致，由本类内部使用） */
const RETRYABLE_CODES: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'GVH-E-01',
  'GVH-E-02',
  'GVH-E-03',
  'GVH-E-04',
  'GVH-E-10',
  'GVH-E-11',
  'GVH-E-13',
  'GVH-E-16',
]);

export interface AppErrorOptions {
  httpStatus?: number;
  cause?: unknown;
}

/**
 * 应用错误。
 *
 * `message` 固定为 `[code] title` 形式（面向开发者），用户可见文案一律由
 * `errorCatalog.presentError()` 产出。
 */
export class AppError extends Error implements AppErrorShape {
  override readonly name = 'AppError';
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly httpStatus: number | null;
  readonly context: Readonly<Record<string, unknown>>;
  override readonly cause?: unknown;

  constructor(
    code: ErrorCode,
    context: Record<string, unknown> = {},
    opts: AppErrorOptions = {},
  ) {
    super(`[${code}] ${describeCode(code)}`);
    this.code = code;
    this.retryable = RETRYABLE_CODES.has(code);
    this.httpStatus = opts?.httpStatus ?? null;
    this.context = Object.freeze({ ...context });
    if (opts?.cause !== undefined) {
      this.cause = opts.cause;
    }
    // 保持原型链正确（ES2022 下通常不需要，但兼容降级目标）
    Object.setPrototypeOf(this, AppError.prototype);
  }

  /**
   * 诊断信息（PRD §9.5）：仅错误码 / 平台 / 浏览器 / 时间戳 / 源 URL。
   * 不含设备指纹、不含用户输入的其他内容。
   */
  toDiagnosticString(env: EnvInfo): string {
    const lines: string[] = [
      `错误码: ${this.code}`,
      `平台: ${env.platform}`,
      `浏览器: ${env.browser}`,
      `时间: ${new Date().toISOString()}`,
    ];
    const url = this.context['url'] ?? this.context['sourceUrl'] ?? this.context['rawUrl'];
    if (typeof url === 'string' && url.length > 0) {
      lines.push(`源地址: ${url}`);
    }
    if (this.httpStatus !== null) {
      lines.push(`HTTP 状态: ${this.httpStatus}`);
    }
    return lines.join('\n');
  }

  /** 类型守卫 */
  static is(e: unknown): e is AppError {
    return e instanceof AppError;
  }

  /** 从任意值构造 AppError（禁止裸 catch 的兜底出口） */
  static from(e: unknown, fallbackCode: ErrorCode = 'GVH-E-00'): AppError {
    if (AppError.is(e)) {
      return e;
    }
    if (e instanceof Error) {
      return new AppError(fallbackCode, { originalMessage: e.message, originalName: e.name }, {
        cause: e,
      });
    }
    return new AppError(fallbackCode, { originalValue: String(e) });
  }
}

/** 开发者可读的简短描述（不含用户可见文案） */
function describeCode(code: ErrorCode): string {
  return `application error ${code}`;
}

/** 是否为 AbortError（由 signal 触发；不算错误，§13.2 第 5 条） */
export function isAbortError(e: unknown): boolean {
  if (e instanceof DOMException && e.name === 'AbortError') {
    return true;
  }
  if (e instanceof Error && e.name === 'AbortError') {
    return true;
  }
  return false;
}

/** 是否为网络类 TypeError（fetch 失败） */
export function isNetworkTypeError(e: unknown): boolean {
  return e instanceof TypeError;
}
