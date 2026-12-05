import { Info, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { Button } from '@/ui/common/primitives';

/**
 * 设置页声明常量（架构 §6.7：本文件顶部集中管理）。
 *
 * i18n 预留：以 `as const` 对象组织。
 */
export const SETTINGS_LABELS = {
  title: '我的',
  clearDataTitle: '清除本地数据',
  clearDataDesc: '将删除所有已添加的源与本地偏好设置，此操作不可撤销。',
  clearDataButton: '清除本地数据',
  clearDataConfirm: '确认清除',
  disclaimerTitle: '免责声明',
  disclaimer:
    '本应用仅是一个 GitHub 视频源的浏览与播放工具。视频内容由第三方仓库提供，版权归各自权利人所有。',
  noDownloadTitle: '不提供下载',
  noDownload: '本应用不提供任何视频下载功能，仅支持在线播放。',
  formatsTitle: '支持的格式',
  formats: 'MP4（H.264）、WebM（VP8/VP9）、Ogg（Theora）、MOV、MKV，以及 HLS（.m3u8，按需加载）。',
  sampleTitle: '示例源',
  sampleDesc: '内置示例源来自公开测试媒体仓库，可随时加载体验。',
  loadSample: '加载示例源',
  diagnosticTitle: '诊断信息',
  copyDiagnostic: '复制诊断信息',
  copied: '已复制',
} as const;

export interface SettingsViewProps {
  /** 清除本地数据回调（调用方负责弹 ConfirmDialog） */
  onClearData: () => void;
  /** 加载示例源回调 */
  onLoadSample: () => void;
  /** 复制诊断信息回调 */
  onCopyDiagnostic: () => void;
  /** 诊断信息文本（纯文本） */
  diagnostic: string;
  /** 用户源数量 */
  sourceCount: number;
  /** 失效视频数量 */
  brokenCount: number;
}

/**
 * 「我的」页。
 *
 * **硬约束**：
 * - 必须包含「本应用不提供下载功能」声明（Q-13）
 * - 诊断信息一律纯文本展示，不渲染 `<a href>`
 *
 * @param props 各动作回调与计数
 */
export function SettingsView({
  onClearData,
  onLoadSample,
  onCopyDiagnostic,
  sourceCount,
  brokenCount,
}: SettingsViewProps): ReactNode {
  const [copied, setCopied] = useState(false);

  const handleCopy = (): void => {
    onCopyDiagnostic();
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  return (
    <div className="mx-auto w-full max-w-[640px] space-y-4 p-4">
      <h1 className="text-[20px] leading-[28px] font-semibold text-[var(--gvh-text)]">
        {SETTINGS_LABELS.title}
      </h1>

      {/* 概览 */}
      <section
        aria-label="概览"
        className="rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-4"
      >
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">已添加的源</dt>
            <dd className="mt-0.5 text-[18px] leading-[26px] font-semibold tabular-nums text-[var(--gvh-text)]">
              {sourceCount}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] leading-[16px] text-[var(--gvh-text-muted)]">失效的视频</dt>
            <dd className="mt-0.5 text-[18px] leading-[26px] font-semibold tabular-nums text-[var(--gvh-text)]">
              {brokenCount}
            </dd>
          </div>
        </dl>
      </section>

      {/* 免责声明 + 不提供下载 */}
      <section
        aria-label={SETTINGS_LABELS.disclaimerTitle}
        className="rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-4"
      >
        <h2 className="flex items-center gap-1.5 text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)]">
          <Info size={16} strokeWidth={2} aria-hidden="true" />
          {SETTINGS_LABELS.disclaimerTitle}
        </h2>
        <p className="mt-1.5 text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
          {SETTINGS_LABELS.disclaimer}
        </p>

        <h2 className="mt-4 text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)]">
          {SETTINGS_LABELS.noDownloadTitle}
        </h2>
        <p className="mt-1.5 text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
          {SETTINGS_LABELS.noDownload}
        </p>
      </section>

      {/* 支持的格式 */}
      <section
        aria-label={SETTINGS_LABELS.formatsTitle}
        className="rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-4"
      >
        <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)]">
          {SETTINGS_LABELS.formatsTitle}
        </h2>
        <p className="mt-1.5 text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
          {SETTINGS_LABELS.formats}
        </p>
      </section>

      {/* 示例源 */}
      <section
        aria-label={SETTINGS_LABELS.sampleTitle}
        className="rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-4"
      >
        <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)]">
          {SETTINGS_LABELS.sampleTitle}
        </h2>
        <p className="mt-1.5 text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
          {SETTINGS_LABELS.sampleDesc}
        </p>
        <Button variant="secondary" className="mt-3" onClick={onLoadSample}>
          {SETTINGS_LABELS.loadSample}
        </Button>
      </section>

      {/* 诊断信息 */}
      <section
        aria-label={SETTINGS_LABELS.diagnosticTitle}
        className="rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-4"
      >
        <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)]">
          {SETTINGS_LABELS.diagnosticTitle}
        </h2>
        <Button variant="secondary" className="mt-3" onClick={handleCopy}>
          {copied ? SETTINGS_LABELS.copied : SETTINGS_LABELS.copyDiagnostic}
        </Button>
      </section>

      {/* 清除本地数据（破坏性操作，置于末尾） */}
      <section
        aria-label={SETTINGS_LABELS.clearDataTitle}
        className="rounded-xl border border-[var(--gvh-border)] bg-[var(--gvh-surface)] p-4"
      >
        <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--gvh-text)]">
          {SETTINGS_LABELS.clearDataTitle}
        </h2>
        <p className="mt-1.5 text-[13px] leading-[18px] text-[var(--gvh-text-secondary)]">
          {SETTINGS_LABELS.clearDataDesc}
        </p>
        <Button
          variant="danger"
          className="mt-3"
          icon={<Trash2 size={18} strokeWidth={2} aria-hidden="true" />}
          onClick={onClearData}
        >
          {SETTINGS_LABELS.clearDataButton}
        </Button>
      </section>
    </div>
  );
}
