/**
 * 容器/编码判定、hls 策略。
 */

import { describe, expect, it } from 'vitest';
import {
  canPlay,
  containerLabel,
  detectFormatSupport,
  inferCodecHintFromUrl,
  probeCodecCapability,
  requiresHlsJs,
} from '@/player/formatSupport';
import type { EnvInfo } from '@/domain/types';

const env: EnvInfo = {
  platform: 'Test',
  browser: 'Test 1',
  isAndroid: false,
  isIOS: false,
  isTouch: false,
  online: true,
  reducedMotion: false,
  supportsDvh: true,
};

describe('detectFormatSupport', () => {
  it('mp4 → native（jsdom canPlayType 返回 maybe/probably 或空）', () => {
    const result = detectFormatSupport(
      { url: 'https://x/a.mp4', mimeType: 'video/mp4', containerFormat: 'mp4' },
      env,
    );
    expect(result.container).toBe('mp4');
    expect(result.knownUnsupported).toBe(false);
    expect(result.codecHint).toContain('MP4');
    expect(result.suggestion).toContain('MP4(H.264) 或 WebM');
  });

  it('已知必然不支持的扩展名 → none + knownUnsupported', () => {
    for (const ext of ['flv', 'wmv', 'avi', 'rmvb', 'mpg', 'ts']) {
      const result = detectFormatSupport(
        {
          url: `https://x/a.${ext}`,
          mimeType: 'application/octet-stream',
          containerFormat: 'unknown',
        },
        env,
      );
      expect(result.strategy).toBe('none');
      expect(result.knownUnsupported).toBe(true);
    }
  });

  it('hls → native 或 hlsjs', () => {
    const result = detectFormatSupport(
      {
        url: 'https://x/a.m3u8',
        mimeType: 'application/vnd.apple.mpegurl',
        containerFormat: 'hls',
      },
      env,
    );
    expect(['native', 'hlsjs']).toContain(result.strategy);
    expect(result.knownUnsupported).toBe(false);
  });

  it('requiresHlsJs 与 strategy 一致', () => {
    const result = detectFormatSupport(
      {
        url: 'https://x/a.m3u8',
        mimeType: 'application/vnd.apple.mpegurl',
        containerFormat: 'hls',
      },
      env,
    );
    expect(requiresHlsJs(result)).toBe(result.strategy === 'hlsjs');
  });

  it('codecHint 含编码提示（AC-59）', () => {
    const result = detectFormatSupport(
      { url: 'https://x/a-x265.mp4', mimeType: 'video/mp4', containerFormat: 'mp4' },
      env,
    );
    expect(result.codecHint).toContain('H.265/HEVC');
  });

  it('unknown 容器给出提示', () => {
    const result = detectFormatSupport(
      { url: 'https://x/a.xyz', mimeType: 'application/octet-stream', containerFormat: 'unknown' },
      env,
    );
    expect(result.codecHint).toBe('未知容器格式');
  });

  it('不承诺一定可播（无 metadata 探测）', () => {
    const result = detectFormatSupport(
      { url: 'https://x/a.mp4', mimeType: 'video/mp4', containerFormat: 'mp4' },
      env,
    );
    expect(result).not.toHaveProperty('metadata');
  });
});

describe('inferCodecHintFromUrl', () => {
  it('query 参数', () => {
    expect(inferCodecHintFromUrl('https://x/a.mp4?codec=hevc')).toBe('H.265/HEVC');
    expect(inferCodecHintFromUrl('https://x/a.mp4?codec=h265')).toBe('H.265/HEVC');
    expect(inferCodecHintFromUrl('https://x/a.mp4?codec=av1')).toBe('AV1');
    expect(inferCodecHintFromUrl('https://x/a.mp4?codec=h264')).toBe('H.264');
  });

  it('文件名', () => {
    expect(inferCodecHintFromUrl('https://x/video-x265.mp4')).toBe('H.265/HEVC');
    expect(inferCodecHintFromUrl('https://x/video.hevc.mp4')).toBe('H.265/HEVC');
    expect(inferCodecHintFromUrl('https://x/video-vp9.webm')).toBe('VP9');
  });

  it('无提示返回 null', () => {
    expect(inferCodecHintFromUrl('https://x/a.mp4')).toBeNull();
  });
});

describe('probeCodecCapability', () => {
  it('返回 8 个布尔字段', () => {
    const cap = probeCodecCapability();
    expect(Object.keys(cap).sort()).toEqual([
      'aac',
      'ac3',
      'av1',
      'h264',
      'hevc',
      'opus',
      'vp8',
      'vp9',
    ]);
    for (const value of Object.values(cap)) {
      expect(typeof value).toBe('boolean');
    }
  });
});

describe('canPlay / containerLabel', () => {
  it('canPlay 返回字符串', () => {
    expect(typeof canPlay('video/mp4')).toBe('string');
  });

  it('containerLabel 映射', () => {
    expect(containerLabel('mp4')).toBe('MP4');
    expect(containerLabel('webm')).toBe('WebM');
    expect(containerLabel('hls')).toBe('HLS');
    expect(containerLabel('unknown')).toBe('未知格式');
  });
});
