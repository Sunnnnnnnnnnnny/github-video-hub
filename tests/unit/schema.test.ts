/**
 * URL 安全链、内网黑名单、duration/date/tags 归一、运行时校验。
 */

import { describe, expect, it } from 'vitest';
import {
  extensionOf,
  fileNameFromUrl,
  inferContainerFormat,
  inferMimeType,
  isAllowedSourceHost,
  isDurationOutOfRange,
  isLikelyVideoUrl,
  isPrivateHost,
  normalizeDescription,
  normalizeTags,
  normalizeTitle,
  parseDuration,
  parsePublishedAt,
  parseResolution,
  parseSize,
  resolveAgainstBase,
  urlReasonToChinese,
  validateMediaUrl,
  validatePlaylist,
  validateSourceRef,
  validateVideo,
} from '@/domain/schema';
import { makePlaylist, makeSource, makeVideo } from '@tests/mocks/fixtures';

describe('validateMediaUrl — URL 安全链', () => {
  it('7 类拒绝原因全覆盖', () => {
    expect(validateMediaUrl(null).reason).toBe('empty');
    expect(validateMediaUrl('').reason).toBe('empty');
    expect(validateMediaUrl('   ').reason).toBe('empty');
    expect(validateMediaUrl(123).reason).toBe('empty');
    expect(validateMediaUrl(`https://x.com/${'a'.repeat(2100)}`).reason).toBe('too_long');
    expect(validateMediaUrl('https://[bad').reason).toBe('unparsable');
    expect(validateMediaUrl('javascript:alert(1)').reason).toBe('bad_protocol');
    expect(validateMediaUrl('https://127.0.0.1/a').reason).toBe('private_address');
    expect(validateMediaUrl('./a.mp4').reason).toBe('relative_unresolvable');
  });

  it('https 通过', () => {
    const result = validateMediaUrl('https://cdn.example.com/a.mp4');
    expect(result.ok).toBe(true);
    expect(result.url).toBe('https://cdn.example.com/a.mp4');
    expect(result.upgraded).toBe(false);
  });

  it('http → https 升级（AC-26）', () => {
    const result = validateMediaUrl('http://cdn.example.com/a.mp4');
    expect(result.ok).toBe(true);
    expect(result.url).toBe('https://cdn.example.com/a.mp4');
    expect(result.upgraded).toBe(true);
  });

  it('禁止协议全覆盖（AC-89）', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,x',
      'file:///a.mp4',
      'blob:https://x/y',
      'vbscript:x',
      'ftp://x/a.mp4',
      'magnet:?xt=y',
      'rtmp://x/a',
      'rtsp://x/a',
    ]) {
      expect(validateMediaUrl(url).reason).toBe('bad_protocol');
    }
  });

  it('视频 URL 允许任意 https 主机', () => {
    expect(validateMediaUrl('https://cdn.jsdelivr.net/a.mp4').ok).toBe(true);
    expect(validateMediaUrl('https://example.org/a.mp4').ok).toBe(true);
  });

  it('相对路径 + baseUrl 解析', () => {
    const result = validateMediaUrl(
      './a.mp4',
      'https://raw.githubusercontent.com/o/r/master/',
    );
    expect(result.ok).toBe(true);
    expect(result.url).toBe('https://raw.githubusercontent.com/o/r/master/a.mp4');
  });

  it('越出仓库根 → relative_unresolvable', () => {
    const result = validateMediaUrl(
      '../../../a.mp4',
      'https://raw.githubusercontent.com/o/r/master/',
    );
    expect(result.reason).toBe('relative_unresolvable');
  });

  it('协议相对 URL 升级为 https', () => {
    const result = validateMediaUrl('//cdn.example.com/a.mp4');
    expect(result.ok).toBe(true);
    expect(result.url).toBe('https://cdn.example.com/a.mp4');
  });
});

describe('isPrivateHost — 内网黑名单', () => {
  it('PRD 6 类全覆盖', () => {
    expect(isPrivateHost('127.0.0.1')).toBe(true);
    expect(isPrivateHost('10.1.2.3')).toBe(true);
    expect(isPrivateHost('172.16.0.1')).toBe(true);
    expect(isPrivateHost('172.31.255.255')).toBe(true);
    expect(isPrivateHost('192.168.1.1')).toBe(true);
    expect(isPrivateHost('169.254.1.1')).toBe(true);
    expect(isPrivateHost('localhost')).toBe(true);
  });

  it('172.15 / 172.32 不在黑名单', () => {
    expect(isPrivateHost('172.15.0.1')).toBe(false);
    expect(isPrivateHost('172.32.0.1')).toBe(false);
  });

  it('IPv6 与 IPv4-mapped', () => {
    expect(isPrivateHost('::1')).toBe(true);
    expect(isPrivateHost('::')).toBe(true);
    expect(isPrivateHost('[::1]')).toBe(true);
    expect(isPrivateHost('fc00::1')).toBe(true);
    expect(isPrivateHost('fd12::1')).toBe(true);
    expect(isPrivateHost('fe80::1')).toBe(true);
    expect(isPrivateHost('::ffff:192.168.1.1')).toBe(true);
    expect(isPrivateHost('::ffff:8.8.8.8')).toBe(false);
  });

  it('加强项', () => {
    expect(isPrivateHost('0.0.0.0')).toBe(true);
    expect(isPrivateHost('foo.local')).toBe(true);
    expect(isPrivateHost('foo.internal')).toBe(true);
    expect(isPrivateHost('metadata.google.internal')).toBe(true);
    expect(isPrivateHost('foo.localhost')).toBe(true);
  });

  it('公网地址通过', () => {
    expect(isPrivateHost('8.8.8.8')).toBe(false);
    expect(isPrivateHost('raw.githubusercontent.com')).toBe(false);
  });
});

describe('isAllowedSourceHost', () => {
  it('白名单', () => {
    expect(isAllowedSourceHost('github.com')).toBe(true);
    expect(isAllowedSourceHost('www.github.com')).toBe(true);
    expect(isAllowedSourceHost('raw.githubusercontent.com')).toBe(true);
    expect(isAllowedSourceHost('gist.githubusercontent.com')).toBe(true);
    expect(isAllowedSourceHost('GITHUB.COM')).toBe(true);
    expect(isAllowedSourceHost('example.com')).toBe(false);
  });
});

describe('resolveAgainstBase', () => {
  it('正常解析', () => {
    expect(
      resolveAgainstBase('a.mp4', 'https://raw.githubusercontent.com/o/r/master/'),
    ).toBe('https://raw.githubusercontent.com/o/r/master/a.mp4');
  });

  it('baseUrl 非法返回 null', () => {
    expect(resolveAgainstBase('a.mp4', 'not-a-url')).toBeNull();
  });

  it('空 baseUrl 返回 null', () => {
    expect(resolveAgainstBase('a.mp4', '')).toBeNull();
  });
});

describe('字段归一', () => {
  it('normalizeTitle', () => {
    expect(normalizeTitle('A', null)).toBe('A');
    expect(normalizeTitle('  A  ', null)).toBe('A');
    expect(normalizeTitle('A\u0000B', null)).toBe('AB');
    expect(normalizeTitle(null, 'https://x.com/my-video.mp4')).toBe('my-video');
    expect(normalizeTitle('', 'https://x.com/my-video.mp4')).toBe('my-video');
    expect(normalizeTitle(null, null)).toBeNull();
    expect(normalizeTitle('x'.repeat(300), null)).toHaveLength(200);
  });

  it('parseDuration', () => {
    expect(parseDuration(60)).toBe(60);
    expect(parseDuration(60.6)).toBe(61);
    expect(parseDuration(-1)).toBeNull();
    expect(parseDuration(99999)).toBeNull();
    expect(parseDuration('01:02:03')).toBe(3723);
    expect(parseDuration('02:03')).toBe(123);
    expect(parseDuration('90')).toBe(90);
    expect(parseDuration('abc')).toBeNull();
    expect(parseDuration(null)).toBeNull();
    expect(parseDuration(0)).toBe(0);
  });

  it('isDurationOutOfRange', () => {
    expect(isDurationOutOfRange(99999)).toBe(true);
    expect(isDurationOutOfRange(60)).toBe(false);
    expect(isDurationOutOfRange('99999')).toBe(true);
    expect(isDurationOutOfRange('01:00')).toBe(false);
  });

  it('normalizeTags', () => {
    expect(normalizeTags(['a', 'b']).tags).toEqual(['a', 'b']);
    expect(normalizeTags('a,b').tags).toEqual(['a', 'b']);
    expect(normalizeTags(['a', 'A', 'b']).tags).toEqual(['a', 'b']);
    expect(normalizeTags(['  ', 'a']).tags).toEqual(['a']);
    expect(normalizeTags(null).tags).toEqual([]);
    const truncated = normalizeTags(Array.from({ length: 30 }, (_, i) => `t${i}`));
    expect(truncated.tags).toHaveLength(20);
    expect(truncated.truncated).toBe(true);
    expect(normalizeTags(['x'.repeat(60)]).tags[0]).toHaveLength(40);
  });

  it('parsePublishedAt', () => {
    expect(parsePublishedAt('2026-01-02T03:04:05Z')).toBe('2026-01-02T03:04:05.000Z');
    expect(parsePublishedAt('2026-01-02')).toBe('2026-01-02T00:00:00.000Z');
    expect(parsePublishedAt('not-a-date')).toBeNull();
    expect(parsePublishedAt('1700000000')).toBeNull();
    expect(parsePublishedAt(1700000000)).toBeNull();
    expect(parsePublishedAt(null)).toBeNull();
  });

  it('parseResolution', () => {
    expect(parseResolution('1920x1080')).toBe('1920x1080');
    expect(parseResolution('1920X1080')).toBe('1920x1080');
    expect(parseResolution('640x480')).toBe('640x480');
    expect(parseResolution('1920')).toBeNull();
    expect(parseResolution('x1080')).toBeNull();
    expect(parseResolution(1080)).toBeNull();
  });

  it('parseSize', () => {
    expect(parseSize(1024)).toBe(1024);
    expect(parseSize('1024')).toBe(1024);
    expect(parseSize(-1)).toBeNull();
    expect(parseSize(1e12)).toBeNull();
    expect(parseSize('abc')).toBeNull();
    expect(parseSize(null)).toBeNull();
  });

  it('normalizeDescription', () => {
    expect(normalizeDescription('  desc  ')).toBe('desc');
    expect(normalizeDescription('')).toBeNull();
    expect(normalizeDescription('x'.repeat(600))).toHaveLength(500);
    expect(normalizeDescription(123)).toBeNull();
  });

  it('inferMimeType / inferContainerFormat', () => {
    expect(inferMimeType('https://x/a.mp4')).toBe('video/mp4');
    expect(inferMimeType('https://x/a.m4v')).toBe('video/mp4');
    expect(inferMimeType('https://x/a.webm')).toBe('video/webm');
    expect(inferMimeType('https://x/a.ogv')).toBe('video/ogg');
    expect(inferMimeType('https://x/a.mov')).toBe('video/quicktime');
    expect(inferMimeType('https://x/a.mkv')).toBe('video/x-matroska');
    expect(inferMimeType('https://x/a.m3u8')).toBe('application/vnd.apple.mpegurl');
    expect(inferMimeType('https://x/a.xyz')).toBe('application/octet-stream');

    expect(inferContainerFormat('https://x/a.mp4', 'video/mp4')).toBe('mp4');
    expect(inferContainerFormat('https://x/a.webm', 'video/webm')).toBe('webm');
    expect(inferContainerFormat('https://x/a.ogv', 'video/ogg')).toBe('ogg');
    expect(inferContainerFormat('https://x/a.mov', 'video/quicktime')).toBe('mov');
    expect(inferContainerFormat('https://x/a.mkv', 'video/x-matroska')).toBe('mkv');
    expect(inferContainerFormat('https://x/a.m3u8', 'application/vnd.apple.mpegurl')).toBe('hls');
    expect(inferContainerFormat('https://x/a.xyz', 'application/octet-stream')).toBe('unknown');
  });

  it('extensionOf 忽略 query 与 hash', () => {
    expect(extensionOf('https://x/a.mp4?token=1#t=2')).toBe('.mp4');
    expect(extensionOf('https://x/a')).toBe('');
  });

  it('fileNameFromUrl', () => {
    expect(fileNameFromUrl('https://x/my-video.mp4')).toBe('my-video');
    expect(fileNameFromUrl('https://x/')).toBeNull();
    expect(fileNameFromUrl(null)).toBeNull();
  });

  it('isLikelyVideoUrl', () => {
    expect(isLikelyVideoUrl('https://x/a.mp4')).toBe(true);
    expect(isLikelyVideoUrl('https://x/a.m3u8')).toBe(true);
    expect(isLikelyVideoUrl('https://x/a.mp4?x=1')).toBe(true);
    expect(isLikelyVideoUrl('https://x/a.html')).toBe(false);
  });

  it('urlReasonToChinese 生成中文文案', () => {
    expect(urlReasonToChinese('empty')).toContain('缺少必填字段 url');
    expect(urlReasonToChinese('bad_protocol', 'javascript:alert(1)')).toContain('javascript:');
    expect(urlReasonToChinese('private_address', 'https://192.168.1.1/a')).toContain('192.168.1.1');
    expect(urlReasonToChinese('unparsable', 'x'.repeat(200))).toContain('…');
    expect(urlReasonToChinese('relative_unresolvable', '../a.mp4')).toContain('相对路径');
    expect(urlReasonToChinese('too_long')).toContain('2048');
    expect(urlReasonToChinese('not_allowed_host')).toContain('主机');
  });
});

describe('运行时校验', () => {
  it('validateSourceRef 通过', () => {
    const result = validateSourceRef(makeSource());
    expect(result.ok).toBe(true);
  });

  it('validateSourceRef 拒绝非法', () => {
    expect(validateSourceRef(null).ok).toBe(false);
    expect(validateSourceRef({}).ok).toBe(false);
    expect(validateSourceRef({ ...makeSource(), sourceId: 'X' }).ok).toBe(false);
    expect(validateSourceRef({ ...makeSource(), kind: 'bogus' }).ok).toBe(false);
    expect(validateSourceRef({ ...makeSource(), format: 'bogus' }).ok).toBe(false);
  });

  it('validateVideo 通过', () => {
    expect(validateVideo(makeVideo()).ok).toBe(true);
  });

  it('validateVideo 拒绝非法', () => {
    expect(validateVideo(null).ok).toBe(false);
    expect(validateVideo({ ...makeVideo(), id: 'short' }).ok).toBe(false);
    expect(validateVideo({ ...makeVideo(), title: '' }).ok).toBe(false);
    expect(validateVideo({ ...makeVideo(), url: 'http://x/a.mp4' }).ok).toBe(true);
    expect(validateVideo({ ...makeVideo(), url: 'javascript:x' }).ok).toBe(false);
    expect(validateVideo({ ...makeVideo(), duration: -1 }).ok).toBe(false);
    expect(validateVideo({ ...makeVideo(), duration: 1.5 }).ok).toBe(false);
    expect(validateVideo({ ...makeVideo(), status: 'bogus' }).ok).toBe(false);
    expect(validateVideo({ ...makeVideo(), order: -1 }).ok).toBe(false);
  });

  it('validatePlaylist 通过', () => {
    expect(validatePlaylist(makePlaylist()).ok).toBe(true);
  });

  it('validatePlaylist 拒绝非法', () => {
    expect(validatePlaylist(null).ok).toBe(false);
    expect(validatePlaylist({ ...makePlaylist(), schemaVersion: '2.0' }).ok).toBe(false);
    expect(validatePlaylist({ ...makePlaylist(), videoCount: 99 }).ok).toBe(false);
    expect(validatePlaylist({ ...makePlaylist(), videos: 'x' }).ok).toBe(false);
  });
});
