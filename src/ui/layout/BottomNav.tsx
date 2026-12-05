import { Folder, LayoutGrid, User } from 'lucide-react';
import type { ReactNode } from 'react';

import type { AppView } from '@/domain/types';

/** 底部导航文案常量 */
export const BOTTOM_NAV_LABELS = {
  ariaLabel: '主导航',
  list: '列表',
  sources: '源',
  me: '我的',
} as const;

interface NavItem {
  /** 目标视图 */
  view: AppView;
  /** 显示文字 */
  label: string;
  /** 22px 图标 */
  icon: ReactNode;
}

/** 3 项导航（UI 设计 §6.10） */
const NAV_ITEMS: readonly NavItem[] = [
  {
    view: 'list',
    label: BOTTOM_NAV_LABELS.list,
    icon: <LayoutGrid size={22} strokeWidth={2} aria-hidden="true" />,
  },
  {
    view: 'sources',
    label: BOTTOM_NAV_LABELS.sources,
    icon: <Folder size={22} strokeWidth={2} aria-hidden="true" />,
  },
  {
    view: 'me',
    label: BOTTOM_NAV_LABELS.me,
    icon: <User size={22} strokeWidth={2} aria-hidden="true" />,
  },
];

export interface BottomNavProps {
  /** 当前视图 */
  currentView: AppView;
  /** 切换视图 */
  onNavigate: (view: AppView) => void;
  /** 软键盘是否弹出（弹出时隐藏） */
  keyboardOpen?: boolean;
}

/**
 * 安卓底部导航（3 项）。
 *
 * **硬约束**：
 * - `fixed bottom-0`，高 56px + `padding-bottom: var(--safe-bottom)`
 * - 每项 `flex-1`（宽 = 视口宽/3），`min-h-[44px]`
 * - 当前项 `aria-current="page"` + 顶部 2px 品牌色指示条
 * - 软键盘弹出（`data-kb="open"`）时隐藏；横屏（`max-h-[479px]`）时隐藏
 * - focus-visible 用**内嵌**焦点环（外扩会被视口裁切）
 *
 * @param props 当前视图与导航回调
 */
export function BottomNav({
  currentView,
  onNavigate,
  keyboardOpen = false,
}: BottomNavProps): ReactNode {
  return (
    <nav
      aria-label={BOTTOM_NAV_LABELS.ariaLabel}
      data-kb={keyboardOpen ? 'open' : undefined}
      className="fixed inset-x-0 bottom-0 z-[20] flex border-t border-[var(--gvh-border)] bg-[var(--gvh-surface)] pb-[var(--safe-bottom)] data-[kb=open]:hidden max-[479px]:[@media_(orientation:landscape)]:hidden"
    >
      {NAV_ITEMS.map((item) => {
        const isCurrent = item.view === currentView;
        return (
          <button
            key={item.view}
            type="button"
            aria-current={isCurrent ? 'page' : undefined}
            onClick={() => onNavigate(item.view)}
            className={`relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 active:bg-[var(--gvh-surface-3)] focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring-inset)] ${
              isCurrent
                ? 'text-[var(--gvh-brand)]'
                : 'text-[var(--gvh-text-muted)]'
            }`}
          >
            {/* 顶部 2px 指示条（宽 24px 居中） */}
            {isCurrent ? (
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-0 h-[2px] w-6 -translate-x-1/2 bg-[var(--gvh-brand)]"
              />
            ) : null}
            {item.icon}
            <span className="text-[12px] leading-[16px]">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
