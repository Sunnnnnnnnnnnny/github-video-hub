/**
 * 错误码目录与呈现（架构 §4.17 / §6.1 / §6.7）。
 *
 * 本文件是**唯一**的用户可见错误文案来源：组件与服务中不得出现中文字符串形式的错误提示。
 * 同时承载状态徽标文案 `STATUS_LABELS`（§6.7）。
 */

import type {
  AppError as AppErrorShape,
  ErrorAction,
  ErrorCode,
  ErrorPresentation,
  ErrorSeverity,
  ErrorSpec,
  PresentedError,
  VideoStatus,
} from '@/domain/types';
import type { AppError } from '@/error/errors';

// ════════════════════════════════════════════════════════════════
// 错误目录（21 条：E-00 兜底 + E-01~E-20）
// ════════════════════════════════════════════════════════════════

export const ERROR_CATALOG: Readonly<Record<ErrorCode, ErrorSpec>> = Object.freeze({
  'GVH-E-00': {
    code: 'GVH-E-00',
    title: '出了点问题',
    messageTemplate: '发生了未预期的错误（错误码 GVH-E-00）。可复制诊断信息以便排查。',
    actions: ['copy_diagnostic', 'dismiss'],
    retryable: false,
    autoRetry: false,
    severity: 'error',
    presentation: 'toast',
  },
  'GVH-E-01': {
    code: 'GVH-E-01',
    title: '网络不可用',
    messageTemplate: '网络不可用，请检查网络连接后重试',
    actions: ['retry'],
    retryable: true,
    autoRetry: true,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-02': {
    code: 'GVH-E-02',
    title: '加载超时',
    messageTemplate: '加载超时，请稍后重试',
    actions: ['retry'],
    retryable: true,
    autoRetry: true,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-03': {
    code: 'GVH-E-03',
    title: 'GitHub 访问受限',
    messageTemplate:
      'GitHub 访问次数已达上限（每小时 60 次），请在 {resetTime} 后重试，或改用文件直链',
    actions: ['retry', 'copy_url'],
    retryable: true,
    autoRetry: false,
    severity: 'warning',
    presentation: 'inline',
  },
  'GVH-E-04': {
    code: 'GVH-E-04',
    title: '找不到仓库或路径',
    messageTemplate: '找不到该仓库或路径，请确认链接是否正确、仓库是否为公开',
    actions: ['retry', 'delete_source', 'check_link'],
    retryable: true,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-05': {
    code: 'GVH-E-05',
    title: '仓库为私有',
    messageTemplate: '该仓库为私有或需要登录，本应用仅支持公开仓库',
    actions: ['delete_source'],
    retryable: false,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-06': {
    code: 'GVH-E-06',
    title: '配置文件不是合法 JSON',
    messageTemplate: '配置文件不是合法的 JSON：{detail}',
    actions: ['view_detail', 'copy_source_url'],
    retryable: false,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-07': {
    code: 'GVH-E-07',
    title: '部分条目被跳过',
    messageTemplate: '共 {total} 个视频，其中 {count} 个因配置不完整被跳过',
    actions: ['view_rejected'],
    retryable: false,
    autoRetry: false,
    severity: 'warning',
    presentation: 'toast',
  },
  'GVH-E-08': {
    code: 'GVH-E-08',
    title: '播放列表格式有误',
    messageTemplate: '播放列表格式有误：{detail}',
    actions: ['view_detail'],
    retryable: false,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-09': {
    code: 'GVH-E-09',
    title: '加密播放列表',
    messageTemplate: '该播放列表为加密流，暂不支持播放',
    actions: ['copy_url'],
    retryable: false,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-10': {
    code: 'GVH-E-10',
    title: '视频链接已失效',
    messageTemplate: '视频链接已失效（HTTP {status}）',
    actions: ['retry', 'copy_url'],
    retryable: true,
    autoRetry: false,
    severity: 'error',
    presentation: 'badge',
  },
  'GVH-E-11': {
    code: 'GVH-E-11',
    title: '跨域限制',
    messageTemplate: '该视频受跨域限制，无法在线播放',
    actions: ['retry', 'copy_url'],
    retryable: true,
    autoRetry: false,
    severity: 'warning',
    presentation: 'badge',
  },
  'GVH-E-12': {
    code: 'GVH-E-12',
    title: '格式不兼容',
    messageTemplate: '当前设备不支持该视频格式（{container}），建议改用 MP4(H.264) 或 WebM',
    actions: ['copy_url', 'view_supported_formats'],
    retryable: false,
    autoRetry: false,
    severity: 'warning',
    presentation: 'badge',
  },
  'GVH-E-13': {
    code: 'GVH-E-13',
    title: '播放出错',
    messageTemplate: '播放出错：{reason}',
    actions: ['retry'],
    retryable: true,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-14': {
    code: 'GVH-E-14',
    title: '配置文件过大',
    messageTemplate: '配置文件过大（{size}MB），上限为 5MB',
    actions: ['delete_source'],
    retryable: false,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
  'GVH-E-15': {
    code: 'GVH-E-15',
    title: 'LFS 文件',
    messageTemplate: '该文件通过 Git LFS 存储，无法直接播放',
    actions: ['copy_url'],
    retryable: false,
    autoRetry: false,
    severity: 'warning',
    presentation: 'badge',
  },
  'GVH-E-16': {
    code: 'GVH-E-16',
    title: '未找到可播放的视频',
    messageTemplate: '未找到可播放的视频',
    actions: ['view_rejected', 'load_sample'],
    retryable: true,
    autoRetry: false,
    severity: 'warning',
    presentation: 'inline',
  },
  'GVH-E-17': {
    code: 'GVH-E-17',
    title: '源数量已达上限',
    messageTemplate: '最多保存 20 个源，请先删除不需要的源',
    actions: ['manage_sources'],
    retryable: false,
    autoRetry: false,
    severity: 'warning',
    presentation: 'toast',
  },
  'GVH-E-18': {
    code: 'GVH-E-18',
    title: '该源已添加',
    messageTemplate: '该源已添加',
    actions: ['dismiss'],
    retryable: false,
    autoRetry: false,
    severity: 'info',
    presentation: 'toast',
  },
  'GVH-E-19': {
    code: 'GVH-E-19',
    title: '本地存储不可用',
    messageTemplate: '本地存储不可用，源列表仅在本次会话有效',
    actions: ['dismiss'],
    retryable: false,
    autoRetry: false,
    severity: 'warning',
    presentation: 'toast',
  },
  'GVH-E-20': {
    code: 'GVH-E-20',
    title: '不支持的输入',
    messageTemplate: '仅支持 GitHub（github.com / raw.githubusercontent.com）上的公开视频源配置',
    actions: ['dismiss'],
    retryable: false,
    autoRetry: false,
    severity: 'error',
    presentation: 'inline',
  },
});

/** 所有错误码（供单测断言完整性） */
export const ALL_ERROR_CODES: readonly ErrorCode[] = Object.keys(
  ERROR_CATALOG,
) as ErrorCode[];

/** 取错误规格（未知码回退 GVH-E-00） */
export function getErrorSpec(code: ErrorCode): ErrorSpec {
  return ERROR_CATALOG[code] ?? ERROR_CATALOG['GVH-E-00'];
}

// ════════════════════════════════════════════════════════════════
// GVH-E-20 的三个上下文变体（AC-06 / AC-07 / AC-08）
// ════════════════════════════════════════════════════════════════

export type E20Variant = 'empty' | 'not_github' | 'bad_protocol';

const E20_VARIANT_MESSAGES: Readonly<Record<E20Variant, string>> = {
  empty: '请输入 GitHub 仓库地址或文件链接',
  not_github:
    '仅支持 GitHub（github.com / raw.githubusercontent.com）上的公开视频源配置',
  bad_protocol:
    '仅支持 GitHub（github.com / raw.githubusercontent.com）上的公开视频源配置',
};

/** 取 GVH-E-20 变体文案 */
export function getE20Message(variant: E20Variant): string {
  return E20_VARIANT_MESSAGES[variant];
}

// ════════════════════════════════════════════════════════════════
// 呈现
// ════════════════════════════════════════════════════════════════

/** 缺失占位符的替换值 */
const PLACEHOLDER_FALLBACK = '—';

/** 文案模板占位符 */
const PLACEHOLDERS: readonly string[] = [
  'resetTime',
  'status',
  'size',
  'reason',
  'detail',
  'count',
  'total',
  'container',
];

/** 把 context 填入模板；缺失占位符替换为「—」 */
export function fillTemplate(
  template: string,
  context: Readonly<Record<string, unknown>>,
): string {
  let result = template;
  for (const key of PLACEHOLDERS) {
    const token = `{${key}}`;
    if (!result.includes(token)) {
      continue;
    }
    const raw = context[key];
    const value =
      raw === undefined || raw === null || raw === '' ? PLACEHOLDER_FALLBACK : String(raw);
    result = result.split(token).join(value);
  }
  // 兜底：模板中出现的其他 {xxx} 占位符也按 context 填充，缺失替换为「—」
  result = result.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (match, key: string) => {
    if ((PLACEHOLDERS as readonly string[]).includes(key)) {
      return match;
    }
    const raw = context[key];
    return raw === undefined || raw === null || raw === '' ? PLACEHOLDER_FALLBACK : String(raw);
  });
  return result;
}

/** 把 AppError 转为用户可见的呈现结构 */
export function presentError(error: AppErrorShape | AppError): PresentedError {
  const spec = getErrorSpec(error.code);

  let message: string;
  if (error.code === 'GVH-E-20') {
    const variant = error.context['variant'];
    message =
      typeof variant === 'string' && variant in E20_VARIANT_MESSAGES
        ? E20_VARIANT_MESSAGES[variant as E20Variant]
        : spec.messageTemplate;
  } else {
    message = fillTemplate(spec.messageTemplate, error.context);
  }

  return {
    code: error.code,
    title: spec.title,
    message,
    actions: [...spec.actions],
    retryable: spec.retryable,
    severity: spec.severity,
    presentation: spec.presentation,
  };
}

/** 错误动作的中文按钮文案（UI 层统一取用） */
export const ERROR_ACTION_LABELS: Readonly<Record<ErrorAction, string>> = Object.freeze({
  retry: '重试',
  copy_url: '复制直链',
  copy_source_url: '复制源地址',
  delete_source: '删除该源',
  view_detail: '查看详情',
  view_rejected: '查看被跳过的条目',
  load_sample: '加载内置示例源',
  manage_sources: '管理源',
  copy_diagnostic: '复制诊断信息',
  dismiss: '知道了',
  check_link: '检查链接',
  view_supported_formats: '查看支持的格式',
});

// ════════════════════════════════════════════════════════════════
// 状态徽标文案（§6.7）
// ════════════════════════════════════════════════════════════════

export const STATUS_LABELS: Readonly<Record<VideoStatus, string>> = Object.freeze({
  unknown: '未验证',
  playable: '可播放',
  link_broken: '链接失效',
  format_incompatible: '格式不兼容',
  cors_blocked: '跨域限制',
  lfs_unavailable: 'LFS 文件',
});

/** 状态徽标的语义色令牌名（UI 层映射为 Tailwind class） */
export const STATUS_TONES: Readonly<Record<VideoStatus, 'info' | 'success' | 'warning' | 'danger' | 'neutral'>> =
  Object.freeze({
    unknown: 'info',
    playable: 'success',
    link_broken: 'danger',
    format_incompatible: 'warning',
    cors_blocked: 'warning',
    lfs_unavailable: 'neutral',
  });

/** 错误严重级别（供测试与 UI 复用） */
export const SEVERITY_ORDER: readonly ErrorSeverity[] = ['info', 'warning', 'error'];

/** 错误呈现方式列表（供测试复用） */
export const PRESENTATIONS: readonly ErrorPresentation[] = [
  'toast',
  'inline',
  'badge',
  'dialog',
  'none',
];
