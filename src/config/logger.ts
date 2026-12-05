/**
 * 结构化日志（架构 §11.1 / §13.2）。
 *
 * 约定：
 * - 面向开发者，message 可为英文/中文；用户可见文案一律走 errorCatalog。
 * - 每条 error 日志必带 code（§13.2 第 7 条）。
 * - 生产环境默认只输出 warning 及以上；开发环境输出全部。
 */

import type { ErrorCode } from '@/domain/types';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  /** 关联错误码（error 级别必填） */
  code: ErrorCode | null;
  message: string;
  context: Record<string, unknown>;
  timestamp: string;
}

const LEVEL_PRIORITY: Readonly<Record<LogLevel, number>> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

let minLevel: LogLevel = resolveDefaultLevel();
const ringBuffer: LogEntry[] = [];
const RING_CAPACITY = 200;

/** 是否为生产构建 */
function isProduction(): boolean {
  try {
    return typeof __GVH_MODE__ !== 'undefined' && __GVH_MODE__ === 'production';
  } catch {
    return false;
  }
}

function resolveDefaultLevel(): LogLevel {
  return isProduction() ? 'warn' : 'debug';
}

/** 设置最小输出级别（测试用） */
export function setLogLevel(level: LogLevel): void {
  minLevel = level;
}

/** 读取环形缓冲中的日志（诊断与测试用） */
export function getLogBuffer(): readonly LogEntry[] {
  return ringBuffer;
}

/** 清空环形缓冲 */
export function clearLogBuffer(): void {
  ringBuffer.length = 0;
}

function record(entry: LogEntry): void {
  if (LEVEL_PRIORITY[entry.level] < LEVEL_PRIORITY[minLevel]) {
    return;
  }
  ringBuffer.push(entry);
  if (ringBuffer.length > RING_CAPACITY) {
    ringBuffer.shift();
  }
  emit(entry);
}

function emit(entry: LogEntry): void {
  if (typeof console === 'undefined') {
    return;
  }
  const prefix = `[gvh][${entry.level}]`;
  const tail = entry.code !== null ? `[${entry.code}]` : '';
  const line = `${prefix}${tail} ${entry.message}`;
  const hasContext = Object.keys(entry.context).length > 0;
  switch (entry.level) {
    case 'error':
      if (hasContext) console.error(line, entry.context);
      else console.error(line);
      break;
    case 'warn':
      if (hasContext) console.warn(line, entry.context);
      else console.warn(line);
      break;
    case 'info':
      if (hasContext) console.info(line, entry.context);
      else console.info(line);
      break;
    default:
      if (hasContext) console.debug(line, entry.context);
      else console.debug(line);
  }
}

function base(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  record({
    level,
    code: null,
    message,
    context: context ?? {},
    timestamp: new Date().toISOString(),
  });
}

export const logger = {
  debug(message: string, context?: Record<string, unknown>): void {
    base('debug', message, context);
  },
  info(message: string, context?: Record<string, unknown>): void {
    base('info', message, context);
  },
  warn(message: string, context?: Record<string, unknown>): void {
    base('warn', message, context);
  },
  /** error 级别必须带错误码（§13.2 第 7 条） */
  error(code: ErrorCode, message: string, context?: Record<string, unknown>): void {
    record({
      level: 'error',
      code,
      message,
      context: context ?? {},
      timestamp: new Date().toISOString(),
    });
  },
} as const;
