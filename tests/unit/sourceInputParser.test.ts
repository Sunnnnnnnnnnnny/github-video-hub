/**
 * AC-01~AC-09：源输入解析（F-01）。
 */

import { describe, expect, it } from 'vitest';
import {
  detectInputShape,
  parseSourceInput,
  splitRefAndPath,
  toRawUrl,
} from '@/github/sourceInputParser';
import { AppError } from '@/error/errors';

describe('parseSourceInput', () => {
  it('AC-01 简写 owner/repo → directory + ref=HEAD', () => {
    const result = parseSourceInput('mediaelement/mediaelement-files');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.ref.owner).toBe('mediaelement');
    expect(result.descriptor.ref.repo).toBe('mediaelement-files');
    expect(result.descriptor.ref.ref).toBe('HEAD');
    expect(result.descriptor.ref.path).toBe('');
    expect(result.descriptor.ref.kind).toBe('directory');
  });

  it('AC-02 blob URL → rawUrl 精确相等', () => {
    const result = parseSourceInput(
      'https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.rawUrl).toBe(
      'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/playlist.json',
    );
    expect(result.descriptor.ref.kind).toBe('file');
    expect(result.descriptor.ref.path).toBe('playlist.json');
  });

  it('AC-02 toRawUrl 精确相等', () => {
    expect(toRawUrl('o', 'r', 'main', 'a/b.json')).toBe(
      'https://raw.githubusercontent.com/o/r/main/a/b.json',
    );
  });

  it('AC-03 raw 域名 URL → kind=file，rawUrl 原样', () => {
    const url = 'https://raw.githubusercontent.com/o/r/main/a/b.json';
    const result = parseSourceInput(url);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.ref.kind).toBe('file');
    expect(result.descriptor.rawUrl).toBe(url);
  });

  it('AC-04 tree URL → directory', () => {
    const result = parseSourceInput('https://github.com/o/r/tree/main/videos');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.ref.kind).toBe('directory');
    expect(result.descriptor.ref.path).toBe('videos');
    expect(result.descriptor.ref.ref).toBe('main');
  });

  it('AC-05 ref 含斜杠：owner/repo@feature/x/config/playlist.json', () => {
    const result = parseSourceInput('o/r@feature/x/config/playlist.json');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.ref.ref).toBe('feature/x');
    expect(result.descriptor.ref.path).toBe('config/playlist.json');
  });

  it('AC-05 splitRefAndPath 边界', () => {
    expect(splitRefAndPath('feature/x/config/playlist.json')).toEqual({
      ref: 'feature/x',
      path: 'config/playlist.json',
    });
    expect(splitRefAndPath('main/videos')).toEqual({ ref: 'main', path: 'videos' });
    expect(splitRefAndPath('main')).toEqual({ ref: 'main', path: '' });
    expect(splitRefAndPath('master/a.json')).toEqual({ ref: 'master', path: 'a.json' });
    expect(splitRefAndPath('videos', false)).toEqual({ ref: 'HEAD', path: 'videos' });
  });

  it('AC-06 非 GitHub 域名被拒绝，且不发起请求', () => {
    const result = parseSourceInput('https://example.com/a/b.json');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('GVH-E-20');
    expect(result.error.context['variant']).toBe('not_github');
  });

  it('AC-07 非法协议被拒绝（javascript:/data:/file:）', () => {
    for (const input of [
      'javascript:alert(1)',
      'data:text/html,<script>1</script>',
      'file:///etc/passwd',
      'blob:https://x/y',
      'http://github.com/o/r',
    ]) {
      const result = parseSourceInput(input);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.error.code).toBe('GVH-E-20');
      expect(result.error.context['variant']).toBe('bad_protocol');
    }
  });

  it('AC-08 空输入 → GVH-E-20 + empty 变体', () => {
    for (const input of ['', '   ', '\t\n']) {
      const result = parseSourceInput(input);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.error.code).toBe('GVH-E-20');
      expect(result.error.context['variant']).toBe('empty');
    }
  });

  it('AC-09 超长输入被拒绝', () => {
    const result = parseSourceInput(`o/r/${'a'.repeat(3000)}`);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('GVH-E-20');
  });

  it('owner/repo 非法字符被拒绝', () => {
    for (const input of ['o$r/r', 'o/r!x', '/r', 'o/']) {
      const result = parseSourceInput(input);
      expect(result.ok).toBe(false);
    }
  });

  it('path 含 .. 段被拒绝', () => {
    const result = parseSourceInput('https://github.com/o/r/blob/main/../secret.json');
    expect(result.ok).toBe(false);
  });

  it('sourceId 恒为 16 位十六进制且稳定', () => {
    const a = parseSourceInput('o/r@main/a.json');
    const b = parseSourceInput('o/r@main/a.json');
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.descriptor.ref.sourceId).toBe(b.descriptor.ref.sourceId);
    expect(a.descriptor.ref.sourceId).toMatch(/^[0-9a-f]{16}$/);
  });

  it('不同 ref 即不同源', () => {
    const a = parseSourceInput('o/r');
    const b = parseSourceInput('o/r@main/a.json');
    if (!a.ok || !b.ok) throw new Error('parse failed');
    expect(a.descriptor.ref.sourceId).not.toBe(b.descriptor.ref.sourceId);
  });

  it('不可见字符被剔除', () => {
    const result = parseSourceInput('\u200Bo/r\uFEFF');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.ref.owner).toBe('o');
  });

  it('零宽字符不能绕过域名白名单校验（安全净化生效）', () => {
    // 若 INVISIBLE_CHARS 失效，owner 会变成含零宽字符的字符串，
    // 或主机名白名单会被拆字绕过（如 "raw.githubusercontent.com" 中插入 U+200B）
    const withZeroWidth = 'https://raw\u200B.githubusercontent.com/o/r/main/a.json';
    const result = parseSourceInput(withZeroWidth);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.rawUrl).toBe(
      'https://raw.githubusercontent.com/o/r/main/a.json',
    );

    // 控制字符同理：BOM / U+0000 / U+001F 夹在协议里也必须被清理
    const withControl = 'https://github.com\u0000/o/r';
    const controlResult = parseSourceInput(withControl);
    expect(controlResult.ok).toBe(true);
    if (!controlResult.ok) return;
    expect(controlResult.descriptor.ref.owner).toBe('o');
    expect(controlResult.descriptor.ref.repo).toBe('r');
  });

  it('剔除不可见字符后仍拒绝真正的非法协议（净化不放大攻击面）', () => {
    const result = parseSourceInput('java\u200Bscript:alert(1)');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('GVH-E-20');
  });

  it('R-D1b：SOFT HYPHEN U+00AD 伪装域名被净化且不误拒合法域名', () => {
    // `raw\u00AD.githubusercontent.com` 肉眼与合法域名无差别（软连字符在部分渲染下不可见），
    // 但 URL 解析器会忽略它 —— 若不净化，目视核对会被绕过。
    const result = parseSourceInput(
      'https://raw\u00AD.githubusercontent.com/o/r/main/a.json',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 净化后必须精确还原为合法 raw URL（既不误拒，也不残留伪装字符）
    expect(result.descriptor.rawUrl).toBe(
      'https://raw.githubusercontent.com/o/r/main/a.json',
    );
    expect(result.descriptor.ref.owner).toBe('o');
    expect(result.descriptor.ref.repo).toBe('r');
    expect(result.descriptor.ref.ref).toBe('main');
    expect(result.descriptor.ref.path).toBe('a.json');
  });

  it('R-D1b：WORD JOINER U+2060 伪装域名被净化且不误拒合法域名', () => {
    const result = parseSourceInput(
      'https://raw\u2060.githubusercontent.com/o/r/main/a.json',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.descriptor.rawUrl).toBe(
      'https://raw.githubusercontent.com/o/r/main/a.json',
    );
    expect(result.descriptor.ref.owner).toBe('o');
    expect(result.descriptor.ref.repo).toBe('r');
  });

  it('R-D1b：U+00AD / U+2060 夹在路径与 owner/repo 中同样被净化', () => {
    const inPath = parseSourceInput(
      'https://github.com/o/r/blob/main/vid\u00ADeos/a.mp4',
    );
    expect(inPath.ok).toBe(true);
    if (!inPath.ok) return;
    expect(inPath.descriptor.ref.path).toBe('videos/a.mp4');

    const inOwner = parseSourceInput('o\u2060/r@main');
    expect(inOwner.ok).toBe(true);
    if (!inOwner.ok) return;
    expect(inOwner.descriptor.ref.owner).toBe('o');
    expect(inOwner.descriptor.ref.repo).toBe('r');
  });

  it('R-D1b：U+00AD / U+2060 伪装不放大攻击面（非法协议仍被拒）', () => {
    for (const input of ['java\u00ADscript:alert(1)', 'java\u2060script:alert(1)']) {
      const result = parseSourceInput(input);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.error.code).toBe('GVH-E-20');
    }
  });

  it('R-D1b：净化后不得残留任何 U+00AD / U+2060', () => {
    const result = parseSourceInput(
      'https://raw\u00AD.github\u2060usercontent.com/o/r/main/a.json',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const serialized = JSON.stringify(result.descriptor);
    expect(serialized).not.toContain('\u00AD');
    expect(serialized).not.toContain('\u2060');
  });

  it('错误必为 AppError', () => {
    const result = parseSourceInput('');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(AppError.is(result.error)).toBe(true);
  });
});

describe('detectInputShape', () => {
  it('识别各形态', () => {
    expect(detectInputShape('o/r')).toBe('shorthand');
    expect(detectInputShape('https://raw.githubusercontent.com/o/r/main/a.json')).toBe('raw');
    expect(detectInputShape('https://github.com/o/r/blob/main/a.json')).toBe('blob');
    expect(detectInputShape('https://github.com/o/r/tree/main/a')).toBe('tree');
    expect(detectInputShape('https://github.com/o/r')).toBe('repo-home');
    expect(detectInputShape('')).toBe('invalid');
    expect(detectInputShape('nonsense')).toBe('invalid');
  });
});
