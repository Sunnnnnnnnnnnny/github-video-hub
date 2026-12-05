/**
 * 全局常量（架构 §11.1）。
 *
 * 约定：本文件只导出常量，不含任何 IO / DOM / React 依赖，可被 L0 领域层安全导入。
 */

// ════════════════════════════════════════════════════════════════
// 网络
// ════════════════════════════════════════════════════════════════

/** 单次请求默认超时（毫秒） */
export const DEFAULT_TIMEOUT_MS = 10_000;

/** 探测请求超时（毫秒） */
export const PROBE_TIMEOUT_MS = 5_000;

/** 响应体大小上限（字节）：5MB */
export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;

/** 网络类错误自动重试次数（仅 GVH-E-01 / GVH-E-02） */
export const MAX_AUTO_RETRIES = 1;

/** 自动重试基础退避（毫秒） */
export const RETRY_BASE_DELAY_MS = 500;

/** 自动重试抖动比例（±20%） */
export const RETRY_JITTER_RATIO = 0.2;

/** 目录条目上限（超过截断并提示） */
export const MAX_DIRECTORY_ENTRIES = 1000;

/** LFS 指针探测读取字节数 */
export const LFS_PROBE_BYTES = 200;

/** LFS 疑似文件逐一确认的上限 */
export const MAX_LFS_SUSPECT_CHECKS = 20;

// ════════════════════════════════════════════════════════════════
// 源与视频数量上限
// ════════════════════════════════════════════════════════════════

/** 用户源数量上限（示例源不占配额） */
export const MAX_SOURCES = 20;

/** 单个播放列表视频数上限 */
export const MAX_VIDEOS_PER_PLAYLIST = 1000;

/** URL 最大长度 */
export const MAX_URL_LENGTH = 2048;

/** 源输入最大长度 */
export const MAX_INPUT_LENGTH = 2048;

/** 仓库内路径最大长度 */
export const MAX_PATH_LENGTH = 1024;

/** owner / repo 名称最大长度 */
export const MAX_NAME_LENGTH = 100;

/** ref 最大长度 */
export const MAX_REF_LENGTH = 200;

// ════════════════════════════════════════════════════════════════
// 字段归一上限
// ════════════════════════════════════════════════════════════════

/** 标题最大长度 */
export const MAX_TITLE_LENGTH = 200;

/** 简介最大长度 */
export const MAX_DESCRIPTION_LENGTH = 500;

/** 标签最大数量 */
export const MAX_TAGS = 20;

/** 单个标签最大长度 */
export const MAX_TAG_LENGTH = 40;

/** 时长上限（秒）：24 小时 */
export const MAX_DURATION_SECONDS = 86_400;

/** 文件大小上限（字节）：100GB */
export const MAX_SIZE_BYTES = 1e11;

/** warnings 最大条数 */
export const MAX_WARNINGS = 50;

/** 单条 warning 最大长度 */
export const MAX_WARNING_LENGTH = 200;

/** rejected reason 最大长度 */
export const MAX_REASON_LENGTH = 300;

/** 诊断信息中原始值截断长度 */
export const MAX_RAW_PREVIEW_LENGTH = 80;

/** 标签选项最多展示数量 */
export const MAX_TAG_OPTIONS = 30;

/** Markdown 非视频链接警告最多记录条数 */
export const MAX_IGNORED_WARNINGS = 20;

/** 搜索词最大长度 */
export const MAX_QUERY_LENGTH = 100;

// ════════════════════════════════════════════════════════════════
// 扩展名白名单
// ════════════════════════════════════════════════════════════════

/** 视频文件扩展名（目录源白名单） */
export const VIDEO_EXTENSIONS: readonly string[] = [
  '.mp4',
  '.webm',
  '.m4v',
  '.mov',
  '.ogv',
  '.mkv',
];

/** 播放列表扩展名 */
export const PLAYLIST_EXTENSIONS: readonly string[] = ['.m3u', '.m3u8'];

/** 配置文件扩展名 */
export const CONFIG_EXTENSIONS: readonly string[] = [
  '.json',
  '.m3u',
  '.m3u8',
  '.md',
  '.markdown',
];

/** 已知必然不支持的容器扩展名（直接 format_incompatible，不发请求） */
export const KNOWN_UNSUPPORTED_EXTENSIONS: readonly string[] = [
  '.flv',
  '.wmv',
  '.avi',
  '.rmvb',
  '.rm',
  '.mpg',
  '.mpeg',
  '.vob',
  '.ts',
  '.m2ts',
  '.mpd',
  '.asf',
  '.3gp',
];

/**
 * 「确实是视频但本应用播不了」的扩展名（team-lead 裁决 2 的两分法）。
 *
 * 与 `KNOWN_UNSUPPORTED_EXTENSIONS` 的区别：
 * - 本表用于**解析期条目级拒绝**——必须进 `rejected[]` 并计入 `ignoredCount`，
 *   否则用户会困惑「我的 FLV 视频去哪了」。
 * - `KNOWN_UNSUPPORTED_EXTENSIONS` 用于**播放期**直接判定 format_incompatible，不发请求。
 *
 * 两者有意重叠：本表是「用户看得见的拒绝」，播放期表是「省掉一次无效请求」。
 */
export const UNSUPPORTED_VIDEO_EXTENSIONS: readonly string[] = [
  '.flv',
  '.mpd',
  '.rmvb',
  '.avi',
  '.wmv',
  '.asf',
  '.vob',
  '.3gp',
];

/** 受支持视频格式的用户可读清单（用于条目级拒绝文案） */
export const SUPPORTED_VIDEO_FORMAT_LABEL = 'MP4 / WebM / Ogg / MOV / MKV / HLS';


/** 文本类 Content-Type 前缀 */
export const TEXT_CONTENT_TYPE_PREFIXES: readonly string[] = [
  'text/',
  'application/json',
  'application/vnd.apple.mpegurl',
  'application/x-mpegurl',
  'application/xml',
];

/** 目录源限流回退时尝试的候选配置文件名（按优先级） */
export const CANDIDATE_CONFIG_NAMES: readonly string[] = [
  'playlist.json',
  'index.json',
  'videos.json',
  'playlist.m3u',
  'playlist.m3u8',
  'index.m3u8',
  'README.md',
  'readme.md',
];

/** LFS 指针文件识别前缀 */
export const LFS_POINTER_PREFIX = 'version https://git-lfs.github.com/spec/v1';

/** LFS 指针文件字节数上限 */
export const LFS_POINTER_MAX_BYTES = 1024;

// ════════════════════════════════════════════════════════════════
// 域名
// ════════════════════════════════════════════════════════════════

/** 源输入主机白名单（AC-06） */
export const ALLOWED_SOURCE_HOSTS: readonly string[] = [
  'github.com',
  'www.github.com',
  'raw.githubusercontent.com',
  'gist.githubusercontent.com',
];

/** raw 直链模板 */
export const RAW_URL_TEMPLATE = 'https://raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}';

/** contents API 模板 */
export const CONTENTS_API_TEMPLATE =
  'https://api.github.com/repos/{owner}/{repo}/contents/{path}';

/** 仓库信息 API 模板（用于 ref=HEAD 时取 default_branch） */
export const REPO_API_TEMPLATE = 'https://api.github.com/repos/{owner}/{repo}';

/** GitHub API 根 */
export const GITHUB_API_BASE = 'https://api.github.com';

/** raw 根 */
export const RAW_BASE = 'https://raw.githubusercontent.com';

// ════════════════════════════════════════════════════════════════
// 存储
// ════════════════════════════════════════════════════════════════

/** 存储键前缀 */
export const STORAGE_PREFIX = 'gvh.';

/** 存储键 */
export const STORAGE_KEYS = {
  sources: 'gvh.sources.v1',
  ui: 'gvh.ui.v1',
  probe: 'gvh.__probe',
} as const;

/** 存储结构版本 */
export const STORAGE_VERSION = 1;

/** gvh.* 键总容量上限（字节）：100KB */
export const MAX_STORAGE_BYTES = 100 * 1024;

/** 单条 SourceRef 序列化上限（字节）：4KB */
export const MAX_SOURCE_REF_BYTES = 4 * 1024;

// ════════════════════════════════════════════════════════════════
// 数据格式版本
// ════════════════════════════════════════════════════════════════

/** 当前数据格式版本 */
export const SCHEMA_VERSION = '1.0' as const;

// ════════════════════════════════════════════════════════════════
// 断点（架构 §5.1 / UI 设计 §2.8）
// ════════════════════════════════════════════════════════════════

export const BREAKPOINTS = {
  xs: 360,
  sm: 600,
  md: 900,
  lg: 1024,
  xl: 1280,
} as const;

/** 安卓横屏高度阈值 */
export const SHORT_VIEWPORT_MAX_HEIGHT = 480;

/** 桌面/安卓分界宽度 */
export const DESKTOP_MIN_WIDTH = 900;

// ════════════════════════════════════════════════════════════════
// 播放
// ════════════════════════════════════════════════════════════════

/** 播放失败自动重试次数（E-13） */
export const PLAYER_AUTO_RETRY = 1;

/** stalled 判定阈值（毫秒） */
export const STALLED_THRESHOLD_MS = 8_000;

/** timeupdate 节流间隔（毫秒） */
export const TIME_UPDATE_THROTTLE_MS = 250;

/** 进度恢复允许偏差（秒，AC-60） */
export const RESUME_TOLERANCE_SECONDS = 2;

/** 搜索防抖（毫秒） */
export const SEARCH_DEBOUNCE_MS = 200;

/** 长按判定时长（毫秒） */
export const LONG_PRESS_MS = 500;

/** Toast 同时最多条数 */
export const MAX_TOASTS = 3;

/** Toast 自动消失时长（毫秒） */
export const TOAST_DURATION_MS = 6_000;

/** 软键盘弹出判定阈值（像素差） */
export const KEYBOARD_INSET_THRESHOLD_PX = 120;

/** 大 JSON 解析让出主线程的阈值（字节） */
export const YIELD_THRESHOLD_BYTES = 512 * 1024;

/** normalizer 分批让出主线程的条目数 */
export const NORMALIZE_BATCH_SIZE = 500;

// ════════════════════════════════════════════════════════════════
// UI 文案（非错误文案；错误文案统一在 errorCatalog）
// ════════════════════════════════════════════════════════════════

export const APP_NAME = 'GitHub Video Hub';

export const APP_DISCLAIMER =
  '本应用仅用于在线播放 GitHub 公开仓库中的视频，不提供任何下载功能，不保存任何用户身份信息。';

export const SUPPORTED_FORMATS_NOTICE =
  '支持 MP4(H.264)、WebM、Ogg、MOV、MKV（视设备而定）与 HLS(m3u8)。不支持 FLV、WMV、AVI、RMVB、MPG、TS。';
