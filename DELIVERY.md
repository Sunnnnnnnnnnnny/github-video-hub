# GitHub Video Hub — 最终交付汇总

> 交付日期：2026-12-05　｜　团队：software-gh-video-hub
> 主理人：齐活林（Qi）　｜　产品：许清楚　｜　架构：高见远　｜　工程：寇豆码（A/B/C/D 四路）　｜　QA：严过关

---

## 一、交付状态

| 门禁 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `npx tsc --noEmit` | **0** |
| 代码规范 | `npx eslint src tests` | **0** |
| 单元 + 集成测试 | `npx vitest run` | **25 文件 / 694 测试全通过** |
| 生产构建 | `npm run build` | **exit 0** |
| E2E（单次） | `npx playwright test` | **42 passed / 0 failed / 0 skipped** |
| E2E（重复 3 次） | `npx playwright test --repeat-each=3` | **126 passed / 0 failed** |

**构建产物体积**

| 产物 | 原始 | gzip | 限制 |
| --- | --- | --- | --- |
| `index.html` | 2.03 kB | 1.16 kB | — |
| `index-*.css` | 26.46 kB | 6.37 kB | — |
| `vendor-react-*.js` | 142.38 kB | 45.59 kB | — |
| **`index-*.js`（首屏主 chunk）** | 218.75 kB | **66.74 kB** | **≤120 kB** ✅ |
| `hls-*.js`（动态加载） | 596.63 kB | 186.65 kB | 独立 chunk，永不进首屏 |

**交付物清点**：文档链 9 份 / **14,682 行**；源文件 **60 个**；测试文件 **30 个**。

---

## 二、项目结构

```
github-video-hub/
├── docs/                          9 份可追踪文档，14,682 行
│   ├── 01-PRD.md                  1230 行  14 个 P0 功能点、95 条 AC、20 类错误矩阵
│   ├── 02-architecture.md         3459 行  12 项技术决策、24 模块职责、v1.1.0
│   ├── 03-data-format.md          2458 行  四类源格式规范、4 个 JSON Schema
│   ├── 04-ui-design.md            1753 行  设计令牌、31 个组件规格
│   ├── 05-test-plan.md            1816 行  254 个用例 ID、v1.5.0
│   ├── 06-release-plan.md         1412 行  发布清单、v1.4.1
│   ├── 07-process-log.md           708 行  决策台账、风险台账、v1.6.0
│   ├── 08-source-candidates.md     678 行  源调研核验（11 正 / 13 负样本）
│   └── 09-test-report.md          1168 行  测试报告
│
├── src/                           60 个源文件，严格分层
│   ├── main.tsx / App.tsx / index.css
│   ├── config/        3  constants / env / logger
│   ├── domain/        4  types / schema / normalizer / idGenerator
│   ├── error/         2  errors / errorCatalog
│   ├── github/        2  sourceInputParser / githubClient
│   ├── parsers/       4  jsonPlaylist / m3u / markdownLink / directoryVideo
│   ├── services/      3  formatDetector / sourceLoader / probeService
│   ├── player/        3  formatSupport / videoPlayerController / hlsAdapter
│   ├── search/        1  searchEngine
│   ├── filter/        1  filterEngine
│   ├── storage/       1  sourceStore
│   ├── sources/       2  sourceManager / sampleSources
│   ├── store/         2  appStore / selectors
│   ├── hooks/         5  useBreakpoint / useDebouncedValue / useHashView
│   │                     / useKeyboardShortcuts / useLongPress
│   └── ui/           23
│       ├── layout/    6  AppShell / DesktopLayout / MobileLayout
│       │                 / Sidebar / TopBar / BottomNav
│       ├── list/      4  VideoGrid / VideoCard / StatusBadge / ListStates
│       ├── player/    3  PlayerHost / VideoElement / PlayerControls
│       ├── search/    1  SearchBox
│       ├── filter/    1  FilterPanel
│       ├── source/    2  SourceInput / SourceList
│       ├── settings/  1  SettingsView
│       └── common/    5  primitives / BottomSheet / ConfirmDialog
│                          / ErrorBoundary / ToastHost
│
├── tests/                         30 个测试文件
│   ├── unit/         20  领域与基础设施单测
│   ├── integration/   4  全链路集成测试
│   ├── e2e/           5  desktop / mobile / a11y / security / routes
│   ├── qa/            3  QA 独立验证（251 测试）
│   └── mocks/         2  MSW handlers 与 fixtures
│
├── tests/e2e/fixtures/stub.mp4    60s H.264 最小可播放桩（3.2 KB）
├── playwright.config.ts / vite.config.ts / tailwind.config.js
├── eslint.config.js / tsconfig.json / package.json
└── README.md
```

### 分层约束（ESLint `no-restricted-imports` 强制，禁止反向依赖）

```
L4  src/ui/**            展示层（不得 import 基础设施层）
L3  src/store/**         Zustand 状态 + 纯函数 selector
L2  src/services/**      编排（sourceLoader / formatDetector / probeService）
L1  src/github/**  src/storage/**  src/player/**   基础设施
L0  src/domain/**  src/parsers/**  src/search/**  src/filter/**
    src/error/**   src/sources/**  src/config/**   纯函数，无 IO
```

---

## 三、核心模块职责（24 个模块）

### L0 领域层（纯函数，无 IO）

| 模块 | 职责 | 关键接口 |
| --- | --- | --- |
| `domain/types.ts` | 接口枢纽：Video 16 字段 / Playlist 9 / SourceRef 11 / RejectedItem 3；79 个导出，零 import | `Video` `Playlist` `SourceRef` |
| `domain/schema.ts` | **URL 校验链唯一实现**；字段归一工具 | `validateMediaUrl(url)` |
| `domain/normalizer.ts` | 原始条目 → 标准 `Video`（12 项归一规则） | `normalizeToPlaylist(input)` |
| `domain/idGenerator.ts` | 稳定 ID：`sha1` 前 16 位小写十六进制 | `createVideoId()` `createSourceId()` |
| `parsers/jsonPlaylistParser.ts` | JSON 三种顶层形态 + 字段别名（大小写不敏感） | `parseJsonPlaylist(ctx)` |
| `parsers/m3uParser.ts` | 逐行状态机；`#EXTINF` / `#EXT-X-STREAM-INF` / 加密流拒绝 | `parseM3u(ctx)` |
| `parsers/markdownLinkParser.ts` | **自研逐行状态机，只提取链接，绝不产生 HTML** | `parseMarkdownLinks(ctx)` |
| `parsers/directoryVideoParser.ts` | 目录视频文件扫描 + LFS 疑似检测 | `parseDirectoryVideos(ctx)` |
| `search/searchEngine.ts` | 标题/标签搜索 + 命中高亮分段 | `searchVideos(videos, query)` |
| `filter/filterEngine.ts` | 五维筛选 + 标签选项收集 | `applyFilters(videos, filters)` |
| `error/errorCatalog.ts` | 21 个错误码的中文文案 / 标签 / 色调 | `ERROR_CATALOG` `STATUS_LABELS` |
| `config/env.ts` | 平台探测（UA / onLine / 触摸 / reduced-motion） | `env.isTouch` |

### L1 基础设施层

| 模块 | 职责 |
| --- | --- |
| `github/sourceInputParser.ts` | 5 种源地址形态解析（仓库首页 / blob / tree / raw / 简写） |
| `github/githubClient.ts` | 源读取；网络错误自动重试 1 次；限流降级 |
| `storage/sourceStore.ts` | localStorage 唯一读写点（`gvh.` 前缀 + 100KB 守卫） |
| `player/formatSupport.ts` | 编码/容器兼容性判定（含 HEVC 探测） |
| `player/videoPlayerController.ts` | 唯一允许直接操作 `<video>` 的非 UI 模块 |
| `player/hlsAdapter.ts` | hls.js **动态 import**，独立 chunk，永不进首屏 |

### L2 编排层

| 模块 | 职责 |
| --- | --- |
| `services/formatDetector.ts` | 源形态识别与优先级（JSON > M3U > Markdown > 目录） |
| `services/sourceLoader.ts` | 源加载编排；GitHub 限流三级降级 |
| `services/probeService.ts` | 播放失败诊断阶梯 |

### L3 状态层 / L4 展示层

| 模块 | 职责 |
| --- | --- |
| `store/appStore.ts` + `selectors.ts` | Zustand 状态；`statusMap` 只存 store，不写回 `Video` |
| `sources/sourceManager.ts` | 多源管理纯逻辑（去重 / 聚合 / 上限 20） |
| `sources/sampleSources.ts` | 内置示例源 + `STATIC_SAMPLE_PLAYLIST` 静态兜底 |
| `ui/layout/*` | 双端布局（详见第五节） |
| `ui/list/*` | 虚拟滚动列表 + 卡片（严格 ≤12 DOM 节点） |
| `ui/player/*` | 播放器（**全局唯一实例**，CSS 显隐切换） |

---

## 四、视频源配置数据格式示例

### 4.1 四类源形态

应用按 **JSON > M3U > Markdown > 目录视频** 优先级自动识别。

#### 形态 A：JSON 播放列表（三种顶层形态）

**顶层数组**（最简）：

```json
[
  {
    "title": "Big Buck Bunny",
    "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4",
    "thumbnail": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.jpg",
    "duration": 596,
    "tags": ["动画", "开源测试片"],
    "publishedAt": "2008-05-20",
    "resolution": "1280x720",
    "size": 5510872
  }
]
```

**含 `videos` 数组的对象**（推荐）：

```json
{
  "title": "GitHub Video Hub 示例播放列表",
  "version": "1.0",
  "videos": [ { "title": "...", "url": "..." } ]
}
```

也支持 `{ "items": [...] }` / `{ "entries": [...] }`（键名大小写不敏感）。

**字段别名映射**（按优先级，命中第一个即用）：

| 标准字段 | 别名 |
| --- | --- |
| `title` | `title` / `name` / `label` |
| `url` | `url` / `src` / `file` / `link` / `videourl` / `video_url`（**必填**） |
| `thumbnail` | `thumbnail` / `thumb` / `poster` / `cover` / `image` |
| `duration` | `duration` / `length` / `durationseconds` / `duration_seconds` |
| `tags` | `tags` / `categories` / `keywords` |
| `publishedAt` | `publishedat` / `published_at` / `date` / `created_at` |

#### 形态 B：M3U / M3U8

```m3u
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:12
#EXT-X-PLAYLIST-TYPE:VOD
#EXTINF:9.96,Big Buck Bunny 片段 1
https://raw.githubusercontent.com/o/r/main/media/seg-001.mp4
#EXTINF:-1,直播流（duration 未知）
https://raw.githubusercontent.com/o/r/main/live/index.m3u8
#EXT-X-ENDLIST
```

- 相对路径基于 M3U 文件自身 URL 解析；**越出仓库根 → rejected**
- `#EXT-X-KEY` 加密流 → 整源失败 `GVH-E-09`（混合时仅加密条目进 rejected）

#### 形态 C：Markdown 链接集合

```markdown
---
title: GitHub Video Hub 示例（Markdown 源）
---

## 动画短片

- [Big Buck Bunny](https://raw.githubusercontent.com/.../big_buck_bunny.mp4)
- <https://raw.githubusercontent.com/.../big_buck_bunny.webm>
- https://raw.githubusercontent.com/.../echo-hereweare.ogv

## 音乐短片

<video src="https://raw.githubusercontent.com/.../echo-hereweare.mp4"></video>
```

**安全红线**：全程**不产生任何 HTML 字符串**、不构造 DOM、不引入 Markdown 渲染库。
跳过：YAML front-matter、围栏代码块、图片、引用式链接（v1.0 不支持）。
**标题分组 → tag**：`## 动画短片` 下的链接自动加 `section:动画短片` 标签。

#### 形态 D：目录视频文件

直接指向仓库目录，扫描白名单扩展名：`.mp4` `.webm` `.m4v` `.mov` `.ogv` `.mkv`。
明确排除：`.flv` `.wmv` `.avi` `.rmvb` `.3gp` `.mpd`（进 `rejected[]` 并提示）。
LFS 疑似检测：`size ≤ 1024` 且为视频扩展名 → 探测前 200 字节是否以 `version https://git-lfs.github.com/spec/v1` 开头。

### 4.2 标准数据模型（统一输出格式）

**`Video`（16 字段）**

```ts
interface Video {
  id: string;              // sha1(sourceId + "::" + url) 前 16 位小写十六进制
  title: string;           // 1~200 字符，已剔除控制字符
  url: string;             // https，≤2048 字符
  thumbnail: string | null;
  duration: number | null; // 整数秒，0~86400，未知为 null
  source: SourceRef;
  mimeType: MimeType;
  resolution: string | null;   // 形如 "1920x1080"
  size: number | null;         // 整数字节
  tags: string[];              // 已去重，≤20 项，每项 ≤40 字符
  publishedAt: string | null;  // ISO 8601 UTC
  status: VideoStatus;         // 六态：unknown/playable/link_broken
                               //      /format_incompatible/cors_blocked/lfs_unavailable
  statusReason: string | null; // 中文原因，unknown/playable 时为 null
  description: string | null;  // ≤500 字符
  containerFormat: ContainerFormat;
  order: number;               // 源内原始序号（被拒绝/去重的条目仍占用序号）
}
```

**`Playlist`（9 字段）**：`id` / `title` / `source` / `videos[]` / `videoCount` / `fetchedAt` / `rejected[]` / `warnings[]` / `ignoredCount`

**三级处置原则**
- **条目级拒绝** → 进 `rejected[]`（`{index, reason, raw}`），源仍成功
- **源成功但需告知** → 进 `warnings[]`
- **整源失败** → 判别联合表达错误码

---

## 五、双端兼容实现要点

### 5.1 断点（Tailwind 自定义）

| 断点 | 范围 | 形态 |
| --- | --- | --- |
| base | 320–359px | 最小兜底，所有横向布局 `flex-wrap` / `min-w-0` + `truncate` |
| `xs` | 360–599px | 安卓竖屏 |
| `sm` | 600–899px | 安卓横屏 / 小平板 |
| `md` | 900–1023px | 平板 |
| `lg` | ≥1024px | 桌面 |

### 5.2 布局差异

| 维度 | 桌面（lg/md） | 安卓（xs/sm） |
| --- | --- | --- |
| 导航 | 左侧固定侧边栏 264px | 底部固定导航 56px + 安全区 |
| 搜索框 | `listArea` 顶部单实例 | 同一实例（CSS 换位置） |
| 播放器 | 右侧面板 480px（可折叠为 48px） | 全屏页 `fixed inset-0` |
| 列表 | 2~5 列网格（虚拟滚动） | 1~3 列 / 列表模式 |
| 添加源 | 侧边栏内嵌输入框 | `BottomSheet` 抽屉 |

### 5.3 三条硬约束（架构 D-07 / D-08）

**① 播放器全局唯一，绝不条件渲染**

`<PlayerHost>` 由 `<AppShell>` 只渲染一次。桌面右侧面板 / 安卓全屏页用 **CSS 显隐**切换：

```tsx
// ✅ 正确：CSS 显隐
<div className="hidden md:flex">…</div>
<div className="flex md:hidden">…</div>

// ❌ 错误：条件渲染（会丢播放进度与滚动位置）
{isDesktop ? <DesktopPlayer/> : <MobilePlayer/>}
```

**实测证据**：折叠播放器面板后 `videoCount` 仍为 1，`currentTime` 从 1.34 推进到 3.03 且 `paused=false` —— 确认 `display:none` 下媒体元素继续播放。

**② 列表区单实例**

`<main>` 只渲染一次，滚动位置跨断点保留（AC-51）。列数由容器宽度计算：

```ts
lanes = Math.max(1, Math.floor((containerWidth + 16) / (248 + 16)));
// 3 列物理下限 = 3×248 + 2×16 = 776px
```

**③ `<video>` 不设 `crossOrigin`**

设了会把无 CORS 头的第三方视频从「可播」变成「CORS 失败」。

### 5.4 播放器约束

| 项 | 值 | 原因 |
| --- | --- | --- |
| `playsInline` | **必须** | 否则安卓 Chrome 强制全屏（AC-80） |
| `autoPlay` | **禁止** | 播放必须由用户手势触发 |
| `preload` | `"metadata"` | 列表中**绝不**创建 `<video>` |
| 全屏 | `requestFullscreen()` + 尝试 `screen.orientation.lock('landscape')`（失败静默） | WebView 未必支持 |
| 双击全屏 | `pointerup` + 300ms 窗口自实现 | 不用 `dblclick`（触摸端有延迟） |

### 5.5 触摸与安全区

- **热区 ≥44×44px**：统一由 `primitives.tsx` 的 `IconButton` / `Button` 保证（`min-h-touch min-w-touch`）；进度条**触摸命中区 44px**（视觉 4px，用 `::before` 上下各扩 20px）
- **安全区**：`viewport-fit=cover` + `env(safe-area-inset-*)`；底部导航 `pb-[env(safe-area-inset-bottom)]`
- **高度**：统一 `100dvh`，**禁用 `100vh`**（安卓浏览器地址栏会导致溢出）
- **软键盘**：`visualViewport` resize 监听，`window.innerHeight - viewport.height > 150` 判为键盘弹出，写 `--gvh-kb-inset`；`enterKeyHint="go"` / `inputMode="url"` / `autoCapitalize="off"`
- **300ms 延迟**：全局 `touch-action: manipulation`；播放器画面区额外 `touch-action: none`
- **禁用用户缩放**：**不做**（无障碍要求）

### 5.6 桌面快捷键

| 按键 | 动作 |
| --- | --- |
| `Space` / `K` | 播放 / 暂停 |
| `←` / `→` | 快退 / 快进 5s |
| `↑` / `↓` | 音量 ±10% |
| `M` | 静音 |
| `F` | 全屏 |
| `/` | 聚焦搜索框 |
| `Esc` | 退出全屏 / 关闭抽屉 / 关闭对话框（优先级：对话框 > 抽屉 > 全屏） |

输入框 / 文本域 / contenteditable 聚焦时**一律不触发**。

### 5.7 响应式样式纪律

- hover 样式必须包 `@media (hover: hover) and (pointer: fine)`
- 最小 320px 不破版；无横向滚动 / 溢出 / 重叠（AC-74）

---

## 六、启动方式

```bash
npm install
npm run dev          # 开发：http://127.0.0.1:5173
npm run build        # tsc --noEmit + vite build
npm run preview      # 预览：http://127.0.0.1:4173
npm test             # Vitest 单测 + 集成测试（694 测试）
npm run test:e2e     # Playwright E2E（42 用例 / 3 project）
```

首次打开自动加载**内置静态示例源**（5 个视频），列表渲染**零网络依赖**。

> ⚠️ **改完 `src/` 必须先 `npm run build` 再跑 E2E** —— `playwright.config.ts` 的
> `reuseExistingServer` 本地为 `true`，4173 端口若有残留 `vite preview` 会复用旧产物。
> 该陷阱在本项目中已导致 4 次假红/假绿。

---

## 七、已知限制（v1.0）

### 不阻塞发布的登记项

| 级别 | 项 | 说明 |
| --- | --- | --- |
| **P2** | 移动端缺显式的「当前源」指示器 | 卡片底部有 `owner/repo` 可间接看出；AC-78 技术要求（状态不丢失）已满足 |
| **P2** | QA-D-07 卡片 DOM 预算 | 全失效 + 有缩略图形态 13~14 节点/卡，24 卡 = 312~336 > 300。根因：失效卡主按钮 `disabled` 不可聚焦，「更多操作」是键盘用户唯一入口必须常驻。**不应为 DOM 预算牺牲键盘可达性** |
| **P3** | `AppShell` 的 `desktop`/`mobile` deprecated prop | v1.0 有意保留过渡期兼容，v1.1 清理 |
| **P3** | E2E ID 语义冲突 | `E2E-M-04` 实际是 AC-79（旋转）而非计划中的 AC-73；已建 §2.17 映射表，不改测试代码 |

### 功能边界（v1.0 不支持）

- 目录源**不递归**子目录
- 不支持加密 HLS（`#EXT-X-KEY`）与 DASH（`.mpd`）
- 不支持 `.flv` / `.rmvb` / `.avi` / `.wmv` / `.asf` / `.vob` / `.3gp`（进 `rejected[]` 并明确提示）
- Markdown 引用式链接 `[a][b]` 不支持
- M3U 中带 `http-user-agent` / `http-referrer` 的条目在浏览器 `<video>` 中无法播放
  （浏览器不支持按条目覆盖 UA / Referer），预期状态为 `link_broken` 或 `cors_blocked`
- LFS 指针文件仅在目录源做疑似检测（`size ≤ 1024`），最多探测 20 个

---

## 八、安全设计

| 红线 | 实现 |
| --- | --- |
| 协议白名单 | 仅 `https`（`http` 自动升级）；`javascript:` / `data:` / `file:` / `blob:` 一律拒绝 |
| 内网黑名单 | `127/8`、`10/8`、`172.16/12`、`192.168/16`、`169.254/16`、`::1`、`fc00::/7`、`localhost`、`*.local` |
| 源域名白名单 | 仅 `github.com` / `raw.githubusercontent.com`（视频直链允许任意 https 主机） |
| 不可见字符净化 | 零宽字符 / BOM / 控制字符在解析前剔除，防止绕过域名白名单 |
| **禁止 HTML 注入** | 无 `innerHTML` / `dangerouslySetInnerHTML` / `DOMParser` / `eval`（ESLint 强制） |
| **不引入 Markdown 库** | 自研逐行状态机，只提取链接、绝不产生 HTML 字符串 |
| 无凭据请求 | `credentials: 'omit'`、`cache: 'no-store'`，从不发送 Token / Cookie |
| CSP | 构建期由 Vite 插件注入 `<meta http-equiv="Content-Security-Policy">` |
| 存储隔离 | localStorage 仅 `gvh.` 前缀键，结构校验 + 100KB 容量守卫，损坏降级为内存态 |
| 用户可见 URL | 一律纯文本展示，**不渲染 `<a href>`**（防链接伪造） |

**E2E 安全覆盖**：16 个用例 + 防空跑守卫（先断言恶意载荷确实抵达 DOM，否则直接 FAIL 而非假绿）。

---

## 九、过程记录摘要

### 关键决策（部分）

| ID | 决策 |
| --- | --- |
| D-01 | 弃用 MUI（首屏多 95–130KB gzip、ButtonBase 默认热区 36px < 44px），用 Tailwind + 自研无障碍组件 |
| D-03 | 不引入 Zod（14KB、拒绝原因需中文可读需二次映射），手写校验 |
| D-05 | **不引入任何 Markdown 库**（安全红线） |
| D-07 | 播放器与列表区 DOM **全局唯一**，布局切换用 CSS 显隐，绝不用条件渲染 |
| D-08 | `<video>` **不设 `crossOrigin`** |
| D-10 | 不引入路由库，用 hash 视图同步支持安卓硬件返回键 |

### 过程中发现并修复的架构级违反

| # | 违反 | 修复 |
| --- | --- | --- |
| 1 | `App.tsx` 渲染两次 `renderListArea` → DOM 存在两个 `video-grid` | 迁移到 `AppShell` 的 `listArea` 单实例槽；`useContainerWidth` 回到单 ref |
| 2 | `PlayerHost` 折叠面板时提前 `return` → 卸载 `<video>` | 改单一返回 + 折叠只加 `hidden`；实测 `currentTime` 继续推进 |
| 3 | `AppShell` 写死 `md:w-[480px]` → 折叠后列表区不变宽 | 改为 `md:w-auto`，宽度由 `PlayerHost` 自己决定 |

### 测试有效性改进

| 发现 | 修复 |
| --- | --- |
| security 10 个用例全部空跑（拦截层从未被触发，应用走静态兜底源） | 加**防空跑守卫**：先断言恶意载荷确实作为文本出现在 DOM，否则 FAIL |
| 视频桩 `body: ''` 导致 `seekable=[0,0]`，`currentTime` 赋值被静默钳制回 0 | 换真实 MP4 + **HTTP Range 支持**（`206` + `Content-Range`） |
| `E2E-S-18` CSP 断言在复用陈旧 preview 时假失败 | 加守卫：读磁盘 `dist/index.html` 区分「构建缺陷」与「陈旧 preview」 |
| 视频不可播时 AC-87 进度条断言从未真正生效 | 桩支持 Range 后首次真实验证全部按键（±5s / ±30s / Home / End） |

### 文档一致性反查

E2E 首次真实执行后，逐条反查实现与架构文档一致性，发现并更正 **5 处实现依据错误**：

1. 列数算式 `floor(容器宽/240)` → 实际 `floor((w+16)/(248+16))`（按原文实现会在 720px 判 3 列，与 776px 裁决冲突）
2. 同上（第 2 处）
3. 行高「桌面 248px」→ 实际 `232px`（原文把卡宽当行高）
4. overscan 下限 `Math.max(1, …)` → 实际 `Math.max(0, …)`（按原文实现会在 lanes≥5 时必然突破 AC-84 的 300 节点硬约束）
5. AC-72 DoD「≥1024 侧栏 + ≥3 列」→ 物理不可满足（1024−264−480=280px），改为两条判定

---

## 十、下一步建议

1. **部署**：纯静态产物，`dist/` 可直接托管到任意静态服务（需配置 CSP 响应头或依赖构建期注入的 `<meta>`）
2. **CI 配置**：GitHub Actions 上跑 `npm test` + `npm run test:e2e`（CI 模式 `reuseExistingServer=false`，会强制重建）
3. **v1.1 优先项**：移动端「当前源」指示器（P2）、`AppShell` deprecated prop 清理（P3）
4. **源扩展**：若需支持加密 HLS / DASH，需引入相应播放库并重新评估首屏体积预算
5. **监控**：目前无统计、无第三方分析请求；若需可观测性，建议先做自建轻量埋点而非引入第三方 SDK（保持隐私承诺）
