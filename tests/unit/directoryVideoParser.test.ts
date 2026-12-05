/**
 * AC-23、AC-24：目录视频文件解析与形态优先级。
 */

import { describe, expect, it } from 'vitest';
import {
  LFS_POINTER_MAX_BYTES_EXPORT,
  VIDEO_EXTENSIONS,
  parseDirectoryVideos,
  titleFromFileName,
} from '@/parsers/directoryVideoParser';
import {
  detectDirectoryFormat,
  detectFileFormat,
  formatFromExtension,
  isVideoFileName,
} from '@/services/formatDetector';
import { DIRECTORY_MIXED, makeContext, makeEntry } from '@tests/mocks/fixtures';

const ctx = makeContext();

describe('parseDirectoryVideos', () => {
  it('AC-23 只保留视频文件', () => {
    const out = parseDirectoryVideos(DIRECTORY_MIXED, ctx);
    const names = out.items.map((i) => i.title);
    expect(out.items).toHaveLength(3);
    expect(names).not.toContain('README');
    expect(names).not.toContain('notes');
  });

  it('AC-23 标题规整：去扩展名、_ 与 - 替换为空格', () => {
    expect(titleFromFileName('big_buck_bunny.mp4')).toBe('big buck bunny');
    expect(titleFromFileName('echo-hereweare.webm')).toBe('echo hereweare');
    expect(titleFromFileName('a.mp4')).toBe('a');
  });

  it('AC-23 size 取自条目', () => {
    const out = parseDirectoryVideos(DIRECTORY_MIXED, ctx);
    expect(out.items[0]?.size).toBe(5_510_872);
  });

  it('LFS 疑似：size <= 1024 且为视频', () => {
    const out = parseDirectoryVideos(DIRECTORY_MIXED, ctx);
    expect(out.lfsSuspects).toHaveLength(1);
    expect(out.lfsSuspects[0]).toContain('small_lfs.mp4');
    expect(LFS_POINTER_MAX_BYTES_EXPORT).toBe(1024);
  });

  it('子目录不递归 + warning', () => {
    const out = parseDirectoryVideos(DIRECTORY_MIXED, ctx);
    expect(out.warnings.some((w) => w.includes('子目录未扫描'))).toBe(true);
    expect(out.items.some((i) => i.title === 'subdir')).toBe(false);
  });

  it('downloadUrl 缺失时用 raw URL 兜底', () => {
    const out = parseDirectoryVideos(
      [makeEntry({ name: 'a.mp4', path: 'a.mp4', downloadUrl: null })],
      ctx,
    );
    expect(out.items[0]?.url).toBe(
      'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/a.mp4',
    );
  });

  it('空目录不报错', () => {
    const out = parseDirectoryVideos([], ctx);
    expect(out.items).toHaveLength(0);
    expect(out.failure).toBeNull();
  });

  it('VIDEO_EXTENSIONS 与 domain/types 一致', () => {
    expect(VIDEO_EXTENSIONS).toEqual(['.mp4', '.webm', '.m4v', '.mov', '.ogv', '.mkv']);
  });
});

describe('detectDirectoryFormat', () => {
  const base = 'https://raw.githubusercontent.com/o/r/master/';

  it('AC-24 优先级 JSON > M3U > Markdown > directory', () => {
    const entries = [
      makeEntry({ name: 'a.mp4' }),
      makeEntry({ name: 'README.md' }),
      makeEntry({ name: 'playlist.m3u' }),
      makeEntry({ name: 'playlist.json' }),
    ];
    const det = detectDirectoryFormat(entries, base);
    expect(det.primary).toBe('json');
    expect(det.alternatives.map((a) => a.format)).toEqual(['m3u', 'markdown', 'directory']);
    expect(det.notice).toContain('检测到多种源形态');
  });

  it('只有视频 → directory', () => {
    const det = detectDirectoryFormat([makeEntry({ name: 'a.mp4' })], base);
    expect(det.primary).toBe('directory');
    expect(det.alternatives).toHaveLength(0);
    expect(det.notice).toBeNull();
  });

  it('无任何可用形态 → unknown', () => {
    const det = detectDirectoryFormat([makeEntry({ name: 'notes.txt' })], base);
    expect(det.primary).toBe('unknown');
  });

  it('M3U 优先于 Markdown', () => {
    const det = detectDirectoryFormat(
      [makeEntry({ name: 'README.md' }), makeEntry({ name: 'index.m3u8' })],
      base,
    );
    expect(det.primary).toBe('m3u');
  });
});

describe('detectFileFormat', () => {
  const makeContent = (text: string, contentType = '') => ({
    sourceId: 's',
    contentType,
    text,
    entries: null,
    fetchedAt: '2026-01-01T00:00:00.000Z',
    byteSize: text.length,
    baseUrl: 'https://raw.githubusercontent.com/o/r/master/',
  });

  it('扩展名优先', () => {
    expect(detectFileFormat(makeContent('{}'), 'a.json').primary).toBe('json');
    expect(detectFileFormat(makeContent(''), 'a.m3u8').primary).toBe('m3u');
    expect(detectFileFormat(makeContent(''), 'a.md').primary).toBe('markdown');
  });

  it('视频扩展名 → unknown + notice', () => {
    const det = detectFileFormat(makeContent(''), 'a.mp4');
    expect(det.primary).toBe('unknown');
    expect(det.notice).toContain('这是一个视频文件');
  });

  it('未知扩展名嗅探 JSON', () => {
    expect(detectFileFormat(makeContent('{"a":1}'), 'a.txt').primary).toBe('json');
    expect(detectFileFormat(makeContent('[]'), 'a.txt').primary).toBe('json');
    expect(detectFileFormat(makeContent('x', 'application/json'), 'a.txt').primary).toBe('json');
  });

  it('未知扩展名嗅探 M3U', () => {
    expect(detectFileFormat(makeContent('#EXTM3U\n'), 'a.txt').primary).toBe('m3u');
  });

  it('未知扩展名嗅探 Markdown', () => {
    expect(detectFileFormat(makeContent('[A](https://x/a.mp4)'), 'a.txt').primary).toBe(
      'markdown',
    );
  });

  it('无法识别 → unknown', () => {
    expect(detectFileFormat(makeContent('plain'), 'a.txt').primary).toBe('unknown');
  });
});

describe('formatFromExtension / isVideoFileName', () => {
  it('扩展名映射', () => {
    expect(formatFromExtension('a.json')).toBe('json');
    expect(formatFromExtension('a.m3u')).toBe('m3u');
    expect(formatFromExtension('a.m3u8')).toBe('m3u');
    expect(formatFromExtension('a.md')).toBe('markdown');
    expect(formatFromExtension('a.markdown')).toBe('markdown');
    expect(formatFromExtension('a.mp4')).toBe('unknown');
    expect(formatFromExtension('a.xyz')).toBe('unknown');
  });

  it('视频文件名判定大小写不敏感', () => {
    expect(isVideoFileName('a.MP4')).toBe(true);
    expect(isVideoFileName('a.webm')).toBe(true);
    expect(isVideoFileName('a.txt')).toBe(false);
  });
});
