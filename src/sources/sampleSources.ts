/**
 * 内置示例源（架构 §4.20 / F-12）。
 *
 * 边界：不发起请求；示例源 `isSample=true`，不占 20 配额；
 * 静态兜底数据的 `url` 仍指向真实可访问的 raw 地址（播放需要网络，列表渲染不需要）。
 *
 * **关键约束**：`STATIC_SAMPLE_PLAYLIST` 必须独立可用（列表渲染零网络依赖），
 * 这是 v1.0 最低交付要求。
 */

import type { Playlist, SourceRef, Video } from '@/domain/types';
import { SCHEMA_VERSION } from '@/config/constants';
import { createPlaylistId, createSourceId, createVideoId } from '@/domain/idGenerator';
import { inferContainerFormat, inferMimeType } from '@/domain/schema';

// ════════════════════════════════════════════════════════════════
// 示例仓库常量（主理人已实测核验）
// ════════════════════════════════════════════════════════════════

/** 示例仓库 owner */
export const SAMPLE_OWNER = 'mediaelement';

/** 示例仓库名 */
export const SAMPLE_REPO = 'mediaelement-files';

/** 示例仓库默认分支（**是 master 不是 main**） */
export const SAMPLE_REF = 'master';

/** raw URL 模板 */
const RAW_BASE = `https://raw.githubusercontent.com/${SAMPLE_OWNER}/${SAMPLE_REPO}/${SAMPLE_REF}`;

/** 静态兜底 Playlist 的固定时间（保证快照可复现） */
const STATIC_FETCHED_AT = '2026-01-01T00:00:00.000Z';

/** 静态兜底源描述符 */
const STATIC_SOURCE: SourceRef = Object.freeze({
  sourceId: createSourceId(SAMPLE_OWNER, SAMPLE_REPO, SAMPLE_REF, ''),
  owner: SAMPLE_OWNER,
  repo: SAMPLE_REPO,
  ref: SAMPLE_REF,
  path: '',
  kind: 'directory',
  format: 'directory',
  rawUrl: null,
  input: `${SAMPLE_OWNER}/${SAMPLE_REPO}@${SAMPLE_REF}`,
  addedAt: STATIC_FETCHED_AT,
  isSample: true,
});

/** 静态兜底条目定义（5 条视频，主理人已实测核验可访问） */
interface StaticSeed {
  file: string;
  title: string;
  thumbnail: string | null;
  size: number;
  duration: number | null;
  tags: readonly string[];
  description: string;
}

const STATIC_SEEDS: readonly StaticSeed[] = [
  {
    file: 'big_buck_bunny.mp4',
    title: 'Big Buck Bunny（MP4）',
    thumbnail: 'big_buck_bunny.jpg',
    size: 5_510_872,
    duration: 60,
    tags: ['动画', '示例', 'mp4'],
    description: 'Blender 开源动画短片，H.264 / AAC 编码，兼容性最好。',
  },
  {
    file: 'echo-hereweare.mp4',
    title: 'Echo — Here We Are（MP4）',
    thumbnail: 'echo-hereweare.jpg',
    size: 5_360_323,
    duration: 60,
    tags: ['音乐', '示例', 'mp4'],
    description: '音乐短片，MP4 容器，适合验证基础播放与进度控制。',
  },
  {
    file: 'big_buck_bunny.webm',
    title: 'Big Buck Bunny（WebM）',
    thumbnail: 'big_buck_bunny.jpg',
    size: 5_071_076,
    duration: 60,
    tags: ['动画', '示例', 'webm'],
    description: '同一短片的 WebM（VP8/VP9）版本，用于验证容器兼容性判定。',
  },
  {
    file: 'echo-hereweare.webm',
    title: 'Echo — Here We Are（WebM）',
    thumbnail: 'echo-hereweare.jpg',
    size: 3_389_922,
    duration: 60,
    tags: ['音乐', '示例', 'webm'],
    description: '音乐短片的 WebM 版本，体积更小。',
  },
  {
    file: 'echo-hereweare.ogv',
    title: 'Echo — Here We Are（OGV）',
    thumbnail: 'echo-hereweare.jpg',
    size: 5_378_134,
    duration: 60,
    tags: ['音乐', '示例', 'ogg'],
    description: 'Ogg Theora 版本；部分设备不支持，用于验证「格式不兼容」提示。',
  },
];

/** 由种子构造 Video（16 个字段齐全） */
function buildStaticVideo(seed: StaticSeed, order: number): Video {
  const url = `${RAW_BASE}/${seed.file}`;
  const mimeType = inferMimeType(url);
  return {
    id: createVideoId(STATIC_SOURCE.sourceId, url),
    title: seed.title,
    url,
    thumbnail: seed.thumbnail !== null ? `${RAW_BASE}/${seed.thumbnail}` : null,
    duration: seed.duration,
    source: STATIC_SOURCE,
    mimeType,
    resolution: null,
    size: seed.size,
    tags: [...seed.tags],
    publishedAt: null,
    status: 'unknown',
    statusReason: null,
    description: seed.description,
    containerFormat: inferContainerFormat(url, mimeType),
    order,
  };
}

const STATIC_VIDEOS: readonly Video[] = STATIC_SEEDS.map((seed, index) =>
  buildStaticVideo(seed, index),
);

/**
 * 静态兜底播放列表：5 个视频、schemaVersion '1.0'、全部通过 `validateVideo`。
 * **列表渲染零网络依赖**——不依赖自建仓库就绪。
 */
export const STATIC_SAMPLE_PLAYLIST: Playlist = Object.freeze({
  id: createPlaylistId(STATIC_SOURCE.sourceId),
  title: '内置示例播放列表',
  source: STATIC_SOURCE,
  videos: STATIC_VIDEOS as Video[],
  videoCount: STATIC_VIDEOS.length,
  fetchedAt: STATIC_FETCHED_AT,
  rejected: [],
  warnings: [],
  schemaVersion: SCHEMA_VERSION,
});

/** 静态兜底视频列表（与 STATIC_SAMPLE_PLAYLIST.videos 同一引用） */
export const STATIC_SAMPLE_VIDEOS: readonly Video[] = STATIC_VIDEOS;

/** 静态兜底源描述符 */
export const STATIC_SAMPLE_SOURCE: SourceRef = STATIC_SOURCE;

// ════════════════════════════════════════════════════════════════
// 网络示例源
// ════════════════════════════════════════════════════════════════

/**
 * 网络示例源。
 *
 * 与架构 §4.20 的「1 JSON + 1 Markdown」不同：经主理人实测核验，
 * `mediaelement/mediaelement-files` 仓库中**不存在**任何 JSON / M3U / Markdown
 * 播放列表配置文件（只有裸视频文件与缩略图）。为避免示例源一加载就 404，
 * 此处只提供 1 个**目录形态**示例源（走 contents API + 目录视频解析）。
 * 静态兜底 `STATIC_SAMPLE_PLAYLIST` 独立可用，不依赖网络示例源。
 */
export const SAMPLE_SOURCES: readonly SourceRef[] = Object.freeze([
  Object.freeze({
    sourceId: createSourceId(SAMPLE_OWNER, SAMPLE_REPO, SAMPLE_REF, ''),
    owner: SAMPLE_OWNER,
    repo: SAMPLE_REPO,
    ref: SAMPLE_REF,
    path: '',
    kind: 'directory',
    format: 'directory',
    rawUrl: null,
    input: `${SAMPLE_OWNER}/${SAMPLE_REPO}@${SAMPLE_REF}`,
    addedAt: STATIC_FETCHED_AT,
    isSample: true,
  }),
]);

/** 网络示例源数量 */
export const SAMPLE_SOURCE_COUNT = SAMPLE_SOURCES.length;

/** AC-63 的静态说明文案 */
export const SAMPLE_STATIC_NOTICE =
  '当前展示的是内置静态示例列表（5 个视频）。视频文件托管在 GitHub 公开仓库 mediaelement/mediaelement-files，播放需要网络连接；列表浏览、搜索与筛选不需要网络。';

// ════════════════════════════════════════════════════════════════
// 辅助
// ════════════════════════════════════════════════════════════════

/** 取第 index 个网络示例源（越界返回 null） */
export function getSampleSource(index: number): SourceRef | null {
  const source = SAMPLE_SOURCES[index];
  return source ?? null;
}

/** 全部示例源（含静态兜底源） */
export const ALL_SAMPLE_SOURCES: readonly SourceRef[] = Object.freeze([
  ...SAMPLE_SOURCES,
  STATIC_SOURCE,
]);
