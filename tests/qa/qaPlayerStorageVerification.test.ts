/**
 * QA 独立验证 —— 播放器 / 存储 / 无障碍的边界行为。
 *
 * 覆盖工程师测试未触及或断言过弱的路径：
 * 1. `formatDuration` 的 NaN / Infinity / 负数 / 超大值 / 小数边界（AC-87「绝不出现 NaN」）。
 * 2. `formatTimePair` 的 `aria-valuetext` 格式（`mm:ss / mm:ss`，未知为 `--:--`）。
 * 3. `STORAGE_KEYS` 全部为 `gvh.` 前缀（AC-91）。
 * 4. 存储容量上限常量与 AC-91 的 <100KB 一致。
 * 5. `computeGridLayout` 在 320px 最小宽度不破版（AC-74）。
 *
 * @module tests/qa/qaPlayerStorageVerification.test
 */

import { describe, expect, it } from 'vitest';

import { formatDuration, formatTimePair } from '@/ui/common/primitives';
import {
  STORAGE_KEYS,
  STORAGE_PREFIX,
  MAX_STORAGE_BYTES,
} from '@/config/constants';
import { computeGridLayout } from '@/ui/list/VideoGrid';

// ════════════════════════════════════════════════════════════════
// 1. formatDuration 边界（AC-87：绝不出现 NaN）
// ════════════════════════════════════════════════════════════════

describe('QA-PLAY-01 formatDuration 边界值绝不产生 NaN / Infinity', () => {
  const INVALID_INPUTS: ReadonlyArray<{ label: string; value: number | null | undefined }> = [
    { label: 'null', value: null },
    { label: 'undefined', value: undefined },
    { label: 'NaN', value: Number.NaN },
    { label: 'Infinity', value: Number.POSITIVE_INFINITY },
    { label: '-Infinity', value: Number.NEGATIVE_INFINITY },
    { label: '负数 -1', value: -1 },
    { label: '负数 -0.5', value: -0.5 },
  ];

  for (const { label, value } of INVALID_INPUTS) {
    it(`${label} → 「--:--」，不含 NaN / Infinity / undefined`, () => {
      const result = formatDuration(value);
      expect(result).toBe('--:--');
      expect(result).not.toContain('NaN');
      expect(result).not.toContain('Infinity');
      expect(result).not.toContain('undefined');
    });
  }

  const VALID_INPUTS: ReadonlyArray<{ label: string; value: number; expected: string }> = [
    { label: '0', value: 0, expected: '00:00' },
    { label: '1', value: 1, expected: '00:01' },
    { label: '59', value: 59, expected: '00:59' },
    { label: '60', value: 60, expected: '01:00' },
    { label: '3599', value: 3599, expected: '59:59' },
    { label: '3600', value: 3600, expected: '1:00:00' },
    { label: '3661', value: 3661, expected: '1:01:01' },
    { label: '86399', value: 86399, expected: '23:59:59' },
    // 小数向下取整
    { label: '59.9', value: 59.9, expected: '00:59' },
    { label: '0.4', value: 0.4, expected: '00:00' },
    // 超大值不崩
    { label: '359999', value: 359999, expected: '99:59:59' },
  ];

  for (const { label, value, expected } of VALID_INPUTS) {
    it(`${label} → ${expected}`, () => {
      expect(formatDuration(value)).toBe(expected);
    });
  }
});

// ════════════════════════════════════════════════════════════════
// 2. aria-valuetext 格式（AC-87）
// ════════════════════════════════════════════════════════════════

describe('QA-A11Y-01 formatTimePair 的 aria-valuetext 格式', () => {
  /** AC-87 规定：`mm:ss / mm:ss`；时长未知时为 `--:-- / --:--` */
  const PATTERN = /^(\d{1,2}:\d{2}(:\d{2})?|--:--) \/ (\d{1,2}:\d{2}(:\d{2})?|--:--)$/;

  const CASES: ReadonlyArray<{ label: string; current: number; duration: number | null }> = [
    { label: '正常', current: 30, duration: 120 },
    { label: '时长未知', current: 30, duration: null },
    { label: '两者皆未知', current: Number.NaN, duration: null },
    { label: 'current 为 NaN', current: Number.NaN, duration: 120 },
    { label: 'duration 为 Infinity', current: 30, duration: Number.POSITIVE_INFINITY },
    { label: '超过 1 小时', current: 3700, duration: 7200 },
    { label: '零值', current: 0, duration: 0 },
  ];

  for (const { label, current, duration } of CASES) {
    it(`${label}：符合 aria-valuetext 格式且不含 NaN`, () => {
      const result = formatTimePair(current, duration);
      expect(result).not.toContain('NaN');
      expect(result).not.toContain('Infinity');
      expect(result).not.toContain('undefined');
      expect(result).toMatch(PATTERN);
    });
  }

  it('时长未知时右侧为 --:--（当前时间已知则左侧正常显示）', () => {
    // QA 建模修正：初版断言 `formatTimePair(30, null) === '--:-- / --:--'` 有误 ——
    // current=30 是已知值，应正常显示为 00:30；只有 duration 未知才显示 --:--。
    const result = formatTimePair(30, null);
    expect(result).toBe('00:30 / --:--');
  });

  it('当前时间与时长都未知时两侧均为 --:--', () => {
    expect(formatTimePair(null, null)).toBe('--:-- / --:--');
    expect(formatTimePair(Number.NaN, Number.NaN)).toBe('--:-- / --:--');
  });
});

// ════════════════════════════════════════════════════════════════
// 3. localStorage 键前缀（AC-91）
// ════════════════════════════════════════════════════════════════

describe('QA-STORE-01 所有存储键均为 gvh. 前缀（AC-91）', () => {
  it('STORAGE_PREFIX 为 gvh.', () => {
    expect(STORAGE_PREFIX).toBe('gvh.');
  });

  it('STORAGE_KEYS 的每个键都以 gvh. 开头', () => {
    const keys = Object.values(STORAGE_KEYS);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(key.startsWith('gvh.')).toBe(true);
    }
  });

  it('MAX_STORAGE_BYTES 等于 100KB（AC-91 上限）', () => {
    expect(MAX_STORAGE_BYTES).toBe(100 * 1024);
  });
});

// ════════════════════════════════════════════════════════════════
// 4. 320px 最小宽度不破版（AC-74）
// ════════════════════════════════════════════════════════════════

describe('QA-LAYOUT-02 320px 最小宽度不破版（AC-74）', () => {
  it('安卓 320px 网格：卡片宽 + 间距不超过容器宽', () => {
    const width = 320;
    const layout = computeGridLayout(width, false, false);
    const totalWidth = layout.cardWidth * layout.lanes + layout.gap * (layout.lanes - 1);
    expect(totalWidth).toBeLessThanOrEqual(width);
    expect(layout.lanes).toBeGreaterThanOrEqual(1);
    expect(layout.cardWidth).toBeGreaterThan(0);
  });

  it('安卓 320px 横向列表模式：单列且宽度等于容器宽', () => {
    const layout = computeGridLayout(320, false, true);
    expect(layout.lanes).toBe(1);
    expect(layout.cardWidth).toBe(320);
  });

  it('安卓各宽度下卡片宽均 ≥162px（可读性下限）', () => {
    for (const width of [320, 360, 390, 412, 480, 600]) {
      const layout = computeGridLayout(width, false, false);
      expect(layout.cardWidth).toBeGreaterThanOrEqual(162);
    }
  });

  it('桌面极窄容器（<248px）退化为 1 列而非 0 列或负数', () => {
    for (const width of [100, 200, 247]) {
      const layout = computeGridLayout(width, true, false);
      expect(layout.lanes).toBe(1);
      expect(layout.cardWidth).toBeGreaterThan(0);
    }
  });

  it('行高恒为正（cardHeight = rowHeight - gap > 0）', () => {
    for (const width of [320, 360, 768, 1024, 1440]) {
      for (const isDesktop of [true, false]) {
        for (const isListMode of [true, false]) {
          const layout = computeGridLayout(width, isDesktop, isListMode);
          expect(layout.rowHeight).toBeGreaterThan(0);
          expect(layout.cardHeight).toBeGreaterThan(0);
          expect(layout.gap).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});
