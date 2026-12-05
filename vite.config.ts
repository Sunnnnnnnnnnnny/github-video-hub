/// <reference types="vitest" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** 生产环境严格 CSP（架构 §10.4） */
const CSP_PRODUCTION = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  'img-src \'self\' https: data: blob:',
  "media-src 'self' https: blob:",
  "connect-src 'self' https://raw.githubusercontent.com https://api.github.com https:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "manifest-src 'self'",
].join('; ');

/** 开发模式放宽版（Vite HMR 需要 ws: 与内联脚本） */
const CSP_DEVELOPMENT = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "media-src 'self' https: blob:",
  "connect-src 'self' ws: wss: https:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

/** 按 mode 注入 CSP meta（架构 §10.4） */
function cspPlugin(): Plugin {
  return {
    name: 'gvh-csp-inject',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const isDev = ctx.server !== undefined && ctx.server !== null;
        const content = isDev ? CSP_DEVELOPMENT : CSP_PRODUCTION;
        return html.replace(
          '<!--GVH-CSP-->',
          `<meta http-equiv="Content-Security-Policy" content="${content}" />`,
        );
      },
    },
  };
}

/**
 * Service Worker 产物生成（PWA 离线应用壳）。
 *
 * `src/pwa/sw-template.js` 是模板；本插件在 `generateBundle` 阶段：
 * 1. 收集**本次构建**的同源应用壳 URL（`dist/assets/**` 等）+ 固定壳资源
 *    （`index.html` / manifest / favicon / 图标）
 * 2. 用「预缓存清单 + index.html 内容 + 模板内容」的 SHA-256 前 12 位作为缓存版本号
 *    —— 产物或 HTML 变了版本才会变，未变则不触发 SW 更新（避免无谓重装）
 * 3. 把占位符替换后 `emitFile` 出 `dist/sw.js`
 *
 * 刻意**不**把 `public/` 下的 sw.js 作为模板（Vite 的 publicDir 拷贝发生在
 * bundle 写盘之后，会覆盖 `emitFile` 的产物），故模板放在 `src/` 内。
 *
 * 仅在 `build` 时生效；dev 模式不产出 SW（注册逻辑用 `import.meta.env.PROD` 守卫）。
 */
function swPlugin(): Plugin {
  const templatePath = fileURLToPath(new URL('./src/pwa/sw-template.js', import.meta.url));
  /** 模板占位符（必须与 `src/pwa/sw-template.js` 中的字面量完全一致） */
  const SW_VERSION_TOKEN = '__GVH_SW_VERSION__';
  const SW_PRECACHE_TOKEN = '__GVH_PRECACHE_MANIFEST__';
  /** 固定壳资源：public/ 下的静态文件（构建时原样拷贝到 dist/） */
  const STATIC_SHELL_URLS: readonly string[] = [
    '/',
    '/index.html',
    '/manifest.json',
    '/favicon.svg',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/icon-maskable-512.png',
    '/icons/icon.svg',
  ];

  return {
    name: 'gvh-sw-emit',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const template = readFileSync(templatePath, 'utf8');
      const urls = new Set<string>(STATIC_SHELL_URLS);
      let hashInput = template;

      for (const [fileName, entry] of Object.entries(bundle)) {
        if (fileName === 'sw.js') {
          continue;
        }
        urls.add(`/${fileName}`);
        if (entry.type === 'asset') {
          // index.html 的内容变化必须反映到版本号上（HTML 不参与文件名哈希）
          hashInput += `\n${fileName}:${String(entry.source)}`;
        }
      }

      const precache = Array.from(urls).sort();
      hashInput += `\n${precache.join('|')}`;
      const version = createHash('sha256').update(hashInput).digest('hex').slice(0, 12);

      if (!template.includes(SW_VERSION_TOKEN) || !template.includes(SW_PRECACHE_TOKEN)) {
        // 模板被改动导致占位符丢失时**必须构建失败**：否则会产出运行时 ReferenceError 的 sw.js
        this.error(`src/pwa/sw-template.js 缺少占位符 ${SW_VERSION_TOKEN} / ${SW_PRECACHE_TOKEN}`);
        return;
      }

      // replaceAll：占位符可能同时出现在注释与代码里，必须全部替换
      const source = template
        .replaceAll(SW_VERSION_TOKEN, version)
        .replaceAll(SW_PRECACHE_TOKEN, JSON.stringify(precache, null, 2));

      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), cspPlugin(), swPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@tests': fileURLToPath(new URL('./tests', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    // **不清空 dist（主理人裁决）**：
    // Vite 默认 `emptyOutDir: true` 会先 `rmSync(dist)`。在 WorkBuddy 沙箱下该删除被
    // `node-safe-delete-shim` 拦截（`trashItem` 抛错），导致 `npm run build` 失败，
    // 进而让 `playwright.config.ts` 的 `webServer`（`reuseExistingServer: false` 后
    // 每次都会跑 `npm run build`）启动失败 —— E2E 完全跑不起来。
    // 改为覆盖写：`index.html` 只引用本次构建的新哈希产物，旧哈希文件残留不会被加载，
    // 正确性不受影响。CI 每次是干净工作区，无残留问题。
    emptyOutDir: false,
    // hls.js（~597 kB / gzip 187 kB）被 manualChunks 固定为独立 chunk 且仅通过
    // `import('hls.js')` 动态加载，**永不进入首屏**。它必然超过默认 500 kB 阈值，
    // 故此处放宽告警，避免构建输出出现「已知且预期」的噪音。
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id: string): string | undefined {
          if (id.includes('node_modules/hls.js') || id.includes('node_modules\\hls.js')) {
            return 'hls';
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    css: false,
    include: [
      'tests/unit/**/*.test.ts',
      'tests/unit/**/*.test.tsx',
      'tests/integration/**/*.test.ts',
      'tests/integration/**/*.test.tsx',
      // QA 独立验证（GVH-QA-009）：安全红线真实注入 + DOM 预算实测
      'tests/qa/**/*.test.ts',
      'tests/qa/**/*.test.tsx',
    ],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**', 'src/parsers/**', 'src/search/**', 'src/filter/**'],
      thresholds: {
        statements: 80,
      },
    },
  },
  define: {
    __GVH_MODE__: JSON.stringify(mode),
  },
}));
