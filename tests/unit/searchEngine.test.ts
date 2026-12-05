/**
 * AC-44~AC-46：搜索。
 */

import { describe, expect, it } from 'vitest';
import {
  buildSearchIndex,
  highlightSegments,
  searchVideos,
  searchWithIndex,
  tokenizeQuery,
} from '@/search/searchEngine';
import { makeVideo } from '@tests/mocks/fixtures';

const videos = [
  makeVideo({ id: '0000000000000001', title: 'Big Buck Bunny', tags: ['动画', '示例'] }),
  makeVideo({ id: '0000000000000002', title: 'Echo Here We Are', tags: ['音乐'] }),
  makeVideo({ id: '0000000000000003', title: 'Sintel 短片', tags: ['动画', 'blender'] }),
];

describe('tokenizeQuery', () => {
  it('按空白与逗号切分并小写', () => {
    expect(tokenizeQuery('Big  Buck,bunny，动画')).toEqual(['big', 'buck', 'bunny', '动画']);
  });

  it('空 token 过滤', () => {
    expect(tokenizeQuery('   ')).toEqual([]);
    expect(tokenizeQuery('')).toEqual([]);
  });

  it('长度截断到 100', () => {
    expect(tokenizeQuery('a'.repeat(200))[0]).toHaveLength(100);
  });
});

describe('searchVideos', () => {
  it('AC-44 大小写不敏感子串匹配', () => {
    const result = searchVideos(videos, 'buck');
    expect(result.hitCount).toBe(1);
    expect(result.videos[0]?.title).toBe('Big Buck Bunny');
    expect(searchVideos(videos, 'BUCK').hitCount).toBe(1);
  });

  it('AC-45 多词 AND 语义', () => {
    expect(searchVideos(videos, 'big bunny').hitCount).toBe(1);
    expect(searchVideos(videos, 'big echo').hitCount).toBe(0);
    expect(searchVideos(videos, 'big 动画').hitCount).toBe(1);
  });

  it('AC-46 命中计数 N / M', () => {
    const result = searchVideos(videos, '动画');
    expect(result.hitCount).toBe(2);
    expect(result.totalCount).toBe(3);
  });

  it('空 query 返回全部', () => {
    const result = searchVideos(videos, '');
    expect(result.hitCount).toBe(3);
    expect(result.tokens).toEqual([]);
  });

  it('匹配 tags', () => {
    expect(searchVideos(videos, 'blender').hitCount).toBe(1);
  });

  it('不修改入参、不排序（保持 order）', () => {
    const copy = [...videos];
    const result = searchVideos(videos, '');
    expect(videos).toEqual(copy);
    expect(result.videos.map((v) => v.id)).toEqual(['0000000000000001', '0000000000000002', '0000000000000003']);
  });

  it('无命中返回空数组', () => {
    const result = searchVideos(videos, 'zzz');
    expect(result.hitCount).toBe(0);
    expect(result.videos).toHaveLength(0);
    expect(result.totalCount).toBe(3);
  });

  it('空视频集', () => {
    const result = searchVideos([], 'x');
    expect(result.hitCount).toBe(0);
    expect(result.totalCount).toBe(0);
  });
});

describe('buildSearchIndex / searchWithIndex', () => {
  it('索引与 videos 等长', () => {
    const index = buildSearchIndex(videos);
    expect(index.haystacks).toHaveLength(3);
    expect(index.haystacks[0]).toContain('big buck bunny');
    expect(index.haystacks[0]).toContain('动画');
  });

  it('索引搜索结果与直接搜索一致', () => {
    const index = buildSearchIndex(videos);
    const a = searchWithIndex(videos, index, '动画');
    const b = searchVideos(videos, '动画');
    expect(a.hitCount).toBe(b.hitCount);
    expect(a.videos.map((v) => v.id)).toEqual(b.videos.map((v) => v.id));
  });
});

describe('highlightSegments', () => {
  it('单 token 高亮', () => {
    const segs = highlightSegments('Big Buck Bunny', ['buck']);
    expect(segs).toEqual([
      { text: 'Big ', hit: false },
      { text: 'Buck', hit: true },
      { text: ' Bunny', hit: false },
    ]);
  });

  it('大小写不敏感', () => {
    const segs = highlightSegments('Big Buck', ['BUCK']);
    expect(segs.some((s) => s.hit && s.text === 'Buck')).toBe(true);
  });

  it('多 token 合并重叠区间', () => {
    const segs = highlightSegments('abcabc', ['ab', 'bc']);
    expect(segs.every((s) => s.hit)).toBe(true);
    expect(segs.map((s) => s.text).join('')).toBe('abcabc');
  });

  it('无命中返回整体', () => {
    expect(highlightSegments('abc', ['zzz'])).toEqual([{ text: 'abc', hit: false }]);
  });

  it('空 tokens 返回整体', () => {
    expect(highlightSegments('abc', [])).toEqual([{ text: 'abc', hit: false }]);
  });

  it('空文本返回空数组', () => {
    expect(highlightSegments('', ['x'])).toEqual([]);
  });

  it('片段拼接后等于原文（纯数据，无 HTML）', () => {
    const text = 'Big Buck Bunny 动画';
    const segs = highlightSegments(text, ['buck', '动画']);
    expect(segs.map((s) => s.text).join('')).toBe(text);
  });

  it('多次出现全部高亮', () => {
    const segs = highlightSegments('abab', ['ab']);
    expect(segs.filter((s) => s.hit)).toHaveLength(2);
  });
});
