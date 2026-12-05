import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

/** 桌面端播放器面板宽度（px） */
export const PLAYER_PANEL_WIDTH = 480;

export interface AppShellProps {
  /**
   * 桌面侧边栏。
   *
   * 响应式显隐（`hidden md:flex`）由 `Sidebar` 自身承担，
   * 本组件**不再额外包一层 wrapper**，避免多出 DOM 节点。
   */
  sidebar?: ReactNode;
  /** 安卓顶部栏（响应式 `md:hidden` 由 `TopBar` 自身承担） */
  topBar?: ReactNode;
  /** 安卓底部导航（响应式 `md:hidden` 由本组件的 wrapper 承担，见渲染处） */
  bottomNav?: ReactNode;
  /**
   * ★ **列表区：全局唯一实例**。
   *
   * **硬约束（架构 §5.2 / §5.8）**：列表 `<main>` 只能有一个实例。
   * 早期实现把列表区分别塞进 `desktop` / `mobile` 两个整块 prop，
   * 导致 `DesktopLayout` 与 `MobileLayout` **各渲染一份** ——
   * 实测 `getByTestId('video-grid').count() === 2`，违反单实例约束，
   * 并连带 E2E strict mode violation 与 DOM 预算翻倍。
   *
   * 改为独立槽位后：桌面是 `[sidebar][list][player]`、
   * 安卓是 `[topBar][list][bottomNav]`，**跨断点只靠 CSS 换位置、绝不卸载**
   * （卸载会丢失滚动位置与播放进度，AC-78/79）。
   */
  listArea?: ReactNode;
  /**
   * 唯一 `<PlayerHost>` 实例。
   *
   * **硬约束（D-07）**：`<PlayerHost>` 与 `<video>` **全局唯一**，
   * 由本组件只渲染一次。桌面端作为右侧面板参与根 flex 行；
   * 安卓端作为全屏播放页（`fixed inset-0`）。
   * 两个形态用 **CSS 显隐**切换，**绝不条件渲染** ——
   * 卸载子树会丢失播放进度与滚动位置（AC-78/79）。
   */
  playerHost: ReactNode;
  /** Toast 队列节点 */
  toastHost: ReactNode;
  /** 安卓端是否显示全屏播放页（CSS 显隐，不卸载） */
  playerOverlayVisible: boolean;
  /** 软键盘是否弹出（BottomNav 据此隐藏） */
  keyboardOpen: boolean;
  /** 额外 className */
  className?: string;

  /**
   * @deprecated 过渡期保留：`App.tsx` 迁移到 `listArea` 单实例后请移除。
   * 传入 `listArea` 时本 prop 被忽略。
   *
   * **v1.0 有意保留，v1.1 清理**（主理人裁决）：E2E 刚全绿，此时动布局层结构
   * 会引入不必要的回归风险。保留它不是遗留垃圾 —— 是为了让仍在传
   * `desktop` / `mobile` 的调用方不至于立刻构建失败。
   */
  desktop?: ReactNode;
  /**
   * @deprecated 过渡期保留：`App.tsx` 迁移到 `listArea` 单实例后请移除。
   * 传入 `listArea` 时本 prop 被忽略。
   *
   * **v1.0 有意保留，v1.1 清理**（主理人裁决），理由同 `desktop`。
   */
  mobile?: ReactNode;
}

/**
 * 顶层容器。
 *
 * **硬约束**：
 * - `h-dvh`（**禁用 `100vh`**，架构 §5.6）
 * - 安全区：`padding-left/right: var(--safe-left/right)`（横屏刘海侧）
 * - 软键盘：监听 `visualViewport`，键盘弹出时写 `--gvh-kb-inset`
 * - 列表区**只渲染一次**，跨断点靠 CSS 换位置（架构 §5.2 / §5.8）
 * - 播放器只渲染一次，靠 CSS 在「桌面右侧面板」与「安卓全屏页」之间切换
 *
 * @param props 外壳槽位、唯一列表槽、唯一播放器与 Toast
 */
export function AppShell({
  sidebar,
  topBar,
  bottomNav,
  listArea,
  playerHost,
  toastHost,
  playerOverlayVisible,
  keyboardOpen,
  className = '',
  desktop,
  mobile,
}: AppShellProps): ReactNode {
  const [kbInset, setKbInset] = useState(0);

  // 软键盘内边距：键盘弹出时把可视区高度差写入 CSS 变量（架构 §5.7）
  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null || viewport === undefined) {
      return;
    }

    const updateInset = (): void => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setKbInset(inset);
      document.documentElement.style.setProperty('--gvh-kb-inset', `${inset}px`);
    };

    updateInset();
    viewport.addEventListener('resize', updateInset);
    viewport.addEventListener('scroll', updateInset);

    return () => {
      viewport.removeEventListener('resize', updateInset);
      viewport.removeEventListener('scroll', updateInset);
      document.documentElement.style.removeProperty('--gvh-kb-inset');
    };
  }, []);

  // 单实例模式：提供了 listArea 槽位
  const useSingleList = listArea !== undefined;

  return (
    <div
      data-kb={keyboardOpen ? 'open' : undefined}
      className={`flex h-dvh w-full overflow-hidden bg-[var(--gvh-bg)] text-[16px] text-[var(--gvh-text)] ${className}`.trim()}
      style={{
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      {useSingleList ? (
        <>
          {/* 桌面侧边栏：响应式显隐由 Sidebar 自身 class 承担 */}
          {sidebar}

          <div className="flex min-w-0 flex-1 flex-col">
            {/* 安卓顶部栏：响应式显隐由 TopBar 自身 class 承担 */}
            {topBar}

            {/*
              ★ 唯一列表 <main> 实例。
              桌面：flex 列 + overflow-hidden（VideoGrid 内部独立滚动）
              安卓：底部留出 fixed 底部导航的空间（md:pb-0 取消）
            */}
            <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden pb-[calc(56px+var(--safe-bottom)+16px)] md:pb-0">
              {listArea}
            </main>

            {/*
              安卓底部导航：自身是 `fixed inset-x-0 bottom-0`，
              用 md:hidden wrapper 控制显隐（不卸载，保住导航状态）。
            */}
            {bottomNav !== undefined ? (
              <div className="md:hidden">{bottomNav}</div>
            ) : null}
          </div>
        </>
      ) : (
        <>
          {/* 过渡期旧结构：desktop / mobile 各渲染一份列表（双挂载，待 App.tsx 迁移） */}
          {desktop}
          {mobile}
        </>
      )}

      {/*
        唯一 PlayerHost 实例。
        - 桌面（md+）：参与根 flex 行，宽度**由 PlayerHost 自身决定**
          （展开 `md:w-[480px]` / 折叠 `w-12`）
        - 安卓：fixed 全屏播放页；playerOverlayVisible=false 时用 `hidden` 隐藏
          （CSS 显隐，DOM 保持挂载 → 播放进度与滚动位置不丢失）

        ## 为什么内层不再写死 `md:w-[480px]`（修复 P0）

        原实现内层恒为 `md:w-[480px]`。即使 `PlayerHost` 折叠成 `w-12`(48px)，
        **那 480px 仍被外层占着** → 列表区维持 696px，导致：
        - AC-72 第二条判定（折叠态 ≥776px → ≥3 列）**永远无法满足**
        - `E2E-D-02`「折叠后列表区必须变宽」恒不成立

        改为 `md:w-auto`：桌面宽度完全交给 `PlayerHost`（它才知道 `panelCollapsed`），
        无需把 `panelCollapsed` 提升到 `AppShell`（那样要改 `App.tsx`）。
        移动端仍是 `w-full`（配合外层 `fixed inset-0` 铺满）。
      */}
      <div
        className={`z-[40] shrink-0 bg-[var(--gvh-bg)] md:static md:z-auto md:block ${
          playerOverlayVisible ? 'fixed inset-0 block' : 'fixed inset-0 hidden'
        }`}
        style={{ ['--gvh-player-width' as string]: `${PLAYER_PANEL_WIDTH}px` }}
      >
        <div className="h-full w-full md:w-auto">{playerHost}</div>
      </div>

      {toastHost}

      {/* 软键盘内边距占位（仅安卓） */}
      <div aria-hidden="true" style={{ height: `${kbInset}px` }} className="md:hidden" />
    </div>
  );
}
