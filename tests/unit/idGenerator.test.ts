/**
 * 稳定 ID：SHA-1 已知向量、id 长度 16、稳定性。
 */

import { describe, expect, it } from 'vitest';
import {
  ID_LENGTH,
  createPlaylistId,
  createSourceId,
  createVideoId,
  isStableId,
  sha1Hex,
} from '@/domain/idGenerator';

describe('sha1Hex', () => {
  it('已知向量：sha1("abc")', () => {
    expect(sha1Hex('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  });

  it('已知向量：sha1("")', () => {
    expect(sha1Hex('')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
  });

  it('已知向量：sha1("The quick brown fox jumps over the lazy dog")', () => {
    expect(sha1Hex('The quick brown fox jumps over the lazy dog')).toBe(
      '2fd4e1c67a2d28fced849ee1bb76e7391b93eb12',
    );
  });

  it('输出恒为 40 位小写十六进制', () => {
    for (const input of ['a', '中文', '🎬', 'x'.repeat(1000)]) {
      expect(sha1Hex(input)).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  it('UTF-8 编码（中文稳定）', () => {
    expect(sha1Hex('中文')).toBe(sha1Hex('中文'));
    expect(sha1Hex('中文')).not.toBe(sha1Hex('中'));
  });
});

describe('createSourceId', () => {
  it('格式为 sha1("{owner}/{repo}@{ref}:{path}") 前 16 位', () => {
    const id = createSourceId('o', 'r', 'main', 'a/b.json');
    expect(id).toBe(sha1Hex('o/r@main:a/b.json').slice(0, 16));
    expect(id).toHaveLength(ID_LENGTH);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
  });

  it('同一输入恒定', () => {
    expect(createSourceId('o', 'r', 'main', 'p')).toBe(createSourceId('o', 'r', 'main', 'p'));
  });

  it('不同 ref 即不同 id', () => {
    expect(createSourceId('o', 'r', 'main', 'p')).not.toBe(createSourceId('o', 'r', 'dev', 'p'));
  });

  it('不同 path 即不同 id', () => {
    expect(createSourceId('o', 'r', 'main', 'p')).not.toBe(createSourceId('o', 'r', 'main', 'q'));
  });
});

describe('createVideoId', () => {
  it('格式为 sha1(sourceId + "::" + url) 前 16 位', () => {
    const sourceId = createSourceId('o', 'r', 'main', '');
    const id = createVideoId(sourceId, 'https://x/a.mp4');
    expect(id).toBe(sha1Hex(`${sourceId}::https://x/a.mp4`).slice(0, 16));
    expect(id).toHaveLength(16);
  });

  it('同一 sourceId + url 恒定', () => {
    expect(createVideoId('s', 'u')).toBe(createVideoId('s', 'u'));
  });

  it('不同 url 即不同 id', () => {
    expect(createVideoId('s', 'u1')).not.toBe(createVideoId('s', 'u2'));
  });
});

describe('createPlaylistId', () => {
  it('格式为 sha1("playlist::" + sourceId) 前 16 位', () => {
    const sourceId = createSourceId('o', 'r', 'main', '');
    expect(createPlaylistId(sourceId)).toBe(sha1Hex(`playlist::${sourceId}`).slice(0, 16));
  });

  it('与 sourceId 不同', () => {
    const sourceId = createSourceId('o', 'r', 'main', '');
    expect(createPlaylistId(sourceId)).not.toBe(sourceId);
  });

  it('长度恒为 16', () => {
    for (const sid of ['', 'x', 'x'.repeat(500)]) {
      expect(createPlaylistId(sid)).toHaveLength(16);
    }
  });
});

describe('isStableId', () => {
  it('判定 16 位小写十六进制', () => {
    expect(isStableId('0123456789abcdef')).toBe(true);
    expect(isStableId('0123456789ABCDEF')).toBe(false);
    expect(isStableId('0123456789abcde')).toBe(false);
    expect(isStableId('0123456789abcdefg')).toBe(false);
    expect(isStableId(123)).toBe(false);
    expect(isStableId(null)).toBe(false);
  });
});
