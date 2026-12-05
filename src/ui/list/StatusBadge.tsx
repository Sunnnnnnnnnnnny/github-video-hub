import {
  Ban,
  CircleCheck,
  CircleHelp,
  CloudOff,
  Link2Off,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { STATUS_LABELS, STATUS_TONES } from '@/error/errorCatalog';
import type { ContainerFormat, VideoStatus } from '@/domain/types';

/**
 * 格式徽标文案（架构 §6.7：本文件顶部常量，不散落）。
 *
 * i18n 预留：以 `as const` 对象组织，未来替换为 `t('key')` 时无需改调用点。
 */
export const FORMAT_LABELS: Readonly<Record<ContainerFormat, string>> = {
  mp4: 'MP4',
  webm: 'WEBM',
  ogg: 'OGG',
  mov: 'MOV',
  mkv: 'MKV',
  hls: 'HLS',
  unknown: '未知',
};

/** 示例徽标文案 */
export const SAMPLE_LABEL = '示例';

/** 状态 → 语义色的映射（复用 errorCatalog 的 STATUS_TONES，避免两处漂移） */
type StatusTone = (typeof STATUS_TONES)[VideoStatus];

/** 状态 → 12px 图标（UI 设计 §8） */
const STATUS_ICONS: Readonly<Record<VideoStatus, ReactNode>> = {
  unknown: <CircleHelp size={12} strokeWidth={2} aria-hidden="true" />,
  playable: <CircleCheck size={12} strokeWidth={2} aria-hidden="true" />,
  link_broken: <Link2Off size={12} strokeWidth={2} aria-hidden="true" />,
  format_incompatible: <Ban size={12} strokeWidth={2} aria-hidden="true" />,
  cors_blocked: <ShieldAlert size={12} strokeWidth={2} aria-hidden="true" />,
  lfs_unavailable: <CloudOff size={12} strokeWidth={2} aria-hidden="true" />,
};

const TONE_CLASSES: Readonly<Record<StatusTone, string>> = {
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
 * 判断某状态是否需要在卡片上渲染徽标。
 *
 * @param status 视频状态
 * @returns `unknown` / `playable` 返回 false，其余返回 true
 */
export function shouldRenderStatusBadge(status: VideoStatus): boolean {
  return BADGE_VISIBLE_STATUSES.includes(status);
}

/**
 * 判断某状态是否为「播放按钮禁用」的失效态。
 *
 * @param status 视频状态
 * @returns 失效态返回 true
 */
export function isBrokenStatus(status: VideoStatus): boolean {
  return BADGE_VISIBLE_STATUSES.includes(status);
}

export interface StatusBadgeProps {
  /** 视频状态 */
  status: VideoStatus;
  /** 元素 id，供卡片按钮的 `aria-describedby` 引用 */
  id?: string;
  /** 额外 className */
  className?: string;
}

/**
 * 状态徽标（6 态）。
 *
 * **无障碍硬约束**：**不可** `aria-hidden` —— 徽标文本即状态的可访问替代
 * （PRD §9.3）。文案一律取自 `@/error/errorCatalog` 的 `STATUS_LABELS`，
 * 本组件**不硬编码**中文状态文案。
 *
 * @param props 状态与可选 id
 */
export function StatusBadge({ status, id, className = '' }: StatusBadgeProps): ReactNode {
  const tone = STATUS_TONES[status];
  return (
    <span
      id={id}
      className={`inline-flex items-center gap-1 h-5 px-1.5 rounded-[4px] whitespace-nowrap text-[12px] leading-[16px] font-medium ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {STATUS_ICONS[status]}
      {STATUS_LABELS[status]}
    </span>
  );
}

export interface FormatBadgeProps {
  /** 容器格式 */
  format: ContainerFormat;
  /** 额外 className */
  className?: string;
}

/**
 * 格式徽标（meta 行首位）。
 *
 * @param props 容器格式
 */
export function FormatBadge({ format, className = '' }: FormatBadgeProps): ReactNode {
  return (
    <span
      className={`inline-flex items-center h-5 px-1.5 rounded-[4px] whitespace-nowrap text-[12px] leading-[16px] font-medium uppercase bg-[var(--gvh-neutral-soft)] text-[var(--gvh-text-secondary)] ${className}`.trim()}
    >
      {FORMAT_LABELS[format]}
    </span>
  );
}

export interface SampleBadgeProps {
  /** 额外 className */
  className?: string;
}

/**
 * 示例徽标（`source.isSample === true` 时渲染）。
 *
 * @param props 可选 className
 */
export function SampleBadge({ className = '' }: SampleBadgeProps): ReactNode {
  return (
    <span
      className={`inline-flex items-center gap-1 h-5 px-1.5 rounded-[4px] whitespace-nowrap text-[12px] leading-[16px] font-medium bg-[var(--gvh-brand-soft)] text-[var(--gvh-brand)] ${className}`.trim()}
    >
      <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
      {SAMPLE_LABEL}
    </span>
  );
}

export interface SourceLabelProps {
  /** 仓库所有者 */
  owner: string;
  /** 仓库名 */
  repo: string;
  /** 额外 className */
  className?: string;
}

/**
 * 来源标识（`owner/repo`，纯文本）。
 *
 * **安全约束**：仓库名来自用户输入，一律作为 React 文本子节点渲染，
 * **不渲染 `<a href>`**（防链接伪造）。
 *
 * @param props 仓库 owner 与 repo
 */
export function SourceLabel({ owner, repo, className = '' }: SourceLabelProps): ReactNode {
  return (
    <span
      className={`truncate text-[12px] leading-[16px] text-[var(--gvh-text-muted)] ${className}`.trim()}
    >
      {owner}/{repo}
    </span>
  );
}
