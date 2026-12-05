/**
 * 稳定 ID 生成（架构 §4.9）。
 *
 * 使用 `js-sha1`（同步）；**不使用** `crypto.subtle.digest`——后者异步且仅在安全上下文可用，
 * 会迫使 normalizer 变成异步并破坏「纯函数同步」约定。
 */

import { sha1 } from 'js-sha1';

/** ID 长度（十六进制字符数） */
export const ID_LENGTH = 16;

/** 底层 SHA-1（UTF-8 编码，输出小写十六进制） */
export function sha1Hex(input: string): string {
  return sha1(input);
}

/** sourceId = sha1("{owner}/{repo}@{ref}:{path}") 前 16 位小写十六进制 */
export function createSourceId(owner: string, repo: string, ref: string, path: string): string {
  return sha1Hex(`${owner}/${repo}@${ref}:${path}`).slice(0, ID_LENGTH);
}

/** videoId = sha1(sourceId + "::" + url) 前 16 位小写十六进制 */
export function createVideoId(sourceId: string, url: string): string {
  return sha1Hex(`${sourceId}::${url}`).slice(0, ID_LENGTH);
}

/** playlistId = sha1("playlist::" + sourceId) 前 16 位小写十六进制 */
export function createPlaylistId(sourceId: string): string {
  return sha1Hex(`playlist::${sourceId}`).slice(0, ID_LENGTH);
}

/** 是否为合法 ID（16 位小写十六进制） */
export function isStableId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{16}$/.test(value);
}
