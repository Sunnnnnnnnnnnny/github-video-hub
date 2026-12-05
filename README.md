# GitHub Video Hub

把 GitHub 仓库里的视频变成可搜索、可筛选、可在线播放的播放列表。
纯前端 Web 应用（Responsive Web），无后端、无数据库、无账号体系。

> 本应用**不提供任何下载功能**，仅支持在线播放。

---

## 快速开始

```bash
npm install
npm run dev        # 开发：http://127.0.0.1:5173
npm run build      # 生产构建到 dist/
npm run preview    # 预览构建产物：http://127.0.0.1:4173
```

首次打开会自动加载**内置静态示例源**（5 个视频），列表渲染**零网络依赖**。

---

## 用法

在「源地址」输入框粘贴以下任意形态：

| 形态 | 示例 |
|---|---|
| 仓库首页 | `https://github.com/mediaelement/mediaelement-files` |
| 文件（blob） | `https://github.com/o/r/blob/main/playlist.json` |
| 目录（tree） | `https://github.com/o/r/tree/main/videos` |
| raw 直链 | `https://raw.githubusercontent.com/o/r/main/playlist.json` |
| 简写 | `o/r` · `o/r@main` · `o/r@main/videos` · `o/r@v1.2.0/playlist.json` |

支持的源格式（按优先级自动识别，目录源可手动切换）：

1. **JSON** — `playlist.json` / `index.json` / `videos.json`，字段支持别名
2. **M3U / M3U8** — `#EXTINF` / `#EXT-X-STREAM-INF`；加密流（`#EXT-X-KEY`）拒绝并提示
3. **Markdown** — 行内链接 / 尖括号 / 裸链接 / `<video>` / `<source>`，标题作分组标签
4. **目录** — 直接扫描视频文件（不递归子目录）

支持的视频格式：**MP4（H.264）、WebM（VP8/VP9）、Ogg（Theora）、MOV、MKV、HLS（`.m3u8`）**。

`hls.js` 按需动态加载，**永不进入首屏包**。

---

## 脚本

| 命令 | 说明 |
|---|---|
| `npm run dev` | 开发服务器 |
| `npm run build` | `tsc --noEmit` + `vite build` |
| `npm run preview` | 预览构建产物 |
| `npm test` | Vitest 单测 + 集成测试 |
| `npm run test:watch` | 监听模式 |
| `npm run test:e2e` | Playwright E2E（3 个 project：desktop / mobile / a11y） |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint（含分层依赖禁令与安全红线） |
| `npm run format` | Prettier |

---

## 架构

严格分层，依赖只允许**自上而下**，由 ESLint `no-restricted-imports` 强制：

```
L4  src/ui/**            展示层（不得 import 基础设施层）
L3  src/store/**         Zustand 状态 + 纯函数 selector
L2  src/services/**      编排（sourceLoader / formatDetector / probeService）
L1  src/github/**        src/storage/**   src/player/**   基础设施
L0  src/domain/**        src/parsers/**   src/search/**   src/filter/**
    src/error/**         src/sources/**   src/config/**   纯函数，无 IO
```

关键设计约束：

- **领域层永不抛异常** —— 单项失败进 `rejected[]`，其余继续；整体失败用判别联合表达
- **URL 校验链唯一实现** —— `src/domain/schema.ts` 的 `validateMediaUrl`
- **稳定 ID** —— `sourceId` / `videoId` / `playlistId` 均为 `js-sha1` 前 16 位小写十六进制
- **`statusMap` 只存 store 层** —— 不写回 `Video` 对象；派生数据一律走纯函数 selector
- **`<video>` 全局唯一** —— `<PlayerHost>` 由 `<AppShell>` 只渲染一次，靠 CSS 显隐切换形态
- **controller 依赖注入** —— `src/ui/**` 被禁止 import `@/player/videoPlayerController`，
  工厂函数由 `src/App.tsx` 注入

---

## 安全

| 红线 | 实现 |
|---|---|
| 协议白名单 | 仅 `https`（`http` 自动升级）；`javascript:` / `data:` / `file:` / `blob:` 一律拒绝 |
| 内网黑名单 | `127/8`、`10/8`、`172.16/12`、`192.168/16`、`169.254/16`、`::1`、`fc00::/7`、`localhost`、`*.local`、`metadata.google.internal` |
| 源域名白名单 | 仅 `github.com` / `raw.githubusercontent.com`（视频直链允许任意 https 主机） |
| 不可见字符净化 | 零宽字符 / BOM / 控制字符在解析前剔除，防止绕过域名白名单 |
| 禁止 HTML 注入 | 无 `innerHTML` / `dangerouslySetInnerHTML` / `DOMParser` / `eval`（ESLint 强制） |
| 不引入 Markdown 库 | `markdownLinkParser.ts` 自建行级状态机，**只提取链接、绝不产生 HTML 字符串** |
| 无凭据请求 | `credentials: 'omit'`、`cache: 'no-store'`，**从不发送 Token / Cookie** |
| CSP | 构建期由 Vite 插件注入 `<meta http-equiv="Content-Security-Policy">` |
| 存储隔离 | localStorage 仅 `gvh.` 前缀键，结构校验 + 100KB 容量守卫，损坏降级为内存态 |

---

## 数据与隐私

- 无后端、无统计、无第三方分析请求
- localStorage 只保存**源地址与 UI 偏好**，不保存视频内容或解析结果
- 「我的 → 清除本地数据」一键清空全部 `gvh.` 键

---

## GitHub 访问限制

文件类源走 `raw.githubusercontent.com`（**不消耗 API 配额**）；目录类源走 contents API。

未认证的 contents API 限流约 60 次/小时。触发限流（403 + `X-RateLimit-Remaining: 0`）时自动降级：

1. 回退为 raw 候选配置文件直读
2. 候选未命中 → 沿用本会话上次成功结果并标记「数据可能已过期」
3. 无上次结果 → 报 `GVH-E-03` 并引导重试

仅网络类错误（`GVH-E-01` / `GVH-E-02`）自动重试 **1 次**（指数退避 + 抖动）；4xx 不自动重试。

---

## 错误码

`GVH-E-00` ~ `GVH-E-20` 共 21 个，文案集中于 `src/error/errorCatalog.ts`
（`ERROR_CATALOG` / `STATUS_LABELS` / `STATUS_TONES` / `ERROR_ACTION_LABELS`）。
组件与服务中**不得**出现中文字符串形式的错误提示。

---

## 目录结构

```
src/
  config/      constants / env / logger
  domain/      types / schema / normalizer / idGenerator
  error/       errors / errorCatalog
  github/      sourceInputParser / githubClient
  parsers/     jsonPlaylist / m3u / markdownLink / directoryVideo
  services/    formatDetector / sourceLoader / probeService
  player/      formatSupport / videoPlayerController / hlsAdapter
  search/      searchEngine
  filter/      filterEngine
  storage/     sourceStore
  sources/     sourceManager / sampleSources
  store/       appStore / selectors
  hooks/       useBreakpoint / useDebouncedValue / useHashView / useKeyboardShortcuts / useLongPress
  ui/          layout / list / player / search / filter / source / settings / common
tests/
  unit/        领域与基础设施单测
  integration/ 全链路集成测试
  e2e/         Playwright（desktop / mobile / a11y / security）
  mocks/       MSW handlers 与 fixtures
```

---

## 已知限制（v1.0）

- 目录源**不递归**子目录
- 不支持加密 HLS 流（`#EXT-X-KEY`）与 DASH（`.mpd`）
- 不支持 `.flv` / `.rmvb` / `.avi` / `.wmv` / `.asf` / `.vob` / `.3gp`（进 `rejected[]` 并明确提示）
- M3U 中带 `http-user-agent` / `http-referrer` 的条目在浏览器 `<video>` 中无法播放
  （浏览器不支持按条目覆盖 UA / Referer），预期状态为 `link_broken` 或 `cors_blocked`
- Markdown 引用式链接 `[a][b]` 不支持
- LFS 指针文件仅在目录源中做疑似检测（`size ≤ 1024`），最多探测 20 个
