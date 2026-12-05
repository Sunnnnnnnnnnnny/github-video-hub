/**
 * QA 独立验证 —— 错误码完整性与可执行动作（IT-033 缺口补齐）。
 *
 * **背景（QA 发现的覆盖缺口）**：
 * `docs/05-test-plan.md` §12.15 把 **IT-033「21 条错误码各有可执行动作」** 列为
 * 8 项高风险前置项之一，并称「IT-033 是错误文案完整性的总闸」。
 * 但 QA 核查 `tests/integration/*.test.tsx` 后确认：**该用例不存在**。
 * `tests/unit/errorCatalog.test.ts` 只对 5 个错误码（E-00/E-01/E-03/E-04/E-…）
 * 做了 `actions` 精确断言，其余 16 条**没有任何 actions 断言**。
 *
 * 本文件补齐这条总闸：
 * 1. 21 条错误码（E-00~E-20）全部存在且字段齐全。
 * 2. **每条至少有 1 个可执行动作**（PRD §8.2.4 硬要求）。
 * 3. 每个动作都有非空中文标签（用户可见）。
 * 4. `retry` 动作与 `retryable` 标志一致（不出现「有重试按钮但不可重试」）。
 * 5. 私有仓库类错误（E-05）**不得**提供 `retry`（AC-55 反向断言）。
 * 6. 用户可见文案非空、不含未填充的 `{placeholder}`、不含 `undefined`/`NaN`。
 *
 * @module tests/qa/qaErrorCatalogVerification.test
 */

import { describe, expect, it } from 'vitest';

import {
  ERROR_CATALOG,
  ERROR_ACTION_LABELS,
  getE20Message,
  getErrorSpec,
  presentError,
  fillTemplate,
} from '@/error/errorCatalog';
import type { ErrorCode, ErrorAction } from '@/domain/types';
import { AppError } from '@/error/errors';

/** PRD §8.1 的 21 条错误码（E-00~E-20） */
const ALL_CODES: readonly ErrorCode[] = [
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
];

describe('QA-ERR-01 21 条错误码全部存在（PRD §8.1）', () => {
  it('目录恰好含 21 条', () => {
    expect(Object.keys(ERROR_CATALOG)).toHaveLength(21);
  });

  for (const code of ALL_CODES) {
    it(`${code} 存在于目录中`, () => {
      expect(ERROR_CATALOG[code]).toBeDefined();
      expect(getErrorSpec(code)).toBeDefined();
    });
  }
});

describe('QA-ERR-02 每条错误码至少 1 个可执行动作（IT-033 总闸）', () => {
  for (const code of ALL_CODES) {
    it(`${code} 至少有 1 个动作，且全部有中文标签`, () => {
      const spec = getErrorSpec(code);
      // PRD §8.2.4：每条错误必须给用户至少一个可执行动作
      expect(spec.actions.length).toBeGreaterThanOrEqual(1);

      for (const action of spec.actions) {
        const label = ERROR_ACTION_LABELS[action as ErrorAction];
        expect(label, `${code} 的动作 ${action} 缺少中文标签`).toBeTruthy();
        expect(label.trim().length).toBeGreaterThan(0);
      }
    });
  }
});

describe('QA-ERR-03 字段完整性与类型正确', () => {
  for (const code of ALL_CODES) {
    it(`${code} 字段齐全（title / messageTemplate / actions / retryable / autoRetry / severity / presentation）`, () => {
      const spec = getErrorSpec(code);
      expect(spec.code).toBe(code);
      expect(typeof spec.title).toBe('string');
      expect(spec.title.trim().length).toBeGreaterThan(0);
      expect(typeof spec.messageTemplate).toBe('string');
      expect(spec.messageTemplate.trim().length).toBeGreaterThan(0);
      expect(Array.isArray(spec.actions)).toBe(true);
      expect(typeof spec.retryable).toBe('boolean');
      expect(typeof spec.autoRetry).toBe('boolean');
      expect(['error', 'warning', 'info']).toContain(spec.severity);
      // ErrorPresentation = 'toast' | 'inline' | 'badge' | 'dialog' | 'none'
      expect(['toast', 'inline', 'badge', 'dialog', 'none']).toContain(spec.presentation);
    });
  }
});

describe('QA-ERR-04 retry 动作与 retryable 标志一致性', () => {
  /**
   * **QA 建模修正（2026-12-05）**：初版断言「有 retry 动作 ⟺ retryable === true」，
   * 但 PRD §8.1 明确 **E-16 `retryable: true` 而动作是「查看解析详情」/「换源」**
   * （无「重试」按钮）。`retryable` 在 `src/error/errors.ts` 中驱动的是
   * `AppError.retryable`（自动重试语义），**不保证** UI 一定有「重试」按钮。
   * 故本组改为断言 PRD 的真实不变量：
   * ① `retryable === true` 的错误码必须**至少**提供 1 个「改变状态」的动作
   *    （不能只有 `dismiss`，否则用户无路可走）；
   * ② 有 `retry` 动作的错误码必须 `retryable === true`（不能给了按钮却不支持重试）。
   */
  const STATE_CHANGING_ACTIONS: readonly ErrorAction[] = [
    'retry',
    'copy_url',
    'copy_source_url',
    'delete_source',
    'view_detail',
    'view_rejected',
    'load_sample',
    'manage_sources',
    'check_link',
    'view_supported_formats',
  ];

  for (const code of ALL_CODES) {
    it(`${code}：retryable=true 时必须提供至少 1 个改变状态的动作`, () => {
      const spec = getErrorSpec(code);
      if (!spec.retryable) return;
      const hasStateChanging = spec.actions.some((a) =>
        STATE_CHANGING_ACTIONS.includes(a as ErrorAction),
      );
      expect(hasStateChanging, `${code} 可重试却只有 dismiss 类动作`).toBe(true);
    });

    it(`${code}：有 retry 动作则 retryable 必须为 true`, () => {
      const spec = getErrorSpec(code);
      if (!spec.actions.includes('retry' as ErrorAction)) return;
      expect(spec.retryable).toBe(true);
    });
  }

  it('autoRetry 仅 E-01 / E-02（网络类，架构 §6.3）', () => {
    const autoRetryCodes = ALL_CODES.filter((c) => getErrorSpec(c).autoRetry);
    expect(autoRetryCodes.sort()).toEqual(['GVH-E-01', 'GVH-E-02']);
  });

  it('autoRetry 为 true 的错误码必须同时 retryable（不自动重试不可重试的错误）', () => {
    for (const code of ALL_CODES) {
      const spec = getErrorSpec(code);
      if (spec.autoRetry) {
        expect(spec.retryable).toBe(true);
      }
    }
  });
});

describe('QA-ERR-05 AC-55 私有仓库无重试按钮（反向断言）', () => {
  it('GVH-E-05（私有仓库）不提供 retry 动作', () => {
    const spec = getErrorSpec('GVH-E-05');
    expect(spec.actions).not.toContain('retry');
    expect(spec.retryable).toBe(false);
    expect(spec.autoRetry).toBe(false);
  });
});

describe('QA-ERR-06 用户可见文案质量', () => {
  for (const code of ALL_CODES) {
    it(`${code} 呈现文案非空、无未填充占位符、无 undefined/NaN`, () => {
      const presented = presentError(new AppError(code, {}));
      const text = `${presented.title}｜${presented.message}`;

      expect(text.trim().length).toBeGreaterThan(0);
      // 不得残留 {placeholder}
      expect(text).not.toMatch(/\{[a-zA-Z_][a-zA-Z0-9_]*\}/);
      // 不得出现 JS 泄漏
      expect(text).not.toContain('undefined');
      expect(text).not.toContain('NaN');
      expect(text).not.toContain('[object Object]');
      expect(text).not.toContain('null');
    });
  }

  it('fillTemplate 缺失占位符替换为「—」而非 undefined', () => {
    const result = fillTemplate('仓库 {owner}/{repo} 加载失败', {});
    expect(result).not.toContain('undefined');
    expect(result).toContain('—');
  });

  it('presentError 的 actions 为新数组（不共享目录引用，防运行时污染）', () => {
    const a = presentError(new AppError('GVH-E-01'));
    const b = presentError(new AppError('GVH-E-01'));
    expect(a.actions).not.toBe(b.actions);
    expect(a.actions).toEqual(b.actions);
  });
});

describe('QA-ERR-07 E-20 的上下文变体（PRD §8.1）', () => {
  /**
   * **QA 建模修正（2026-12-05）**：`E20_VARIANT_MESSAGES` 是**模块私有常量**（未 export），
   * 初版测试直接 import 导致 `Object.keys(undefined)` 报错。改用已导出的
   * `getE20Message(variant)` 访问器 + `E20Variant` 类型。
   *
   * **同时记录一个源码观察（QA-O-01，非缺陷）**：`E20Variant` 只有 3 个变体
   * （`empty` / `not_github` / `bad_protocol`），而 `docs/05-test-plan.md` §3.3
   * 标题写「`GVH-E-20` 的 **5** 个上下文变体」。且 `not_github` 与 `bad_protocol`
   * 的文案**完全相同**，用户无法区分两类错误。需产品/架构确认是文档过期还是实现缺失。
   */
  const VARIANTS = ['empty', 'not_github', 'bad_protocol'] as const;

  it('GVH-E-20 的 3 个变体都有非空文案', () => {
    for (const variant of VARIANTS) {
      const msg = getE20Message(variant);
      expect(typeof msg).toBe('string');
      expect(msg.trim().length).toBeGreaterThan(0);
    }
  });

  it('每个变体都能被 presentError 正确选取', () => {
    for (const variant of VARIANTS) {
      const presented = presentError(new AppError('GVH-E-20', { variant }));
      expect(presented.message).toBe(getE20Message(variant));
    }
  });

  it('无变体上下文时回退默认模板，不抛错', () => {
    expect(() => presentError(new AppError('GVH-E-20', {}))).not.toThrow();
    const presented = presentError(new AppError('GVH-E-20', {}));
    expect(presented.message.trim().length).toBeGreaterThan(0);
  });

  it('未知变体回退默认模板（不泄漏 undefined）', () => {
    const presented = presentError(new AppError('GVH-E-20', { variant: 'not-a-real-variant' }));
    expect(presented.message).not.toContain('undefined');
    expect(presented.message.trim().length).toBeGreaterThan(0);
  });
});
