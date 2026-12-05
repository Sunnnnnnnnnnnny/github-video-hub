/**
 * 两分法（team-lead 裁决 2）与 M3U 播放器专有指令跳过。
 *
 * 覆盖：
 * - 「明确不是视频」→ 只进 `ignoredCount`，**不进** `rejected[]`
 * - 「是视频但播不了」（.flv/.mpd…）→ **同时**进 `rejected[]` 与 `ignoredCount`
 * - `#EXTVLCOPT:` 夹在 `#EXTINF` 与 URL 之间时，条目**不得丢失**
 * - `#EXTM3U x-tvg-url="..."` 带属性的首行形态
 */

import { describe, expect, it } from 'vitest';
import { parseM3u } from '@/parsers/m3uParser';
import { parseDirectoryVideos } from '@/parsers/directoryVideoParser';
import { parseMarkdownLinks } from '@/parsers/markdownLinkParser';
import { normalizeToPlaylist, countUnsupportedFormatRejections } from '@/domain/normalizer';
import {
  isUnsupportedFormatReason,
  unsupportedFormatReason,
  unsupportedVideoExtensionOf,
} from '@/domain/schema';
import { makeContext, makeEntry } from '@tests/mocks/fixtures';
import type { DirectoryEntry } from '@/domain/types';

const ctx = makeContext();

describe('unsupportedVideoExtensionOf', () => {
  it('命中裁决 2 的 8 个扩展名', () => {
    const exts = ['.flv', '.mpd', '.rmvb', '.avi', '.wmv', '.asf', '.vob', '.3gp'];
    for (const ext of exts) {
      expect(unsupportedVideoExtensionOf(`https://cdn.example.com/a${ext}`)).toBe(ext);
    }
  });

  it('受支持视频与非视频返回 null', () => {
    expect(unsupportedVideoExtensionOf('https://cdn.example.com/a.mp4')).toBeNull();
    expect(unsupportedVideoExtensionOf('https://cdn.example.com/a.webm')).toBeNull();
    expect(unsupportedVideoExtensionOf('https://cdn.example.com/a.m3u8')).toBeNull();
    expect(unsupportedVideoExtensionOf('https://cdn.example.com/page.html')).toBeNull();
    expect(unsupportedVideoExtensionOf('https://cdn.example.com/a.png')).toBeNull();
  });

  it('忽略 query / hash 且大小写不敏感', () => {
    expect(unsupportedVideoExtensionOf('https://x.com/a.FLV?token=1')).toBe('.flv');
    expect(unsupportedVideoExtensionOf('https://x.com/a.mpd#frag')).toBe('.mpd');
  });
});

describe('rejected 文案契约', () => {
  it('格式与裁决 2 完全一致', () => {
    expect(unsupportedFormatReason('.flv')).toBe(
      '不支持的视频格式 .flv（仅支持 MP4 / WebM / Ogg / MOV / MKV / HLS）',
    );
  });

  it('isUnsupportedFormatReason 只认该前缀', () => {
    expect(isUnsupportedFormatReason(unsupportedFormatReason('.mpd'))).toBe(true);
    expect(isUnsupportedFormatReason('缺少必填字段 url')).toBe(false);
    expect(isUnsupportedFormatReason('加密 HLS 流（#EXT-X-KEY），暂不支持')).toBe(false);
  });

  it('countUnsupportedFormatRejections 精确统计', () => {
    const rejected = [
      { index: 0, reason: unsupportedFormatReason('.flv'), raw: null },
      { index: 1, reason: 'URL 协议不受支持', raw: null },
      { index: 2, reason: unsupportedFormatReason('.mpd'), raw: null },
    ];
    expect(countUnsupportedFormatRejections(rejected)).toBe(2);
    expect(countUnsupportedFormatRejections([])).toBe(0);
  });
});

describe('目录源两分法', () => {
  /** 复刻 mediaelement-files 根目录的真实构成 */
  const entries: DirectoryEntry[] = [
    makeEntry({ name: 'big_buck_bunny.mp4', path: 'big_buck_bunny.mp4', size: 5_510_872 }),
    makeEntry({ name: 'guqin.flv', path: 'guqin.flv', size: 62_127_124 }),
    makeEntry({ name: 'big_buck_bunny.jpg', path: 'big_buck_bunny.jpg', size: 69_000 }),
    makeEntry({ name: 'echo-hereweare.jpg', path: 'echo-hereweare.jpg', size: 20_000 }),
    makeEntry({ name: 'mediaelement.srt', path: 'mediaelement.srt', size: 1_200 }),
    makeEntry({ name: 'AirReview.mp3', path: 'AirReview.mp3', size: 3_000_000 }),
    makeEntry({ name: 'README.md', path: 'README.md', size: 1_024 }),
  ];

  it('不支持的视频扩展名产出条目（交 normalizer 拒绝），不静默丢弃', () => {
    const out = parseDirectoryVideos(entries, ctx);
    const urls = out.items.map((i) => i.url ?? '');
    expect(urls.some((u) => u.endsWith('guqin.flv'))).toBe(true);
    // 非视频文件不进 items
    expect(urls.some((u) => u.endsWith('.jpg'))).toBe(false);
    expect(urls.some((u) => u.endsWith('.md'))).toBe(false);
    expect(urls.some((u) => u.endsWith('.mp3'))).toBe(false);
  });

  it('非视频文件计入 ignoredCount', () => {
    const out = parseDirectoryVideos(entries, ctx);
    // .jpg×2 + .srt + .mp3 + .md = 5
    expect(out.ignoredCount).toBe(5);
  });

  it('不支持格式不进 lfsSuspects（必然被拒，无需探测）', () => {
    const small = [
      makeEntry({ name: 'tiny.flv', path: 'tiny.flv', size: 130 }),
      makeEntry({ name: 'tiny.mp4', path: 'tiny.mp4', size: 130 }),
    ];
    const out = parseDirectoryVideos(small, ctx);
    expect(out.lfsSuspects.some((u) => u.endsWith('tiny.mp4'))).toBe(true);
    expect(out.lfsSuspects.some((u) => u.endsWith('tiny.flv'))).toBe(false);
  });

  it('normalizer：.flv 同时进 rejected[] 与 ignoredCount', () => {
    const out = parseDirectoryVideos(entries, ctx);
    const result = normalizeToPlaylist(out, ctx);

    const flvRejected = result.rejected.filter((r) => isUnsupportedFormatReason(r.reason));
    expect(flvRejected).toHaveLength(1);
    expect(flvRejected[0]?.reason).toBe(
      '不支持的视频格式 .flv（仅支持 MP4 / WebM / Ogg / MOV / MKV / HLS）',
    );

    // rejected 与 ignoredCount 重叠（非互斥）
    expect(result.ignoredCount).toBe(5 + 1);
    expect(result.videos).toHaveLength(1);
  });
});

describe('M3U：#EXTVLCOPT 与 .mpd', () => {
  /** B 路实测的 iptv-org/iptv streams/aw.m3u 片段（含 3 行 EXTVLCOPT 的形态） */
  const AW_LIKE = [
    '#EXTM3U',
    '#EXTINF:-1 tvg-id="NosIslaTV.aw@SD",Nos Isla TV (1080p) [Not 24/7]',
    '#EXTVLCOPT:http-user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'https://backend-server.example.com/media/livestream23/playlist.m3u8',
    '#EXTINF:-1 tvg-id="NosIslaTV.aw@SD",Nos Isla TV (1080p)',
    '#EXTVLCOPT:http-referrer=https://example.com/',
    'https://cdn01.example.com/Canal23/canal23/playlist.m3u8',
    '#EXTINF:-1,Plain Entry',
    'https://cdn02.example.com/plain/playlist.m3u8',
    '',
  ].join('\n');

  it('#EXTVLCOPT 夹在 EXTINF 与 URL 之间时条目不丢失', () => {
    const out = parseM3u(AW_LIKE, ctx);
    expect(out.items).toHaveLength(3);
    expect(out.items[0]?.url).toBe(
      'https://backend-server.example.com/media/livestream23/playlist.m3u8',
    );
    expect(out.items[1]?.url).toBe('https://cdn01.example.com/Canal23/canal23/playlist.m3u8');
    // 前两条的 title 来自 EXTINF，未被 EXTVLCOPT 污染
    expect(out.items[0]?.title).toBe('Nos Isla TV (1080p) [Not 24/7]');
    expect(out.items[1]?.title).toBe('Nos Isla TV (1080p)');
  });

  it('#EXTVLCOPT 不提取为任何字段、不产生 warning', () => {
    const out = parseM3u(AW_LIKE, ctx);
    const warnings = out.warnings.join('\n');
    expect(warnings).not.toContain('EXTVLCOPT');
    // 不得把选项值当成 URL 或标题
    expect(out.items.some((i) => (i.url ?? '').includes('http-user-agent'))).toBe(false);
    expect(out.items.some((i) => (i.title ?? '').includes('Mozilla'))).toBe(false);
  });

  it('未知 # 指令一律跳过，不终止当前条目', () => {
    const text = [
      '#EXTM3U',
      '#EXTINF:60,A',
      '#SOME-UNKNOWN-DIRECTIVE:whatever',
      '#EXT-X-PROGRAM-DATE-TIME:2024-01-01T00:00:00Z',
      'https://cdn.example.com/a.m3u8',
      '',
    ].join('\n');
    const out = parseM3u(text, ctx);
    expect(out.items).toHaveLength(1);
    expect(out.items[0]?.url).toBe('https://cdn.example.com/a.m3u8');
  });

  it('#EXTM3U 带属性（x-tvg-url）仍识别为文件头', () => {
    const text = [
      '#EXTM3U x-tvg-url="https://epg.example.com/us/guide.xml.gz"',
      '#EXTINF:60,A',
      'https://cdn.example.com/a.m3u8',
      '',
    ].join('\n');
    const out = parseM3u(text, ctx);
    expect(out.items).toHaveLength(1);
    // 未触发「缺少 #EXTM3U 首行」的宽松模式警告
    expect(out.warnings.join('\n')).not.toContain('缺少 #EXTM3U');
  });

  it('.mpd 条目进 rejected[] 且计入 ignoredCount', () => {
    const text = [
      '#EXTM3U',
      '#EXTINF:60,Good',
      'https://cdn.example.com/a.m3u8',
      '#EXTINF:60,Dash',
      'https://cdn.example.com/a.mpd',
      '',
    ].join('\n');
    const out = parseM3u(text, ctx);
    const result = normalizeToPlaylist(out, ctx);

    expect(result.videos).toHaveLength(1);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]?.reason).toBe(
      '不支持的视频格式 .mpd（仅支持 MP4 / WebM / Ogg / MOV / MKV / HLS）',
    );
    expect(result.ignoredCount).toBe(1);
  });
});

describe('Markdown：两分法', () => {
  it('.flv 进 rejected[]，.html 只进 ignoredCount', () => {
    const text = [
      '# 源',
      '',
      '[Good](https://cdn.example.com/a.mp4)',
      '[FLV](https://cdn.example.com/b.flv)',
      '[Page](https://example.com/page.html)',
      '',
    ].join('\n');

    const out = parseMarkdownLinks(text, ctx);
    // .flv 必须是条目（交 normalizer 拒绝），.html 被忽略
    expect(out.items.some((i) => (i.url ?? '').endsWith('b.flv'))).toBe(true);
    expect(out.items.some((i) => (i.url ?? '').endsWith('page.html'))).toBe(false);
    expect(out.ignoredCount).toBe(1);

    const result = normalizeToPlaylist(out, ctx);
    expect(result.videos).toHaveLength(1);
    expect(result.rejected).toHaveLength(1);
    expect(isUnsupportedFormatReason(result.rejected[0]?.reason ?? '')).toBe(true);
    // 1（非视频）+ 1（格式不支持）
    expect(result.ignoredCount).toBe(2);
  });
});
