/**
 * 测试固件（架构 §11.1）。
 *
 * 内容：JSON/M3U/Markdown 源文本、目录条目、期望 Playlist、构造辅助。
 */

import type {
  DirectoryEntry,
  ParseContext,
  Playlist,
  RawParseOutput,
  RawVideoItem,
  SourceRef,
  Video,
} from '@/domain/types';
import { createSourceId } from '@/domain/idGenerator';
import { SCHEMA_VERSION } from '@/config/constants';

export const RAW_BASE = 'https://raw.githubusercontent.com';
export const TEST_OWNER = 'mediaelement';
export const TEST_REPO = 'mediaelement-files';
export const TEST_REF = 'master';

/** 构造测试用 SourceRef */
export function makeSource(overrides: Partial<SourceRef> = {}): SourceRef {
  const owner = overrides.owner ?? TEST_OWNER;
  const repo = overrides.repo ?? TEST_REPO;
  const ref = overrides.ref ?? TEST_REF;
  const path = overrides.path ?? '';
  return {
    sourceId: overrides.sourceId ?? createSourceId(owner, repo, ref, path),
    owner,
    repo,
    ref,
    path,
    kind: overrides.kind ?? 'directory',
    format: overrides.format ?? 'directory',
    rawUrl: overrides.rawUrl ?? null,
    input: overrides.input ?? `${owner}/${repo}@${ref}`,
    addedAt: overrides.addedAt ?? '2026-01-01T00:00:00.000Z',
    isSample: overrides.isSample ?? false,
  };
}

/** 构造 ParseContext */
export function makeContext(overrides: Partial<ParseContext> = {}): ParseContext {
  return {
    source: overrides.source ?? makeSource(),
    baseUrl: overrides.baseUrl ?? `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/`,
  };
}

/** 构造空 RawParseOutput */
export function makeEmptyOutput(overrides: Partial<RawParseOutput> = {}): RawParseOutput {
  return {
    items: [],
    warnings: [],
    ignoredCount: 0,
    detectedTitle: null,
    failure: null,
    lfsSuspects: [],
    encryptedIndexes: [],
    ...overrides,
  };
}

/** 构造 RawVideoItem */
export function makeRawItem(overrides: Partial<RawVideoItem> = {}): RawVideoItem {
  const index = overrides.index ?? 0;
  return {
    index,
    raw: overrides.raw ?? { url: overrides.url ?? null },
    title: overrides.title ?? null,
    url: overrides.url ?? null,
    thumbnail: overrides.thumbnail ?? null,
    duration: overrides.duration ?? null,
    tags: overrides.tags ?? null,
    publishedAt: overrides.publishedAt ?? null,
    resolution: overrides.resolution ?? null,
    size: overrides.size ?? null,
    description: overrides.description ?? null,
    sectionTag: overrides.sectionTag ?? null,
    baseUrl: overrides.baseUrl ?? null,
  };
}

/** 构造 Video */
export function makeVideo(overrides: Partial<Video> = {}): Video {
  const source = overrides.source ?? makeSource();
  const url = overrides.url ?? `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/a.mp4`;
  return {
    id: overrides.id ?? '0000000000000001',
    title: overrides.title ?? '测试视频',
    url,
    thumbnail: overrides.thumbnail ?? null,
    duration: overrides.duration ?? null,
    source,
    mimeType: overrides.mimeType ?? 'video/mp4',
    resolution: overrides.resolution ?? null,
    size: overrides.size ?? null,
    tags: overrides.tags ?? [],
    publishedAt: overrides.publishedAt ?? null,
    status: overrides.status ?? 'unknown',
    statusReason: overrides.statusReason ?? null,
    description: overrides.description ?? null,
    containerFormat: overrides.containerFormat ?? 'mp4',
    order: overrides.order ?? 0,
  };
}

/** 构造 DirectoryEntry */
export function makeEntry(overrides: Partial<DirectoryEntry> = {}): DirectoryEntry {
  const name = overrides.name ?? 'a.mp4';
  return {
    name,
    path: overrides.path ?? name,
    size: overrides.size ?? 1024,
    type: overrides.type ?? 'file',
    downloadUrl:
      overrides.downloadUrl ?? `${RAW_BASE}/${TEST_OWNER}/${TEST_REPO}/${TEST_REF}/${name}`,
  };
}

/** 构造 Playlist */
export function makePlaylist(overrides: Partial<Playlist> = {}): Playlist {
  const source = overrides.source ?? makeSource();
  const videos = overrides.videos ?? [makeVideo({ source })];
  return {
    id: overrides.id ?? '0000000000000002',
    title: overrides.title ?? '测试播放列表',
    source,
    videos,
    videoCount: overrides.videoCount ?? videos.length,
    fetchedAt: overrides.fetchedAt ?? '2026-01-01T00:00:00.000Z',
    rejected: overrides.rejected ?? [],
    warnings: overrides.warnings ?? [],
    schemaVersion: SCHEMA_VERSION,
  };
}

// ════════════════════════════════════════════════════════════════
// 源文本固件
// ════════════════════════════════════════════════════════════════

/** JSON：顶层数组 */
export const JSON_ARRAY = JSON.stringify([
  { title: 'A', url: 'https://cdn.example.com/a.mp4', duration: 60 },
  { name: 'B', src: 'https://cdn.example.com/b.webm', duration: '01:30' },
]);

/** JSON：videos 键 */
export const JSON_VIDEOS_KEY = JSON.stringify({
  title: '我的列表',
  videos: [{ title: 'A', url: 'https://cdn.example.com/a.mp4' }],
});

/** JSON：items 键（大写） */
export const JSON_ITEMS_KEY = JSON.stringify({
  name: 'Items 列表',
  Items: [{ title: 'A', url: 'https://cdn.example.com/a.mp4' }],
});

/** JSON：单项包装 */
export const JSON_SINGLE = JSON.stringify({
  title: '单个视频',
  url: 'https://cdn.example.com/a.mp4',
});

/** JSON：不支持的顶层结构 */
export const JSON_UNSUPPORTED = JSON.stringify({ foo: 'bar' });

/** JSON：非法 */
export const JSON_BROKEN = '{ "videos": [ ';

/** JSON：字段别名全覆盖 */
export const JSON_ALIASES = JSON.stringify([
  {
    label: '别名标题',
    file: 'https://cdn.example.com/a.mp4',
    poster: 'https://cdn.example.com/a.jpg',
    length: 120,
    categories: ['x', 'y'],
    date: '2026-01-02T03:04:05Z',
    quality: '1920x1080',
    bytes: 2048,
    summary: '简介',
    guid: 'source-id-ignored',
  },
]);

/** M3U：标准 */
export const M3U_STANDARD = [
  '#EXTM3U',
  '#EXTINF:60,Big Buck Bunny',
  'https://cdn.example.com/a.mp4',
  '#EXTINF:90,Echo',
  'https://cdn.example.com/b.mp4',
  '',
].join('\n');

/** M3U：缺少 #EXTM3U 首行（AC-20） */
export const M3U_NO_HEADER = [
  '#EXTINF:60,A',
  'https://cdn.example.com/a.mp4',
  '',
].join('\n');

/** M3U：HLS master playlist */
export const M3U_MASTER = [
  '#EXTM3U',
  '#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=1280x720,NAME="720p"',
  'https://cdn.example.com/720.m3u8',
  '#EXT-X-STREAM-INF:BANDWIDTH=2000000,RESOLUTION=1920x1080',
  'https://cdn.example.com/1080.m3u8',
  '',
].join('\n');

/** M3U：全加密（E-09 整体失败） */
export const M3U_ENCRYPTED_ALL = [
  '#EXTM3U',
  '#EXT-X-KEY:METHOD=AES-128,URI="https://cdn.example.com/key"',
  '#EXTINF:60,A',
  'https://cdn.example.com/a.ts',
  '',
].join('\n');

/** M3U：混合加密（E-09 回退） */
export const M3U_ENCRYPTED_MIXED = [
  '#EXTM3U',
  '#EXT-X-KEY:METHOD=AES-128,URI="https://cdn.example.com/key"',
  '#EXTINF:60,Encrypted',
  'https://cdn.example.com/enc.ts',
  '#EXT-X-KEY:METHOD=NONE',
  '#EXTINF:60,Plain',
  'https://cdn.example.com/plain.mp4',
  '',
].join('\n');

/** M3U：#EXTINF 后缺 URL */
export const M3U_DANGLING_EXTINF = [
  '#EXTM3U',
  '#EXTINF:60,A',
  '#EXTINF:60,B',
  'https://cdn.example.com/b.mp4',
  '',
].join('\n');

/** Markdown：完整示例 */
export const MARKDOWN_FULL = [
  '---',
  'title: front matter',
  '---',
  '',
  '# 顶层标题',
  '',
  '## 动画短片',
  '',
  '[Big Buck Bunny](https://cdn.example.com/a.mp4)',
  '',
  '![封面](https://cdn.example.com/cover.jpg)',
  '',
  '<https://cdn.example.com/bare.mp4>',
  '',
  '裸链接 https://cdn.example.com/bare2.mp4 结束',
  '',
  '<video src="https://cdn.example.com/tag.mp4"></video>',
  '',
  '```',
  '[代码块内](https://cdn.example.com/ignored.mp4)',
  '```',
  '',
  '## 音乐短片',
  '',
  '[Echo](./relative.mp4)',
  '',
  '[非视频](https://example.com/page.html)',
  '',
].join('\n');

/** Markdown：引用式链接（v1.0 忽略） */
export const MARKDOWN_REFERENCE = [
  '# 引用式',
  '',
  '[A][ref]',
  '',
  '[ref]: https://cdn.example.com/a.mp4',
  '',
].join('\n');

/** 目录条目：混合 */
export const DIRECTORY_MIXED: DirectoryEntry[] = [
  makeEntry({ name: 'big_buck_bunny.mp4', size: 5_510_872 }),
  makeEntry({ name: 'echo-hereweare.webm', size: 3_389_922 }),
  makeEntry({ name: 'small_lfs.mp4', size: 130 }),
  makeEntry({ name: 'README.md', size: 1024 }),
  makeEntry({ name: 'subdir', type: 'dir', downloadUrl: null, size: 0 }),
  makeEntry({ name: 'notes.txt', size: 10 }),
];

/** 期望 Playlist（4 个视频 + 1 个被拒） */
export const EXPECTED_PLAYLIST_SHAPE = {
  videoCount: 4,
  rejectedCount: 1,
  schemaVersion: SCHEMA_VERSION,
} as const;
