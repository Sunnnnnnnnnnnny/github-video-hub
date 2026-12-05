import { useVirtualizer } from '@tanstack/react-virtual';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { VideoCard } from '@/ui/list/VideoCard';
import type { Video } from '@/domain/types';

/**
 * 网格布局规格（px）。
 *
 * **AC-72 裁决（主理人）**：判定改为「列表区容器宽 ≥680px 时 ≥3 列」。
 * 原因：1024px 视口下 264（侧栏）+ 480（播放器）后列表区仅 280px，
 * 物理上放不下 3 列（3 列至少需 752px）。折叠播放器面板后列表区可扩展到
 * 680px 以上，AC-72 的原始意图才能达成。
 */
export const GRID_SPEC = {
  /** 桌面卡片宽 */
  desktopCardWidth: 248,
  /** 桌面卡片高（含 gap） */
  desktopRowHeight: 232,
  /** 桌面列间距 */
  desktopGap: 16,
  /** 安卓网格卡片宽 */
  mobileCardWidth: 176,
  /** 安卓网格行高 */
  mobileRowHeight: 204,
  /** 安卓列表（横向卡片）行高 */
  mobileListRowHeight: 120,
  /** 安卓列间距 */
  mobileGap: 12,
  /**
   * AC-72 达标线：列表区容器宽 ≥776px 时必须 ≥3 列。
   *
   * **修正记录（QA-D-02）**：原裁决 680px 物理上不可达 ——
   * 3 列需 `3×248 + 2×16 = 776px`；压到 680px 需卡宽 216px，
   * 低于 UI 设计 §3.3 的 `minCardWidth 240`（内容需 231.5px）会破版。
   * 故达标线改为 776px，低于此值保持 2 列（这是正确行为，不是 bug）。
   */
  threeColumnMinWidth: 776,
  /** 同时渲染的卡片上限 */
  maxRenderedCards: 24,
} as const;

export interface GridLayout {
  /** 列数 */
  lanes: number;
  /** 卡片宽（px） */
  cardWidth: number;
  /** 行高（px，含 gap） */
  rowHeight: number;
  /** 列间距（px） */
  gap: number;
  /** 卡片高（px）= rowHeight - gap */
  cardHeight: number;
}

/**
 * 根据列表区容器宽度与呈现模式计算网格布局。
 *
 * @param containerWidth 列表区容器宽度（px）
 * @param isDesktop 是否桌面端
 * @param isListMode 是否为横向列表模式（安卓）
 * @returns 网格布局参数
 */
export function computeGridLayout(
  containerWidth: number,
  isDesktop: boolean,
  isListMode: boolean,
): GridLayout {
  if (isListMode) {
    // 横向列表模式：单列
    return {
      lanes: 1,
      cardWidth: containerWidth,
      rowHeight: GRID_SPEC.mobileListRowHeight,
      gap: GRID_SPEC.mobileGap,
      cardHeight: GRID_SPEC.mobileListRowHeight - GRID_SPEC.mobileGap,
    };
  }

  if (isDesktop) {
    const cardWidth = GRID_SPEC.desktopCardWidth;
    const gap = GRID_SPEC.desktopGap;
    const lanes = Math.max(1, Math.floor((containerWidth + gap) / (cardWidth + gap)));
    // AC-72 自检：达到 776px 达标线时必须 ≥3 列（防御性断言，供 QA 定位回归）
    if (containerWidth >= GRID_SPEC.threeColumnMinWidth && lanes < 3) {
      // 理论上不可达（776 = 3×248+2×16 恰好放得下 3 列）；
      // 若触发说明 desktopCardWidth / desktopGap 被改动过。
      console.warn(
        `[AC-72] 容器宽 ${containerWidth}px ≥ ${GRID_SPEC.threeColumnMinWidth}px 但仅 ${lanes} 列`,
      );
    }
    return {
      lanes,
      cardWidth,
      rowHeight: GRID_SPEC.desktopRowHeight,
      gap,
      cardHeight: GRID_SPEC.desktopRowHeight - gap,
    };
  }

  // 安卓网格：卡片宽自适应，最小 162
  const gap = GRID_SPEC.mobileGap;
  const maxLanes = 3;
  const minCardWidth = 162;
  const lanes = Math.max(
    1,
    Math.min(maxLanes, Math.floor((containerWidth + gap) / (minCardWidth + gap))),
  );
  const cardWidth = Math.max(
    minCardWidth,
    Math.floor((containerWidth - gap * (lanes - 1)) / lanes),
  );

  return {
    lanes,
    cardWidth,
    rowHeight: GRID_SPEC.mobileRowHeight,
    gap,
    cardHeight: GRID_SPEC.mobileRowHeight - gap,
  };
}

/**
 * 计算 overscan 行数。
 *
 * **硬约束（QA-D-03 修正）**：整体约束 `(visibleRows + overscan) * lanes ≤ 24`，
 * 即 `overscan = max(0, floor(24 / lanes) - visibleRows)`。
 *
 * **为什么去掉 `Math.max(1, …)` 下限**：原实现下限为 1，当 `lanes≥5` 时
 * `floor(24/5) - 4 = 0` 被抬成 1，导致 `5 列 × (4 可见 + 1 overscan) = 25 > 24`。
 * 下限 1 会在宽列数场景必然突破硬约束，故移除（允许 overscan 为 0）。
 *
 * @param lanes 列数
 * @param visibleRows 当前实际可见行数（按视口高度计算，非硬编码）
 * @returns overscan 行数（≥0）
 */
export function computeOverscan(lanes: number, visibleRows: number): number {
  const safeLanes = Math.max(1, lanes);
  return Math.max(
    0,
    Math.floor(GRID_SPEC.maxRenderedCards / safeLanes) - Math.max(0, visibleRows),
  );
}

/**
 * 计算允许渲染的最大行数（硬约束的兜底钳制）。
 *
 * 当视口高度使 `visibleRows * lanes > 24` 时（例如 5 列 + 超高视口），
 * 渲染窗口必须钳制到 `floor(24 / lanes)` 行，否则必然突破 AC-84 的 300 节点预算。
 *
 * @param lanes 列数
 * @returns 最大可渲染行数（≥1）
 */
export function computeMaxRows(lanes: number): number {
  return Math.max(1, Math.floor(GRID_SPEC.maxRenderedCards / Math.max(1, lanes)));
}

export interface VideoGridProps {
  /** 可见视频列表（引用稳定） */
  videos: readonly Video[];
  /** 列表区容器宽度（px） */
  containerWidth: number;
  /** 是否桌面端 */
  isDesktop: boolean;
  /** 是否横向列表模式 */
  isListMode: boolean;
  /** 当前播放视频 id */
  activeVideoId: string | null;
  /** 点击播放 */
  onPlay: (videoId: string) => void;
  /** 打开卡片操作菜单 */
  onOpenMenu: (videoId: string) => void;
  /** 滚动位置（px），由 store 持有，用于跨断点恢复 */
  scrollTop: number;
  /** 滚动位置变化回调（调用方节流 200ms） */
  onScrollTopChange: (top: number) => void;
}

/**
 * 虚拟滚动视频网格。
 *
 * **硬约束**：
 * - 固定行高 + 常量 `estimateSize`，**禁用 `measureElement`**
 * - `overscan` 动态计算，保证同时渲染卡片 ≤24 张
 * - 滚动位置写回 store，跨断点/跨视图恢复（AC-78/79）
 *
 * @param props 视频列表、布局参数与回调
 */
export function VideoGrid({
  videos,
  containerWidth,
  isDesktop,
  isListMode,
  activeVideoId,
  onPlay,
  onOpenMenu,
  scrollTop,
  onScrollTopChange,
}: VideoGridProps): ReactNode {
  const scrollElementRef = useRef<HTMLDivElement>(null);
  const restoredRef = useRef(false);
  const [viewportHeight, setViewportHeight] = useState(0);

  const layout = useMemo(
    () => computeGridLayout(containerWidth, isDesktop, isListMode),
    [containerWidth, isDesktop, isListMode],
  );

  // 实测滚动容器高度（QA-D-03：原实现把 visibleRows 硬编码为 4）
  useEffect(() => {
    const element = scrollElementRef.current;
    if (element === null) {
      return;
    }
    setViewportHeight(element.clientHeight);

    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry !== undefined) {
        setViewportHeight(entry.contentRect.height);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // 实际可见行数 = ceil(容器高 / 行高)
  const visibleRows = Math.max(1, Math.ceil(viewportHeight / layout.rowHeight));
  const maxRows = computeMaxRows(layout.lanes);

  const rowCount = Math.ceil(videos.length / layout.lanes);

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollElementRef.current,
    // 固定行高常量；不使用 measureElement
    estimateSize: () => layout.rowHeight,
    overscan: computeOverscan(layout.lanes, visibleRows),
    getItemKey: (index) => {
      const firstVideo = videos[index * layout.lanes];
      return firstVideo !== undefined ? `row-${firstVideo.id}` : `row-${index}`;
    },
  });

  // 兜底钳制：渲染窗口不得超过 maxRows（QA-D-03 硬约束 ≤24 张）
  const allVirtualRows = virtualizer.getVirtualItems();
  const virtualRows =
    allVirtualRows.length > maxRows ? allVirtualRows.slice(0, maxRows) : allVirtualRows;
  const renderedRows = virtualRows.length;

  // 挂载后恢复滚动位置（仅首次，避免覆盖用户后续滚动）
  useEffect(() => {
    if (restoredRef.current) {
      return;
    }
    const element = scrollElementRef.current;
    if (element === null) {
      return;
    }
    restoredRef.current = true;
    if (scrollTop > 0) {
      virtualizer.scrollToOffset(scrollTop, { align: 'start' });
    }
  }, [scrollTop, virtualizer]);

  const handleScroll = useCallback((): void => {
    const element = scrollElementRef.current;
    if (element === null) {
      return;
    }
    onScrollTopChange(element.scrollTop);
  }, [onScrollTopChange]);

  const totalSize = virtualizer.getTotalSize();

  return (
    <div
      ref={scrollElementRef}
      data-testid="video-grid"
      onScroll={handleScroll}
      className="h-full w-full overflow-y-auto overscroll-contain"
    >
      <div
        role="list"
        aria-label="视频列表"
        className="relative w-full"
        style={{ height: `${totalSize}px` }}
      >
        {virtualRows.map((virtualRow) => {
          const startIndex = virtualRow.index * layout.lanes;
          const rowVideos = videos.slice(startIndex, startIndex + layout.lanes);

          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              className="absolute left-0 top-0 w-full"
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              <div
                className="grid"
                style={{
                  gridTemplateColumns: `repeat(${layout.lanes}, ${layout.cardWidth}px)`,
                  gap: `${layout.gap}px`,
                  justifyContent: 'space-between',
                }}
              >
                {rowVideos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    isActive={video.id === activeVideoId}
                    onPlay={onPlay}
                    onOpenMenu={onOpenMenu}
                    cardWidth={layout.cardWidth}
                    cardHeight={layout.cardHeight}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {/* 读屏提示：虚拟滚动仅渲染可见行 */}
      <span className="sr-only">
        共 {videos.length} 个视频，当前渲染 {renderedRows * layout.lanes} 个
      </span>
    </div>
  );
}
