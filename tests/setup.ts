/**
 * Vitest 全局 setup（架构 §11.1）。
 *
 * 内容：jest-dom、MSW server、matchMedia / ResizeObserver / MediaSource 桩。
 */

import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { server } from '@tests/mocks/handlers';

// ════════════════════════════════════════════════════════════════
// MSW
// ════════════════════════════════════════════════════════════════

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  vi.clearAllTimers();
});

afterAll(() => {
  server.close();
});

// ════════════════════════════════════════════════════════════════
// matchMedia 桩
// ════════════════════════════════════════════════════════════════

interface MediaQueryStub {
  matches: boolean;
  media: string;
  onchange: null;
  addListener: (cb: () => void) => void;
  removeListener: (cb: () => void) => void;
  addEventListener: (type: string, cb: () => void) => void;
  removeEventListener: (type: string, cb: () => void) => void;
  dispatchEvent: () => boolean;
}

const mediaQueryListeners = new Map<string, Set<() => void>>();

function createMediaQueryStub(query: string): MediaQueryStub {
  const listeners = mediaQueryListeners.get(query) ?? new Set<() => void>();
  mediaQueryListeners.set(query, listeners);
  return {
    matches: false,
    media: query,
    onchange: null,
    addListener: (cb) => listeners.add(cb),
    removeListener: (cb) => listeners.delete(cb),
    addEventListener: (_type, cb) => listeners.add(cb),
    removeEventListener: (_type, cb) => listeners.delete(cb),
    dispatchEvent: () => true,
  };
}

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string): MediaQueryStub => createMediaQueryStub(query),
  });
}

// ════════════════════════════════════════════════════════════════
// ResizeObserver 桩
// ════════════════════════════════════════════════════════════════

class ResizeObserverStub {
  observe(): void {
    /* noop */
  }
  unobserve(): void {
    /* noop */
  }
  disconnect(): void {
    /* noop */
  }
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
}

// ════════════════════════════════════════════════════════════════
// MediaSource 桩（formatSupport 探测用）
// ════════════════════════════════════════════════════════════════

if (typeof globalThis.MediaSource === 'undefined') {
  (globalThis as unknown as { MediaSource: unknown }).MediaSource = {
    isTypeSupported: (): boolean => false,
  };
}

// ════════════════════════════════════════════════════════════════
// HTMLMediaElement 桩（jsdom 不实现 play/load/pause/canPlayType）
// ════════════════════════════════════════════════════════════════

/** jsdom 的 canPlayType 恒返回 ''，会导致 formatSupport 判定全部为 none。
 *  这里按真实 Chromium 的常见行为打桩：主流容器返回 'maybe'，
 *  **HLS 除外**（Chromium 原生不支持 HLS，需走 hls.js）。 */
const PLAYABLE_MIME_PREFIXES: readonly string[] = [
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-matroska',
];

if (typeof HTMLMediaElement !== 'undefined') {
  const proto = HTMLMediaElement.prototype as unknown as Record<string, unknown>;
  proto['canPlayType'] = function canPlayTypeStub(mime: string): string {
    const lower = String(mime).toLowerCase();
    if (lower.length === 0) return '';
    return PLAYABLE_MIME_PREFIXES.some((p) => lower.startsWith(p)) ? 'maybe' : '';
  };
  proto['load'] = function loadStub(this: HTMLMediaElement): void {
    this.dispatchEvent(new Event('emptied'));
  };
  proto['play'] = function playStub(this: HTMLMediaElement): Promise<void> {
    Object.defineProperty(this, 'paused', { value: false, configurable: true });
    return Promise.resolve();
  };
  proto['pause'] = function pauseStub(this: HTMLMediaElement): void {
    Object.defineProperty(this, 'paused', { value: true, configurable: true });
  };
}

// ════════════════════════════════════════════════════════════════
// 全屏 API 桩
// ════════════════════════════════════════════════════════════════

if (typeof Element !== 'undefined') {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  if (proto['requestFullscreen'] === undefined) {
    proto['requestFullscreen'] = function requestFullscreenStub(): Promise<void> {
      return Promise.resolve();
    };
  }
}

if (typeof document !== 'undefined' && document.exitFullscreen === undefined) {
  Object.defineProperty(document, 'exitFullscreen', {
    writable: true,
    configurable: true,
    value: (): Promise<void> => Promise.resolve(),
  });
}
