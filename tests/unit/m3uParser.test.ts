/**
 * AC-19、AC-20：M3U / M3U8 解析。
 */

import { describe, expect, it } from 'vitest';
import { parseAttributeList, parseExtInf, parseM3u } from '@/parsers/m3uParser';
import {
  M3U_DANGLING_EXTINF,
  M3U_ENCRYPTED_ALL,
  M3U_ENCRYPTED_MIXED,
  M3U_MASTER,
  M3U_NO_HEADER,
  M3U_STANDARD,
  makeContext,
} from '@tests/mocks/fixtures';

const ctx = makeContext();

describe('parseM3u', () => {
  it('AC-19 标准 M3U 解析', () => {
    const out = parseM3u(M3U_STANDARD, ctx);
    expect(out.items).toHaveLength(2);
    expect(out.items[0]?.title).toBe('Big Buck Bunny');
    expect(out.items[0]?.duration).toBe(60);
    expect(out.items[0]?.url).toBe('https://cdn.example.com/a.mp4');
    expect(out.items[1]?.title).toBe('Echo');
    expect(out.items[1]?.duration).toBe(90);
    expect(out.failure).toBeNull();
  });

  it('AC-20 缺少 #EXTM3U 首行 → 宽松模式 + warning', () => {
    const out = parseM3u(M3U_NO_HEADER, ctx);
    expect(out.items).toHaveLength(1);
    expect(out.warnings.some((w) => w.includes('缺少 #EXTM3U'))).toBe(true);
  });

  it('AC-19 #EXT-X-STREAM-INF：RESOLUTION / NAME / 末段文件名兜底', () => {
    const out = parseM3u(M3U_MASTER, ctx);
    expect(out.items).toHaveLength(2);
    expect(out.items[0]?.resolution).toBe('1280x720');
    expect(out.items[0]?.title).toBe('720p');
    expect(out.items[1]?.resolution).toBe('1920x1080');
    expect(out.items[1]?.title).toBe('1080');
  });

  it('E-09 全加密流 → failure = GVH-E-09', () => {
    const out = parseM3u(M3U_ENCRYPTED_ALL, ctx);
    expect(out.failure).not.toBeNull();
    expect(out.failure?.code).toBe('GVH-E-09');
    expect(out.failure?.detail).toContain('加密流');
  });

  it('E-09 混合流 → 加密条目进 encryptedIndexes，其余正常', () => {
    const out = parseM3u(M3U_ENCRYPTED_MIXED, ctx);
    expect(out.failure).toBeNull();
    expect(out.items).toHaveLength(2);
    expect(out.encryptedIndexes).toEqual([0]);
    expect(out.items[0]?.url).toBe('https://cdn.example.com/enc.ts');
    expect(out.items[1]?.url).toBe('https://cdn.example.com/plain.mp4');
  });

  it('#EXTINF 后缺 URL → warning', () => {
    const out = parseM3u(M3U_DANGLING_EXTINF, ctx);
    expect(out.items).toHaveLength(1);
    expect(out.warnings.some((w) => w.includes('#EXTINF 后缺少 URL 行'))).toBe(true);
  });

  it('#EXT-X-KEY METHOD=NONE 不算加密', () => {
    const text = [
      '#EXTM3U',
      '#EXT-X-KEY:METHOD=NONE',
      '#EXTINF:60,A',
      'https://cdn.example.com/a.mp4',
      '',
    ].join('\n');
    const out = parseM3u(text, ctx);
    expect(out.encryptedIndexes).toHaveLength(0);
    expect(out.failure).toBeNull();
  });

  it('未知指令记 warning', () => {
    const text = [
      '#EXTM3U',
      '#EXT-X-UNKNOWN:foo',
      '#EXTINF:60,A',
      'https://cdn.example.com/a.mp4',
      '',
    ].join('\n');
    const out = parseM3u(text, ctx);
    expect(out.warnings.some((w) => w.includes('忽略未知指令'))).toBe(true);
  });

  it('#EXT-X-MEDIA 被忽略并记 warning', () => {
    const text = [
      '#EXTM3U',
      '#EXT-X-MEDIA:TYPE=SUBTITLES,URI="https://x/s.vtt"',
      '#EXTINF:60,A',
      'https://cdn.example.com/a.mp4',
      '',
    ].join('\n');
    const out = parseM3u(text, ctx);
    expect(out.warnings.some((w) => w.includes('#EXT-X-MEDIA'))).toBe(true);
    expect(out.items).toHaveLength(1);
  });

  it('空文件不报错', () => {
    const out = parseM3u('', ctx);
    expect(out.items).toHaveLength(0);
    expect(out.failure).toBeNull();
  });

  it('CRLF 换行正确处理', () => {
    const out = parseM3u(M3U_STANDARD.replace(/\n/g, '\r\n'), ctx);
    expect(out.items).toHaveLength(2);
  });

  it('index 为源内原始序号', () => {
    const out = parseM3u(M3U_STANDARD, ctx);
    expect(out.items.map((i) => i.index)).toEqual([0, 1]);
  });
});

describe('parseExtInf', () => {
  it('解析 duration 与 title', () => {
    const info = parseExtInf('#EXTINF:60,Big Buck Bunny');
    expect(info?.duration).toBe(60);
    expect(info?.title).toBe('Big Buck Bunny');
  });

  it('-1 → null', () => {
    expect(parseExtInf('#EXTINF:-1,A')?.duration).toBeNull();
  });

  it('非 #EXTINF 行返回 null', () => {
    expect(parseExtInf('#EXTM3U')).toBeNull();
  });

  it('带属性的 #EXTINF', () => {
    const info = parseExtInf('#EXTINF:60 tvg-name="X",Title');
    expect(info?.duration).toBe(60);
    expect(info?.attributes['TVG-NAME']).toBe('X');
  });
});

describe('parseAttributeList', () => {
  it('解析引号与裸值', () => {
    const attrs = parseAttributeList('BANDWIDTH=800000,RESOLUTION=1280x720,NAME="720p"');
    expect(attrs['BANDWIDTH']).toBe('800000');
    expect(attrs['RESOLUTION']).toBe('1280x720');
    expect(attrs['NAME']).toBe('720p');
  });

  it('空串返回空对象', () => {
    expect(parseAttributeList('')).toEqual({});
  });
});
