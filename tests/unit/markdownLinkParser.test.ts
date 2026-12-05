/**
 * AC-21、AC-22：Markdown 链接提取。
 *
 * 安全断言：解析器不得产生任何 HTML 字符串。
 */

import { describe, expect, it } from 'vitest';
import { extractLinksFromLine, parseMarkdownLinks } from '@/parsers/markdownLinkParser';
import {
  MARKDOWN_FULL,
  MARKDOWN_REFERENCE,
  makeContext,
} from '@tests/mocks/fixtures';

const ctx = makeContext();

describe('parseMarkdownLinks', () => {
  it('AC-21 代码块内的链接不被提取', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    const urls = out.items.map((i) => i.url);
    expect(urls).not.toContain('https://cdn.example.com/ignored.mp4');
  });

  it('AC-21 图片被跳过并计入 ignoredCount', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    expect(out.items.some((i) => i.url === 'https://cdn.example.com/cover.jpg')).toBe(false);
    expect(out.ignoredCount).toBeGreaterThan(0);
  });

  it('AC-22 标题分组写入 sectionTag', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    const bunny = out.items.find((i) => i.url === 'https://cdn.example.com/a.mp4');
    expect(bunny?.sectionTag).toBe('section:动画短片');
    const echo = out.items.find((i) => i.url?.endsWith('relative.mp4'));
    expect(echo?.sectionTag).toBe('section:音乐短片');
  });

  it('提取行内链接 / 尖括号 / 裸链接 / video 标签', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    const urls = out.items.map((i) => i.url);
    expect(urls).toContain('https://cdn.example.com/a.mp4');
    expect(urls).toContain('https://cdn.example.com/bare.mp4');
    expect(urls).toContain('https://cdn.example.com/bare2.mp4');
    expect(urls).toContain('https://cdn.example.com/tag.mp4');
  });

  it('非视频链接被忽略并记 warning', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    expect(out.items.some((i) => i.url === 'https://example.com/page.html')).toBe(false);
    expect(out.warnings.some((w) => w.includes('忽略非视频链接'))).toBe(true);
  });

  it('YAML front-matter 被跳过', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    expect(out.items.some((i) => i.title === 'front matter')).toBe(false);
  });

  it('引用式链接被忽略并记 warning', () => {
    const out = parseMarkdownLinks(MARKDOWN_REFERENCE, ctx);
    expect(out.items).toHaveLength(0);
    expect(out.warnings.some((w) => w.includes('引用式链接'))).toBe(true);
  });

  it('裸链接标题兜底为文件名', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    const bare = out.items.find((i) => i.url === 'https://cdn.example.com/bare.mp4');
    expect(bare?.title).toBe('bare');
  });

  it('相对路径保留原样（交 normalizer 解析）', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    const rel = out.items.find((i) => i.url === './relative.mp4');
    expect(rel?.url).toBe('./relative.mp4');
    expect(rel?.baseUrl).toBeNull();
  });

  it('Setext 标题更新 section', () => {
    const text = ['Title Here', '=========', '', '[A](https://cdn.example.com/a.mp4)', ''].join(
      '\n',
    );
    const out = parseMarkdownLinks(text, ctx);
    expect(out.items[0]?.sectionTag).toBe('section:Title Here');
  });

  it('永不抛异常（空输入）', () => {
    expect(() => parseMarkdownLinks('', ctx)).not.toThrow();
    expect(parseMarkdownLinks('', ctx).items).toHaveLength(0);
  });

  it('安全红线：输出不含任何 HTML 字符串', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    const serialized = JSON.stringify(out);
    expect(serialized).not.toContain('<html');
    expect(serialized).not.toContain('</div>');
    // 只允许出现原始 <video src="..."> 片段（作为 raw 记录），不得出现构造的 HTML
    expect(serialized).not.toContain('<script');
  });

  it('index 为源内原始序号且连续', () => {
    const out = parseMarkdownLinks(MARKDOWN_FULL, ctx);
    out.items.forEach((item, i) => {
      expect(item.index).toBe(i);
    });
  });
});

describe('extractLinksFromLine', () => {
  it('提取行内链接', () => {
    const result = extractLinksFromLine('[A](https://x.com/a.mp4)');
    expect(result).toHaveLength(1);
    expect(result[0]?.kind).toBe('inline');
    expect(result[0]?.title).toBe('A');
  });

  it('提取尖括号链接', () => {
    const result = extractLinksFromLine('<https://x.com/a.mp4>');
    expect(result[0]?.kind).toBe('angle');
  });

  it('提取裸链接', () => {
    const result = extractLinksFromLine('see https://x.com/a.mp4 end');
    expect(result[0]?.kind).toBe('bare');
  });

  it('提取 video / source 标签 src', () => {
    expect(extractLinksFromLine('<video src="https://x.com/a.mp4"></video>')[0]?.kind).toBe(
      'video-tag',
    );
    expect(extractLinksFromLine('<source src="https://x.com/a.mp4">')[0]?.kind).toBe(
      'source-tag',
    );
  });

  it('不重复提取（inline 内的 URL 不再被 bare 匹配）', () => {
    const result = extractLinksFromLine('[A](https://x.com/a.mp4)');
    expect(result).toHaveLength(1);
  });

  it('无链接返回空数组', () => {
    expect(extractLinksFromLine('plain text')).toEqual([]);
  });
});
