/**
 * AC-25~AC-29、AC-88、AC-89：normalizer。
 */

import { describe, expect, it } from 'vitest';
import { normalizeItem, normalizeToPlaylist } from '@/domain/normalizer';
import { validateVideo } from '@/domain/schema';
import { createVideoId } from '@/domain/idGenerator';
import { makeContext, makeEmptyOutput, makeRawItem, makeSource } from '@tests/mocks/fixtures';

const ctx = makeContext();

describe('normalizeItem', () => {
  it('AC-25 完整条目归一为 16 字段 Video', () => {
    const result = normalizeItem(
      makeRawItem({
        index: 0,
        title: 'A',
        url: 'https://cdn.example.com/a.mp4',
        thumbnail: 'https://cdn.example.com/a.jpg',
        duration: 60,
        tags: ['x', 'y'],
        publishedAt: '2026-01-02T03:04:05Z',
        resolution: '1920X1080',
        size: 2048,
        description: '简介',
        raw: { title: 'A' },
      }),
      ctx,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const v = result.video;
    expect(Object.keys(v)).toHaveLength(16);
    expect(v.title).toBe('A');
    expect(v.duration).toBe(60);
    expect(v.tags).toEqual(['x', 'y']);
    expect(v.publishedAt).toBe('2026-01-02T03:04:05.000Z');
    expect(v.resolution).toBe('1920x1080');
    expect(v.size).toBe(2048);
    expect(v.mimeType).toBe('video/mp4');
    expect(v.containerFormat).toBe('mp4');
    expect(v.status).toBe('unknown');
    expect(v.statusReason).toBeNull();
    expect(v.order).toBe(0);
    expect(validateVideo(v).ok).toBe(true);
  });

  it('AC-26 http → https 升级 + warning', () => {
    const result = normalizeItem(
      makeRawItem({ url: 'http://cdn.example.com/a.mp4', title: 'A' }),
      ctx,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.video.url).toBe('https://cdn.example.com/a.mp4');
    expect(result.warnings.some((w) => w.includes('已自动升级为 https'))).toBe(true);
  });

  it('AC-27 内网地址被拒收', () => {
    for (const url of [
      'https://127.0.0.1/a.mp4',
      'https://10.0.0.1/a.mp4',
      'https://172.16.0.1/a.mp4',
      'https://192.168.1.1/a.mp4',
      'https://169.254.1.1/a.mp4',
      'https://localhost/a.mp4',
    ]) {
      const result = normalizeItem(makeRawItem({ url, title: 'A' }), ctx);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.reason).toContain('内网地址');
    }
  });

  it('AC-28 缺 url → rejected（不抛异常）', () => {
    const result = normalizeItem(makeRawItem({ url: null, title: 'A' }), ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain('缺少必填字段 url');
  });

  it('AC-29 相对路径基于 baseUrl 解析', () => {
    const result = normalizeItem(makeRawItem({ url: './a.mp4', title: 'A' }), ctx);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.video.url).toBe(
      'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/a.mp4',
    );
  });

  it('AC-29 越出仓库根 → rejected', () => {
    const result = normalizeItem(makeRawItem({ url: '../../../a.mp4', title: 'A' }), ctx);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain('相对路径');
  });

  it('AC-88 条目非对象 → rejected', () => {
    const result = normalizeItem(
      makeRawItem({ raw: 'a string', url: null, title: null }),
      ctx,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain('条目不是对象');
    expect(result.reason).toContain('string');
  });

  it('AC-89 非法协议被拒收', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:video/mp4;base64,AAA',
      'file:///a.mp4',
      'blob:https://x/y',
    ]) {
      const result = normalizeItem(makeRawItem({ url, title: 'A' }), ctx);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.reason).toContain('协议不受支持');
    }
  });

  it('duration -1 与 >86400 归一为 null + warning', () => {
    const neg = normalizeItem(
      makeRawItem({ url: 'https://cdn.example.com/a.mp4', title: 'A', duration: -1 }),
      ctx,
    );
    expect(neg.ok && neg.video.duration).toBeNull();

    const big = normalizeItem(
      makeRawItem({ url: 'https://cdn.example.com/a.mp4', title: 'A', duration: 99999 }),
      ctx,
    );
    expect(big.ok && big.video.duration).toBeNull();
    expect(big.warnings.some((w) => w.includes('86400'))).toBe(true);
  });

  it('标题缺失时取 URL 末段文件名', () => {
    const result = normalizeItem(
      makeRawItem({ url: 'https://cdn.example.com/my-video.mp4', title: null }),
      ctx,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.video.title).toBe('my-video');
  });

  it('标题截断到 200 字符', () => {
    const result = normalizeItem(
      makeRawItem({ url: 'https://cdn.example.com/a.mp4', title: 'x'.repeat(300) }),
      ctx,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.video.title).toHaveLength(200);
  });

  it('缩略图无效不拒绝条目，只置 null + warning', () => {
    const result = normalizeItem(
      makeRawItem({
        url: 'https://cdn.example.com/a.mp4',
        title: 'A',
        thumbnail: 'javascript:alert(1)',
      }),
      ctx,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.video.thumbnail).toBeNull();
    expect(result.warnings.some((w) => w.includes('thumbnail'))).toBe(true);
  });

  it('id = sha1(sourceId + "::" + url) 前 16 位', () => {
    const result = normalizeItem(
      makeRawItem({ url: 'https://cdn.example.com/a.mp4', title: 'A' }),
      ctx,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.video.id).toBe(
      createVideoId(ctx.source.sourceId, 'https://cdn.example.com/a.mp4'),
    );
    expect(result.video.id).toMatch(/^[0-9a-f]{16}$/);
  });

  it('HLS URL → containerFormat hls', () => {
    const result = normalizeItem(
      makeRawItem({ url: 'https://cdn.example.com/a.m3u8', title: 'A' }),
      ctx,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.video.containerFormat).toBe('hls');
    expect(result.video.mimeType).toBe('application/vnd.apple.mpegurl');
  });
});

describe('normalizeToPlaylist', () => {
  it('AC-25 组装 Playlist（9 字段）', () => {
    const raw = makeEmptyOutput({
      detectedTitle: '我的列表',
      items: [
        makeRawItem({ index: 0, url: 'https://cdn.example.com/a.mp4', title: 'A' }),
        makeRawItem({ index: 1, url: 'https://cdn.example.com/b.mp4', title: 'B' }),
      ],
    });
    const result = normalizeToPlaylist(raw, ctx, { now: '2026-01-01T00:00:00.000Z' });
    expect(Object.keys(result.playlist)).toHaveLength(9);
    expect(result.playlist.title).toBe('我的列表');
    expect(result.playlist.videoCount).toBe(2);
    expect(result.playlist.schemaVersion).toBe('1.0');
    expect(result.playlist.fetchedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(result.playlist.id).toMatch(/^[0-9a-f]{16}$/);
  });

  it('AC-28 单项失败进 rejected，其余继续（不抛异常）', () => {
    const raw = makeEmptyOutput({
      items: [
        makeRawItem({ index: 0, url: 'https://cdn.example.com/a.mp4', title: 'A' }),
        makeRawItem({ index: 1, url: null, title: 'B' }),
        makeRawItem({ index: 2, url: 'https://cdn.example.com/c.mp4', title: 'C' }),
      ],
    });
    const result = normalizeToPlaylist(raw, ctx);
    expect(result.videos).toHaveLength(2);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]?.index).toBe(1);
    expect(result.rejected[0]?.reason).toContain('缺少必填字段 url');
  });

  it('order 为源内原始序号（被拒条目仍占序号）', () => {
    const raw = makeEmptyOutput({
      items: [
        makeRawItem({ index: 0, url: 'https://cdn.example.com/a.mp4', title: 'A' }),
        makeRawItem({ index: 1, url: null, title: 'B' }),
        makeRawItem({ index: 2, url: 'https://cdn.example.com/c.mp4', title: 'C' }),
      ],
    });
    const result = normalizeToPlaylist(raw, ctx);
    expect(result.videos.map((v) => v.order)).toEqual([0, 2]);
  });

  it('URL 重复 → 去重 + warning（保留首次）', () => {
    const raw = makeEmptyOutput({
      items: [
        makeRawItem({ index: 0, url: 'https://cdn.example.com/a.mp4', title: 'A' }),
        makeRawItem({ index: 1, url: 'https://cdn.example.com/a.mp4', title: 'A2' }),
      ],
    });
    const result = normalizeToPlaylist(raw, ctx);
    expect(result.videos).toHaveLength(1);
    expect(result.videos[0]?.title).toBe('A');
    expect(result.warnings.some((w) => w.includes('重复'))).toBe(true);
  });

  it('加密流条目进 rejected', () => {
    const raw = makeEmptyOutput({
      items: [
        makeRawItem({ index: 0, url: 'https://cdn.example.com/a.ts', title: 'Enc' }),
        makeRawItem({ index: 1, url: 'https://cdn.example.com/b.mp4', title: 'Plain' }),
      ],
      encryptedIndexes: [0],
    });
    const result = normalizeToPlaylist(raw, ctx);
    expect(result.videos).toHaveLength(1);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]?.reason).toContain('加密 HLS 流');
  });

  it('全部被拒 → videos 为空（不抛，由 loader 升级为 GVH-E-16）', () => {
    const raw = makeEmptyOutput({
      items: [makeRawItem({ index: 0, url: null, title: 'A' })],
    });
    const result = normalizeToPlaylist(raw, ctx);
    expect(result.videos).toHaveLength(0);
    expect(result.rejected).toHaveLength(1);
  });

  it('fallbackTitle 生效', () => {
    const result = normalizeToPlaylist(makeEmptyOutput(), ctx, { fallbackTitle: '仓库名' });
    expect(result.playlist.title).toBe('仓库名');
  });

  it('无标题时用 repo 名', () => {
    const result = normalizeToPlaylist(makeEmptyOutput(), ctx);
    expect(result.playlist.title).toBe('mediaelement-files');
  });

  it('warnings 截断到 50 条', () => {
    const raw = makeEmptyOutput({
      warnings: Array.from({ length: 80 }, (_, i) => `w${i}`),
    });
    const result = normalizeToPlaylist(raw, ctx);
    expect(result.warnings.length).toBeLessThanOrEqual(50);
  });

  it('ignoredCount 透传', () => {
    const raw = makeEmptyOutput({ ignoredCount: 7 });
    expect(normalizeToPlaylist(raw, ctx).ignoredCount).toBe(7);
  });

  it('videos 按 order 升序', () => {
    const raw = makeEmptyOutput({
      items: [
        makeRawItem({ index: 2, url: 'https://cdn.example.com/c.mp4', title: 'C' }),
        makeRawItem({ index: 0, url: 'https://cdn.example.com/a.mp4', title: 'A' }),
        makeRawItem({ index: 1, url: 'https://cdn.example.com/b.mp4', title: 'B' }),
      ],
    });
    const result = normalizeToPlaylist(raw, ctx);
    expect(result.videos.map((v) => v.order)).toEqual([0, 1, 2]);
  });

  it('playlist.source 与 ctx.source 一致', () => {
    const source = makeSource({ sourceId: 'abcdef0123456789' });
    const result = normalizeToPlaylist(makeEmptyOutput(), makeContext({ source }));
    expect(result.playlist.source.sourceId).toBe('abcdef0123456789');
  });

  it('永不抛异常（任意输入）', () => {
    const raw = makeEmptyOutput({
      items: [
        makeRawItem({ index: 0, raw: 42, url: null }),
        makeRawItem({ index: 1, raw: [], url: null }),
        makeRawItem({ index: 2, raw: null, url: null }),
      ],
    });
    expect(() => normalizeToPlaylist(raw, ctx)).not.toThrow();
  });
});
