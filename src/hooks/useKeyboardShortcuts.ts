import { useEffect, useRef } from 'react';

/** 单个快捷键定义 */
export interface ShortcutDefinition {
  /** 键名（小写），如 `'k'` / `'/'` / `' '`；与 `event.key` 比较 */
  key: string;
  /** 是否要求 Ctrl/Cmd 同时按下 */
  withModifier?: boolean;
  /** 是否要求 Shift 同时按下 */
  withShift?: boolean;
  /** 触发时的回调 */
  onTrigger: () => void;
  /** 是否阻止浏览器默认行为（默认 true） */
  preventDefault?: boolean;
}

export interface UseKeyboardShortcutsOptions {
  /** 快捷键列表 */
  shortcuts: readonly ShortcutDefinition[];
  /** 是否启用（安卓端传 false） */
  enabled?: boolean;
}

/**
 * 判断当前焦点是否落在可编辑元素上。
 *
 * 输入框聚焦时快捷键必须失效，否则用户打字会触发播放控制（架构 §5.10）。
 */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

/**
 * 桌面端全局快捷键。
 *
 * **约束（架构 §5.10）**：
 * - 输入框 / 文本域 / contenteditable 聚焦时**一律不触发**
 * - `enabled === false` 时不注册监听（安卓端不启用）
 * - 默认 `preventDefault`，避免空格滚动页面、`/` 触发浏览器快速查找
 *
 * @param options 快捷键定义与启用开关
 */
export function useKeyboardShortcuts({
  shortcuts,
  enabled = true,
}: UseKeyboardShortcutsOptions): void {
  // 用 ref 持有最新 shortcuts，避免因数组引用变化反复注册/注销监听器
  const shortcutsRef = useRef<readonly ShortcutDefinition[]>(shortcuts);
  shortcutsRef.current = shortcuts;

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }
      if (event.altKey) {
        return;
      }

      const pressedKey = event.key.toLowerCase();
      const hasModifier = event.ctrlKey || event.metaKey;

      for (const shortcut of shortcutsRef.current) {
        if (shortcut.key.toLowerCase() !== pressedKey) {
          continue;
        }
        const wantsModifier = shortcut.withModifier === true;
        if (wantsModifier !== hasModifier) {
          continue;
        }
        const wantsShift = shortcut.withShift === true;
        if (wantsShift !== event.shiftKey) {
          continue;
        }

        if (shortcut.preventDefault !== false) {
          event.preventDefault();
        }
        shortcut.onTrigger();
        // 同一次按键只触发一个快捷键，避免组合冲突
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled]);
}
