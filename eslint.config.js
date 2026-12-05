import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

/**
 * ESLint 9 flat config。
 * 关键约束：
 * - 分层依赖禁令（架构 §3.2 / §13.4）
 * - 安全红线：no-eval / no-new-func / 禁止 innerHTML / 禁止 localStorage（除 sourceStore）
 */
export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
      'docs/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        Headers: 'readonly',
        AbortController: 'readonly',
        AbortSignal: 'readonly',
        URL: 'readonly',
        Response: 'readonly',
        Request: 'readonly',
        RequestInit: 'readonly',
        MediaSource: 'readonly',
        HTMLVideoElement: 'readonly',
        HTMLMediaElement: 'readonly',
        MediaError: 'readonly',
        Element: 'readonly',
        HTMLElement: 'readonly',
        Node: 'readonly',
        Event: 'readonly',
        CustomEvent: 'readonly',
        Storage: 'readonly',
        StorageEvent: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        queueMicrotask: 'readonly',
        performance: 'readonly',
        process: 'readonly',
        __GVH_MODE__: 'readonly',
      },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-restricted-properties': [
        'error',
        { object: 'document', property: 'write', message: '禁止 document.write' },
        { object: 'element', property: 'innerHTML', message: '禁止 innerHTML（安全红线）' },
        { object: 'element', property: 'outerHTML', message: '禁止 outerHTML（安全红线）' },
        {
          object: 'element',
          property: 'insertAdjacentHTML',
          message: '禁止 insertAdjacentHTML（安全红线）',
        },
        {
          object: 'window',
          property: 'localStorage',
          message: '仅 storage/sourceStore.ts 可访问 localStorage',
        },
        {
          object: 'globalThis',
          property: 'localStorage',
          message: '仅 storage/sourceStore.ts 可访问 localStorage',
        },
        {
          object: 'self',
          property: 'localStorage',
          message: '仅 storage/sourceStore.ts 可访问 localStorage',
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: '仅 storage/sourceStore.ts 可访问 localStorage' },
        { name: 'DOMParser', message: '禁止 DOMParser 解析仓库内容（安全红线）' },
      ],
    },
  },
  {
    // L0 领域核心层：不得依赖 IO / DOM / React / 状态层
    files: [
      'src/domain/**/*.ts',
      'src/parsers/**/*.ts',
      'src/search/**/*.ts',
      'src/filter/**/*.ts',
      'src/error/**/*.ts',
      'src/sources/**/*.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/github/*',
                '@/storage/*',
                '@/services/sourceLoader',
                '@/services/probeService',
                '@/player/*',
                '@/store/*',
                '@/ui/*',
                '@/hooks/*',
                'react',
                'react-dom',
              ],
              message: 'L0 领域核心层不得依赖 IO / DOM / React / 状态层（架构 §3.2 R-2）',
            },
          ],
        },
      ],
    },
  },
  {
    // UI 层：只能通过 store/selectors 访问数据
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/github/githubClient',
                '@/storage/*',
                '@/services/sourceLoader',
                '@/services/probeService',
                '@/player/videoPlayerController',
                '@/player/hlsAdapter',
              ],
              message: 'UI 层只能通过 store/selectors 访问数据（架构 §3.2 R-3）',
            },
          ],
        },
      ],
    },
  },
  {
    // 仅 sourceStore 允许访问 localStorage
    files: ['src/storage/sourceStore.ts'],
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
  {
    // 测试文件放宽
    files: ['tests/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['*.config.{js,ts}', '*.config.js'],
    languageOptions: {
      globals: {
        process: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
);
