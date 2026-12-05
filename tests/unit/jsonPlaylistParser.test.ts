/**
 * AC-15~AC-18、AC-25、AC-26：JSON 播放列表解析。
 */

import { describe, expect, it } from 'vitest';
import {
  FIELD_ALIASES,
  extractTopLevelArray,
  parseJsonPlaylist,
  pickAliasedField,
} from '@/parsers/jsonPlaylistParser';
import { AppError } from '@/error/errors';
import {
  JSON_ALIASES,
  JSON_ARRAY,
  JSON_BROKEN,
  JSON_ITEMS_KEY,
  JSON_SINGLE,
  JSON_UNSUPPORTED,
  JSON_VIDEOS_KEY,
  makeContext,
} from '@tests/mocks/fixtures';

const ctx = makeContext();

describe('parseJsonPlaylist', () => {
  it('AC-15 顶层数组', () => {
    const out = parseJsonPlaylist(JSON_ARRAY, ctx);
    expect(out.items).toHaveLength(2);
    expect(out.items[0]?.title).toBe('A');
    expect(out.items[0]?.url).toBe('https://cdn.example.com/a.mp4');
    expect(out.items[1]?.title).toBe('B');
    expect(out.items[1]?.url).toBe('https://cdn.example.com/b.webm');
  });

  it('AC-16 顶层 videos 键 + title', () => {
    const out = parseJsonPlaylist(JSON_VIDEOS_KEY, ctx);
    expect(out.detectedTitle).toBe('我的列表');
    expect(out.items).toHaveLength(1);
  });

  it('AC-16 顶层 Items 键（大小写不敏感）+ name', () => {
    const out = parseJsonPlaylist(JSON_ITEMS_KEY, ctx);
    expect(out.detectedTitle).toBe('Items 列表');
    expect(out.items).toHaveLength(1);
  });

  it('AC-17 顶层结构不支持 → GVH-E-06', () => {
    expect(() => parseJsonPlaylist(JSON_UNSUPPORTED, ctx)).toThrow(AppError);
    try {
      parseJsonPlaylist(JSON_UNSUPPORTED, ctx);
    } catch (e) {
      expect(AppError.is(e)).toBe(true);
      if (AppError.is(e)) {
        expect(e.code).toBe('GVH-E-06');
        expect(String(e.context['detail'])).toContain('videos / items / entries');
      }
    }
  });

  it('AC-18 非法 JSON → GVH-E-06（含位置信息）', () => {
    try {
      parseJsonPlaylist(JSON_BROKEN, ctx);
      expect.unreachable('should throw');
    } catch (e) {
      expect(AppError.is(e)).toBe(true);
      if (AppError.is(e)) {
        expect(e.code).toBe('GVH-E-06');
        expect(typeof e.context['detail']).toBe('string');
      }
    }
  });

  it('AC-25 别名表全覆盖', () => {
    const out = parseJsonPlaylist(JSON_ALIASES, ctx);
    const item = out.items[0];
    expect(item?.title).toBe('别名标题');
    expect(item?.url).toBe('https://cdn.example.com/a.mp4');
    expect(item?.thumbnail).toBe('https://cdn.example.com/a.jpg');
    expect(item?.duration).toBe(120);
    expect(item?.tags).toEqual(['x', 'y']);
    expect(item?.publishedAt).toBe('2026-01-02T03:04:05Z');
    expect(item?.resolution).toBe('1920x1080');
    expect(item?.size).toBe(2048);
    expect(item?.description).toBe('简介');
  });

  it('AC-26 源内 id 不直接采用（仅记入 raw）', () => {
    const out = parseJsonPlaylist(JSON_ALIASES, ctx);
    const item = out.items[0];
    expect(item).toBeDefined();
    expect(JSON.stringify(item?.raw)).toContain('source-id-ignored');
    // RawVideoItem 不含 id 字段
    expect((item as unknown as Record<string, unknown>)['id']).toBeUndefined();
  });

  it('单项包装 + warning', () => {
    const out = parseJsonPlaylist(JSON_SINGLE, ctx);
    expect(out.items).toHaveLength(1);
    expect(out.warnings.some((w) => w.includes('单个对象'))).toBe(true);
  });

  it('非对象元素仍产出 RawVideoItem（交 normalizer 拒收）', () => {
    const out = parseJsonPlaylist(JSON.stringify(['a', 1, null]), ctx);
    expect(out.items).toHaveLength(3);
    expect(out.items[0]?.title).toBeNull();
    expect(out.items[0]?.url).toBeNull();
    expect(out.items[0]?.raw).toBe('a');
  });

  it('index 为源内原始序号', () => {
    const out = parseJsonPlaylist(JSON_ARRAY, ctx);
    expect(out.items.map((i) => i.index)).toEqual([0, 1]);
  });

  it('空数组不报错', () => {
    const out = parseJsonPlaylist('[]', ctx);
    expect(out.items).toHaveLength(0);
    expect(out.failure).toBeNull();
  });
});

describe('extractTopLevelArray', () => {
  it('数组本身', () => {
    expect(extractTopLevelArray([1, 2])).toEqual({ items: [1, 2], title: null });
  });

  it('entries 键', () => {
    const result = extractTopLevelArray({ entries: [1], title: 'T' });
    expect(result.items).toEqual([1]);
    expect(result.title).toBe('T');
  });

  it('非对象 → GVH-E-06', () => {
    expect(() => extractTopLevelArray(42)).toThrow(AppError);
  });
});

describe('pickAliasedField', () => {
  it('大小写不敏感命中', () => {
    const result = pickAliasedField({ VideoURL: 'x' }, 'url');
    expect(result.value).toBe('x');
    expect(result.usedAlias).toBe('VideoURL');
  });

  it('未命中返回 undefined', () => {
    const result = pickAliasedField({}, 'url');
    expect(result.value).toBeUndefined();
    expect(result.usedAlias).toBeNull();
  });

  it('null 值跳过继续找下一个别名', () => {
    const result = pickAliasedField({ url: null, src: 'y' }, 'url');
    expect(result.value).toBe('y');
    expect(result.usedAlias).toBe('src');
  });

  it('别名表与 PRD 一致', () => {
    expect(FIELD_ALIASES.title).toEqual(['title', 'name', 'label']);
    expect(FIELD_ALIASES.url).toEqual(['url', 'src', 'file', 'link', 'videourl', 'video_url']);
    expect(FIELD_ALIASES.thumbnail).toEqual([
      'thumbnail',
      'thumb',
      'poster',
      'cover',
      'image',
    ]);
    expect(FIELD_ALIASES.duration).toEqual([
      'duration',
      'length',
      'durationseconds',
      'duration_seconds',
    ]);
    expect(FIELD_ALIASES.tags).toEqual(['tags', 'categories', 'keywords']);
    expect(FIELD_ALIASES.publishedAt).toEqual([
      'publishedat',
      'published_at',
      'date',
      'created_at',
    ]);
    expect(FIELD_ALIASES.resolution).toEqual(['resolution', 'quality']);
    expect(FIELD_ALIASES.size).toEqual(['size', 'bytes', 'filesize']);
    expect(FIELD_ALIASES.description).toEqual(['description', 'desc', 'summary']);
    expect(FIELD_ALIASES.id).toEqual(['id', 'guid', 'uid']);
  });
});
