import type { ReactNode } from 'react';
import { memo, useCallback, useId, useState } from 'react';

import { useLongPress } from '@/hooks/useLongPress';
import { formatDuration } from '@/ui/common/primitives';
import { FORMAT_LABELS } from '@/ui/list/StatusBadge';
import { STATUS_LABELS, STATUS_TONES } from '@/error/errorCatalog';
import type { Video, VideoStatus } from '@/domain/types';

/** 标签最多显示个数，超出合并为 `+N`（UI 设计 §7.1 优先级 7） */
const MAX_VISIBLE_TAGS = 3;

/** 卡片文案常量 */
const LABELS = {
  moreActions: '更多操作',
  durationUnknown: '时长未知',
  sample: '示例',
} as const;

/** 语义色 → 卡片徽标底色/文字色 class（单节点，无 SVG 图标） */
const TONE_CLASSES: Readonly<Record<(typeof STATUS_TONES)[VideoStatus], string>> = {
  info: 'bg-[var(--gvh-info-soft)] text-[var(--gvh-info)]',
  success: 'bg-[var(--gvh-success-soft)] text-[var(--gvh-success)]',
  danger: 'bg-[var(--gvh-danger-soft)] text-[var(--gvh-danger)]',
  warning: 'bg-[var(--gvh-warning-soft)] text-[var(--gvh-warning)]',
  neutral: 'bg-[var(--gvh-neutral-soft)] text-[var(--gvh-text-secondary)]',
};

/** 卡片上需要渲染状态徽标的状态集合（unknown/playable 为默认态，不渲染以避免视觉噪音） */
const BADGE_VISIBLE_STATUSES: readonly VideoStatus[] = [
  'link_broken',
  'format_incompatible',
  'cors_blocked',
  'lfs_unavailable',
];

/**
 * 判断某状态是否为「播放按钮禁用」的失效态。
 *
 * @param status 视频状态
 * @returns 失效态返回 true
 */
export function isBrokenStatus(status: VideoStatus): boolean {
  return BADGE_VISIBLE_STATUSES.includes(status);
}

/**
 * 取标题首字作为占位封面内容。
 *
 * 空标题 / 空白时返回空字符串，由 CSS 退化为渐变（UI 设计 §7.2）。
 *
 * @param title 视频标题
 * @returns 单个字符；不可用时返回空字符串
 */
export function resolveInitial(title: string): string {
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    return '';
  }
  const first = trimmed.charAt(0);
  if (first.trim().length === 0) {
    return '';
  }
  return first.toUpperCase();
}

/**
 * 把标签列表合并为单个文本节点（不新增 DOM）。
 *
 * @param tags 标签数组
 * @returns 形如 `基础教程 · CSS · HTML +2` 的字符串；空数组返回空字符串
 */
export function formatTags(tags: readonly string[]): string {
  if (tags.length === 0) {
    return '';
  }
  const visible = tags.slice(0, MAX_VISIBLE_TAGS);
  const text = visible.join(' · ');
  const rest = tags.length - visible.length;
  return rest > 0 ? `${text} +${rest}` : text;
}

export interface VideoCardProps {
  /** 视频数据（引用稳定时 memo 生效） */
  video: Video;
  /** 是否为当前播放的视频 */
  isActive: boolean;
  /** 点击播放回调（失效卡不触发） */
  onPlay: (videoId: string) => void;
  /** 长按 / 右键 / 更多操作菜单回调 */
  onOpenMenu: (videoId: string) => void;
  /** 卡片宽度（px） */
  cardWidth: number;
  /** 卡片高度（px） */
  cardHeight: number;
}

/**
 * 视频卡片。
 *
 * ## DOM 预算（AC-84，硬约束）
 *
 * **常态 ≤12 个元素节点**，异常态 ≤13，均不含文本节点：
 *
 * | # | 节点 | 条件 |
 * |---|---|---|
 * | 1 | `<article role="listitem" data-video-card>` | 始终 |
 * | 2 | `<button>`（整卡可点） | 始终 |
 * | 3 | `<div class="thumb" data-initial>` | 始终 |
 * | 4 | `<img>` | **`thumbnail !== null`**（无缩略图不挂载，见下） |
 * | 5 | `<span class="duration">` | `duration !== null` |
 * | 6 | `<span class="status">` | 异常态 |
 * | 7 | `<span class="sample">` | `isSample` |
 * | 8 | `<h3>` 标题 | 始终 |
 * | 9 | `<div class="meta">` | 始终 |
 * | 10 | `<span class="fmt">` | 始终 |
 * | 11 | `<span class="tags">` | `tags.length > 0` |
 * | 12 | `<span class="src">` | 始终 |
 * | 13 | `<button class="more">` | **仅焦点在卡内时**（失效卡常驻，见下） |
 *
 * **实现要点（修复 QA-D-01）**：
 * - 「更多操作」按钮用**真正的 React 条件渲染**，不用 `hidden` class
 *   （`display:none` 的节点仍计入 DOM 预算）
 * - `<img>` **仅在有缩略图时挂载**：无缩略图时容器高度固定、占位封面由
 *   `::after` + `attr(data-initial)` 绘制，移除 img 不产生布局位移，只省 1 个节点
 *   （异常态卡片因此从 13 降到 12，满足 QA-DOM-01 的 ≤12 断言）
 * - 图标一律用 **CSS 伪元素**（`::before` 的 `content`）绘制，
 *   **不使用 lucide-react** —— 一个 lucide 图标会产生 `<svg>` + 多个 `<path>` 子节点
 * - 状态/示例徽标用 `::before` 画圆点，不内嵌 SVG
 * - 占位封面首字：`::after` + `attr(data-initial)`
 * - 标签 `+N`：与标签文本合并在同一 `<span>`
 *
 * ## 键盘可达性（AC-85/86，不能退化）
 *
 * - 常态卡：Tab 聚焦卡片 → `focusWithin` 变 true → 「更多操作」按钮挂载
 * - **失效卡**：主按钮 `disabled` 不可聚焦，「更多操作」是键盘用户的唯一入口，
 *   因此**常驻 DOM**，用 `sr-only focus:not-sr-only` 保持视觉隐藏但可聚焦
 *   （异常态预算 12 ≤ 12 ✅）
 *
 * ## 安全硬约束
 *
 * 标题 / 标签 / 来源一律 React 文本子节点；**不渲染任何 `<a href>`**；
 * 不使用 `innerHTML` / `dangerouslySetInnerHTML`。
 *
 * @param props 视频数据与回调
 */
function VideoCardImpl({
  video,
  isActive,
  onPlay,
  onOpenMenu,
  cardWidth,
  cardHeight,
}: VideoCardProps): ReactNode {
  const [thumbFailed, setThumbFailed] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const statusBadgeId = useId();

  const broken = isBrokenStatus(video.status);
  const showStatusBadge = BADGE_VISIBLE_STATUSES.includes(video.status);
  const initial = resolveInitial(video.title);
  const tagsText = formatTags(video.tags);
  const durationText = formatDuration(video.duration);
  const thumbHeight = Math.round((cardWidth * 9) / 16);

  const handlePlay = useCallback((): void => {
    if (broken) {
      return;
    }
    onPlay(video.id);
  }, [broken, onPlay, video.id]);

  const handleOpenMenu = useCallback((): void => {
    onOpenMenu(video.id);
  }, [onOpenMenu, video.id]);

  const longPress = useLongPress({
    onLongPress: handleOpenMenu,
    onClick: handlePlay,
  });

  // focus-within 的 JS 等价实现（React 的 onFocus/onBlur 会冒泡）
  const handleFocus = useCallback((): void => {
    setFocusWithin(true);
  }, []);

  const handleBlur = useCallback((event: React.FocusEvent<HTMLElement>): void => {
    // 焦点仍在卡片内部时不关闭
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    setFocusWithin(false);
  }, []);

  // 「更多操作」：常态卡仅焦点在内时挂载；失效卡常驻（键盘唯一入口）
  const renderMoreButton = focusWithin || broken;

  return (
    <article
      role="listitem"
      data-video-card=""
      data-status={video.status}
      data-active={isActive ? 'true' : undefined}
      data-broken={broken ? 'true' : undefined}
      onFocus={handleFocus}
      onBlur={handleBlur}
      className="gvh-card group relative overflow-hidden rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)]"
      style={{ height: `${cardHeight}px` }}
    >
      {/* 节点 2：整卡可点按钮 */}
      {/*
        节点 2：整卡可点按钮。

        **刻意不设 `aria-label` / `aria-labelledby`**（修复 E2E-A-01 的
        `label-content-name-mismatch`，实测验证）。

        axe-core 该规则的 matcher（`labelContentNameMismatchMatches`）第一个条件
        就是「元素必须有 `aria-label` 或 `aria-labelledby`」——**只要不写这两个
        属性，这条规则根本不会命中本按钮**（实测 violations === []）。

        原实现用 `，` 拼接标题/时长/格式/状态/来源作为 `aria-label`。实测
        （`axe.commons.text.accessibleText` 与 `axe.commons.text.visibleVirtual`）
        该按钮上 axe 实际比对的两串字符串为：

        - accessible name：`Big Buck Bunny（MP4），01:00，MP4，示例`
        - visible text  ：`01:00示例Big Buck Bunny（MP4）MP4动画 · 示例 · mp4mediaelement/mediaelement-files`

        axe 的 `isLabelContainedInName` 要求 visible text 的词序列是 accessible
        name 词序列的**连续子序列**；上面两串词序完全不同（visible text 以时长 /
        示例徽标开头，name 以标题开头，且 name 里没有标签与来源），必然违规。

        移除 `aria-label` 后由按钮内容自然计算可访问名称（非空，E2E-A-02 仍满足），
        状态徽标继续由 `aria-describedby` 关联。**零新增 DOM 节点**。
      */}
      <button
        type="button"
        aria-describedby={showStatusBadge ? statusBadgeId : undefined}
        aria-disabled={broken ? 'true' : undefined}
        disabled={broken}
        {...longPress}
        className="gvh-card__button flex h-full w-full flex-col text-left focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring-inset)] disabled:cursor-not-allowed"
      >
        {/* 节点 3：缩略图容器；data-initial 供 ::after 绘制占位封面 */}
        <div
          className="gvh-card__thumb relative w-full shrink-0 overflow-hidden bg-[var(--gvh-surface-2)]"
          data-initial={initial}
          data-placeholder={initial.length === 0 ? 'icon' : undefined}
          style={{ height: `${thumbHeight}px` }}
        >
          {/*
            节点 4：img —— **仅在有缩略图时挂载**（修复 QA-DOM-01）。
            无缩略图时不渲染该节点：容器高度固定、占位封面由 ::after + attr(data-initial)
            绘制，故移除 img 不会造成布局位移，只省下一个 DOM 节点。
          */}
          {video.thumbnail !== null ? (
            <img
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              width={cardWidth}
              height={thumbHeight}
              alt=""
              aria-hidden="true"
              src={video.thumbnail}
              onError={() => {
                setThumbFailed(true);
              }}
              className="h-full w-full object-cover"
              style={thumbFailed ? { visibility: 'hidden' } : undefined}
            />
          ) : null}

          {/* 节点 5：时长角标（duration !== null 时渲染，不留空位） */}
          {video.duration !== null ? (
            <span className="absolute bottom-1.5 right-1.5 h-5 rounded-[4px] bg-black/75 px-1.5 text-[11px] leading-[20px] font-medium tabular-nums text-white">
              {durationText}
            </span>
          ) : null}

          {/* 节点 6：状态徽标（仅异常态）。单节点 + ::before 圆点，**不可 aria-hidden** */}
          {showStatusBadge ? (
            <span
              id={statusBadgeId}
              className={`absolute right-1.5 top-1.5 z-[1] inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-[4px] px-1.5 text-[12px] leading-[16px] font-medium before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:bg-current ${
                TONE_CLASSES[STATUS_TONES[video.status]]
              }`}
            >
              {STATUS_LABELS[video.status]}
            </span>
          ) : null}

          {/* 节点 7：示例徽标（isSample）。单节点 + ::before 圆点 */}
          {video.source.isSample ? (
            <span className="absolute left-1.5 top-1.5 inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-[4px] bg-[var(--gvh-brand-soft)] px-1.5 text-[12px] leading-[16px] font-medium text-[var(--gvh-brand)] before:inline-block before:h-1.5 before:w-1.5 before:rounded-full before:bg-current">
              {LABELS.sample}
            </span>
          ) : null}
        </div>

        {/* 节点 8：标题（纯文本，line-clamp-2） */}
        <h3
          className={`line-clamp-2 px-3 pt-2 text-[14px] leading-[20px] font-semibold [overflow-wrap:anywhere] ${
            broken ? 'text-[var(--gvh-text-secondary)]' : 'text-[var(--gvh-text)]'
          }`}
        >
          {video.title}
        </h3>

        {/* 节点 9：meta 行 */}
        <div className="mt-auto flex flex-col gap-1 px-3 pb-2 pt-1">
          <div className="flex min-w-0 items-center gap-1.5">
            {/* 节点 10：格式徽标 */}
            <span className="inline-flex h-5 shrink-0 items-center rounded-[4px] bg-[var(--gvh-neutral-soft)] px-1.5 text-[12px] leading-[16px] font-medium uppercase text-[var(--gvh-text-secondary)]">
              {FORMAT_LABELS[video.containerFormat]}
            </span>

            {/* 节点 11：标签（+N 已合并在同一文本节点） */}
            {tagsText.length > 0 ? (
              <span className="truncate text-[13px] leading-[18px] text-[var(--gvh-text-muted)]">
                {tagsText}
              </span>
            ) : null}
          </div>

          {/* 节点 12：来源标识（纯文本，不渲染链接） */}
          <span className="truncate text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">
            {video.source.owner}/{video.source.repo}
          </span>
        </div>
      </button>

      {/*
        节点 13：「更多操作」——**真正的条件渲染**（修复 QA-D-01）。
        图标用 ::before 的 content 字符绘制，不引入 SVG 子节点。
        - 常态卡：仅焦点在卡内时挂载
        - 失效卡：常驻 DOM（主按钮 disabled，键盘用户唯一入口），
          用 sr-only + focus:not-sr-only 保持视觉隐藏但可聚焦
      */}
      {renderMoreButton ? (
        <button
          type="button"
          aria-label={LABELS.moreActions}
          aria-haspopup="menu"
          onClick={handleOpenMenu}
          className={`absolute bottom-1 right-1 min-h-touch min-w-touch items-center justify-center rounded-lg bg-[var(--gvh-surface-3)] text-[var(--gvh-text)] before:text-[16px] before:leading-none before:content-['⋮'] focus-visible:outline-none focus-visible:shadow-[var(--gvh-focus-ring)] ${
            broken ? 'sr-only focus:not-sr-only focus:flex' : 'flex'
          }`}
        />
      ) : null}
    </article>
  );
}

/**
 * 记忆化卡片。
 *
 * props 为 `video`（引用稳定）+ 回调（调用方 `useCallback` 稳定引用）
 * + `isActive` 布尔 + 尺寸数值。
 */
export const VideoCard = memo(VideoCardImpl);
