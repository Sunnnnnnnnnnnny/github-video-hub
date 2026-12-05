/**
 * 21 条目录完整性、模板占位符、presentError、STATUS_LABELS。
 */

import { describe, expect, it } from 'vitest';
import {
  ALL_ERROR_CODES,
  ERROR_ACTION_LABELS,
  ERROR_CATALOG,
  STATUS_LABELS,
  STATUS_TONES,
  fillTemplate,
  getE20Message,
  getErrorSpec,
  presentError,
} from '@/error/errorCatalog';
import { AppError } from '@/error/errors';
import { VIDEO_STATUSES } from '@/domain/types';
import { getEnvInfo } from '@/config/env';

const EXPECTED_CODES = [
  'GVH-E-00',
  'GVH-E-01',
  'GVH-E-02',
  'GVH-E-03',
  'GVH-E-04',
  'GVH-E-05',
  'GVH-E-06',
  'GVH-E-07',
  'GVH-E-08',
  'GVH-E-09',
  'GVH-E-10',
  'GVH-E-11',
  'GVH-E-12',
  'GVH-E-13',
  'GVH-E-14',
  'GVH-E-15',
  'GVH-E-16',
  'GVH-E-17',
  'GVH-E-18',
  'GVH-E-19',
  'GVH-E-20',
] as const;

describe('ERROR_CATALOG', () => {
  it('含 21 条（E-00~E-20）', () => {
    expect(Object.keys(ERROR_CATALOG)).toHaveLength(21);
    expect([...ALL_ERROR_CODES].sort()).toEqual([...EXPECTED_CODES].sort());
  });

  it('每条字段齐全且类型正确', () => {
    for (const code of EXPECTED_CODES) {
      const spec = ERROR_CATALOG[code];
      expect(spec.code).toBe(code);
      expect(typeof spec.title).toBe('string');
      expect(spec.title.length).toBeGreaterThan(0);
      expect(typeof spec.messageTemplate).toBe('string');
      expect(spec.messageTemplate.length).toBeGreaterThan(0);
      expect(Array.isArray(spec.actions)).toBe(true);
      expect(spec.actions.length).toBeGreaterThan(0);
      expect(typeof spec.retryable).toBe('boolean');
      expect(typeof spec.autoRetry).toBe('boolean');
      expect(['info', 'warning', 'error']).toContain(spec.severity);
      expect(['toast', 'inline', 'badge', 'dialog', 'none']).toContain(spec.presentation);
    }
  });

  it('autoRetry 仅 E-01 / E-02', () => {
    for (const code of EXPECTED_CODES) {
      const expected = code === 'GVH-E-01' || code === 'GVH-E-02';
      expect(ERROR_CATALOG[code].autoRetry).toBe(expected);
    }
  });

  it('retryable 与架构 §6.3 一致', () => {
    const retryable = EXPECTED_CODES.filter((c) => ERROR_CATALOG[c].retryable);
    expect(retryable.sort()).toEqual(
      [
        'GVH-E-01',
        'GVH-E-02',
        'GVH-E-03',
        'GVH-E-04',
        'GVH-E-10',
        'GVH-E-11',
        'GVH-E-13',
        'GVH-E-16',
      ].sort(),
    );
  });

  it('动作与 §4.17 表一致', () => {
    expect(ERROR_CATALOG['GVH-E-00'].actions).toEqual(['copy_diagnostic', 'dismiss']);
    expect(ERROR_CATALOG['GVH-E-01'].actions).toEqual(['retry']);
    expect(ERROR_CATALOG['GVH-E-03'].actions).toEqual(['retry', 'copy_url']);
    expect(ERROR_CATALOG['GVH-E-04'].actions).toEqual([
      'retry',
      'delete_source',
      'check_link',
    ]);
    expect(ERROR_CATALOG['GVH-E-05'].actions).toEqual(['delete_source']);
    expect(ERROR_CATALOG['GVH-E-07'].actions).toEqual(['view_rejected']);
    expect(ERROR_CATALOG['GVH-E-09'].actions).toEqual(['copy_url']);
    expect(ERROR_CATALOG['GVH-E-12'].actions).toEqual(['copy_url', 'view_supported_formats']);
    expect(ERROR_CATALOG['GVH-E-15'].actions).toEqual(['copy_url']);
    expect(ERROR_CATALOG['GVH-E-16'].actions).toEqual(['view_rejected', 'load_sample']);
    expect(ERROR_CATALOG['GVH-E-17'].actions).toEqual(['manage_sources']);
    expect(ERROR_CATALOG['GVH-E-18'].actions).toEqual(['dismiss']);
    expect(ERROR_CATALOG['GVH-E-19'].actions).toEqual(['dismiss']);
    expect(ERROR_CATALOG['GVH-E-20'].actions).toEqual(['dismiss']);
  });

  it('所有动作都有中文标签', () => {
    for (const spec of Object.values(ERROR_CATALOG)) {
      for (const action of spec.actions) {
        expect(ERROR_ACTION_LABELS[action]).toBeTruthy();
      }
    }
  });

  it('目录为只读（冻结）', () => {
    expect(Object.isFrozen(ERROR_CATALOG)).toBe(true);
  });

  it('getErrorSpec 返回对应条目', () => {
    expect(getErrorSpec('GVH-E-10').title).toBe('视频链接已失效');
  });
});

describe('fillTemplate', () => {
  it('填充占位符', () => {
    expect(fillTemplate('HTTP {status}', { status: 404 })).toBe('HTTP 404');
    expect(fillTemplate('{count} / {total}', { count: 3, total: 10 })).toBe('3 / 10');
  });

  it('缺失占位符替换为「—」', () => {
    expect(fillTemplate('HTTP {status}', {})).toBe('HTTP —');
    expect(fillTemplate('HTTP {status}', { status: null })).toBe('HTTP —');
    expect(fillTemplate('HTTP {status}', { status: '' })).toBe('HTTP —');
  });

  it('多次出现全部替换', () => {
    expect(fillTemplate('{a} {a}', { a: 'x' })).toBe('x x');
  });

  it('无占位符原样返回', () => {
    expect(fillTemplate('plain', { x: 1 })).toBe('plain');
  });
});

describe('presentError', () => {
  it('填充上下文', () => {
    const presented = presentError(new AppError('GVH-E-10', { status: 404 }));
    expect(presented.code).toBe('GVH-E-10');
    expect(presented.title).toBe('视频链接已失效');
    expect(presented.message).toBe('视频链接已失效（HTTP 404）');
    expect(presented.actions).toEqual(['retry', 'copy_url']);
    expect(presented.retryable).toBe(true);
  });

  it('GVH-E-20 三个变体', () => {
    expect(presentError(new AppError('GVH-E-20', { variant: 'empty' })).message).toBe(
      '请输入 GitHub 仓库地址或文件链接',
    );
    expect(presentError(new AppError('GVH-E-20', { variant: 'not_github' })).message).toContain(
      'github.com',
    );
    expect(presentError(new AppError('GVH-E-20', { variant: 'bad_protocol' })).message).toContain(
      'github.com',
    );
    expect(getE20Message('empty')).toBe('请输入 GitHub 仓库地址或文件链接');
  });

  it('GVH-E-20 无变体时用默认模板', () => {
    expect(presentError(new AppError('GVH-E-20')).message).toContain('github.com');
  });

  it('E-07 计数填充', () => {
    const presented = presentError(new AppError('GVH-E-07', { total: 10, count: 3 }));
    expect(presented.message).toBe('共 10 个视频，其中 3 个因配置不完整被跳过');
  });

  it('E-03 resetTime 填充', () => {
    const presented = presentError(new AppError('GVH-E-03', { resetAt: '2026-01-01T00:00:00Z' }));
    expect(presented.message).toContain('—');
  });

  it('E-12 container 填充', () => {
    const presented = presentError(new AppError('GVH-E-12', { container: 'MKV' }));
    expect(presented.message).toContain('MKV');
    expect(presented.message).toContain('MP4(H.264) 或 WebM');
  });

  it('presented.actions 为新数组（不共享引用）', () => {
    const error = new AppError('GVH-E-01');
    const a = presentError(error);
    const b = presentError(error);
    expect(a.actions).not.toBe(b.actions);
    expect(a.actions).toEqual(b.actions);
  });
});

describe('AppError', () => {
  it('构造与字段', () => {
    const error = new AppError('GVH-E-04', { url: 'https://x' }, { httpStatus: 404 });
    expect(error.code).toBe('GVH-E-04');
    expect(error.retryable).toBe(true);
    expect(error.httpStatus).toBe(404);
    expect(error.context['url']).toBe('https://x');
    expect(error.name).toBe('AppError');
  });

  it('context 冻结', () => {
    const error = new AppError('GVH-E-01', { a: 1 });
    expect(Object.isFrozen(error.context)).toBe(true);
  });

  it('AppError.is 判定', () => {
    expect(AppError.is(new AppError('GVH-E-01'))).toBe(true);
    expect(AppError.is(new Error('x'))).toBe(false);
    expect(AppError.is(null)).toBe(false);
  });

  it('AppError.from 包装', () => {
    const fromApp = AppError.from(new AppError('GVH-E-05'));
    expect(fromApp.code).toBe('GVH-E-05');

    const fromError = AppError.from(new Error('boom'));
    expect(fromError.code).toBe('GVH-E-00');
    expect(fromError.context['originalMessage']).toBe('boom');

    const fromUnknown = AppError.from('str');
    expect(fromUnknown.code).toBe('GVH-E-00');

    const withFallback = AppError.from(new Error('x'), 'GVH-E-13');
    expect(withFallback.code).toBe('GVH-E-13');
  });

  it('toDiagnosticString 仅含错误码/平台/浏览器/时间/源 URL', () => {
    const error = new AppError('GVH-E-10', { url: 'https://x/a.mp4', secret: 'PII' });
    const diag = error.toDiagnosticString(getEnvInfo());
    expect(diag).toContain('GVH-E-10');
    expect(diag).toContain('https://x/a.mp4');
    expect(diag).not.toContain('PII');
    expect(diag).toContain('时间:');
  });

  it('message 面向开发者（不含用户文案）', () => {
    const error = new AppError('GVH-E-10');
    expect(error.message).toBe('[GVH-E-10] application error GVH-E-10');
  });
});

describe('STATUS_LABELS', () => {
  it('6 态全覆盖', () => {
    for (const status of VIDEO_STATUSES) {
      expect(typeof STATUS_LABELS[status]).toBe('string');
      expect(STATUS_LABELS[status].length).toBeGreaterThan(0);
      expect(STATUS_TONES[status]).toBeTruthy();
    }
  });

  it('文案与 PRD 一致', () => {
    expect(STATUS_LABELS.unknown).toBe('未验证');
    expect(STATUS_LABELS.playable).toBe('可播放');
    expect(STATUS_LABELS.link_broken).toBe('链接失效');
    expect(STATUS_LABELS.format_incompatible).toBe('格式不兼容');
    expect(STATUS_LABELS.cors_blocked).toBe('跨域限制');
    expect(STATUS_LABELS.lfs_unavailable).toBe('LFS 文件');
  });
});
