/**
 * GitHub Video Hub — 领域类型定义
 *
 * 本文件是全应用唯一的业务类型定义处（架构 §13.3）。
 * 与 docs/03-data-format.md §3 的 JSON Schema 严格一一对应。
 *
 * 约定：
 * - 不使用 enum，一律用字符串字面量联合类型（便于 tree-shake 与 JSON 序列化）
 * - 可空字段一律用 `| null`（不使用 `?:` 可选属性），保证序列化结构稳定
 * - 所有时间字段为 ISO 8601 UTC 字符串
 * - 所有 ID 为 16 位小写十六进制字符串
 */

// ════════════════════════════════════════════════════════════════
// 1. 枚举（字符串字面量联合）
// ════════════════════════════════════════════════════════════════

/** 播放状态（6 值）。状态机见 docs/03-data-format.md §3.6 */
export type VideoStatus =
  | 'unknown'
  | 'playable'
  | 'link_broken'
  | 'format_incompatible'
  | 'cors_blocked'
  | 'lfs_unavailable';

/** 容器格式（7 值） */
export type ContainerFormat = 'mp4' | 'webm' | 'ogg' | 'mov' | 'mkv' | 'hls' | 'unknown';

/** MIME 类型（8 值） */
export type MimeType =
  | 'video/mp4'
  | 'video/webm'
  | 'video/ogg'
  | 'video/quicktime'
  | 'video/x-matroska'
  | 'application/vnd.apple.mpegurl'
  | 'application/x-mpegurl'
  | 'application/octet-stream';

/** 源类型（2 值） */
export type SourceKind = 'file' | 'directory';

/** 源配置形态（5 值） */
export type SourceFormat = 'json' | 'm3u' | 'markdown' | 'directory' | 'unknown';

/** 播放倍速档位 */
export type PlaybackRate = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2;

/** 时长筛选区间键 */
export type DurationRangeKey = 'all' | 'lt1m' | '1to5m' | '5to20m' | 'gt20m';

/** 状态筛选键 */
export type StatusFilterKey = 'all' | 'playable_only' | 'broken_only';

/** 格式筛选键 */
export type FormatFilterKey = 'mp4' | 'webm' | 'hls' | 'other';

/** 应用视图 */
export type AppView = 'list' | 'sources' | 'me' | 'player';

/** 源加载状态 */
export type SourceLoadStatus = 'idle' | 'loading' | 'success' | 'error';

/** 列表呈现模式（安卓端可切换） */
export type ListMode = 'grid' | 'list';

/** 输入形态（仅用于 F-01 解析与日志） */
export type InputShape = 'shorthand' | 'raw' | 'blob' | 'tree' | 'repo-home' | 'invalid';

/** 播放策略 */
export type PlaybackStrategy = 'native' | 'hlsjs' | 'none';

/** 探测结果 */
export type ProbeOutcome =
  | 'reachable'
  | 'not_found'
  | 'forbidden'
  | 'cors_blocked'
  | 'offline'
  | 'timeout'
  | 'lfs_pointer';

/** URL 拒绝原因 */
export type UrlRejectReason =
  | 'empty'
  | 'too_long'
  | 'unparsable'
  | 'bad_protocol'
  | 'private_address'
  | 'not_allowed_host'
  | 'relative_unresolvable';

/** Markdown 链接候选类型 */
export type MarkdownLinkKind = 'inline' | 'bare' | 'angle' | 'video-tag' | 'source-tag';

/** 错误码（21 个：E-00 兜底 + E-01~E-20） */
export type ErrorCode =
  | 'GVH-E-00'
  | 'GVH-E-01'
  | 'GVH-E-02'
  | 'GVH-E-03'
  | 'GVH-E-04'
  | 'GVH-E-05'
  | 'GVH-E-06'
  | 'GVH-E-07'
  | 'GVH-E-08'
  | 'GVH-E-09'
  | 'GVH-E-10'
  | 'GVH-E-11'
  | 'GVH-E-12'
  | 'GVH-E-13'
  | 'GVH-E-14'
  | 'GVH-E-15'
  | 'GVH-E-16'
  | 'GVH-E-17'
  | 'GVH-E-18'
  | 'GVH-E-19'
  | 'GVH-E-20';

/** 错误可执行动作 */
export type ErrorAction =
  | 'retry'
  | 'copy_url'
  | 'copy_source_url'
  | 'delete_source'
  | 'view_detail'
  | 'view_rejected'
  | 'load_sample'
  | 'manage_sources'
  | 'copy_diagnostic'
  | 'dismiss'
  | 'check_link'
  | 'view_supported_formats';

/** 错误严重级别 */
export type ErrorSeverity = 'info' | 'warning' | 'error';

/** 错误呈现方式 */
export type ErrorPresentation = 'toast' | 'inline' | 'badge' | 'dialog' | 'none';

// ════════════════════════════════════════════════════════════════
// 2. 标准数据模型（PRD §5）
// ════════════════════════════════════════════════════════════════

/**
 * 源描述信息（11 个字段）。
 * `sourceId` 为 `{owner}/{repo}@{ref}:{path}` 的 16 位稳定哈希。
 */
export interface SourceRef {
  /** sha1("{owner}/{repo}@{ref}:{path}") 前 16 位小写十六进制 */
  sourceId: string;
  /** 仓库所有者，匹配 ^[A-Za-z0-9._-]{1,100}$ */
  owner: string;
  /** 仓库名，匹配 ^[A-Za-z0-9._-]{1,100}$ */
  repo: string;
  /** 分支 / 标签 / SHA；缺省 "HEAD"；可含斜杠 */
  ref: string;
  /** 仓库内路径；已规范化；目录源可为空字符串 */
  path: string;
  /** 源类型 */
  kind: SourceKind;
  /** 源配置形态 */
  format: SourceFormat;
  /** raw 直链；kind === 'directory' 时为 null */
  rawUrl: string | null;
  /** 用户原始输入（已 trim） */
  input: string;
  /** 加入时间，ISO 8601 UTC */
  addedAt: string;
  /** 是否为内置示例源（不占 20 配额） */
  isSample: boolean;
}

/**
 * 标准视频数据模型（16 个字段）。
 * 字段顺序与 PRD §5.1 表格一致。
 */
export interface Video {
  /** sha1(sourceId + "::" + url) 前 16 位小写十六进制 */
  id: string;
  /** 标题；1~200 字符；已剔除控制字符 */
  title: string;
  /** 视频直链；https；≤2048 字符 */
  url: string;
  /** 缩略图地址；无效或缺失为 null */
  thumbnail: string | null;
  /** 时长（秒，整数）；0~86400；未知为 null */
  duration: number | null;
  /** 所属源 */
  source: SourceRef;
  /** MIME 类型（由扩展名推断） */
  mimeType: MimeType;
  /** 分辨率，形如 "1920x1080"；未知为 null */
  resolution: string | null;
  /** 文件字节数；未知为 null */
  size: number | null;
  /** 标签；已去重；≤20 项；每项 ≤40 字符 */
  tags: string[];
  /** 发布时间，ISO 8601 UTC；无法解析为 null */
  publishedAt: string | null;
  /** 播放状态；初始 unknown */
  status: VideoStatus;
  /** 状态的中文原因；unknown / playable 时为 null */
  statusReason: string | null;
  /** 简介；≤500 字符 */
  description: string | null;
  /** 容器格式（由扩展名推断） */
  containerFormat: ContainerFormat;
  /** 源内原始序号（从 0 开始；被拒绝/去重的条目仍占用序号） */
  order: number;
}

/** 被拒绝的单个条目（3 个字段） */
export interface RejectedItem {
  /** 源内原始序号 */
  index: number;
  /** 用户可读的中文原因；≤300 字符 */
  reason: string;
  /** 原始内容（类型不限） */
  raw: unknown;
}

/** 标准播放列表数据模型（9 个字段） */
export interface Playlist {
  /** sha1("playlist::" + sourceId) 前 16 位小写十六进制 */
  id: string;
  /** 播放列表标题 */
  title: string;
  /** 所属源 */
  source: SourceRef;
  /** 视频列表；按 order 升序；已去重；≤1000 项 */
  videos: Video[];
  /** videos.length 的冗余字段 */
  videoCount: number;
  /** 拉取时间，ISO 8601 UTC */
  fetchedAt: string;
  /** 被拒绝的条目明细 */
  rejected: RejectedItem[];
  /** 警告；≤50 条；每条 ≤200 字符 */
  warnings: string[];
  /** 数据格式版本；v1.0 固定为 "1.0" */
  schemaVersion: '1.0';
}

// ════════════════════════════════════════════════════════════════
// 3. 解析中间结构（parsers → normalizer）
// ════════════════════════════════════════════════════════════════

/** 解析上下文：提供源信息与相对路径解析基地址 */
export interface ParseContext {
  source: SourceRef;
  /** 相对路径解析基地址（源文件 raw URL 去掉末段） */
  baseUrl: string;
}

/** 原始条目：解析器从源中提取、尚未归一化的中间结构 */
export interface RawVideoItem {
  /** 源内原始序号（从 0 开始） */
  index: number;
  /** 原始内容（原样保留，用于 rejected.raw 与诊断） */
  raw: unknown;
  /** 归一前的字段（均可能为 null / 非法值） */
  title: string | null;
  url: string | null;
  thumbnail: string | null;
  duration: unknown;
  tags: unknown;
  publishedAt: unknown;
  resolution: unknown;
  size: unknown;
  description: unknown;
  /** Markdown 标题分组，形如 "section:动画短片"；无标题时为 null */
  sectionTag: string | null;
  /** 覆盖 ctx.baseUrl（用于逐条不同基地址的场景，v1.0 恒等于 ctx.baseUrl） */
  baseUrl: string | null;
}

/** 解析器输出 */
export interface RawParseOutput {
  items: RawVideoItem[];
  /** 解析期产生的警告（与 normalizer 的 warning 合并） */
  warnings: string[];
  /** 被识别为链接但因非视频/图片/引用式而被忽略的数量 */
  ignoredCount: number;
  /** 源内顶层 title / name */
  detectedTitle: string | null;
  /** 整体失败信息（部分失败不设此字段） */
  failure: RawParseFailure | null;
  /** 疑似 Git LFS 指针文件的条目 URL（仅目录源） */
  lfsSuspects: string[];
  /** 被 #EXT-X-KEY 标记为加密的条目 index（M3U） */
  encryptedIndexes: number[];
}

/** 解析期整体失败 */
export interface RawParseFailure {
  code: ErrorCode;
  /** 中文可读原因 */
  detail: string;
}

/** normalizer 输出 */
export interface ParseResult {
  playlist: Playlist;
  videos: Video[];
  rejected: RejectedItem[];
  warnings: string[];
  /** 被忽略的非视频链接数量（不进 Playlist，避免持久化膨胀） */
  ignoredCount: number;
}

// ════════════════════════════════════════════════════════════════
// 4. 基础设施结构
// ════════════════════════════════════════════════════════════════

/** 目录条目（contents API 返回项的精简） */
export interface DirectoryEntry {
  name: string;
  path: string;
  /** 字节数 */
  size: number;
  /** contents API 的 type 字段 */
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  /** contents API 的 download_url；缺失时为 null */
  downloadUrl: string | null;
}

/** 源内容读取结果 */
export interface RawSourceContent {
  sourceId: string;
  /** 响应 Content-Type */
  contentType: string;
  /** 文本内容（仅文本类响应） */
  text: string | null;
  /** 目录条目（仅目录 API 响应） */
  entries: DirectoryEntry[] | null;
  /** 拉取时间，ISO 8601 UTC */
  fetchedAt: string;
  /** 响应体字节数 */
  byteSize: number;
  /** 相对路径解析基地址 */
  baseUrl: string;
}

/** GitHub API 限流信息 */
export interface RateLimitInfo {
  limited: boolean;
  remaining: number | null;
  /** 重置时间，ISO 8601 UTC */
  resetAt: string | null;
}

/** 目录源的可切换形态 */
export interface AlternativeFormat {
  format: SourceFormat;
  /** 触发该形态的条目名（目录源）或路径（文件源） */
  entryName: string;
  rawUrl: string | null;
}

/** 形态识别结果 */
export interface FormatDetection {
  primary: SourceFormat;
  alternatives: AlternativeFormat[];
  /** 用户可读说明 */
  notice: string | null;
}

/** 源输入解析结果（F-01） */
export type ParseInputResult =
  | { ok: true; descriptor: SourceDescriptor }
  | { ok: false; error: AppError };

/** 源描述符：SourceRef + 读取所需的派生信息 */
export interface SourceDescriptor {
  ref: SourceRef;
  /** 规范化后的输入 */
  normalizedInput: string;
  /** raw 直链（文件源） */
  rawUrl: string | null;
  /** contents API 地址（目录源） */
  apiUrl: string | null;
  /** 目录源限流回退时尝试的候选配置文件名 */
  candidateConfigNames: string[];
}

// ════════════════════════════════════════════════════════════════
// 5. 校验结果类型
// ════════════════════════════════════════════════════════════════

/** 通用校验结果（判别联合，替代抛异常） */
export type ValidationResult<T> = { ok: true; value: T } | { ok: false; reason: string };

/** URL 校验结果 */
export interface UrlCheckResult {
  ok: boolean;
  /** 规整后的绝对 https URL；失败为 null */
  url: string | null;
  reason: UrlRejectReason | null;
  /** http → https 升级时为 true */
  upgraded: boolean;
}

// ════════════════════════════════════════════════════════════════
// 6. 搜索与筛选
// ════════════════════════════════════════════════════════════════

/** 搜索结果 */
export interface SearchResult {
  videos: Video[];
  /** 命中数 */
  hitCount: number;
  /** 总数 */
  totalCount: number;
  /** 归一后的查询词（小写、已去空） */
  tokens: string[];
}

/** 搜索索引（预计算，避免重复 toLowerCase） */
export interface SearchIndex {
  /** 与 videos 等长；每项为 `${title}\n${tags.join(' ')}` 的小写形式 */
  haystacks: string[];
}

/** 高亮片段（UI 用 <mark> 渲染，禁止 innerHTML） */
export interface HighlightSegment {
  text: string;
  hit: boolean;
}

/** 筛选状态（五维） */
export interface FilterState {
  /** 源 ID 多选；空数组 = 不限 */
  sourceIds: string[];
  /** 标签多选（同一维度内 OR）；空数组 = 不限 */
  tags: string[];
  /** 格式多选；空数组 = 不限 */
  formats: FormatFilterKey[];
  /** 状态；默认 'all' */
  status: StatusFilterKey;
  /** 时长区间；默认 'all' */
  duration: DurationRangeKey;
}

/** 标签选项 */
export interface TagOption {
  tag: string;
  count: number;
}

/** 筛选 chip（可单个移除） */
export interface FilterChip {
  key: string;
  label: string;
  /** 返回移除该条件后的 FilterState */
  onRemove: () => FilterState;
}

// ════════════════════════════════════════════════════════════════
// 7. 播放与格式支持
// ════════════════════════════════════════════════════════════════

/** 格式支持判定结果 */
export interface FormatSupportResult {
  container: ContainerFormat;
  /** 容器层面是否可播（canPlayType !== ''） */
  containerSupported: boolean;
  strategy: PlaybackStrategy;
  /** 已知必然不支持的容器（flv/wmv/avi/rmvb/mpg/ts 等） */
  knownUnsupported: boolean;
  /** E-12 文案中的容器/编码提示片段 */
  codecHint: string;
  /** 建议格式文案 */
  suggestion: string;
}

/** 编码级能力（仅用于生成文案，不用于预判禁用） */
export interface CodecCapability {
  h264: boolean;
  hevc: boolean;
  av1: boolean;
  vp8: boolean;
  vp9: boolean;
  aac: boolean;
  ac3: boolean;
  opus: boolean;
}

/** 探测诊断结果 */
export interface ProbeDiagnosis {
  outcome: ProbeOutcome;
  httpStatus: number | null;
  isLfsPointer: boolean;
  /** 推导出的 status */
  suggestedStatus: VideoStatus;
  /** 推导出的错误码 */
  errorCode: ErrorCode;
  /** 用户可读细节 */
  detail: string;
}

/** 播放器回调 */
export interface PlayerCallbacks {
  onStatusChange: (videoId: string, status: VideoStatus, reason: string | null) => void;
  onError: (videoId: string, error: AppError, resumeTime: number | null) => void;
  onPlaying: (videoId: string) => void;
  onTimeUpdate?: (currentTime: number, duration: number | null) => void;
  onRateChange?: (rate: number) => void;
  onVolumeChange?: (volume: number, muted: boolean) => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
}

/** 播放器控制器 */
export interface PlayerController {
  readonly element: HTMLVideoElement;
  load(video: Video): Promise<void>;
  togglePlay(): void;
  play(): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  seekBy(deltaSeconds: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  toggleMute(): void;
  setRate(rate: PlaybackRate): void;
  toggleFullscreen(): Promise<void>;
  retry(): Promise<void>;
  getResumeTime(): number | null;
  destroy(): void;
}

/** HLS 句柄 */
export interface HlsHandle {
  destroy(): void;
  lastError: string | null;
}

// ════════════════════════════════════════════════════════════════
// 8. 错误
// ════════════════════════════════════════════════════════════════

/**
 * 应用错误（定义见 src/error/errors.ts，此处仅声明形状以便类型引用）。
 * 实现类为 class AppError extends Error。
 */
export interface AppError {
  readonly code: ErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly httpStatus: number | null;
  readonly context: Readonly<Record<string, unknown>>;
  readonly cause?: unknown;
  toDiagnosticString(env: EnvInfo): string;
}

/** 错误目录条目 */
export interface ErrorSpec {
  code: ErrorCode;
  /** 短标题 */
  title: string;
  /** 文案模板，占位符：{resetTime} {status} {size} {reason} {detail} {count} {total} {container} */
  messageTemplate: string;
  actions: readonly ErrorAction[];
  retryable: boolean;
  /** 是否允许网络层自动重试（仅 GVH-E-01 / GVH-E-02） */
  autoRetry: boolean;
  severity: ErrorSeverity;
  presentation: ErrorPresentation;
}

/** 呈现给用户的错误（已填充占位符） */
export interface PresentedError {
  code: ErrorCode;
  title: string;
  message: string;
  actions: ErrorAction[];
  retryable: boolean;
  severity: ErrorSeverity;
  presentation: ErrorPresentation;
}

// ════════════════════════════════════════════════════════════════
// 9. 状态层
// ════════════════════════════════════════════════════════════════

/** 源条目（store 中的运行时结构） */
export interface SourceEntry {
  source: SourceRef;
  loadStatus: SourceLoadStatus;
  error: AppError | null;
  playlist: Playlist | null;
  videos: Video[];
  /** 限流降级后沿用旧数据时为 true */
  stale: boolean;
  /** 上次成功时间，ISO 8601 UTC */
  lastSuccessAt: string | null;
  /** 目录源检测到的可切换形态 */
  alternatives: AlternativeFormat[];
  /** 用户可读提示（如「已回退为文件直链读取」） */
  notice: string | null;
}

/** status 覆盖（播放/探测结果；不写回 Video 对象） */
export interface StatusOverride {
  status: VideoStatus;
  statusReason: string | null;
  /** 更新时间，ISO 8601 UTC */
  updatedAt: string;
}

/** Toast 条目 */
export interface Toast {
  id: string;
  presented: PresentedError;
  /** 关联的视频 id（用于播放器错误条的「重试」） */
  videoId?: string;
  createdAt: number;
}

/** 播放器偏好（仅会话内，不持久化） */
export interface PlayerPrefs {
  /** 0~1，默认 1 */
  volume: number;
  /** 默认 false */
  muted: boolean;
  /** 默认 1 */
  rate: PlaybackRate;
}

/** 持久化的 UI 偏好 */
export interface UiPrefs {
  activeSourceId: string | 'ALL' | null;
  listMode: ListMode;
  sidebarCollapsed: boolean;
}

/** 持久化状态读取结果 */
export interface PersistedState {
  sources: SourceRef[];
  ui: UiPrefs;
  storageAvailable: boolean;
  corrupted: boolean;
}

/** 存储操作结果 */
export interface StorageResult {
  ok: boolean;
  error: AppError | null;
}

/** 派生：可见视频（搜索 + 筛选 + status 合并后） */
export interface VisibleVideos {
  videos: Video[];
  hitCount: number;
  totalCount: number;
  allCount: number;
  tokens: string[];
  isEmpty: boolean;
  isFiltered: boolean;
}

/** 派生：计数 */
export interface Counts {
  userSourceCount: number;
  brokenCount: number;
}

// ════════════════════════════════════════════════════════════════
// 10. 环境
// ════════════════════════════════════════════════════════════════

/** 运行环境信息（src/config/env.ts 产出） */
export interface EnvInfo {
  /** 简化 UA，如 "Chrome 130 / Android 14" */
  platform: string;
  /** 浏览器名与版本 */
  browser: string;
  /** 是否安卓 */
  isAndroid: boolean;
  /** 是否 iOS */
  isIOS: boolean;
  /** 是否触摸设备（可为混合设备） */
  isTouch: boolean;
  /** navigator.onLine */
  online: boolean;
  /** 用户是否开启「减少动态效果」 */
  reducedMotion: boolean;
  /** 是否支持 100dvh */
  supportsDvh: boolean;
}

/** 断点信息（src/hooks/useBreakpoint.ts 产出） */
export interface BreakpointInfo {
  /** 当前断点名；< 360px 时为 'base' */
  name: 'base' | 'xs' | 'sm' | 'md' | 'lg';
  /** 视口宽度（px） */
  width: number;
  /** 视口高度（px） */
  height: number;
  /** width >= 900 */
  isDesktop: boolean;
  /** width < 900 */
  isMobile: boolean;
  /** height < 480（安卓横屏） */
  isShortViewport: boolean;
  /** 是否横屏 */
  isLandscape: boolean;
}

// ════════════════════════════════════════════════════════════════
// 11. 常量值列表（as const，供运行时遍历与单测断言）
// ════════════════════════════════════════════════════════════════

export const VIDEO_STATUSES = [
  'unknown',
  'playable',
  'link_broken',
  'format_incompatible',
  'cors_blocked',
  'lfs_unavailable',
] as const satisfies readonly VideoStatus[];

export const CONTAINER_FORMATS = [
  'mp4',
  'webm',
  'ogg',
  'mov',
  'mkv',
  'hls',
  'unknown',
] as const satisfies readonly ContainerFormat[];

export const MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-matroska',
  'application/vnd.apple.mpegurl',
  'application/x-mpegurl',
  'application/octet-stream',
] as const satisfies readonly MimeType[];

export const SOURCE_KINDS = ['file', 'directory'] as const satisfies readonly SourceKind[];

export const SOURCE_FORMATS = [
  'json',
  'm3u',
  'markdown',
  'directory',
  'unknown',
] as const satisfies readonly SourceFormat[];

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const satisfies readonly PlaybackRate[];

/** 失败态集合（筛选「仅失效」与计数用） */
export const BROKEN_STATUSES = [
  'link_broken',
  'format_incompatible',
  'cors_blocked',
  'lfs_unavailable',
] as const satisfies readonly VideoStatus[];

/** 可播态集合（筛选「仅可播放」用；含 unknown） */
export const PLAYABLE_STATUSES = ['playable', 'unknown'] as const satisfies readonly VideoStatus[];

/** 视频文件扩展名白名单（目录源） */
export const VIDEO_EXTENSIONS = [
  '.mp4',
  '.webm',
  '.m4v',
  '.mov',
  '.ogv',
  '.mkv',
] as const;

/** 播放列表扩展名（formatDetector 与 isLikelyVideoUrl 用） */
export const PLAYLIST_EXTENSIONS = ['.m3u', '.m3u8'] as const;

/** 配置文件扩展名（formatDetector 用） */
export const CONFIG_EXTENSIONS = ['.json', '.m3u', '.m3u8', '.md', '.markdown'] as const;

/** 目录源限流回退时尝试的候选配置文件名（按优先级） */
export const CANDIDATE_CONFIG_NAMES = [
  'playlist.json',
  'index.json',
  'videos.json',
  'playlist.m3u',
  'playlist.m3u8',
  'index.m3u8',
  'README.md',
  'readme.md',
] as const;

/** LFS 指针文件的字节数上限 */
export const LFS_POINTER_MAX_BYTES = 1024;

/** LFS 指针文件的识别前缀 */
export const LFS_POINTER_PREFIX = 'version https://git-lfs.github.com/spec/v1';
