/**
 * 容器/编码兼容性判定（架构 §4.11）。
 *
 * 边界：**不做元数据探测**（PRD Q-04）；不承诺「一定可播」——最终以 `<video>`
 * 实际 `error` 事件为准；不引入软件解码。
 */

import type {
  CodecCapability,
  ContainerFormat,
  EnvInfo,
  FormatSupportResult,
  PlaybackStrategy,
  Video,
} from '@/domain/types';
import { KNOWN_UNSUPPORTED_EXTENSIONS } from '@/config/constants';
import { extensionOf } from '@/domain/schema';

/** HLS MIME */
const HLS_MIME = 'application/vnd.apple.mpegurl';

/** 已知必然不支持的容器扩展名 → 提示名 */
const UNSUPPORTED_LABEL: Readonly<Record<string, string>> = {
  '.flv': 'FLV',
  '.wmv': 'WMV',
  '.avi': 'AVI',
  '.rmvb': 'RMVB',
  '.rm': 'RM',
  '.mpg': 'MPG',
  '.mpeg': 'MPEG',
  '.vob': 'VOB',
  '.ts': 'TS',
  '.m2ts': 'M2TS',
};

/** 容器 → 展示名 */
const CONTAINER_LABEL: Readonly<Record<ContainerFormat, string>> = {
  mp4: 'MP4',
  webm: 'WebM',
  ogg: 'Ogg',
  mov: 'MOV',
  mkv: 'MKV',
  hls: 'HLS',
  unknown: '未知格式',
};

/** 建议格式文案（E-12 统一） */
const SUGGESTION = '建议改用 MP4(H.264) 或 WebM';

/** 创建一个离屏 video 元素用于 canPlayType 探测 */
function createProbeElement(): HTMLVideoElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  try {
    return document.createElement('video');
  } catch {
    return null;
  }
}

/** canPlayType 探测（返回 '' / 'maybe' / 'probably'） */
export function canPlay(mimeType: string): string {
  const element = createProbeElement();
  if (element === null) {
    return '';
  }
  try {
    return element.canPlayType(mimeType);
  } catch {
    return '';
  }
}

/** MediaSource.isTypeSupported 探测（Chromium 支持） */
function mediaSourceSupports(mimeWithCodecs: string): boolean {
  if (typeof MediaSource === 'undefined') {
    return false;
  }
  try {
    return MediaSource.isTypeSupported(mimeWithCodecs);
  } catch {
    return false;
  }
}

/**
 * 编码级能力探测（仅用于生成准确文案，**不用于预判禁用**）。
 */
export function probeCodecCapability(): CodecCapability {
  return {
    h264: mediaSourceSupports('video/mp4; codecs="avc1.42E01E"'),
    hevc: mediaSourceSupports('video/mp4; codecs="hvc1.1.6.L93.B0"'),
    av1: mediaSourceSupports('video/mp4; codecs="av01.0.05M.08"'),
    vp8: mediaSourceSupports('video/webm; codecs="vp8"'),
    vp9: mediaSourceSupports('video/webm; codecs="vp09.00.10.08"'),
    aac: mediaSourceSupports('audio/mp4; codecs="mp4a.40.2"'),
    ac3: mediaSourceSupports('audio/mp4; codecs="ac-3"'),
    opus: mediaSourceSupports('audio/webm; codecs="opus"'),
  };
}

/**
 * 由 URL/文件名推断可能的编码提示（如 `?codec=hevc`、文件名含 x265）。
 */
export function inferCodecHintFromUrl(url: string): string | null {
  const lower = url.toLowerCase();
  const query = lower.split('?')[1] ?? '';
  if (/[?&]codec=hevc/.test(lower) || /[?&]codec=h265/.test(lower)) return 'H.265/HEVC';
  if (/[?&]codec=av1/.test(lower)) return 'AV1';
  if (/[?&]codec=h264/.test(lower)) return 'H.264';
  if (query.includes('ac3') || query.includes('ac-3')) return 'AC-3';

  if (/x265|h265|hevc/.test(lower)) return 'H.265/HEVC';
  if (/x264|h264/.test(lower)) return 'H.264';
  if (/av1/.test(lower)) return 'AV1';
  if (/vp9/.test(lower)) return 'VP9';
  return null;
}

/** 生成 E-12 文案中的「{container/codec 提示}」片段 */
function buildCodecHint(container: ContainerFormat, url: string): string {
  const codecHint = inferCodecHintFromUrl(url);
  const label = CONTAINER_LABEL[container];
  if (codecHint !== null) {
    return `${label}，疑似 ${codecHint} 编码`;
  }
  if (container === 'unknown') {
    return '未知容器格式';
  }
  return label;
}

/**
 * 判定容器是否可播、选择播放策略、生成 E-12 文案片段。
 */
export function detectFormatSupport(
  video: Pick<Video, 'url' | 'mimeType' | 'containerFormat'>,
  _env: EnvInfo,
): FormatSupportResult {
  const container = video.containerFormat;
  const ext = extensionOf(video.url);
  const codecHint = buildCodecHint(container, video.url);

  // 已知必然不支持的容器：直接 none（不发请求）
  if (KNOWN_UNSUPPORTED_EXTENSIONS.includes(ext)) {
    return {
      container,
      containerSupported: false,
      strategy: 'none',
      knownUnsupported: true,
      codecHint: UNSUPPORTED_LABEL[ext] ?? codecHint,
      suggestion: SUGGESTION,
    };
  }

  // HLS
  if (container === 'hls') {
    const nativeSupported = canPlay(HLS_MIME) !== '';
    if (nativeSupported) {
      return {
        container,
        containerSupported: true,
        strategy: 'native',
        knownUnsupported: false,
        codecHint,
        suggestion: SUGGESTION,
      };
    }
    return {
      container,
      containerSupported: false,
      strategy: 'hlsjs',
      knownUnsupported: false,
      codecHint,
      suggestion: SUGGESTION,
    };
  }

  // 常规容器
  const supported = canPlay(video.mimeType) !== '';
  const strategy: PlaybackStrategy = supported ? 'native' : 'none';

  return {
    container,
    containerSupported: supported,
    strategy,
    knownUnsupported: false,
    codecHint,
    suggestion: SUGGESTION,
  };
}

/** 是否需要 hls.js（供 controller 决策） */
export function requiresHlsJs(result: FormatSupportResult): boolean {
  return result.strategy === 'hlsjs';
}

/** 容器展示名（UI 徽标用） */
export function containerLabel(container: ContainerFormat): string {
  return CONTAINER_LABEL[container];
}
