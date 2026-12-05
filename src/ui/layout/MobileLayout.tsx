import type { ReactNode } from 'react';

/** 底部导航高度（px），用于列表区下内边距 */
const BOTTOM_NAV_HEIGHT = 56;

export interface MobileLayoutProps {
  /** 顶部栏节点（sticky） */
  topBar: ReactNode;
  /** 列表区节点 */
  children: ReactNode;
  /** 底部导航节点（fixed） */
  bottomNav: ReactNode;
}

/**
 * 安卓端静态结构。
 *
 * **硬约束**：
 * - **不做条件渲染**，仅提供结构与 className（`flex md:hidden`）
 * - 列表区下内边距 = `56px + safe-bottom + 16px`（避开固定底部导航）
 * - 整页滚动（`overflow-y-auto`）
 *
 * @param props 三个区域节点
 */
export function MobileLayout({
  topBar,
  children,
  bottomNav,
}: MobileLayoutProps): ReactNode {
  return (
    <div className="flex min-h-full w-full flex-col md:hidden">
      {topBar}
      <main
        className="flex-1 overflow-x-hidden overflow-y-auto"
        style={{
          paddingBottom: `calc(${BOTTOM_NAV_HEIGHT}px + var(--safe-bottom) + 16px)`,
        }}
      >
        {children}
      </main>
      {bottomNav}
    </div>
  );
}
