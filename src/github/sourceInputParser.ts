/**
 * 源输入解析（架构 §4.1 / F-01）。
 *
 * 边界：**不发起任何网络请求**（AC-06/AC-07）；不判断文件是否存在；不解析文件内容；
 * 不猜测默认分支（`ref` 缺省统一记为 `"HEAD"`）。
 */

import type {
  InputShape,
  ParseInputResult,
  SourceDescriptor,
  SourceKind,
  SourceRef,
} from '@/domain/types';
import {
  CANDIDATE_CONFIG_NAMES,
  CONTENTS_API_TEMPLATE,
  MAX_INPUT_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PATH_LENGTH,
  MAX_REF_LENGTH,
  RAW_URL_TEMPLATE,
} from '@/config/constants';
import { isAllowedSourceHost } from '@/domain/schema';
import { createSourceId } from '@/domain/idGenerator';
import { AppError } from '@/error/errors';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
// 剔除不可见字符，防止 URL 视觉伪装绕过域名白名单的目视检查（安全净化，非缺陷）。
// 覆盖：零宽字符 U+200B–U+200D、BOM U+FEFF、SOFT HYPHEN U+00AD、WORD JOINER U+2060、
//       C0 控制字符 U+0000–U+001F、DEL U+007F。
// U+00AD / U+2060 是 R-D1b / SEC-6b 补记项：`raw\u00AD.githubusercontent.com`
// 在部分渲染下与合法域名肉眼无差别，且 WHATWG URL 的 IDNA 规范化会静默丢弃 hostname 中的
// U+00AD —— 目视核对与主机名白名单都可能被绕过；path / owner / repo 段则会以 %C2%AD 残留。
// eslint-disable-next-line no-control-regex -- 控制字符正是本正则的清理目标本身
const INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF\u00AD\u2060\u0000-\u001F\u007F]/g;

/** 剔除不可见字符并 trim */
function sanitize(input: string): string {
  return input.replace(INVISIBLE_CHARS, '').trim();
}

/** 构造 GVH-E-20 错误 */
function rejectInput(variant: 'empty' | 'not_github' | 'bad_protocol', input: string): ParseInputResult {
  return {
    ok: false,
    error: new AppError('GVH-E-20', {
      variant,
      input: input.slice(0, 120),
    }),
  };
}

/**
 * 形态识别（仅用于测试与日志）。
 */
export function detectInputShape(input: string): InputShape {
  const value = sanitize(input);
  if (value.length === 0) return 'invalid';

  if (value.includes('://')) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return 'invalid';
    }
    const host = url.hostname.toLowerCase();
    if (host === 'raw.githubusercontent.com' || host === 'gist.githubusercontent.com') {
      return 'raw';
    }
    const segments = url.pathname.split('/').filter((s) => s.length > 0);
    if (segments.length === 2) return 'repo-home';
    const marker = segments[2];
    if (marker === 'blob' || marker === 'raw') return 'blob';
    if (marker === 'tree') return 'tree';
    return 'invalid';
  }

  // 简写：owner/repo[@ref][/path]
  const withoutRef = value.split('@')[0] ?? '';
  const segments = withoutRef.split('/').filter((s) => s.length > 0);
  if (segments.length >= 2) return 'shorthand';
  return 'invalid';
}

/** 把 blob URL 转为 raw URL（AC-02 要求精确相等） */
export function toRawUrl(owner: string, repo: string, ref: string, path: string): string {
  return RAW_URL_TEMPLATE.replace('{owner}', owner)
    .replace('{repo}', repo)
    .replace('{ref}', ref)
    .replace('{path}', path);
}

/** contents API 地址 */
export function toContentsApiUrl(owner: string, repo: string, path: string): string {
  return CONTENTS_API_TEMPLATE.replace('{owner}', owner)
    .replace('{repo}', repo)
    .replace('{path}', path);
}

/** path 规范化：去前导/尾部 `/`、禁止 `..` 段、长度 ≤1024 */
function normalizePath(rawPath: string): string | null {
  const path = rawPath.replace(/^\/+/, '').replace(/\/+$/, '');
  if (path.length === 0) return '';
  if (path.length > MAX_PATH_LENGTH) return null;
  const segments = path.split('/');
  for (const segment of segments) {
    if (segment === '..' || segment === '.') return null;
    if (segment.length === 0) return null;
  }
  return path;
}

/** 已知配置文件/视频扩展名（用于 AC-05 的 ref/path 切分） */
const KNOWN_EXTENSIONS: readonly string[] = [
  '.json',
  '.m3u',
  '.m3u8',
  '.md',
  '.markdown',
  '.mp4',
  '.webm',
  '.m4v',
  '.mov',
  '.ogv',
  '.mkv',
];

function hasKnownExtension(segment: string): boolean {
  const lower = segment.toLowerCase();
  return KNOWN_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** 常见分支名前缀（用于 AC-05 的 ref/path 切分） */
const BRANCH_PREFIXES: readonly string[] = [
  'feature',
  'feat',
  'fix',
  'bugfix',
  'hotfix',
  'release',
  'chore',
  'docs',
  'refactor',
  'test',
  'ci',
  'build',
  'perf',
  'style',
];

/**
 * 简写分支的 ref/path 切分（AC-05：`ref` 可含斜杠）。
 *
 * 规则：
 * 1. 从末尾向前找到第一个「含已知扩展名」的段（下标 `i`）。
 * 2. `ref` 的段数：若首段是常见分支前缀（`feature`/`fix`/…）且 `i >= 2` → 2 段；
 *    否则 `i >= 1` → 1 段；`i === 0` → 0 段（ref 缺省为 `HEAD`）。
 * 3. `path` = 剩余段。
 *
 * 无扩展名时：若 `isAtBranch`（来自 `@` 之后）→ 同样按前缀规则切分，
 * 单段整体作为 `ref`（`o/r@master` → `ref=master, path=''`）；
 * 否则（无 `@`）→ 整体作为 `path`，`ref='HEAD'`。
 *
 * 示例：
 * - `feature/x/config/playlist.json` → `ref=feature/x`, `path=config/playlist.json`
 * - `main/a.json` → `ref=main`, `path=a.json`
 * - `main/videos` → `ref=main`, `path=videos`
 * - `master` → `ref=master`, `path=''`
 */
export function splitRefAndPath(
  afterAt: string,
  isAtBranch = true,
): { ref: string; path: string } {
  const segments = afterAt.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) {
    return { ref: 'HEAD', path: '' };
  }

  let extIndex = -1;
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const segment = segments[i];
    if (segment !== undefined && hasKnownExtension(segment)) {
      extIndex = i;
      break;
    }
  }

  const first = segments[0] ?? '';
  const isBranchPrefix = BRANCH_PREFIXES.includes(first.toLowerCase());

  let refSegmentCount: number;
  if (extIndex >= 0) {
    if (extIndex === 0) {
      refSegmentCount = 0;
    } else if (isBranchPrefix && extIndex >= 2) {
      refSegmentCount = 2;
    } else {
      refSegmentCount = 1;
    }
  } else if (!isAtBranch) {
    refSegmentCount = 0;
  } else if (segments.length === 1) {
    refSegmentCount = 1;
  } else if (isBranchPrefix) {
    refSegmentCount = 2;
  } else {
    refSegmentCount = 1;
  }

  const ref = segments.slice(0, refSegmentCount).join('/');
  const path = segments.slice(refSegmentCount).join('/');
  return { ref: ref.length > 0 ? ref : 'HEAD', path };
}

/** ref 校验：不得含空白，长度 1~200 */
function isValidRef(ref: string): boolean {
  if (ref.length === 0 || ref.length > MAX_REF_LENGTH) return false;
  return !/\s/.test(ref);
}

interface ParsedParts {
  owner: string;
  repo: string;
  ref: string;
  path: string;
  kind: SourceKind;
  rawUrl: string | null;
  apiUrl: string | null;
}

/** URL 分支解析 */
function parseUrlBranch(value: string): ParsedParts | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const segments = url.pathname
    .split('/')
    .filter((s) => s.length > 0)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });

  const owner = segments[0] ?? '';
  const repo = (segments[1] ?? '').replace(/\.git$/, '');
  if (!NAME_PATTERN.test(owner) || !NAME_PATTERN.test(repo)) {
    return null;
  }

  // raw 域名：/{owner}/{repo}/{ref}/{path}
  if (host === 'raw.githubusercontent.com' || host === 'gist.githubusercontent.com') {
    const ref = segments[2] ?? '';
    const path = segments.slice(3).join('/');
    if (!isValidRef(ref)) return null;
    const normalized = normalizePath(path);
    if (normalized === null) return null;
    return {
      owner,
      repo,
      ref,
      path: normalized,
      kind: normalized.length > 0 ? 'file' : 'directory',
      rawUrl: normalized.length > 0 ? url.href : null,
      apiUrl: toContentsApiUrl(owner, repo, normalized),
    };
  }

  // github.com / www.github.com
  const marker = segments[2];
  if (marker === undefined) {
    // repo-home
    return {
      owner,
      repo,
      ref: 'HEAD',
      path: '',
      kind: 'directory',
      rawUrl: null,
      apiUrl: toContentsApiUrl(owner, repo, ''),
    };
  }

  if (marker === 'blob' || marker === 'raw') {
    const ref = segments[3] ?? '';
    const path = segments.slice(4).join('/');
    if (!isValidRef(ref)) return null;
    const normalized = normalizePath(path);
    if (normalized === null || normalized.length === 0) return null;
    return {
      owner,
      repo,
      ref,
      path: normalized,
      kind: 'file',
      rawUrl: toRawUrl(owner, repo, ref, normalized),
      apiUrl: null,
    };
  }

  if (marker === 'tree') {
    // tree 的 ref 可能含斜杠：使用 splitRefAndPath 判定
    const rest = segments.slice(3).join('/');
    const { ref, path } = splitRefAndPath(rest, true);
    if (!isValidRef(ref)) return null;
    const normalized = normalizePath(path);
    if (normalized === null) return null;
    return {
      owner,
      repo,
      ref,
      path: normalized,
      kind: 'directory',
      rawUrl: null,
      apiUrl: toContentsApiUrl(owner, repo, normalized),
    };
  }

  return null;
}

/** 简写分支解析：`owner/repo[@ref][/path]` */
function parseShorthandBranch(value: string): ParsedParts | null {
  const atIndex = value.indexOf('@');
  const head = atIndex >= 0 ? value.slice(0, atIndex) : value;
  const afterAt = atIndex >= 0 ? value.slice(atIndex + 1) : '';

  const headSegments = head.split('/').filter((s) => s.length > 0);
  const owner = headSegments[0] ?? '';
  const repo = headSegments[1] ?? '';
  if (!NAME_PATTERN.test(owner) || !NAME_PATTERN.test(repo)) {
    return null;
  }

  if (atIndex < 0) {
    // owner/repo[/path]（无 @）：把 headSegments[2..] 视为 ref+path
    const rest = headSegments.slice(2).join('/');
    if (rest.length === 0) {
      return {
        owner,
        repo,
        ref: 'HEAD',
        path: '',
        kind: 'directory',
        rawUrl: null,
        apiUrl: toContentsApiUrl(owner, repo, ''),
      };
    }
    const { ref, path } = splitRefAndPath(rest, false);
    if (!isValidRef(ref)) return null;
    const normalized = normalizePath(path);
    if (normalized === null) return null;
    const kind: SourceKind = normalized.length > 0 && hasKnownExtension(normalized) ? 'file' : 'directory';
    return {
      owner,
      repo,
      ref,
      path: normalized,
      kind,
      rawUrl: kind === 'file' ? toRawUrl(owner, repo, ref, normalized) : null,
      apiUrl: toContentsApiUrl(owner, repo, normalized),
    };
  }

  const { ref, path } = splitRefAndPath(afterAt, true);
  if (!isValidRef(ref)) return null;
  const normalized = normalizePath(path);
  if (normalized === null) return null;
  const kind: SourceKind =
    normalized.length > 0 && hasKnownExtension(normalized) ? 'file' : 'directory';
  return {
    owner,
    repo,
    ref,
    path: normalized,
    kind,
    rawUrl: kind === 'file' ? toRawUrl(owner, repo, ref, normalized) : null,
    apiUrl: toContentsApiUrl(owner, repo, normalized),
  };
}

/**
 * 唯一对外入口。纯函数，**不发起任何网络请求**。
 */
export function parseSourceInput(input: string): ParseInputResult {
  if (typeof input !== 'string') {
    return rejectInput('empty', '');
  }
  const value = sanitize(input);

  // 2. 长度
  if (value.length > MAX_INPUT_LENGTH) {
    return {
      ok: false,
      error: new AppError('GVH-E-20', { variant: 'not_github', input: value.slice(0, 120) }),
    };
  }

  // 3. 空/纯空白（AC-08）
  if (value.length === 0) {
    return rejectInput('empty', '');
  }

  let parts: ParsedParts | null;
  // 含协议前缀（`scheme:`）即走 URL 分支；`javascript:`/`data:` 等无 `://` 也命中
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value);

  if (hasScheme) {
    // 4. URL 分支
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return rejectInput('not_github', value);
    }
    const protocol = url.protocol.toLowerCase();
    if (protocol !== 'https:') {
      // 含 http: / javascript: / file: / data: / blob: / vbscript: → 直接拒绝（AC-07）
      return rejectInput('bad_protocol', value);
    }
    // 5. 主机白名单（AC-06）
    if (!isAllowedSourceHost(url.hostname)) {
      return rejectInput('not_github', value);
    }
    parts = parseUrlBranch(value);
  } else {
    parts = parseShorthandBranch(value);
  }

  if (parts === null) {
    return rejectInput('not_github', value);
  }

  const sourceId = createSourceId(parts.owner, parts.repo, parts.ref, parts.path);

  const ref: SourceRef = {
    sourceId,
    owner: parts.owner,
    repo: parts.repo,
    ref: parts.ref,
    path: parts.path,
    kind: parts.kind,
    format: 'unknown',
    rawUrl: parts.rawUrl,
    input: value,
    addedAt: new Date().toISOString(),
    isSample: false,
  };

  const descriptor: SourceDescriptor = {
    ref,
    normalizedInput: value,
    rawUrl: parts.rawUrl,
    apiUrl: parts.apiUrl,
    candidateConfigNames: [...CANDIDATE_CONFIG_NAMES],
  };

  return { ok: true, descriptor };
}

/** 导出常量供测试断言 */
export const MAX_OWNER_REPO_LENGTH = MAX_NAME_LENGTH;
