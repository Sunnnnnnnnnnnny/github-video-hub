/**
 * 目录视频文件解析（架构 §4.7 / F-03d）。
 *
 * 边界：**不递归子目录**；不请求文件内容（LFS 确认由 loader 调
 * `githubClient.fetchHeadBytes` 完成）；不处理 `type !== 'file'` 的条目。
 */

import type {
  DirectoryEntry,
  ParseContext,
  RawParseOutput,
  RawVideoItem,
} from '@/domain/types';
import { LFS_POINTER_MAX_BYTES, MAX_DIRECTORY_ENTRIES } from '@/config/constants';
import { isVideoFileName } from '@/services/formatDetector';
import { unsupportedVideoExtensionOf } from '@/domain/schema';

/** 视频文件扩展名白名单（与 domain/types 的 VIDEO_EXTENSIONS 一致） */
export const VIDEO_EXTENSIONS: readonly string[] = [
  '.mp4',
  '.webm',
  '.m4v',
  '.mov',
  '.ogv',
  '.mkv',
];

/** LFS 指针文件的字节数上限 */
export const LFS_POINTER_MAX_BYTES_EXPORT = LFS_POINTER_MAX_BYTES;

function emptyOutput(): RawParseOutput {
  return {
    items: [],
    warnings: [],
    ignoredCount: 0,
    detectedTitle: null,
    failure: null,
    lfsSuspects: [],
    encryptedIndexes: [],
  };
}

/** 标题规整：文件名去扩展名，`_` 与 `-` 替换为空格，trim（AC-23） */
export function titleFromFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  return base.replace(/[_-]+/g, ' ').trim();
}

/** 拼 raw URL（downloadUrl 缺失时的兜底） */
function buildRawUrl(ctx: ParseContext, path: string): string {
  const { owner, repo, ref } = ctx.source;
  return `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}`;
}

/**
 * 从目录条目中过滤视频文件，生成 `RawVideoItem[]`。
 * 永不抛异常。
 */
export function parseDirectoryVideos(
  entries: DirectoryEntry[],
  ctx: ParseContext,
): RawParseOutput {
  const output = emptyOutput();

  if (entries.length > MAX_DIRECTORY_ENTRIES) {
    output.warnings.push(`仅展示前 ${MAX_DIRECTORY_ENTRIES} 个文件`);
  }

  const hasSubdirectory = entries.some((e) => e.type === 'dir');
  if (hasSubdirectory) {
    output.warnings.push('子目录未扫描');
  }

  let itemIndex = 0;
  for (const entry of entries) {
    if (entry.type !== 'file') {
      continue;
    }

    const url = entry.downloadUrl ?? buildRawUrl(ctx, entry.path);

    // 两分法（team-lead 裁决 2）：
    // - 明确不是视频（.txt/.json/.png/.md…）→ 忽略并计入 ignoredCount，不进 rejected
    // - 是视频但本应用播不了（.flv/.mpd…）→ 仍产出条目，由 normalizer 进 rejected[]
    //   并计入 ignoredCount（normalizer 统一累加，避免与解析器重复计数）
    const isSupportedVideo = isVideoFileName(entry.name);
    const isUnsupportedVideo = !isSupportedVideo && unsupportedVideoExtensionOf(url) !== null;

    if (!isSupportedVideo && !isUnsupportedVideo) {
      output.ignoredCount += 1;
      continue;
    }

    const item: RawVideoItem = {
      index: itemIndex,
      raw: entry,
      title: titleFromFileName(entry.name),
      url,
      thumbnail: null,
      duration: null,
      tags: null,
      publishedAt: null,
      resolution: null,
      size: entry.size,
      description: null,
      sectionTag: null,
      baseUrl: null,
    };

    // LFS 疑似：size <= 1024 且为受支持视频（不支持的格式必然被拒，无需再探测）
    if (isSupportedVideo && entry.size <= LFS_POINTER_MAX_BYTES) {
      output.lfsSuspects.push(url);
    }

    output.items.push(item);
    itemIndex += 1;
  }

  return output;
}
