import type { ReactNode } from 'react';

export interface DesktopLayoutProps {
  /** 侧边栏节点 */
  sidebar: ReactNode;
  /** 列表区节点 */
  children: ReactNode;
}

/**
 * 桌面端静态结构。
 *
 * **硬约束**：
 * - **不做条件渲染**，仅提供结构与 className（`hidden md:flex`）
 * - **不渲染 `<PlayerHost>`** —— 唯一实例由 `AppShell` 渲染（架构 §4.23 D-07）
 * - 列表区 `flex-1 min-w-0` 独立滚动
 *
 * @param props 侧边栏与列表区节点
 */
export function DesktopLayout({ sidebar, children }: DesktopLayoutProps): ReactNode {
  return (
    <div className="hidden h-full min-w-0 flex-1 md:flex">
      {sidebar}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">{children}</main>
    </div>
  );
}
