# GitHub Video Hub — 系统架构设计

> 代号：GitHub Video Hub　｜　文档编号：GVH-ARCH-001　｜　阶段：S2 架构设计

---

## 0. 文档元信息

| 项目 | 内容 |
| --- | --- |
| 产品名称 | GitHub Video Hub（GitHub 视频源聚合播放应用） |
| 文档编号 | GVH-ARCH-001 |
| 版本号 | v1.1.0 |
| 文档日期 | 2026-12-05 |
| 作者 | 高见远（Gao）／架构师 |
| 状态 | 待评审（Draft → Review） |
| 适用范围 | 代码实现（S3）、测试验证（S4）、发布计划（S5） |
| 读者 | 前端工程师、QA、发布负责人、主理人 |
| 输入文档 | `docs/01-PRD.md`（GVH-PRD-001 v1.0.0，2026-12-05，作者许清楚） |
| 配套文档 | `docs/03-data-format.md`（GVH-DATA-001，数据格式规范）、`docs/07-process-log.md`（流程节点追踪） |

### 0.1 修订记录

| 版本 | 日期 | 作者 | 变更摘要 | 状态 |
| --- | --- | --- | --- | --- |
| v0.1.0 | 2026-12-05 | 高见远 | 初稿：技术选型、分层架构、模块职责、文件清单、任务分解 | 草稿 |
| v1.0.0 | 2026-12-05 | 高见远 | 补全双端兼容策略、异常处理设计、数据流时序、状态管理、性能/安全设计、风险与待明确事项、PRD 反馈 | 待评审 |
| **v1.1.0** | 2026-12-05 | 高见远 | **5 处实现依据更正（E2E 首次真实执行后反查实现与文档一致性）**。<br>**触发原因**：E2E 首次真实执行后，逐条反查 `src/ui/list/VideoGrid.tsx` 与本文档的一致性，发现 **5 处架构文档作为实现依据是错的，其中 2 处会导致错误实现**：<br>① **列数算式（2 处）** —— §5.2 与 §5.11 表格原写 `floor(容器宽 / 240)`，实现是 `floor((w + gap) / (cardWidth + gap))`（`desktopCardWidth 248` + `desktopGap 16`）。**按原文实现会在 720px 判 3 列，与 AC-72 的 776px 裁决直接冲突**（实现实测 720px → 2 列）；`240` 是 UI 设计 §3.3 的 `minCardWidth`（内容下限 231.5px），**不是列数算法的除数**；<br>② **行高** —— §8.4 原写「桌面 248px」，**把 `desktopCardWidth`（卡宽）误当行高**；实现 `GRID_SPEC` 是 `desktopRowHeight 232` / `mobileRowHeight 204` / `mobileListRowHeight 120`；<br>③ **overscan 下限** —— §8.4 与 §9.3 原写 `Math.max(1, …)`，实现是 `Math.max(0, …)`。**若按原文实现，`lanes ≥ 5` 会使 `floor(24/5) − 4 = 0` 被抬成 1，导致 `5 列 × (4 可见 + 1 overscan) = 25 > 24` 必然突破 AC-84 的 300 节点硬约束**（代码注释 `VideoGrid.tsx:127-132` 记录了 QA-D-03 的修正原因）；<br>④ **AC-72 DoD** —— T04 DoD ② 原写「≥1024 侧栏 + ≥3 列 + 播放器同屏」，**物理不可满足**（`1024 − 264 − 480 = 280px` 列表区放不下 3 列，3 列需 `3×248 + 2×16 = 776px`）。把不可满足的条件当完成判据会让后续验收永远卡住；已改为 AC-72 修订后的两条判定（默认态不断言列数 / 折叠态 ≥776px 时 ≥3 列）。<br>**修法**：正文表格与 DoD 已改为与实现一致的正确值；**原文保留在各「修订注记」的「原文」列供追溯**（共 13 处注记标记）。<br>**附带**：T04 DoD ① 补记 E2E 实测发现的**架构级违反（列表区双挂载）** —— `App.tsx:643`/`:664` 各渲染一次 `renderListArea(...)` → DOM 存在两个 `data-testid="video-grid"`，违反 §5.2「列表 `<main>` 只有一个实例」。**D-07 需拆分为「播放器（已验证 ✅）/ 列表区（被违反 🔴）」两部分表述**，详见 T04 DoD ① 修订注记 | 待评审 |

### 0.2 本阶段摘要

| 维度 | 内容 |
| --- | --- |
| **输入** | ① `docs/01-PRD.md` v1.0.0（1217 行，14 个 P0 功能点、5 个数据模型、20 类错误、95 条 AC、16 条 Open Questions）；② 主理人交接说明（契约清单与硬性约束）；③ 对公开示例仓库 `mediaelement/mediaelement-files` 的在线核验结果（2026-12-05 通过 GitHub contents API 确认文件存在与体积） |
| **关键决策** | D-01 放弃 MUI，采用 Vite + React 18 + TypeScript + Tailwind CSS + 自研无障碍组件；D-02 状态管理用 Zustand；D-03 运行时校验手写（不引入 Zod）；D-04 引入 hls.js 但**动态按需加载**；D-05 Markdown **不引入任何 Markdown 库**，自研纯文本链接提取器；D-06 列表采用 `@tanstack/react-virtual` 虚拟滚动；D-07 播放器 DOM 节点**全局唯一且不随断点重挂载**（保证旋转/缩放不中断播放）；D-08 视频默认**不设置 `crossOrigin`**（避免把可播视频变成 CORS 失败）；D-09 **不做全量预探测**，status 在首次播放尝试时更新；D-10 不引入路由库，用 hash 视图同步支持安卓返回键；D-11 示例源采用「网络示例源 + 内置静态兜底」双轨；D-12 错误码统一 `GVH-E-01`~`GVH-E-20` + `GVH-E-00` 兜底 |
| **产出** | ① 本文档（架构设计）；② `docs/03-data-format.md`（源配置格式规范 + JSON Schema + TS 类型 + 转换规则）；③ `docs/07-process-log.md`（流程节点追踪骨架 + 决策台账） |
| **风险** | R-A1 GitHub API 匿名限流 60 次/小时（目录源高风险）；R-A2 hls.js 分片受 CORS 限制；R-A3 AC-84「DOM ≤ 300」口径歧义；R-A4 示例源依赖第三方仓库长期可用性；R-A5 `localStorage` 损坏/不可用；R-A6 500 条列表在中端安卓机的滚动帧率；R-A7 PRD §5.1 字段计数（16 vs 18）与 §5.2 缺失 `ignored[]` 的内部不一致 |
| **后续事项** | ① 工程师按 §12 的 T01~T05 实现；② QA 以 PRD §10 的 95 条 AC 为基线编写用例，错误码断言使用 `GVH-E-xx`；③ S5 发布前必须完成「示例源人工验证」（Q-01 / R-08）；④ 本文档 §15 的待明确事项需主理人确认；⑤ §16 的 PRD 反馈如被采纳，需由产品经理走 PRD 变更流程（新增修订行 + 版本号递增） |

### 0.3 阅读指引

| 你想知道 | 去看 |
| --- | --- |
| 这个功能由哪个模块实现 | §1 需求拆解映射表 |
| 为什么用这个技术 | §2 技术选型与理由 |
| 整体分层与依赖方向 | §3 系统架构 |
| 某个模块的职责与接口签名 | §4 模块职责 |
| 桌面/安卓差异怎么落地 | §5 双端兼容策略 |
| 20 类错误怎么映射到代码 | §6 异常处理设计 |
| 一次操作的完整调用链 | §7 数据流与时序 |
| 全局状态长什么样 | §8 状态管理设计 |
| 要建哪些文件 | §11 文件清单 |
| 按什么顺序施工 | §12 任务列表 |
| 跨文件必须遵守的约定 | §13 共享知识 |
| PRD 里没定的事我定了什么 | §15 待明确事项 |
| PRD 有问题的地方 | §16 对 PRD 的反馈 |

---

## 1. 需求拆解

### 1.1 PRD 功能点 → 技术模块 → 关键接口

| PRD 功能点 | 技术子系统 | 核心模块（文件） | 关键对外接口 |
| --- | --- | --- | --- |
| F-01 源输入与查找 | 源解析子系统 | `github/sourceInputParser.ts` | `parseSourceInput(input: string): ParseInputResult` |
| F-02 源读取 | 基础设施层 | `github/githubClient.ts`、`services/probeService.ts` | `fetchSourceContent(desc): Promise<RawSourceContent>`、`listDirectory(desc): Promise<DirectoryEntry[]>` |
| F-03 源解析（4 形态） | 解析器子系统 | `parsers/jsonPlaylistParser.ts`、`m3uParser.ts`、`markdownLinkParser.ts`、`directoryVideoParser.ts`、`services/formatDetector.ts` | `parseJsonPlaylist(ctx): RawParseOutput`、`parseM3u(ctx)`、`parseMarkdownLinks(ctx)`、`parseDirectoryVideos(ctx)`、`detectSourceFormat(ctx)` |
| F-04 标准格式转换与校验 | 领域服务层 | `domain/normalizer.ts`、`domain/schema.ts`、`domain/idGenerator.ts` | `normalizeToPlaylist(input): ParseResult`、`validateVideo(v): ValidationResult`、`createSourceId(...)`、`createVideoId(...)` |
| F-05 视频列表展示 | UI 层 | `ui/list/VideoGrid.tsx`、`VideoCard.tsx`、`StatusBadge.tsx`、`ListStates.tsx` | `<VideoGrid videos={...} />` |
| F-06 在线播放 | 播放控制子系统 | `player/videoPlayerController.ts`、`player/hlsAdapter.ts`、`ui/player/VideoElement.tsx` | `createPlayerController(el, opts): PlayerController` |
| F-07 基础播放控制 | 播放控制子系统 | `ui/player/PlayerControls.tsx`、`hooks/useKeyboardShortcuts.ts` | `controller.togglePlay()` / `seek()` / `setVolume()` / `setRate()` / `toggleFullscreen()` |
| F-08 搜索 | 领域服务层（纯函数） | `search/searchEngine.ts`、`ui/search/SearchBox.tsx`、`hooks/useDebouncedValue.ts` | `searchVideos(videos, query): SearchResult`、`highlightSegments(text, tokens)` |
| F-09 筛选 | 领域服务层（纯函数） | `filter/filterEngine.ts`、`ui/filter/FilterPanel.tsx` | `applyFilters(videos, filters): Video[]`、`collectTagOptions(videos, limit)` |
| F-10 错误提示与回退 | 错误处理子系统 | `error/errors.ts`、`error/errorCatalog.ts`、`ui/common/ToastHost.tsx`、`ErrorBoundary.tsx` | `new AppError(code, detail)`、`getErrorSpec(code)`、`presentError(err)` |
| F-11 多源管理 | 源管理子系统 | `sources/sourceManager.ts`、`store/appStore.ts`、`ui/source/SourceList.tsx` | `canAddSource(list, ref)`、`findDuplicate(list, sourceId)`、`aggregateVideos(entries)` |
| F-12 内置示例源 | 源管理子系统 | `sources/sampleSources.ts` | `SAMPLE_SOURCES: SourceRef[]`、`STATIC_SAMPLE_PLAYLIST: Playlist` |
| F-13 双端自适应布局与导航 | UI 布局子系统 | `ui/layout/AppShell.tsx`、`DesktopLayout.tsx`、`MobileLayout.tsx`、`Sidebar.tsx`、`BottomNav.tsx`、`hooks/useBreakpoint.ts` | `<AppShell />`、`useBreakpoint(): BreakpointInfo` |
| F-14 本地持久化 | 基础设施层 | `storage/sourceStore.ts` | `loadPersistedState()`、`saveSources(list)`、`saveUiPrefs(prefs)`、`clearAllGvhKeys()` |
| §9.6 日志 | 基础设施层 | `config/logger.ts` | `logger.info/warn/error(code, message, context)` |
| §10.11 AC 覆盖 | 测试 | `tests/unit/*.test.ts` | 纯函数模块 100% 可单测 |

### 1.2 识别出的公共能力（跨模块复用）

| 公共能力 | 承载位置 | 复用方 |
| --- | --- | --- |
| URL 安全校验链（协议 → 长度 → 主机 → 内网黑名单） | `utils/url.ts`（见 §11 说明）→ 实际落在 `domain/schema.ts` 的 `validateMediaUrl` | F-01 输入校验、F-03 各解析器、F-04 归一化、播放器 URL 二次校验、复制直链展示 |
| 稳定 ID 生成（SHA-1 前 16 位） | `domain/idGenerator.ts` | `sourceId`、`videoId`、`playlist.id` |
| 字段归一工具（trim、去控制字符、截断、duration 解析、日期解析） | `domain/schema.ts` | 4 个解析器 + normalizer + UI 展示兜底 |
| 结构化日志 | `config/logger.ts` | 全层 |
| 错误码与文案目录 | `error/errorCatalog.ts` | 基础设施（抛错）、服务（包装）、状态（记录）、UI（展示） |
| 相对路径 → 绝对 URL 解析 | `domain/schema.ts` 的 `resolveAgainstBase` | M3U 相对路径、Markdown 相对路径、目录源 raw URL 拼接 |
| 平台环境探测（UA / onLine / 触摸 / reduced-motion） | `config/env.ts` | 布局、播放器、格式支持判定、快捷键开关 |

> 说明：为控制文件数量，通用工具函数按「领域内聚」原则归入 `domain/schema.ts`（校验与归一工具）与 `config/env.ts`（环境探测），不单独建立 `utils/` 目录（避免出现只有一个函数的工具文件）。

### 1.3 子系统边界原则

1. **解析器必须是纯函数**：输入「文本/条目数组 + 上下文（基地址、SourceRef 骨架）」，输出「原始条目数组 + 警告数组」。不触网、不碰 DOM、不读全局状态（PRD §9.6）。
2. **只有 `services/` 与 `github/githubClient.ts` 可以发起网络请求**；`store/` 通过 `services/sourceLoader.ts` 编排，不直接调 fetch。
3. **只有 `ui/` 可以读写 DOM**；`player/videoPlayerController.ts` 是唯一允许直接操作 `<video>` 元素的非 UI 模块（它本身就是「DOM 适配器」）。
4. **只有 `storage/sourceStore.ts` 可以读写 localStorage**。

---

## 2. 技术选型与理由

### 2.1 总体结论

| 维度 | 选型 | 版本建议 |
| --- | --- | --- |
| 框架 | React 18（函数组件 + Hooks） | `react@^18.3.1`、`react-dom@^18.3.1` |
| 语言 | TypeScript（`strict: true`） | `typescript@^5.6.3` |
| 构建 | Vite 5 | `vite@^5.4.11`、`@vitejs/plugin-react@^4.3.4` |
| 样式 | Tailwind CSS 3（自定义断点）+ 少量全局 CSS | `tailwindcss@^3.4.15`、`postcss@^8.4.49`、`autoprefixer@^10.4.20` |
| 组件库 | **不引入 MUI**，自研无障碍组件（~10 个） | — |
| 图标 | `lucide-react`（按需 tree-shake） | `lucide-react@^0.460.0` |
| 状态管理 | Zustand | `zustand@^4.5.5` |
| 虚拟滚动 | `@tanstack/react-virtual` | `@tanstack/react-virtual@^3.10.8` |
| HLS | `hls.js`（**动态 import，不进首屏包**） | `hls.js@^1.5.17` |
| SHA-1 | `js-sha1`（同步、零依赖） | `js-sha1@^0.7.0` |
| Markdown | **不引入任何 Markdown 库**，自研纯文本链接提取器 | — |
| 运行时校验 | **手写校验器 + 类型守卫**（不引入 Zod） | — |
| 路由 | **不引入路由库**，hash 视图同步（`useHashView`） | — |
| HTTP | 原生 `fetch` + `AbortController`（不引入 axios） | — |
| 单元测试 | Vitest + Testing Library + jsdom + MSW | `vitest@^2.1.6`、`@testing-library/react@^16.1.0`、`@testing-library/user-event@^14.5.2`、`jsdom@^25.0.1`、`msw@^2.6.8` |
| E2E（QA 阶段） | Playwright（桌面 + 安卓视口模拟） | `@playwright/test@^1.49.0` |
| Lint / 格式 | ESLint 9（flat config）+ typescript-eslint + Prettier | `eslint@^9.15.0`、`typescript-eslint@^8.15.0`、`prettier@^3.3.3` |

### 2.2 关键选型理由

#### D-01 为什么放弃 MUI（默认技术栈调整）

主理人允许基于「安卓端包体积与触摸体验」调整默认栈。**决定：不用 MUI。**

| 对比项 | MUI（@mui/material + emotion） | Tailwind + 自研组件（本方案） | 结论 |
| --- | --- | --- | --- |
| 首屏 JS 体积（gzip） | 约 +95~130KB（core + emotion + 常用组件 + icons） | 约 +8~12KB（Tailwind 产物为 CSS，约 8~12KB gzip） | MUI 显著拖慢安卓 TTI（目标 ≤2.5s，AC-82） |
| 触摸体验 | 默认 ripple / hover 态需大量覆写；`ButtonBase` 触摸热区默认 36px，达不到 PRD ≥44px（AC-75） | 直接用工具类声明 `min-h-[44px] min-w-[44px]`，热区一次到位 | Tailwind 更易满足 AC-75 |
| 双端布局 | 需要 `sx` / `styled` 与断点主题，容器查询支持弱 | Tailwind `screens` 直接对齐 PRD 4 个断点 | Tailwind 更贴合 §7.1 |
| 组件需求量 | 本产品只需 ~10 个基础组件（按钮、图标按钮、抽屉、对话框、Toast、徽标、骨架屏、空态） | 自研 10 个组件约 600~800 行代码 | 自研成本可接受 |
| 可访问性 | 完善（但仍需补 aria） | 需自行实现焦点锁定、`role`、`aria-*`（PRD §9.3 已列明清单，可逐条实现） | 可控，且 PRD 已给出明确清单 |
| 风险 | 主题/样式覆盖复杂度、版本升级成本 | 需工程师自律（统一组件封装，禁止散落工具类堆叠） | 通过 §13 约定 + `ui/common/primitives.tsx` 收敛 |

> 若后续需要快速扩展复杂组件（数据表格、日期选择等），v1.1 可再评估引入 `@radix-ui/*` 无样式原语（体积小、a11y 好），v1.0 不引入。

#### D-02 状态管理：Zustand

| 方案 | 评估 |
| --- | --- |
| React Context + useReducer | 500 条列表 + 高频搜索/筛选场景下，Context 变更导致全树重渲染，难以满足 AC-83（≥40fps） |
| Redux Toolkit | 功能完备但体积与样板代码偏大（~12KB gzip + 样板），本产品状态模型简单（源列表 + 播放列表 + UI 偏好 + status 映射），收益不匹配 |
| **Zustand（选定）** | ~1KB gzip；`selector` 精确订阅，避免无关重渲染；可在 React 外（services / 播放器回调）直接 `getState()` / `setState()`，便于把「播放器事件 → status 更新」这类跨层回调接上；中间件可做持久化（但我们手写持久化以满足 `gvh.` 前缀与校验要求） |

#### D-03 运行时校验：手写，不引入 Zod

| 理由 | 说明 |
| --- | --- |
| 拒绝原因必须是**中文可读 + 指明原始字段名** | PRD §5.4 要求 `reason` 为「用户可读，中文」；§14.4 示例为「缺少必填字段 url（原始字段：title/thumbnail/duration）」。Zod 的 issue 需要二次映射才能产出这种文案 |
| 校验与归一是**同一遍扫描** | 手写可以在一次遍历中同时完成「别名归一 + 类型规整 + 校验 + 收集 warning」，Zod 需要「parse → transform → 再校验」两遍 |
| 体积 | Zod 约 14KB gzip，对安卓首屏不划算 |
| 纯函数可测性 | 手写校验器返回 `{ ok, value, reason }`，单测断言直观 |
| JSON Schema 仍要单独提供 | 无论用不用 Zod，`docs/03-data-format.md` 都必须给出 Draft 2020-12 Schema（PRD §9.6 要求），因此 Zod 不带来「单一事实来源」优势 |

#### D-04 是否引入 hls.js：**引入，但动态按需加载**

| 事实 | 结论 |
| --- | --- |
| PRD Q-05 默认决策为「支持 HLS（m3u8）播放」 | 必须能播 |
| Android Chrome / Android WebView **不支持**原生 HLS（仅 Safari / iOS 支持） | 不引入 hls.js 则 m3u8 在**桌面 Chrome/Firefox/Edge 与全部安卓端**都不可播，M3U 源的 `#EXT-X-STREAM-INF` 条目（PRD F-03b 明确要求可作为可播放项）全部失效 |
| hls.js 体积 | 完整包约 250KB min / ~70KB gzip；**放入独立 chunk，仅当用户实际播放 `containerFormat === 'hls'` 的条目时 `import('hls.js')`**，首屏包不受影响 |
| CORS | hls.js 通过 XHR/fetch 拉取分片，**要求服务端返回 CORS 头**；`raw.githubusercontent.com` 返回 `access-control-allow-origin: *`，可用。第三方 CDN 无 CORS 头时按 E-11（`cors_blocked`）处理 |
| 加密流 | `#EXT-X-KEY` 在解析阶段即拒绝（E-09），不交给 hls.js |
| 降级 | 若 `Hls.isSupported() === false` 且 `video.canPlayType('application/vnd.apple.mpegurl') === ''` → 抛 `GVH-E-12`（格式不兼容） |

**实现约束**：`player/hlsAdapter.ts` 是**唯一**允许 `import('hls.js')` 的文件；`vite.config.ts` 中通过 `build.rollupOptions.output.manualChunks` 把 `hls.js` 固定为独立 chunk（`hls`），便于验证首屏包不含它。

#### D-05 Markdown 解析：**不引入 Markdown 库**

PRD §9.4 安全红线明确「Markdown 不渲染为 HTML」「禁止将仓库内容作为 HTML 注入」。我们需要的只是**链接提取**，不是渲染。因此：

- 禁止引入 `marked` / `remark` / `markdown-it` / `react-markdown` / `rehype-*`（任何会把 Markdown 变成 HTML 字符串或 React 元素的库）。
- 自研 `parsers/markdownLinkParser.ts`：**逐行状态机**，只做 5 件事——识别围栏代码块（``` 开关）并跳过其内容、识别 ATX 标题（`^#{1,6}\s+`）记录当前分组、提取行内链接 `[text](url)`、提取裸链接、提取 `<video src>` / `<source src>` 的 `src` 属性值。**全程不产生任何 HTML 字符串**，输出只有 `{ title, url, sectionTag }`。
- 「标题分组写入 tags」按 PRD F-03c 格式：`section:<标题文本>`。

#### D-06 虚拟滚动：`@tanstack/react-virtual`

| 方案 | 评估 |
| --- | --- |
| 不虚拟化 | 500 条 × ~12 节点 = 6000 节点，无法满足 AC-84（DOM ≤ 300）与 AC-83（≥40fps） |
| `react-window` | 固定行列网格支持弱（需自行算 lanes），动态高度支持差 |
| **`@tanstack/react-virtual`（选定）** | Headless（~5KB gzip），原生支持 `lanes`（多列网格）、动态 `measureElement`、滚动位置读写；不接管样式，与 Tailwind 兼容 |
| 分页（PRD F-05 备选） | 破坏「滚动位置保持」「无限浏览」体验，且与搜索筛选命中计数语义冲突 |

**阈值策略**：统一走虚拟滚动（单一代码路径，避免「100 条走 A 路径、101 条走 B 路径」的测试矩阵爆炸）。`overscan` 设为 **2 行**（不是默认的 5~10），以满足 DOM 预算。

#### D-07~D-12 其余决策

| 编号 | 决策 | 理由 |
| --- | --- | --- |
| D-07 | 播放器 DOM 全局唯一、不随断点重挂载 | AC-78/AC-79 要求跨断点与旋转时播放不中断、进度不丢。若桌面/安卓各渲染一套 `<video>`，React 在布局切换时会卸载重建，进度归零。改为「单一 `<PlayerHost>` 常驻 + CSS 改变其呈现位置」 |
| D-08 | `<video>` 默认**不设置** `crossOrigin` | 不设 `crossOrigin` 时浏览器允许跨域媒体直接播放（无需 CORS 头）。若统一设置 `crossOrigin="anonymous"`，所有无 CORS 头的第三方 CDN 视频会从「可播」变成「CORS 失败」，与 PRD Q-02「允许任意 https 主机」冲突。仅在 hls.js 场景由 hls.js 自行处理 CORS |
| D-09 | 不做全量预探测 | 对 N 个视频逐个发 HEAD 会放大请求量、触发限流、拖慢首屏。`status` 在用户**首次播放尝试**时更新（`<video>` 元素本身即探测器）；列表初始全部 `unknown`，与 §5.5 状态机一致 |
| D-10 | 不引入路由库，用 hash 视图同步 | 只需 3 个视图（列表 / 源 / 我的）+ 播放页。`react-router` 约 12KB+ gzip 收益低。hash 同步可让**安卓硬件返回键**从播放页回到列表而不是退出应用（PRD §7.2「播放页独立跳转，返回按钮在左上」） |
| D-11 | 示例源双轨（网络 + 静态兜底） | 见 §15 Q-01 |
| D-12 | 错误码 `GVH-E-01`~`GVH-E-20` + `GVH-E-00` | 与 PRD §8.1 的 E-01~E-20 一一对应，便于 QA 断言；`GVH-E-00` 为全局兜底（PRD §8.2.7 要求兜底文案必须附带错误码） |

### 2.3 依赖清单（`package.json` 草案）

```json
{
  "name": "github-video-hub",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "lint": "eslint .",
    "format": "prettier --write \"src/**/*.{ts,tsx,css}\"",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "zustand": "^4.5.5",
    "@tanstack/react-virtual": "^3.10.8",
    "lucide-react": "^0.460.0",
    "js-sha1": "^0.7.0",
    "hls.js": "^1.5.17"
  },
  "devDependencies": {
    "typescript": "^5.6.3",
    "vite": "^5.4.11",
    "@vitejs/plugin-react": "^4.3.4",
    "tailwindcss": "^3.4.15",
    "postcss": "^8.4.49",
    "autoprefixer": "^10.4.20",
    "vitest": "^2.1.6",
    "@testing-library/react": "^16.1.0",
    "@testing-library/user-event": "^14.5.2",
    "@testing-library/jest-dom": "^6.6.3",
    "jsdom": "^25.0.1",
    "msw": "^2.6.8",
    "@playwright/test": "^1.49.0",
    "eslint": "^9.15.0",
    "@eslint/js": "^9.15.0",
    "typescript-eslint": "^8.15.0",
    "eslint-plugin-react-hooks": "^5.0.0",
    "prettier": "^3.3.3"
  }
}
```

**依赖安全约束（PRD §9.4）**：全部依赖为纯前端库，无任何「执行远端代码」能力；`hls.js` 与 `js-sha1` 需在 S5 发布前做漏洞扫描（`npm audit --production`）。

---

## 3. 系统架构

### 3.1 分层架构图

```mermaid
graph TB
  subgraph L4["L4 展示层 ui/ + hooks/"]
    direction LR
    UI_LAYOUT["布局<br/>AppShell / DesktopLayout<br/>MobileLayout / Sidebar / BottomNav"]
    UI_LIST["列表<br/>VideoGrid / VideoCard<br/>StatusBadge / ListStates"]
    UI_PLAYER["播放器<br/>PlayerHost / VideoElement<br/>PlayerControls"]
    UI_SOURCE["源与筛选<br/>SourceInput / SourceList<br/>SearchBox / FilterPanel"]
    UI_COMMON["通用<br/>ErrorBoundary / ToastHost<br/>ConfirmDialog / BottomSheet / primitives"]
    HOOKS["hooks<br/>useBreakpoint / useDebouncedValue<br/>useHashView / useKeyboardShortcuts / useLongPress"]
  end

  subgraph L3["L3 状态层 store/"]
    STORE["appStore（Zustand）<br/>sources / playlists / statusMap / ui / toasts"]
    SEL["selectors.ts<br/>派生数据（搜索+筛选结果、计数、标签选项）"]
  end

  subgraph L2["L2 编排服务层 services/ + player/ + sources/"]
    LOADER["sourceLoader<br/>解析输入→读取→识别→解析→归一"]
    PROBE["probeService<br/>播放失败后的状态判定阶梯"]
    CTRL["videoPlayerController<br/>播放控制 + 错误事件→status"]
    HLS["hlsAdapter<br/>动态 import('hls.js')"]
    MGR["sourceManager<br/>20 上限 / 去重 / 聚合"]
    SAMPLE["sampleSources<br/>网络示例 + 静态兜底"]
  end

  subgraph L1["L1 基础设施层 github/githubClient + storage/"]
    GH["githubClient<br/>raw 优先 / contents API / 限流检测"]
    HTTP["fetch + AbortController<br/>超时 10s / 5MB 上限 / 无凭据"]
    LS["sourceStore<br/>localStorage gvh.* 读写 + 校验 + 降级"]
  end

  subgraph L0["L0 领域核心层（纯函数，零 IO，零 React）"]
    TYPES["domain/types.ts"]
    SCHEMA["domain/schema.ts<br/>校验 / 归一 / URL 安全链"]
    NORM["domain/normalizer.ts"]
    IDGEN["domain/idGenerator.ts"]
    PARSERS["parsers<br/>json / m3u / markdown / directory"]
    DETECT["services/formatDetector.ts"]
    SEARCH["search/searchEngine.ts"]
    FILTER["filter/filterEngine.ts"]
    ERRS["error/errors.ts + errorCatalog.ts"]
    FMT["player/formatSupport.ts"]
    CFG["config/constants.ts + env.ts + logger.ts"]
  end

  L4 --> L3
  L3 --> L2
  L2 --> L1
  L2 --> L0
  L1 --> L0
  L3 --> L0
  L4 -.->|"仅类型导入"| L0

  classDef l0 fill:#e8f5e9,stroke:#2e7d32
  classDef l1 fill:#e3f2fd,stroke:#1565c0
  classDef l2 fill:#fff3e0,stroke:#ef6c00
  classDef l3 fill:#f3e5f5,stroke:#6a1b9a
  classDef l4 fill:#fce4ec,stroke:#ad1457
  class TYPES,SCHEMA,NORM,IDGEN,PARSERS,DETECT,SEARCH,FILTER,ERRS,FMT,CFG l0
  class GH,HTTP,LS l1
  class LOADER,PROBE,CTRL,HLS,MGR,SAMPLE l2
  class STORE,SEL l3
  class UI_LAYOUT,UI_LIST,UI_PLAYER,UI_SOURCE,UI_COMMON,HOOKS l4
```

### 3.2 依赖方向规则（强制）

```
L4 ui/hooks  →  L3 store  →  L2 services/player/sources  →  L1 infra  →  L0 domain
                     ↘         ↘                          ↘
                       ───────────→  L0 domain  ←───────────
```

| 规则 | 说明 |
| --- | --- |
| R-1 | **禁止反向依赖**：L0 不得 import L1~L4；L1 不得 import L2~L4；L2 不得 import L3/L4；L3 不得 import L4 |
| R-2 | L0 内部只允许 import `domain/types.ts` 与 `config/*`（常量/日志/环境），**不得 import 任何带 IO 或 DOM 的模块** |
| R-3 | `ui/` 不得直接 import L1/L2 的运行时实现（只能 import 类型）；UI 的一切数据来自 `store` 与 `selectors` |
| R-4 | 例外（唯一）：`ui/` 可以 import `error/errorCatalog.ts`（纯数据）与 `config/constants.ts`（纯常量） |
| R-5 | `player/videoPlayerController.ts` 允许操作 DOM（它是 DOM 适配器），但不得 import `ui/` |
| R-6 | `player/hlsAdapter.ts` 是唯一允许 `import('hls.js')` 的文件 |
| R-7 | `storage/sourceStore.ts` 是唯一允许访问 `window.localStorage` 的文件 |
| R-8 | `github/githubClient.ts` 与 `services/probeService.ts` 是唯一允许调用 `fetch` 的文件 |

**落地方式**：`eslint.config.js` 中用 `no-restricted-imports` 按目录配置（示例见 §13.4）。CI 执行 `npm run lint`，违反即失败。

### 3.3 数据模型关系图（classDiagram）

```mermaid
classDiagram
  class SourceRef {
    +string sourceId
    +string owner
    +string repo
    +string ref
    +string path
    +SourceKind kind
    +SourceFormat format
    +string|null rawUrl
    +string input
    +string addedAt
    +boolean isSample
  }

  class SourceDescriptor {
    +SourceRef ref
    +string normalizedInput
    +string|null rawUrl
    +string|null apiUrl
    +string[] candidateConfigNames
  }

  class Video {
    +string id
    +string title
    +string url
    +string|null thumbnail
    +number|null duration
    +SourceRef source
    +MimeType mimeType
    +string|null resolution
    +number|null size
    +string[] tags
    +string|null publishedAt
    +VideoStatus status
    +string|null statusReason
    +string|null description
    +ContainerFormat containerFormat
    +number order
  }

  class RejectedItem {
    +number index
    +string reason
    +unknown raw
  }

  class Playlist {
    +string id
    +string title
    +SourceRef source
    +Video[] videos
    +number videoCount
    +string fetchedAt
    +RejectedItem[] rejected
    +string[] warnings
    +string schemaVersion
  }

  class ParseResult {
    +Playlist playlist
    +Video[] videos
    +RejectedItem[] rejected
    +string[] warnings
    +number ignoredCount
  }

  class RawVideoItem {
    +number index
    +Record~string,unknown~ raw
    +string|null title
    +string|null url
    +string|null thumbnail
    +unknown duration
    +unknown tags
    +unknown publishedAt
    +unknown resolution
    +unknown size
    +unknown description
    +string|null sectionTag
    +string|null baseUrl
  }

  class RawParseOutput {
    +RawVideoItem[] items
    +string[] warnings
    +number ignoredCount
    +string|null detectedTitle
    +RawParseFailure|null failure
  }

  class RawSourceContent {
    +string sourceId
    +string contentType
    +string|null text
    +DirectoryEntry[]|null entries
    +string fetchedAt
    +number byteSize
    +string baseUrl
  }

  class DirectoryEntry {
    +string name
    +string path
    +number size
    +string type
    +string|null downloadUrl
  }

  class AppError {
    +ErrorCode code
    +string message
    +boolean retryable
    +number|null httpStatus
    +Record~string,unknown~ context
    +unknown cause
    +toDiagnosticString() string
  }

  class ErrorSpec {
    +ErrorCode code
    +string title
    +string messageTemplate
    +ErrorAction[] actions
    +boolean retryable
    +boolean autoRetry
    +ErrorSeverity severity
    +ErrorPresentation presentation
  }

  class SourceEntry {
    +SourceRef source
    +SourceLoadStatus loadStatus
    +AppError|null error
    +Playlist|null playlist
    +boolean stale
    +string|null lastSuccessAt
    +AlternativeFormat[] alternatives
  }

  class PlayerController {
    +HTMLVideoElement element
    +load(video) Promise~void~
    +togglePlay() void
    +seek(seconds) void
    +setVolume(v) void
    +setMuted(m) void
    +setRate(r) void
    +toggleFullscreen() Promise~void~
    +retry() Promise~void~
    +destroy() void
  }

  class SourceLoader {
    +loadSource(input) Promise~LoadSourceOutcome~
    +reloadSource(sourceId) Promise~LoadSourceOutcome~
  }

  class GithubClient {
    +fetchRaw(url, opts) Promise~RawSourceContent~
    +listDirectory(desc) Promise~DirectoryEntry[]~
    +checkRateLimit(headers) RateLimitInfo
  }

  class SourceStore {
    +loadPersistedState() PersistedState
    +saveSources(list) StorageResult
    +saveUiPrefs(prefs) StorageResult
    +clearAllGvhKeys() void
    +isAvailable() boolean
  }

  SourceDescriptor "1" *-- "1" SourceRef
  Video "1" *-- "1" SourceRef
  Playlist "1" *-- "1" SourceRef
  Playlist "1" *-- "0..*" Video
  Playlist "1" *-- "0..*" RejectedItem
  ParseResult "1" *-- "1" Playlist
  RawParseOutput "1" *-- "0..*" RawVideoItem
  RawSourceContent "1" *-- "0..*" DirectoryEntry
  SourceEntry "1" *-- "1" SourceRef
  SourceEntry "1" *-- "0..1" Playlist
  SourceEntry "1" *-- "0..1" AppError
  ErrorSpec "1" ..> "1" AppError : 描述
  SourceLoader ..> GithubClient : 使用
  SourceLoader ..> SourceDescriptor : 使用
  SourceLoader ..> RawParseOutput : 产出
  SourceLoader ..> ParseResult : 产出
  PlayerController ..> AppError : 抛出/上报
  SourceStore ..> SourceRef : 持久化
```

---

## 4. 模块职责

> 每个模块统一给出：**职责 / 输入 / 输出 / 依赖 / 边界（不做什么）/ 接口签名**。
> 签名中的类型定义见 `docs/03-data-format.md` §4（`src/domain/types.ts` 完整草案）。

### 4.1 `github/sourceInputParser.ts` — 源输入解析（F-01）

| 项 | 内容 |
| --- | --- |
| **职责** | 把用户输入的任意形态字符串规整为 `SourceDescriptor`；执行域名白名单、协议白名单、命名合法性、长度校验；生成 `sourceId` |
| **输入** | `input: string`（用户原始输入，≤2048 字符） |
| **输出** | `ParseInputResult = { ok: true; descriptor: SourceDescriptor } \| { ok: false; error: AppError }` |
| **依赖** | `domain/types`、`domain/schema`（`validateMediaUrl` 的主机白名单部分）、`domain/idGenerator`、`error/errors`、`config/constants` |
| **边界** | 不发起任何网络请求（AC-06/AC-07）；不判断文件是否存在；不解析文件内容；不猜测默认分支（`ref` 缺省统一记为 `"HEAD"`，由 `githubClient` 在目录 API 中用 `?ref=HEAD` 表达） |

**接口签名**

```ts
export type ParseInputResult =
  | { ok: true; descriptor: SourceDescriptor }
  | { ok: false; error: AppError };

/** 唯一对外入口。纯函数。 */
export function parseSourceInput(input: string): ParseInputResult;

/** 内部：形态识别（仅用于测试与日志） */
export type InputShape = 'shorthand' | 'raw' | 'blob' | 'tree' | 'repo-home' | 'invalid';
export function detectInputShape(input: string): InputShape;

/** 内部：把 blob URL 转为 raw URL（AC-02 要求精确相等） */
export function toRawUrl(owner: string, repo: string, ref: string, path: string): string;
```

**处理规则（与 PRD F-01 一致）**

1. `trim()` + 剔除不可见字符（`INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF\u00AD\u2060\u0000-\u001F\u007F]/g`）。

> **【分层保护说明 · 2026-12-05 补记】不可见字符的净化责任按 URL 段划分**
>
> 不可见字符（尤其 U+00AD SOFT HYPHEN / U+2060 WORD JOINER）在 URL 不同段落的暴露面与防护机制**完全不同**，不可一概而论：
>
> | URL 段 | 是否经 URL 解析器 | 谁在保护 | 说明 |
> | --- | --- | --- | --- |
> | **hostname** | ✅ 是 | **WHATWG URL 的 IDNA 规范化**（浏览器 / Node 内建，**不依赖我们的正则**） | IDNA 规范化会**静默丢弃** hostname 中的 U+00AD / U+2060。实测：`new URL('https://raw\u00AD.githubusercontent.com/o/r/main/a.json').hostname` → `raw.githubusercontent.com`。因此「伪装 hostname 绕过主机名白名单」这条路径**在正则修复前就已不成立** |
> | **path** | ✅ 是（但不做 IDNA） | **`INVISIBLE_CHARS` 正则** | URL 解析器**不清理** path 段，字符以百分号编码残留。实测：`new URL('https://github.com/o/r/blob/main/vid\u00ADeos/a.mp4').pathname` → `/o/r/blob/main/vid%C2%ADeos/a.mp4`（U+00AD 以 `%C2%AD` 残留）；U+2060 残留为 `%E2%81%A0`。**若不净化，`ref.path` 会携带伪装字符，导致请求 404 或指向非预期文件** |
> | **owner / repo** | ✅ 是（作为 path 的一部分） | **`INVISIBLE_CHARS` 正则** | 同 path 段。实测：`new URL('https://github.com/o\u00ADwner/repo').pathname` → `/o%C2%ADwner/repo` |
> | **简写形态**（`o\u2060/r@main`、`owner/repo`） | ❌ **否** | **`INVISIBLE_CHARS` 正则（唯一防线）** | 简写形态**完全不经过 URL 解析器**，字符原样进入 `ref.owner` / `ref.repo`。此时正则净化是**唯一**防线 |
> | **协议段** | ✅ 是 | **URL 解析器抛 `Invalid URL`** | 实测：`new URL('java\u00ADscript:alert(1)')` 抛 `Invalid URL`。非法协议伪装**不依赖正则**即可被拒 |
>
> **结论**：`INVISIBLE_CHARS` 正则的真实价值在于 **path / owner / repo 段** 与 **简写形态**——这两处 URL 解析器不管。hostname 段的保护来自浏览器内建的 IDNA 规范化，**不是本正则的功劳**；后人不得据此认为「hostname 安全靠这个正则」。
>
> **A 路的回退验证（非空洞性证明）**：临时回退正则后跑测试，`Tests 2 failed | 23 passed (25)` —— 5 个 R-D1b 单测中**测试 1/2/4 依然通过**（分别由 hostname 的 IDNA 规范化与协议段的 `Invalid URL` 保护），**只有测试 3（path/owner/repo 段）与测试 5（净化后无残留）失败**。这精确区分了「哪一层在保护哪一部分」，证明测试不是空洞断言。
>
> **关联**：`docs/05-test-plan.md` §5.2 的 S-19/S-20/S-20b、`docs/06-release-plan.md` §2.4 的 SEC-6/SEC-6b、`docs/07-process-log.md` 风险台账 R-D1b。
2. 长度 > 2048 → `GVH-E-20`。
3. 空/纯空白 → `GVH-E-20`，文案「请输入 GitHub 仓库地址或文件链接」（AC-08）。
4. 含 `://` → 走 URL 分支：`new URL(input)`；协议非 `https:`（含 `http:`、`javascript:`、`file:`、`data:`、`blob:`、`vbscript:`）→ 直接拒绝（AC-07）；主机不在白名单 → 拒绝（AC-06）。
5. 主机白名单：`github.com`、`www.github.com`、`raw.githubusercontent.com`、`gist.githubusercontent.com`。
6. 路径分类：
   - `/` + `{owner}/{repo}` → `repo-home`（`kind='directory'`, `path=''`）
   - `/{owner}/{repo}/blob/{ref}/{path}` → `kind='file'`，`rawUrl = https://raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}`
   - `/{owner}/{repo}/tree/{ref}/{path}` → `kind='directory'`
   - `/{owner}/{repo}/raw/{ref}/{path}` → 等同 blob
   - raw 域名：`/{owner}/{repo}/{ref}/{path}` → `kind='file'`，`rawUrl` 原样
7. 简写分支（无 `://`）：`owner/repo[@ref][/path]`。**`ref` 含 `/` 的处理（AC-05）**：若存在 `@`，则 `@` 之后到「第一个看起来像文件名的段（含扩展名且该段之后还有内容）」之前的部分整体作为 `ref`。实现策略：把 `@` 后字符串按 `/` 切段，从**末尾**向前收集段作为 `path`，直到遇到「含已知配置文件扩展名（`.json/.m3u/.m3u8/.md/.markdown`）或已知视频扩展名」的段为止；该段及其后全部为 `path`，其前全部为 `ref`。若无任何段含扩展名，则最后一个段为 `path`（视为目录），其余为 `ref`。
8. `owner`/`repo` 校验：`^[A-Za-z0-9._-]{1,100}$`；不匹配 → `GVH-E-20`。
9. `path` 规范化：去掉前导 `/`、去掉尾部 `/`、禁止含 `..` 段、长度 ≤1024；`path` 为空 → `kind='directory'`。
10. `ref` 缺省 = `"HEAD"`；`ref` 不得含空白，长度 1~200。
11. `sourceId = sha1("{owner}/{repo}@{ref}:{path}").slice(0,16)`。

> **注意（AC-01 与 AC-05 的张力）**：`owner/repo` 简写的 `ref` 为 `HEAD`，但 `owner/repo@feature/x/config/playlist.json` 的 `ref` 为 `feature/x`。两者 `sourceId` 不同，符合「稳定哈希」定义。若用户先加 `owner/repo`（HEAD）后加 `owner/repo@main/x.json`，会被视为两个源——这是**预期行为**（不同 ref 即不同源），但 UI 需在源详情中显示 `ref` 以便用户区分。

### 4.2 `github/githubClient.ts` — 源读取（F-02）

| 项 | 内容 |
| --- | --- |
| **职责** | 文件类源走 raw 直读；目录类源走 contents API；统一超时（10s）、大小上限（5MB）、无凭据、限流检测、网络类错误自动重试 1 次（指数退避） |
| **输入** | `SourceDescriptor` |
| **输出** | `RawSourceContent`（文件）或 `DirectoryEntry[]`（目录）；失败抛 `AppError` |
| **依赖** | `domain/types`、`error/errors`、`config/constants`、`config/logger` |
| **边界** | 不解析内容；不使用 Token；不设置 `credentials`；不递归子目录；不做任何代理/镜像；不缓存（v1.0 每次重新拉取） |

**接口签名**

```ts
export interface FetchOptions {
  /** 单次请求超时，默认 10_000 ms */
  timeoutMs?: number;
  /** 响应体大小上限，默认 5 * 1024 * 1024 */
  maxBytes?: number;
  /** 网络类错误自动重试次数，默认 1 */
  maxRetries?: number;
  /** 外部中止信号（组件卸载 / 切换源） */
  signal?: AbortSignal;
}

export interface RateLimitInfo {
  limited: boolean;
  remaining: number | null;
  resetAt: string | null;   // ISO 8601
}

/** 文件类源：raw 直读。返回文本与 baseUrl（用于相对路径解析）。 */
export function fetchRawContent(
  rawUrl: string,
  sourceId: string,
  opts?: FetchOptions
): Promise<RawSourceContent>;

/** 目录类源：contents API。 */
export function listDirectory(
  desc: SourceDescriptor,
  opts?: FetchOptions
): Promise<{ entries: DirectoryEntry[]; truncated: boolean; rateLimit: RateLimitInfo }>;

/** 目录 API 限流时的 raw 回退：按候选文件名逐个尝试 raw 直读。 */
export function fetchRawByCandidates(
  desc: SourceDescriptor,
  candidateNames: readonly string[],
  opts?: FetchOptions
): Promise<{ name: string; content: RawSourceContent } | null>;

/** 探测：Range GET 前 N 字节（用于 LFS 指针识别）。 */
export function fetchHeadBytes(url: string, byteCount: number, opts?: FetchOptions): Promise<string>;

export function readRateLimit(headers: Headers): RateLimitInfo;
```

**关键实现约定**

| 项 | 约定 |
| --- | --- |
| 请求构造 | `fetch(url, { method:'GET', credentials:'omit', cache:'no-store', signal })`；**永不**设置 `Authorization` / `Cookie` |
| 超时 | `AbortController` + `setTimeout(timeoutMs)`；超时 → `GVH-E-02` |
| 大小上限 | 优先用 `Content-Length` 预判；缺失时用 `ReadableStream` 逐块累计，超过 `maxBytes` 立即 `abort()` → `GVH-E-14`（附 `{size}MB`） |
| 文本判定 | `Content-Type` 以 `text/`、`application/json`、`application/vnd.apple.mpegurl`、`application/x-mpegurl` 开头，或扩展名为文本类 → 读为文本；否则 → `GVH-E-20`（文案「该文件不是受支持的配置格式」，PRD §6.2 #12） |
| 限流判定 | HTTP 403 且 `X-RateLimit-Remaining === '0'` → `GVH-E-03`（附 `resetAt`） |
| 404 | → `GVH-E-04`；401 → `GVH-E-05` |
| 断网 | `navigator.onLine === false` 或 `TypeError: Failed to fetch` → `GVH-E-01` |
| 自动重试 | 仅 `GVH-E-01` / `GVH-E-02` 自动重试 **1 次**，退避 `500ms ± 20% jitter`；4xx（含 403 限流、404、401）**不自动重试**（PRD Q-07） |
| 目录条目上限 | 返回条目 > 1000 时截断为前 1000 并置 `truncated = true`（提示「仅展示前 1000 个文件」） |
| `ref=HEAD` | contents API 支持 `?ref=HEAD`；raw 直读不支持 `HEAD` 语义，此时改用 `https://api.github.com/repos/{owner}/{repo}` 取 `default_branch` 后再拼 raw（该调用计 1 次配额，仅在文件类源且 `ref==='HEAD'` 时触发） |

> **限流降级链路（PRD E-03 / R-01）**：`listDirectory` 抛 `GVH-E-03` → `sourceLoader` 调用 `fetchRawByCandidates(desc, CANDIDATE_CONFIG_NAMES)`（候选：`playlist.json`、`index.json`、`videos.json`、`playlist.m3u`、`playlist.m3u8`、`index.m3u8`、`README.md`、`readme.md`）→ 命中则按该文件解析；未命中则 `sourceLoader` 回退到「保留本次会话内存中的上次成功结果 + 置 `stale=true` + 提示「数据可能已过期」」；仍无则向上抛 `GVH-E-03`。
> **注意**：v1.0 不持久化解析结果（PRD F-14），因此「上次成功结果」仅在**同一会话内**存在；刷新页面后不可用。这一点在 §16 作为 PRD 歧义登记。

### 4.3 `services/formatDetector.ts` — 源形态识别与优先级

| 项 | 内容 |
| --- | --- |
| **职责** | 判定源的 `SourceFormat`；对目录源按「JSON > M3U > Markdown > 目录视频」优先级选出主形态，并列出可切换的备选形态（AC-24） |
| **输入** | `SourceDescriptor` + `RawSourceContent`（文件）或 `DirectoryEntry[]`（目录） |
| **输出** | `FormatDetection = { primary: SourceFormat; alternatives: AlternativeFormat[]; reason: string }` |
| **依赖** | `domain/types`、`config/constants` |
| **边界** | 不发起请求；不解析内容（只做扩展名 / Content-Type / 首字符嗅探） |

```ts
export interface AlternativeFormat {
  format: SourceFormat;
  /** 触发该形态的条目名（目录源）或路径（文件源） */
  entryName: string;
  rawUrl: string | null;
}

export interface FormatDetection {
  primary: SourceFormat;
  alternatives: AlternativeFormat[];
  /** 用户可读说明，如「检测到多种源形态，已按优先级选择 JSON」 */
  notice: string | null;
}

export function detectFileFormat(content: RawSourceContent, path: string): FormatDetection;
export function detectDirectoryFormat(entries: DirectoryEntry[], baseRawUrl: string): FormatDetection;

/** 扩展名 → 形态；未知返回 'unknown' */
export function formatFromExtension(path: string): SourceFormat;
/** 扩展名 → 是否为视频文件（目录源白名单） */
export function isVideoFileName(name: string): boolean;
```

**规则**

| 场景 | 判定 |
| --- | --- |
| 文件源，扩展名 `.json` | `json` |
| 文件源，扩展名 `.m3u`/`.m3u8` | `m3u` |
| 文件源，扩展名 `.md`/`.markdown` | `markdown` |
| 文件源，扩展名为视频类 | `unknown`（提示「这是一个视频文件，不是配置；请改为其所在目录或播放列表」，抛 `GVH-E-20`） |
| 文件源，扩展名未知 | 嗅探：`Content-Type` 含 `json` 或首个非空字符为 `{`/`[` → `json`；首行含 `#EXTM3U` 或 `#EXTINF` → `m3u`；含 Markdown 链接语法 → `markdown`；否则 → `unknown` → `GVH-E-20` |
| 目录源 | 扫描条目名（大小写不敏感）：命中 `playlist.json`/`index.json`/`videos.json` → `json`；命中 `*.m3u`/`*.m3u8` → `m3u`；命中 `README.md`/`readme.md`/`*.md` → `markdown`；存在视频扩展名文件 → `directory`。按 JSON > M3U > Markdown > directory 取 `primary`，其余进 `alternatives` |
| 目录源无任何可用形态 | `primary='unknown'` → `GVH-E-16` |

### 4.4 `parsers/jsonPlaylistParser.ts` — JSON 播放列表解析（F-03a）

| 项 | 内容 |
| --- | --- |
| **职责** | 解析 3 种顶层形态；按别名表归一字段；产出 `RawVideoItem[]` |
| **输入** | `text: string`、`ctx: ParseContext`（`{ source: SourceRef; baseUrl: string }`） |
| **输出** | `RawParseOutput` |
| **依赖** | `domain/types`、`error/errors` |
| **边界** | 不做字段级校验（交 `normalizer`）；不生成 `id`；不解析相对路径（交 `normalizer`，但会传入 `baseUrl`）；不抛「单项错误」——单项问题全部以 `RawVideoItem` 形式交给 normalizer 判定 |

```ts
export interface ParseContext {
  source: SourceRef;
  /** 相对路径解析基地址（该配置文件的 raw URL 的目录部分） */
  baseUrl: string;
}

export function parseJsonPlaylist(text: string, ctx: ParseContext): RawParseOutput;

/** 顶层形态提取；失败抛 GVH-E-06 */
export function extractTopLevelArray(parsed: unknown): { items: unknown[]; title: string | null };

/** 别名归一（大小写不敏感，命中即用）；导出供 normalizer 与单测复用 */
export const FIELD_ALIASES: Readonly<Record<StandardField, readonly string[]>>;
export function pickAliasedField(raw: Record<string, unknown>, field: StandardField): { value: unknown; usedAlias: string | null };
```

**规则**

- `JSON.parse` 失败 → 抛 `GVH-E-06`，从错误消息提取位置（Chrome：`at position N`；Firefox：`at line L column C`）并换算为「第 L 行第 C 列」，无法提取时省略位置。
- 顶层形态：`Array.isArray(parsed)` → 数组本身；对象则依次尝试 `videos` / `items` / `entries`（**大小写不敏感**）；命中则用之；对象但无这三个键 → 若对象本身含 `url`/`src` 则视为「单项」包装为单元素数组并记 warning；否则抛 `GVH-E-06`（文案「JSON 顶层结构不受支持：需要数组，或包含 videos / items / entries 数组的对象」）。
- 顶层 `title` / `name` → `detectedTitle`（用作 `Playlist.title`）。
- 每个元素若是对象 → `RawVideoItem`；若非对象（字符串/数字/null）→ 仍产出 `RawVideoItem`，`raw` 原样保留，`title`/`url` 为 `null`（normalizer 会拒收并给出原因）。
- 别名表（与 PRD F-03a 完全一致）：

| 标准字段 | 别名（大小写不敏感） |
| --- | --- |
| `title` | `title` / `name` / `label` |
| `url` | `url` / `src` / `file` / `link` / `videourl` / `video_url` |
| `thumbnail` | `thumbnail` / `thumb` / `poster` / `cover` / `image` |
| `duration` | `duration` / `length` / `durationseconds` / `duration_seconds` |
| `tags` | `tags` / `categories` / `keywords` |
| `publishedAt` | `publishedat` / `published_at` / `date` / `created_at` |
| `resolution` | `resolution` / `quality` |
| `size` | `size` / `bytes` / `filesize` |
| `description` | `description` / `desc` / `summary` |
| `id` | `id` / `guid` / `uid`（**注意**：源内 `id` 不直接采用，仅记入 `raw`；应用内 `id` 一律由 `sha1(sourceId + "::" + url)` 生成，见 §16 反馈） |

### 4.5 `parsers/m3uParser.ts` — M3U/M3U8 解析（F-03b）

| 项 | 内容 |
| --- | --- |
| **职责** | 逐行解析 `#EXTM3U` / `#EXTINF` / `#EXT-X-STREAM-INF` / `#EXT-X-KEY`；相对路径交由 normalizer 基于 `baseUrl` 解析 |
| **输入** | `text: string`、`ctx: ParseContext` |
| **输出** | `RawParseOutput`（`failure` 字段用于整体失败） |
| **依赖** | `domain/types` |
| **边界** | 不解析加密；不解析 `#EXT-X-MEDIA`（字幕/音轨，v1.0 忽略并记 warning）；不递归子播放列表内容；不请求任何 URL |

```ts
export function parseM3u(text: string, ctx: ParseContext): RawParseOutput;

export interface ExtInfInfo {
  duration: number | null;   // -1 或缺失 → null
  title: string | null;
  attributes: Record<string, string>;
}
export function parseExtInf(line: string): ExtInfInfo | null;
export function parseAttributeList(raw: string): Record<string, string>;
```

**逐行状态机**

| 状态 | 输入行 | 动作 |
| --- | --- | --- |
| `HEADER` | `#EXTM3U` | 置 `hasHeader = true`，进入 `BODY` |
| `HEADER` | 其他 | `hasHeader = false`，记 warning「缺少 #EXTM3U 首行，已按宽松模式解析」（AC-20），进入 `BODY` 并**重新处理该行** |
| `BODY` | 空行 / 纯注释 `#...`（非已知指令） | 忽略；未知指令记 warning「忽略未知指令 {name}」 |
| `BODY` | `#EXTINF:...` | 解析 duration/title，置 `pendingExtInf`；若已有未消费的 `pendingExtInf` → 前一条记为失败（`failure` 项：「#EXTINF 后缺少 URL 行」） |
| `BODY` | `#EXT-X-STREAM-INF:...` | 解析 `RESOLUTION` / `BANDWIDTH`，置 `pendingStreamInf` |
| `BODY` | `#EXT-X-KEY:...` | 置 `hasEncryption = true`，记 warning；**该流整体标记**（见下） |
| `BODY` | `#EXT-X-VERSION` / `#EXT-X-TARGETDURATION` / `#EXT-X-MEDIA-SEQUENCE` | 仅记录到 `ctx` 调试信息，不影响解析 |
| `BODY` | 非 `#` 开头的行 | 作为媒体 URL：与 `pendingExtInf` / `pendingStreamInf` 组合成一条 `RawVideoItem`；URL 为空 → 该条目标记失败 |
| `END` | 文件结束且存在未消费的 `pendingExtInf` | 记一条失败（「#EXTINF 后缺少 URL 行」） |

**加密流处理（E-09）**：检测到 `#EXT-X-KEY`（且 `METHOD` 不为 `NONE`）时：
- 若整个文件只有加密流 → `RawParseOutput.failure = { code: 'GVH-E-09' }`（源整体失败，文案「该播放列表为加密流，暂不支持播放」）。
- 若文件混合加密与非加密条目 → 加密条目不进 `items`，改为进 `RawParseOutput.encryptedIndexes`（normalizer 将其转为 `rejected` 项，reason「加密 HLS 流，暂不支持」），其余条目正常（PRD E-09 回退行为）。

**`#EXT-X-STREAM-INF` 条目**：`url` 为子播放列表地址；`title` 取 `NAME` 属性，缺省取 URL 末段文件名；`resolution` 取 `RESOLUTION`（形如 `1920x1080`，已符合 `^\d{2,5}x\d{2,5}$`）；`containerFormat` 由 normalizer 依据 `.m3u8` 扩展名推断为 `hls`。

### 4.6 `parsers/markdownLinkParser.ts` — Markdown 链接提取（F-03c）

| 项 | 内容 |
| --- | --- |
| **职责** | **只提取链接，不渲染 HTML**；识别标题分组写入 `sectionTag`；跳过图片、代码块、非视频链接 |
| **输入** | `text: string`、`ctx: ParseContext` |
| **输出** | `RawParseOutput`（`ignoredCount` 记录被忽略的非视频链接数量） |
| **依赖** | `domain/types`、`domain/schema`（`isLikelyVideoUrl`） |
| **边界** | **禁止**产生任何 HTML 字符串；不解析 front-matter 之外的自定义指令；不解析表格/脚注/HTML 块（除 `<video>`/`<source>` 的 `src`）；不请求任何 URL；不处理引用式链接 `[a][b]` + `[b]: url`（v1.0 忽略并记 warning） |

```ts
export function parseMarkdownLinks(text: string, ctx: ParseContext): RawParseOutput;

/** 提取单行内的所有候选链接（供单测） */
export interface MarkdownLinkCandidate {
  kind: 'inline' | 'bare' | 'angle' | 'video-tag' | 'source-tag';
  title: string | null;
  url: string;
}
export function extractLinksFromLine(line: string): MarkdownLinkCandidate[];
```

**逐行规则**

1. **YAML front-matter**：文件以 `---\n` 开头则跳过到下一个 `---` 行（内容不解析）。
2. **围栏代码块**：行匹配 `^\s*(```|~~~)` → 切换 `inFence`；`inFence === true` 时**整行跳过**（AC-21）。
3. **ATX 标题**：`^(#{1,6})\s+(.+?)\s*#*$` → `currentSection = 标题文本.trim()`；后续链接的 `sectionTag = "section:" + currentSection`（AC-22）。
4. **Setext 标题**（下一行全为 `=` 或 `-`）→ 同样更新 `currentSection`。
5. **图片**：`!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)` → **跳过**，`ignoredCount++`。
6. **行内链接**：`\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)` → `{kind:'inline', title: 文本, url}`。
7. **尖括号裸链接**：`<(https?:\/\/[^>\s]+)>` → `{kind:'angle', title: null, url}`。
8. **行内裸链接**：`(https?:\/\/[^\s<>()\[\]"'` + "`" + `]+)` → `{kind:'bare', title: null, url}`（需先剔除本行已匹配的 inline/angle 片段，避免重复）。
9. **HTML 媒体标签**：`<video[^>]*\ssrc=["']([^"']+)["']` 与 `<source[^>]*\ssrc=["']([^"']+)["']` → `{kind:'video-tag'|'source-tag', title: null, url}`。**只读取 `src` 属性字符串**，不解析标签结构、不构造 DOM。
10. **视频判定**：`isLikelyVideoUrl(url)` —— 扩展名（忽略 query/hash）属于 `{.mp4,.webm,.m4v,.mov,.ogv,.mkv,.m3u8,.m3u}` → 纳入；否则 `ignoredCount++` 并记入 `warnings`（最多记 20 条，避免膨胀）。
11. **裸链接标题兜底**：取 URL path 末段文件名（去扩展名），无末段则取整个 URL（normalizer 会截断到 200 字符）。
12. **相对路径**：`./a.mp4`、`videos/a.mp4` → 保留原样，`baseUrl` 交 normalizer 解析；**若无法基于 `baseUrl` 唯一定位**（如 `../x.mp4` 越出仓库根）→ 该条进 `rejected`，reason「相对路径无法解析」。

### 4.7 `parsers/directoryVideoParser.ts` — 目录视频文件解析（F-03d）

| 项 | 内容 |
| --- | --- |
| **职责** | 从目录条目中过滤视频文件，生成 `RawVideoItem[]`；识别疑似 LFS 指针文件 |
| **输入** | `entries: DirectoryEntry[]`、`ctx: ParseContext` |
| **输出** | `RawParseOutput`（含 `lfsSuspects: string[]` 供 loader 做二次确认） |
| **依赖** | `domain/types`、`domain/schema`、`config/constants` |
| **边界** | **不递归子目录**；不请求文件内容（LFS 确认由 loader 调 `githubClient.fetchHeadBytes` 完成）；不处理 `type !== 'file'` 的条目 |

```ts
export function parseDirectoryVideos(entries: DirectoryEntry[], ctx: ParseContext): RawParseOutput;

export const VIDEO_EXTENSIONS: readonly string[] = ['.mp4', '.webm', '.m4v', '.mov', '.ogv', '.mkv'];
export const LFS_POINTER_MAX_BYTES = 1024;
```

**规则**

- 只处理 `entry.type === 'file'` 且 `isVideoFileName(entry.name)` 的条目。
- `title` = 文件名去扩展名，`_` 与 `-` 替换为空格，`.trim()`（AC-23）。
- `url` = `entry.downloadUrl ?? toRawUrl(owner, repo, ref, entry.path)`。
- `size` = `entry.size`。
- `mimeType` / `containerFormat` 由 normalizer 依扩展名推断。
- **LFS 疑似**：`entry.size <= 1024` 且扩展名为视频 → 进 `lfsSuspects`；`sourceLoader` 对每个 suspect 调 `fetchHeadBytes(url, 200)`，若前缀为 `version https://git-lfs.github.com/spec/v1` → 该条目 `status='lfs_unavailable'`、`statusReason='该文件通过 Git LFS 存储，无法直接播放'`（E-15）；否则保持 `unknown`。**为控制请求量，suspect 数量上限 20，超出部分仅标记 warning「存在 N 个疑似 LFS 文件未逐一确认」**。
- 条目数 > 1000：只取前 1000（githubClient 已截断），记 warning「仅展示前 1000 个文件」。
- 目录中若同时存在子目录 → 记 warning「子目录未扫描」（PRD §6.2 #7）。

### 4.8 `domain/schema.ts` — 类型校验与归一工具（F-04 上半）

| 项 | 内容 |
| --- | --- |
| **职责** | 提供**所有**字段级校验与归一纯函数：URL 安全链、标题规整、duration 解析、tags 规整、日期解析、mimeType/containerFormat 推断、Video/SourceRef 运行时校验 |
| **输入** | 原始值 |
| **输出** | `{ ok: true; value: T } \| { ok: false; reason: string }` 或直接返回规整后的值 |
| **依赖** | `domain/types`、`config/constants`（仅常量） |
| **边界** | 不做 IO；不抛异常（全部返回判别联合）；不生成 `id`（在 `idGenerator`）；不修改入参 |

```ts
// ── URL 安全链（§10 安全设计的唯一实现处） ─────────────────────
export type UrlRejectReason =
  | 'empty' | 'too_long' | 'unparsable' | 'bad_protocol'
  | 'private_address' | 'not_allowed_host' | 'relative_unresolvable';

export interface UrlCheckResult {
  ok: boolean;
  url: string | null;          // 规整后的绝对 https URL
  reason: UrlRejectReason | null;
  /** http → https 升级时为 true（normalizer 据此记 warning） */
  upgraded: boolean;
}

/** 视频/缩略图 URL 校验：协议 → 长度 → 可解析 → 内网黑名单 → 相对路径解析 */
export function validateMediaUrl(input: unknown, baseUrl?: string): UrlCheckResult;

/** 源输入主机白名单校验（F-01 用） */
export function isAllowedSourceHost(hostname: string): boolean;

/** 内网/回环黑名单（§10.2） */
export function isPrivateHost(hostname: string): boolean;

/** 相对路径 → 绝对 URL；越界或不可解析时返回 null */
export function resolveAgainstBase(candidate: string, baseUrl: string): string | null;

// ── 字段归一 ────────────────────────────────────────────────
export function normalizeTitle(input: unknown, fallbackUrl: string | null): string | null;
export function parseDuration(input: unknown): number | null;         // "01:02:03" → 3723；-1 → null
export function normalizeTags(input: unknown): { tags: string[]; truncated: boolean };
export function parsePublishedAt(input: unknown): string | null;       // → ISO 8601 UTC
export function parseResolution(input: unknown): string | null;
export function parseSize(input: unknown): number | null;
export function normalizeDescription(input: unknown): string | null;
export function inferMimeType(url: string): MimeType;
export function inferContainerFormat(url: string, mimeType: MimeType): ContainerFormat;

// ── 运行时校验（类型守卫） ───────────────────────────────────
export function isVideoStatus(v: unknown): v is VideoStatus;
export function isContainerFormat(v: unknown): v is ContainerFormat;
export function isMimeType(v: unknown): v is MimeType;
export function validateVideo(v: unknown): { ok: true; video: Video } | { ok: false; reason: string };
export function validateSourceRef(v: unknown): { ok: true; ref: SourceRef } | { ok: false; reason: string };
export function validatePlaylist(v: unknown): { ok: true; playlist: Playlist } | { ok: false; reason: string };
```

**关键规则表**

| 字段 | 规则 |
| --- | --- |
| `url` | ① 非字符串/空 → `empty`；② 长度 > 2048 → `too_long`；③ `new URL()` 失败 → `unparsable`；④ 协议为 `http:` → 升级为 `https:` 并置 `upgraded=true`（AC-26）；协议为 `javascript:`/`data:`/`file:`/`blob:`/`vbscript:`/`ftp:`/`magnet:`/`rtmp:`/`rtsp:` → `bad_protocol`（AC-89）；⑤ 主机命中内网黑名单 → `private_address`（AC-27）；⑥ 相对路径且 `baseUrl` 存在 → `resolveAgainstBase`；`baseUrl` 缺失 → `relative_unresolvable` |
| `title` | 非字符串 → 用 fallback（URL 末段文件名去扩展名）；去控制字符（`\u0000-\u001F\u007F`）；trim；空 → fallback；长度 > 200 → 截断到 200 |
| `duration` | number：整数化（`Math.round`），`< 0` → `null`，`> 86400` → `null` 并 warning；string：`mm:ss` / `hh:mm:ss` / 纯数字 → 秒；其他 → `null` |
| `tags` | 非数组 → 单值包装为 `[v]`（若为字符串）；每项转字符串、trim、去空、长度截断到 40；去重（保留首次出现顺序）；超过 20 个 → 截断并 `truncated=true` |
| `publishedAt` | `Date.parse` 成功 → `new Date(ms).toISOString()`；失败 → `null`。**仅接受含时区或日期型的字符串**；纯数字（时间戳）v1.0 不支持 → `null` |
| `resolution` | 正则 `^\d{2,5}x\d{2,5}$`（允许 `X` 大写，输出统一小写 `x`）；不匹配 → `null` |
| `size` | 整数 ≥0 且 ≤1e11；否则 `null` |
| `mimeType` | 依扩展名推断：`.mp4/.m4v` → `video/mp4`；`.webm` → `video/webm`；`.ogv/.ogg` → `video/ogg`；`.mov` → `video/quicktime`；`.mkv` → `video/x-matroska`；`.m3u8/.m3u` → `application/vnd.apple.mpegurl`；未知 → `application/octet-stream` |
| `containerFormat` | `.mp4/.m4v` → `mp4`；`.webm` → `webm`；`.ogv/.ogg` → `ogg`；`.mov` → `mov`；`.mkv` → `mkv`；`.m3u8/.m3u` → `hls`；未知 → `unknown` |

### 4.9 `domain/idGenerator.ts` — 稳定 ID

```ts
/** sourceId = sha1("{owner}/{repo}@{ref}:{path}") 前 16 位小写十六进制 */
export function createSourceId(owner: string, repo: string, ref: string, path: string): string;

/** videoId = sha1(sourceId + "::" + url) 前 16 位小写十六进制 */
export function createVideoId(sourceId: string, url: string): string;

/** playlistId = sha1("playlist::" + sourceId) 前 16 位（与 §14.4 示例一致，区别于 sourceId） */
export function createPlaylistId(sourceId: string): string;

/** 导出底层实现以便单测用已知向量校验 */
export function sha1Hex(input: string): string;
```

**实现约定**：使用 `js-sha1` 的 `sha1(input)`（UTF-8 编码，输出小写十六进制）。**不使用 `crypto.subtle.digest`**：后者为异步且仅在安全上下文可用，会迫使 normalizer 变成异步并破坏「纯函数同步」约定。

### 4.10 `domain/normalizer.ts` — 统一转换（F-04）

| 项 | 内容 |
| --- | --- |
| **职责** | `RawParseOutput` → `ParseResult`：逐项归一 + 校验 + 生成 id + 去重 + 收集 `rejected` / `warnings`；组装 `Playlist` |
| **输入** | `RawParseOutput`、`ctx: ParseContext`、`opts: { title?: string; now?: string }` |
| **输出** | `ParseResult`（`{ playlist, videos, rejected, warnings, ignoredCount }`） |
| **依赖** | `domain/types`、`domain/schema`、`domain/idGenerator`、`config/constants` |
| **边界** | 不做 IO；不修改输入；**单项失败不抛异常**（进 `rejected`）；仅在「全部条目被拒绝」时通过返回值标记（不抛），由 loader 决定是否升级为 `GVH-E-16` |

```ts
export interface NormalizeOptions {
  /** Playlist.title 覆盖值（目录源用仓库名） */
  fallbackTitle?: string;
  /** 当前时间（ISO），便于单测固定 */
  now?: string;
}

export function normalizeToPlaylist(
  raw: RawParseOutput,
  ctx: ParseContext,
  opts?: NormalizeOptions
): ParseResult;

/** 单项归一（导出供单测与探测复用） */
export function normalizeItem(
  item: RawVideoItem,
  ctx: ParseContext
): { ok: true; video: Video } | { ok: false; reason: string; warnings: string[] };
```

**处理流程**

```
for each RawVideoItem (index 保持源内原始序号):
  1. url = validateMediaUrl(item.url, item.baseUrl ?? ctx.baseUrl)
     ├─ !ok → rejected.push({ index, reason: urlReasonToChinese(url.reason), raw: item.raw }); continue
     └─ upgraded → warnings.push("条目 index={i} 的 url 使用 http 协议，已自动升级为 https")
  2. title = normalizeTitle(item.title, url)  // 缺失时取 URL 末段文件名
  3. duration / tags / publishedAt / resolution / size / description 各自归一
  4. thumbnail = validateMediaUrl(item.thumbnail) ? url : null   // 缩略图失败不拒绝条目，只置 null + warning
  5. mimeType / containerFormat 推断
  6. id = createVideoId(source.sourceId, url)
  7. 若 id 已存在于 seen → warnings.push("条目 index={i} 与 index={j} 的 URL 重复，已去重"); continue（保留首次出现）
  8. status = 'unknown', statusReason = null
  9. video.order = item.index        // 源内原始序号
  10. validateVideo(video) 二次兜底；失败 → rejected
组装 Playlist:
  id = createPlaylistId(source.sourceId)
  title = raw.detectedTitle ?? opts.fallbackTitle ?? repo 名 ?? '未命名播放列表'
  videos 按 order 升序
  videoCount = videos.length
  fetchedAt = opts.now ?? new Date().toISOString()
  rejected / warnings（warnings 截断到 50 条，每条 ≤200 字符）
  schemaVersion = '1.0'
```

**`order` 语义（消除歧义）**：`order` = 该条目在源中的**原始序号**（从 0 开始）。被拒绝的条目与被去重的条目**仍然占用序号**。因此 §14.4 示例中 4 个视频的 `order` 为 0/1/2/3、第 5 项（index=4）被拒绝，是一致的。

**`reason` 文案规范（中文可读 + 指明原始字段）**

| 场景 | reason 示例 |
| --- | --- |
| 缺 url | `缺少必填字段 url（原始字段：title/thumbnail/duration）` |
| url 协议非法 | `url 协议不受支持（javascript:），仅允许 https` |
| url 内网地址 | `url 指向不允许的内网地址（192.168.1.1）` |
| url 无法解析 | `url 不是合法的地址（原始值：{截断到 80 字符}）` |
| url 相对路径不可解析 | `url 为相对路径且无法基于源地址解析（原始值：../a.mp4）` |
| 条目非对象 | `条目不是对象（实际类型：string）` |
| 加密流 | `加密 HLS 流（#EXT-X-KEY），暂不支持` |
| 相对路径越界 | `相对路径超出仓库根目录，无法解析` |

### 4.11 `player/formatSupport.ts` — 编码/容器兼容性判定

| 项 | 内容 |
| --- | --- |
| **职责** | 判定容器是否可播、选择播放策略（native / hls.js / none）、生成 E-12 的具体原因文案 |
| **输入** | `{ url, mimeType, containerFormat }` + `EnvInfo` |
| **输出** | `FormatSupportResult` |
| **依赖** | `domain/types`、`config/env` |
| **边界** | **不做元数据探测**（PRD Q-04）；不承诺「一定可播」——最终以 `<video>` 实际 `error` 事件为准；不引入软件解码 |

```ts
export type PlaybackStrategy = 'native' | 'hlsjs' | 'none';

export interface FormatSupportResult {
  container: ContainerFormat;
  /** 容器层面是否可播（canPlayType !== ''） */
  containerSupported: boolean;
  strategy: PlaybackStrategy;
  /** 已知必然不支持的容器（flv/wmv/avi/rmvb/mpg/ts） */
  knownUnsupported: boolean;
  /** E-12 文案中的「{container/codec 提示}」片段 */
  codecHint: string;
  /** 建议格式文案 */
  suggestion: string;
}

export function detectFormatSupport(
  video: Pick<Video, 'url' | 'mimeType' | 'containerFormat'>,
  env: EnvInfo
): FormatSupportResult;

/** 编码级能力探测（用于生成准确文案，不用于预判禁用） */
export interface CodecCapability {
  h264: boolean; hevc: boolean; av1: boolean;
  vp8: boolean; vp9: boolean;
  aac: boolean; ac3: boolean; opus: boolean;
}
export function probeCodecCapability(): CodecCapability;

/** 由 URL/文件名推断可能的编码提示（如 ?codec=hevc、文件名含 x265） */
export function inferCodecHintFromUrl(url: string): string | null;
```

**判定表**

| 条件 | `strategy` | 说明 |
| --- | --- | --- |
| `containerFormat === 'hls'` 且 `Hls.isSupported()`（运行时探测） | `hlsjs` | 动态加载 hls.js |
| `containerFormat === 'hls'` 且 `canPlayType('application/vnd.apple.mpegurl') !== ''` | `native` | Safari / iOS |
| `containerFormat === 'hls'` 且两者皆否 | `none` | → `GVH-E-12` |
| 扩展名 ∈ `{.flv,.wmv,.avi,.rmvb,.rm,.mpg,.mpeg,.vob,.ts,.m2ts}` | `none` | `knownUnsupported=true`，直接 `format_incompatible`（不发请求） |
| `canPlayType(mimeType) === ''` | `none` | → `GVH-E-12` |
| 其他 | `native` | 交给 `<video>` |

**安卓 WebView 差异（PRD R-06）**

| 差异 | 处理 |
| --- | --- |
| Android WebView 的 `canPlayType('video/x-matroska')` 在部分机型返回 `maybe`，但实际只能播 MKV 内的 H.264/VP9 | 不预判禁用；播放失败按 `MEDIA_ERR_SRC_NOT_SUPPORTED` → `format_incompatible`，文案给出「建议改用 MP4(H.264) 或 WebM」 |
| HEVC（H.265）在 Android 8+ 多数机型**硬件**支持但 WebView 未必暴露 | `probeCodecCapability()` 用 `MediaSource.isTypeSupported('video/mp4; codecs="hvc1.1.6.L93.B0"')` 探测（Chromium 支持）；仅用于生成文案（AC-59 要求提示「疑似 H.265/HEVC 编码」），不用于预判禁用 |
| AC-3 音轨 | `MediaSource.isTypeSupported('audio/mp4; codecs="ac-3"')` 为 false 时，若播放失败，文案补充「音轨可能为 AC-3」 |
| Android WebView 低端机内存紧张 | `video.preload='metadata'` + 列表中绝不创建 `<video>`（只有播放页创建） |

### 4.12 `player/videoPlayerController.ts` — 播放与控制（F-06 / F-07）

| 项 | 内容 |
| --- | --- |
| **职责** | 封装单个 `<video>` 元素：加载、播放/暂停、进度、音量、倍速、全屏；把媒体事件映射为 `status` 更新与 `AppError`；保留播放进度用于重试 |
| **输入** | `HTMLVideoElement` + 回调 |
| **输出** | `PlayerController` 实例 |
| **依赖** | `domain/types`、`player/formatSupport`、`player/hlsAdapter`、`services/probeService`、`error/errors`、`config/logger` |
| **边界** | 不直接改 store（通过 `onStatusChange` 回调上抛）；不创建 DOM（元素由 UI 传入）；不做自动播放；不记录播放历史 |

```ts
export interface PlayerCallbacks {
  /** status 变化上抛（store 据此写 statusMap） */
  onStatusChange: (videoId: string, status: VideoStatus, reason: string | null) => void;
  /** 需要用户可见的错误（toast / 错误条） */
  onError: (videoId: string, error: AppError, resumeTime: number | null) => void;
  /** 播放真正开始（用于 AC-35「2 秒内开始播放」度量） */
  onPlaying: (videoId: string) => void;
  onTimeUpdate?: (currentTime: number, duration: number | null) => void;
  onRateChange?: (rate: number) => void;
  onVolumeChange?: (volume: number, muted: boolean) => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
}

export interface PlayerController {
  readonly element: HTMLVideoElement;
  load(video: Video): Promise<void>;
  togglePlay(): void;
  play(): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  seekBy(deltaSeconds: number): void;
  setVolume(volume: number): void;      // 0~1；设置时自动取消静音（AC-38）
  setMuted(muted: boolean): void;
  toggleMute(): void;
  setRate(rate: PlaybackRate): void;
  toggleFullscreen(): Promise<void>;
  /** 从上次失败位置重试（AC-60 要求偏差 ≤2s） */
  retry(): Promise<void>;
  getResumeTime(): number | null;
  destroy(): void;
}

export type PlaybackRate = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2;
export const PLAYBACK_RATES: readonly PlaybackRate[] = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function createPlayerController(
  element: HTMLVideoElement,
  callbacks: PlayerCallbacks,
  deps?: { probe?: ProbeService; hls?: HlsAdapter }
): PlayerController;
```

**媒体事件 → status 映射（落地 §5.5 状态机）**

| 事件 | 判定 | status | 错误码 |
| --- | --- | --- | --- |
| `loadedmetadata` / `canplay` | 元数据加载成功 | `playable` | — |
| `playing` | 开始播放 | `playable` | — |
| `error`（`MediaError.code === 4` `MEDIA_ERR_SRC_NOT_SUPPORTED`） | 先跑 `probeService.diagnose(url)`：<br>① 探测得 404/403/410 → `link_broken`<br>② 探测得 2xx 且前 200 字节是 LFS 指针 → `lfs_unavailable`<br>③ 探测得 2xx 且容器可播 → `format_incompatible`<br>④ 探测因 CORS 失败但 `no-cors` 可达 → `cors_blocked` | 对应 | `GVH-E-10` / `GVH-E-15` / `GVH-E-12` / `GVH-E-11` |
| `error`（`code === 2` `MEDIA_ERR_NETWORK`） | 探测阶梯判定离线/超时/链接失效 | `link_broken` 或保持 `unknown` + 错误条 | `GVH-E-13`（播放中）/ `GVH-E-01` |
| `error`（`code === 3` `MEDIA_ERR_DECODE`） | 解码错误 | `format_incompatible` | `GVH-E-13`（文案「解码失败」） |
| `stalled` 持续 > 8s 且 `navigator.onLine === false` | 网络中断 | 保持当前 status | `GVH-E-13`（保留进度，自动重试 1 次） |
| `play()` 被拒绝（`NotAllowedError`） | 自动播放策略拦截 | 保持 `unknown` | 不抛错，UI 显示「点击播放」按钮（PRD R-12） |

**进度保留约定（AC-60）**
- `lastStableTime` 在 `timeupdate` 中更新（节流 250ms）。
- 发生错误时 `resumeTime = lastStableTime`；`retry()` 时 `element.load()` 后在 `loadedmetadata` 回调中 `element.currentTime = resumeTime`。
- 旋转屏幕 / 断点切换时**不调用** `load()`（DOM 节点未重挂载，见 D-07），进度天然保留。

**全屏约定**
- 使用 `element.requestFullscreen()`（或播放器容器）；退出用 `document.exitFullscreen()`。
- 安卓端：进入全屏前尝试 `screen.orientation.lock('landscape')`（**仅在已处于全屏时调用**，失败静默忽略，因 WebView 未必支持）；退出全屏时 `unlock()`。
- 横屏（`orientation: landscape` 且 `innerHeight < 480`）时自动进入「全屏式布局」——**这是 CSS 布局效果，不调用 Fullscreen API**（避免打断播放与进度丢失风险）。

### 4.13 `player/hlsAdapter.ts` — HLS 按需加载

```ts
export interface HlsHandle {
  destroy(): void;
  /** 最近一次 fatal error 的描述（用于映射 status） */
  lastError: string | null;
}

/** 动态 import('hls.js')；不可用时抛 GVH-E-12 */
export async function attachHls(
  element: HTMLVideoElement,
  url: string,
  onFatalError: (message: string) => void
): Promise<HlsHandle>;

/** 不加载 hls.js 的轻量能力探测（通过已加载实例或 canPlayType） */
export function isHlsJsLikelySupported(): boolean;
```

**约定**：`import('hls.js')` 是本文件内**唯一**的动态导入；配置 `new Hls({ enableWorker: true, lowLatencyMode: false, capLevelToPlayerSize: true, maxBufferLength: 30 })`；`Hls.Events.ERROR` 中 `data.fatal === true` 时调用 `onFatalError` 并 `hls.destroy()`；切换视频/卸载时必须 `destroy()`。

### 4.14 `services/probeService.ts` — 播放失败诊断阶梯

| 项 | 内容 |
| --- | --- |
| **职责** | 在 `<video>` 报错后，用最小请求量判定「链接失效 / CORS 阻断 / 格式不兼容 / LFS / 网络不可用」 |
| **输入** | `url: string` |
| **输出** | `ProbeDiagnosis` |
| **依赖** | `github/githubClient`（`fetchHeadBytes`）、`error/errors` |
| **边界** | **不做全量预探测**；单次探测超时 5s；不缓存探测结果；不重试 |

```ts
export type ProbeOutcome =
  | 'reachable'          // 2xx
  | 'not_found'          // 404 / 410
  | 'forbidden'          // 403（非限流）
  | 'cors_blocked'       // cors fetch 抛错但 no-cors 可达
  | 'offline'            // navigator.onLine === false 或两次 fetch 均网络失败
  | 'timeout'
  | 'lfs_pointer';

export interface ProbeDiagnosis {
  outcome: ProbeOutcome;
  httpStatus: number | null;
  isLfsPointer: boolean;
  /** 推导出的 status（供 controller 直接使用） */
  suggestedStatus: VideoStatus;
  /** 推导出的错误码 */
  errorCode: ErrorCode;
  detail: string;
}

export function diagnoseMediaUrl(url: string, opts?: { timeoutMs?: number }): Promise<ProbeDiagnosis>;
```

**判定阶梯（按顺序执行，命中即返回）**

| 步骤 | 动作 | 判定 |
| --- | --- | --- |
| 0 | `navigator.onLine === false` | `offline` → `GVH-E-01` |
| 1 | `fetch(url, { method:'HEAD', mode:'cors', cache:'no-store', credentials:'omit' })`，5s 超时 | 2xx → 进步骤 3；404/410 → `not_found`；403 → `forbidden`；其他 4xx/5xx → `not_found`（保守视为不可用）；抛 `TypeError` → 进步骤 2；超时 → `timeout` |
| 2 | `fetch(url, { method:'GET', mode:'no-cors', cache:'no-store' })`，5s 超时 | resolve（opaque）→ `cors_blocked`；抛错 → `offline`；超时 → `timeout` |
| 3 | `fetchHeadBytes(url, 200)`（Range 请求） | 前缀为 `version https://git-lfs.github.com/spec/v1` → `lfs_pointer`；否则 `reachable` |

> **为什么不直接用 HEAD 的 `Content-Length` 判断**：部分 CDN 不支持 HEAD 或不返回 CORS 头；Range GET 在 `raw.githubusercontent.com` 上稳定可用。步骤 3 仅在步骤 1 返回 2xx 时执行，正常播放路径不会触发（无额外请求）。

### 4.15 `search/searchEngine.ts` — 搜索（F-08）

| 项 | 内容 |
| --- | --- |
| **职责** | 大小写不敏感子串匹配；多词 AND；匹配 `title` + `tags`；产出命中计数与高亮片段 |
| **输入** | `Video[]`、`query: string` |
| **输出** | `SearchResult` |
| **依赖** | `domain/types` |
| **边界** | **不做分词/拼音/模糊匹配**（PRD Q-09）；不做防抖（防抖在 UI 层，`useDebouncedValue`）；不修改入参；不排序（保持 `order`） |

```ts
export interface SearchResult {
  videos: Video[];
  /** 命中数 / 总数（AC-44 的「N / M」） */
  hitCount: number;
  totalCount: number;
  tokens: string[];
}

export function searchVideos(videos: readonly Video[], query: string): SearchResult;

/** 标题高亮片段（纯数据，UI 用 <mark> 渲染，禁止 innerHTML） */
export interface HighlightSegment { text: string; hit: boolean; }
export function highlightSegments(text: string, tokens: readonly string[]): HighlightSegment[];

/** 预计算每个 video 的搜索索引（大列表时避免每次匹配重复 toLowerCase） */
export function buildSearchIndex(videos: readonly Video[]): SearchIndex;
export interface SearchIndex {
  haystacks: string[];   // `${title.toLowerCase()}\n${tags.join(' ').toLowerCase()}`
}
```

**规则**：query 长度截断到 100；按 `/[\s,，]+/` 切分为 tokens，每个 token `toLowerCase()`；空 token 过滤；tokens 为空 → 返回全部；**每个 token 都必须出现在 haystack 中**（AND）；haystack 预计算（`buildSearchIndex`），500 条时单次匹配 O(n·k)，实测 <5ms。

### 4.16 `filter/filterEngine.ts` — 筛选（F-09）

| 项 | 内容 |
| --- | --- |
| **职责** | 五维筛选（源/标签/格式/状态/时长区间），与搜索 AND；标签选项统计 |
| **输入** | `Video[]`、`FilterState` |
| **输出** | `Video[]` / `TagOption[]` |
| **依赖** | `domain/types`、`config/constants` |
| **边界** | 不排序；不持久化；不修改入参 |

```ts
export type DurationRangeKey = 'all' | 'lt1m' | '1to5m' | '5to20m' | 'gt20m';
export type StatusFilterKey = 'all' | 'playable_only' | 'broken_only';
export type FormatFilterKey = 'mp4' | 'webm' | 'hls' | 'other';

export interface FilterState {
  sourceIds: string[];          // 空数组 = 不限
  tags: string[];               // 空数组 = 不限；多选为 OR（同一维度内）
  formats: FormatFilterKey[];   // 空数组 = 不限
  status: StatusFilterKey;      // 默认 'all'
  duration: DurationRangeKey;   // 默认 'all'
}

export const DEFAULT_FILTER_STATE: FilterState;

export function applyFilters(videos: readonly Video[], filters: FilterState): Video[];
export function isFilterActive(filters: FilterState): boolean;
export function countActiveFilters(filters: FilterState): number;

export interface TagOption { tag: string; count: number; }
export function collectTagOptions(videos: readonly Video[], limit?: number): TagOption[];

/** chips 展示用：把 FilterState 展开为可单个移除的条目 */
export interface FilterChip { key: string; label: string; onRemove: () => FilterState; }
export function buildFilterChips(filters: FilterState, sources: readonly SourceRef[]): FilterChip[];
```

**维度语义（与 AC-48/49/50 严格一致）**

| 维度 | 语义 |
| --- | --- |
| 源 | `sourceIds` 包含 `video.source.sourceId`；空 = 不限 |
| 标签 | `video.tags` 与 `filters.tags` 有交集（OR） |
| 格式 | `mp4` → `containerFormat==='mp4'`；`webm` → `'webm'`；`hls` → `'hls'`；`other` → 其余（`ogg`/`mov`/`mkv`/`unknown`） |
| 状态 | `playable_only` → `status ∈ {playable, unknown}`（AC-49）；`broken_only` → `status ∈ {link_broken, cors_blocked, format_incompatible, lfs_unavailable}` |
| 时长 | `lt1m` → `0 ≤ d < 60`；`1to5m` → `60 ≤ d < 300`；`5to20m` → `300 ≤ d ≤ 1200`（AC-50 闭区间）；`gt20m` → `d > 1200`；**`duration === null` 的视频在非 `all` 时一律排除** |
| 标签选项 | 按出现次数降序、次数相同按字母序；最多 30 个（PRD F-09），超出由 UI 提供「更多」 |

### 4.17 `error/errors.ts` + `error/errorCatalog.ts` — 错误码目录与呈现（F-10）

| 项 | 内容 |
| --- | --- |
| **职责** | `errors.ts`：定义 `AppError` 与错误码类型、构造工厂；`errorCatalog.ts`：20+1 条错误的文案模板、动作、可重试性、呈现方式，以及 `presentError` |
| **输入** | 错误码 + 上下文 |
| **输出** | `AppError` / `ErrorSpec` / `PresentedError` |
| **依赖** | `domain/types` |
| **边界** | 不做 IO；不直接弹 UI；文案集中在此（PRD Q-16：仅简体中文，但结构为 i18n 预留） |

```ts
// error/errors.ts
export type ErrorCode =
  | 'GVH-E-00'                                   // 全局兜底（未知错误）
  | 'GVH-E-01' | 'GVH-E-02' | 'GVH-E-03' | 'GVH-E-04' | 'GVH-E-05'
  | 'GVH-E-06' | 'GVH-E-07' | 'GVH-E-08' | 'GVH-E-09' | 'GVH-E-10'
  | 'GVH-E-11' | 'GVH-E-12' | 'GVH-E-13' | 'GVH-E-14' | 'GVH-E-15'
  | 'GVH-E-16' | 'GVH-E-17' | 'GVH-E-18' | 'GVH-E-19' | 'GVH-E-20';

export type ErrorAction =
  | 'retry' | 'copy_url' | 'copy_source_url' | 'delete_source'
  | 'view_detail' | 'view_rejected' | 'load_sample' | 'manage_sources'
  | 'copy_diagnostic' | 'dismiss' | 'check_link' | 'view_supported_formats';

export type ErrorSeverity = 'info' | 'warning' | 'error';
export type ErrorPresentation = 'toast' | 'inline' | 'badge' | 'dialog' | 'none';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly httpStatus: number | null;
  readonly context: Readonly<Record<string, unknown>>;
  readonly cause?: unknown;
  constructor(code: ErrorCode, context?: Record<string, unknown>, opts?: { httpStatus?: number; cause?: unknown });
  /** 诊断信息（PRD §9.5：仅错误码/平台/浏览器/时间戳/源 URL） */
  toDiagnosticString(env: EnvInfo): string;
  static is(e: unknown): e is AppError;
  static from(e: unknown, fallbackCode?: ErrorCode): AppError;
}

// error/errorCatalog.ts
export interface ErrorSpec {
  code: ErrorCode;
  /** 短标题（Toast 标题 / 错误态标题） */
  title: string;
  /** 文案模板，占位符：{resetTime} {status} {size} {reason} {detail} {count} {total} {container} */
  messageTemplate: string;
  actions: readonly ErrorAction[];
  retryable: boolean;
  /** 是否允许网络层自动重试（仅 E-01 / E-02） */
  autoRetry: boolean;
  severity: ErrorSeverity;
  presentation: ErrorPresentation;
}

export const ERROR_CATALOG: Readonly<Record<ErrorCode, ErrorSpec>>;
export function getErrorSpec(code: ErrorCode): ErrorSpec;

export interface PresentedError {
  code: ErrorCode;
  title: string;
  message: string;
  actions: ErrorAction[];
  retryable: boolean;
  severity: ErrorSeverity;
  presentation: ErrorPresentation;
}
export function presentError(error: AppError): PresentedError;
```

**错误码与 PRD §8.1 映射表**

| 错误码 | PRD | 标题 | 默认文案（模板） | 动作 | 可重试 | 自动重试 | 呈现 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GVH-E-00` | §8.2.7 | 出了点问题 | `发生了未预期的错误（错误码 GVH-E-00）。可复制诊断信息以便排查。` | `copy_diagnostic` / `dismiss` | ❌ | ❌ | `toast` |
| `GVH-E-01` | E-01 | 网络不可用 | `网络不可用，请检查网络连接后重试` | `retry` | ✅ | ✅ | `inline` |
| `GVH-E-02` | E-02 | 加载超时 | `加载超时，请稍后重试` | `retry` | ✅ | ✅ | `inline` |
| `GVH-E-03` | E-03 | GitHub 访问受限 | `GitHub 访问次数已达上限（每小时 60 次），请在 {resetTime} 后重试，或改用文件直链` | `retry` / `copy_url` | ✅ | ❌ | `inline` |
| `GVH-E-04` | E-04 | 找不到仓库或路径 | `找不到该仓库或路径，请确认链接是否正确、仓库是否为公开` | `retry` / `delete_source` / `check_link` | ✅ | ❌ | `inline` |
| `GVH-E-05` | E-05 | 仓库为私有 | `该仓库为私有或需要登录，本应用仅支持公开仓库` | `delete_source` | ❌ | ❌ | `inline` |
| `GVH-E-06` | E-06 | 配置文件不是合法 JSON | `配置文件不是合法的 JSON：{detail}` | `view_detail` / `copy_source_url` | ❌ | ❌ | `inline` |
| `GVH-E-07` | E-07 | 部分条目被跳过 | `共 {total} 个视频，其中 {count} 个因配置不完整被跳过` | `view_rejected` | ❌ | ❌ | `toast` |
| `GVH-E-08` | E-08 | 播放列表格式有误 | `播放列表格式有误：{detail}` | `view_detail` | ❌ | ❌ | `inline` |
| `GVH-E-09` | E-09 | 加密播放列表 | `该播放列表为加密流，暂不支持播放` | `copy_url` | ❌ | ❌ | `inline` |
| `GVH-E-10` | E-10 | 视频链接已失效 | `视频链接已失效（HTTP {status}）` | `retry` / `copy_url` | ✅ | ❌ | `badge` + `toast` |
| `GVH-E-11` | E-11 | 跨域限制 | `该视频受跨域限制，无法在线播放` | `retry` / `copy_url` | ✅ | ❌ | `badge` + `toast` |
| `GVH-E-12` | E-12 | 格式不兼容 | `当前设备不支持该视频格式（{container}），建议改用 MP4(H.264) 或 WebM` | `copy_url` / `view_supported_formats` | ❌ | ❌ | `badge` + `toast` |
| `GVH-E-13` | E-13 | 播放出错 | `播放出错：{reason}` | `retry` | ✅ | ❌ | `inline`（播放器错误条） |
| `GVH-E-14` | E-14 | 配置文件过大 | `配置文件过大（{size}MB），上限为 5MB` | `delete_source` | ❌ | ❌ | `inline` |
| `GVH-E-15` | E-15 | LFS 文件 | `该文件通过 Git LFS 存储，无法直接播放` | `copy_url` | ❌ | ❌ | `badge` |
| `GVH-E-16` | E-16 | 未找到可播放的视频 | `未找到可播放的视频` | `view_rejected` / `load_sample` | ✅ | ❌ | `inline` |
| `GVH-E-17` | E-17 | 源数量已达上限 | `最多保存 20 个源，请先删除不需要的源` | `manage_sources` | ❌ | ❌ | `toast` |
| `GVH-E-18` | E-18 | 该源已添加 | `该源已添加` | `dismiss` | ❌ | ❌ | `toast`（info） |
| `GVH-E-19` | E-19 | 本地存储不可用 | `本地存储不可用，源列表仅在本次会话有效` | `dismiss` | ❌ | ❌ | `toast` |
| `GVH-E-20` | E-20 | 不支持的输入 | `仅支持 GitHub（github.com / raw.githubusercontent.com）上的公开视频源配置` | `dismiss` | ❌ | ❌ | `inline`（输入框错误态） |

> `GVH-E-20` 有 3 个上下文变体（空输入 / 非 GitHub 域名 / 非法协议），由 `context.variant` 决定文案：空输入 → 「请输入 GitHub 仓库地址或文件链接」（AC-08）；其余两者用上表文案（AC-06）。非法协议时**额外**在输入框显示错误态且不发起请求（AC-07）。

### 4.18 `storage/sourceStore.ts` — 本地持久化（F-14）

| 项 | 内容 |
| --- | --- |
| **职责** | `gvh.sources.v1` / `gvh.ui.v1` 的读写、版本与结构校验、容量守卫、损坏降级、一键清除 |
| **输入** | `SourceRef[]`、`UiPrefs` |
| **输出** | `PersistedState` / `StorageResult` |
| **依赖** | `domain/types`、`domain/schema`（`validateSourceRef`）、`error/errors`、`config/constants`、`config/logger` |
| **边界** | **只持久化源描述符与 UI 偏好**；不缓存视频内容与解析结果；不写 `gvh.` 以外的键；不读取其他键 |

```ts
export const STORAGE_KEYS = {
  sources: 'gvh.sources.v1',
  ui: 'gvh.ui.v1',
} as const;

export interface UiPrefs {
  activeSourceId: string | 'ALL' | null;
  listMode: 'grid' | 'list';        // 安卓端列表/网格偏好
  sidebarCollapsed: boolean;         // 桌面端侧栏折叠（md 断点）
}

export interface PersistedState {
  sources: SourceRef[];
  ui: UiPrefs;
  /** 存储是否可用；不可用时 sources/ui 来自内存态 */
  storageAvailable: boolean;
  /** 读取过程中发现的损坏（用于提示 GVH-E-19） */
  corrupted: boolean;
}

export interface StorageResult { ok: boolean; error: AppError | null; }

export function isStorageAvailable(): boolean;
export function loadPersistedState(): PersistedState;
export function saveSources(sources: readonly SourceRef[]): StorageResult;
export function saveUiPrefs(prefs: UiPrefs): StorageResult;
export function clearAllGvhKeys(): void;
export function estimateGvhBytes(): number;
```

**规则**

| 项 | 规则 |
| --- | --- |
| 可用性探测 | 写一个 `gvh.__probe` 键再删除；抛错 → 不可用 → 降级为内存态并返回 `storageAvailable=false`（AC-70） |
| 读取校验 | `JSON.parse` 失败 / 顶层非对象 / `version !== 1` / `sources` 非数组 → `corrupted=true`，**重置为默认**并提示 `GVH-E-19`；数组内逐项 `validateSourceRef`，不合法项丢弃（不进内存） |
| 写入守卫 | 序列化后 `estimateGvhBytes()` > 100KB → 拒绝写入并返回 `GVH-E-19`（理论上 20 源 × ~1KB 远小于此，作为防御） |
| 配额异常 | `QuotaExceededError` → `GVH-E-19`，降级内存态 |
| 键名前缀 | 仅 `gvh.`；`clearAllGvhKeys()` 遍历 `localStorage` 仅删除 `gvh.` 前缀键（AC-92） |
| 单条大小 | 单条 `SourceRef` 序列化 < 4KB（`input` ≤2048 + 其他字段，天然满足） |

### 4.19 `sources/sourceManager.ts` — 多源管理（F-11，纯逻辑）

| 项 | 内容 |
| --- | --- |
| **职责** | 20 上限判定、重复源判定、全部源聚合、源排序 |
| **输入** | `SourceEntry[]` + 待操作项 |
| **输出** | 判定结果 / 聚合后的 `Video[]` |
| **依赖** | `domain/types`、`config/constants` |
| **边界** | 纯函数，不改 store；不做 IO；不负责加载 |

```ts
export const MAX_SOURCES = 20;

export type AddSourceCheck =
  | { ok: true }
  | { ok: false; code: 'GVH-E-17' | 'GVH-E-18'; existing?: SourceEntry };

/** 顺序：先判重复（E-18），再判上限（E-17）。示例源不占配额。 */
export function canAddSource(entries: readonly SourceEntry[], candidate: SourceRef): AddSourceCheck;

export function findSourceById(entries: readonly SourceEntry[], sourceId: string): SourceEntry | null;

/** 「全部源」聚合：仅包含 loadStatus==='success' 的源，按 addedAt 升序平铺 */
export function aggregateVideos(entries: readonly SourceEntry[]): Video[];

export function countUserSources(entries: readonly SourceEntry[]): number;   // isSample 不计
export function sortSources(entries: readonly SourceEntry[]): SourceEntry[];  // 示例源置顶，其余按 addedAt 降序
```

**重复判定细节（AC-66）**：以 `sourceId` 为准。若已存在 → 返回 `GVH-E-18` + `existing`，store 据此**自动切换到该源**并提示「该源已添加」，不新增条目。

### 4.20 `sources/sampleSources.ts` — 内置示例源（F-12）

| 项 | 内容 |
| --- | --- |
| **职责** | 提供 2 个网络示例源描述符 + 1 份内置静态 `Playlist` 兜底 |
| **输入** | — |
| **输出** | 常量 |
| **依赖** | `domain/types` |
| **边界** | 不发起请求；示例源 `isSample=true`，不占 20 配额；静态兜底数据的 `url` 仍指向真实可访问的 raw 地址（播放需要网络，但列表渲染不需要） |

```ts
export const SAMPLE_SOURCES: readonly SourceRef[];        // 2 个：1 JSON + 1 Markdown
export const STATIC_SAMPLE_PLAYLIST: Playlist;            // schemaVersion '1.0'，5 个视频
export const SAMPLE_STATIC_NOTICE: string;                // AC-63 的静态说明文案
```

> 具体仓库与路径建议见 §15 Q-01。

### 4.21 `services/sourceLoader.ts` — 源加载编排

| 项 | 内容 |
| --- | --- |
| **职责** | 串联「解析输入 → 读取 → 形态识别 → 解析 → 归一 → LFS 确认 → 组装结果」；实现限流降级链路 |
| **输入** | `input: string` 或 `SourceDescriptor` |
| **输出** | `LoadSourceOutcome` |
| **依赖** | `github/sourceInputParser`、`github/githubClient`、`services/formatDetector`、4 个 parser、`domain/normalizer`、`services/probeService`、`sources/sampleSources`、`error/*`、`config/logger` |
| **边界** | 不写 store（由调用方根据 outcome 写）；不操作 DOM；不做 UI 提示 |

```ts
export type LoadSourceOutcome =
  | { ok: true; source: SourceRef; playlist: Playlist; videos: Video[]; alternatives: AlternativeFormat[]; notice: string | null; stale: false }
  | { ok: true; source: SourceRef; playlist: Playlist; videos: Video[]; alternatives: AlternativeFormat[]; notice: string; stale: true }   // 降级：沿用上次结果
  | { ok: false; source: SourceRef | null; error: AppError; previousPlaylist: Playlist | null };

export function loadSource(input: string, opts?: LoadOptions): Promise<LoadSourceOutcome>;
export function reloadSource(source: SourceRef, previous: Playlist | null, opts?: LoadOptions): Promise<LoadSourceOutcome>;
export function loadSampleSource(index: number, opts?: LoadOptions): Promise<LoadSourceOutcome>;
export function loadStaticSample(): LoadSourceOutcome;   // 同步，永不失败

export interface LoadOptions {
  signal?: AbortSignal;
  /** 目录源形态优先级覆盖（AC-24 的「手动切换」入口） */
  forceFormat?: SourceFormat;
  now?: string;
}
```

**编排流程**

```
1. desc = parseSourceInput(input)                    // 失败 → { ok:false, error:GVH-E-20, source:null }
2. if desc.kind === 'file':
     a. raw = fetchRawContent(desc.rawUrl)           // 失败 → 抛 GVH-E-01/02/04/05/14/20
     b. det = detectFileFormat(raw, desc.path)
     c. out = PARSER_BY_FORMAT[det.primary](raw.text, ctx)
   else:
     a. try { {entries, truncated, rateLimit} = listDirectory(desc) }
        catch GVH-E-03 → rawFallback = fetchRawByCandidates(desc, CANDIDATE_CONFIG_NAMES)
                        → 命中：按该文件走文件分支（det 由扩展名决定），记 notice「GitHub 访问受限，已回退为文件直链读取」
                        → 未命中：if previousPlaylist → 返回 { ok:true, stale:true, notice:'数据可能已过期' }
                                  else → 抛 GVH-E-03
     b. det = detectDirectoryFormat(entries, baseRawUrl)
        if det.primary === 'unknown' → 抛 GVH-E-16
        if forceFormat ∈ det.alternatives → 用 forceFormat
     c. 目录形态按 primary 分派：
        - json/m3u/markdown：fetchRawContent(该条目的 rawUrl) → 对应 parser
        - directory：parseDirectoryVideos(entries, ctx)
3. result = normalizeToPlaylist(out, ctx, { fallbackTitle })
4. if result.videos.length === 0 → 返回 { ok:false, error:GVH-E-16(context: 前5条 rejected 原因) }
5. LFS 确认：对 directory 形态的 lfsSuspects（≤20）逐个 fetchHeadBytes → 命中则置 status='lfs_unavailable'
6. warnings 补充：truncated → 「仅展示前 1000 个文件」；det.alternatives.length>0 → 「检测到多种源形态，已按优先级选择 {primary}，可手动切换」
7. rejected.length>0 → 在 outcome 上挂 error 提示 GVH-E-07（不置 ok:false）
8. 返回 { ok:true, ... }
```

### 4.22 `store/appStore.ts` + `store/selectors.ts` — 状态层

详见 §8。接口签名见 §8.1。

### 4.23 `ui/layout/*` — 双端布局（F-13）

详见 §5。核心约束：**`<PlayerHost>` 在 `AppShell` 中只渲染一次**，桌面/安卓布局通过 CSS 类切换其呈现位置，**不得**在 `DesktopLayout` / `MobileLayout` 中各写一份 `<PlayerHost>`。

### 4.24 `ui/*` 其余组件职责一览

| 组件 | 职责 | 关键约束 |
| --- | --- | --- |
| `ui/common/ErrorBoundary.tsx` | 捕获渲染期异常，展示兜底错误态 + 「复制诊断信息」+ 「重新加载」 | 必须是 class 组件；不得吞掉错误（`logger.error` 上报） |
| `ui/common/ToastHost.tsx` | 非模态提示队列（`aria-live="polite"`），最多同时 3 条 | 不遮挡导航与播放控制条（PRD §8.2.6） |
| `ui/common/ConfirmDialog.tsx` | 破坏性操作二次确认（删除源 / 清除本地数据） | 焦点移入并锁定；关闭后焦点回到触发元素（§9.3） |
| `ui/common/BottomSheet.tsx` | 安卓底部抽屉（筛选、倍速选择、长按菜单） | 支持下滑关闭；`role="dialog"` + `aria-modal`；高度不超过 85vh |
| `ui/common/primitives.tsx` | `IconButton`（≥44×44px）、`Badge`、`Spinner`、`VisuallyHidden` | 所有图标按钮必须有 `aria-label` |
| `ui/layout/AppShell.tsx` | 顶层容器：断点分派、软键盘内边距、`--kb-inset`、安全区变量 | 唯一渲染 `<PlayerHost>` 的地方 |
| `ui/layout/DesktopLayout.tsx` | `lg`/`md`：侧边栏 + 列表区 + 右侧播放器面板 | 列表区独立滚动；`md` 侧栏可折叠 |
| `ui/layout/MobileLayout.tsx` | `xs`/`sm`：顶部搜索栏 + 列表区 + 底部导航 | 整页滚动；底部导航固定 56px + 安全区 |
| `ui/layout/Sidebar.tsx` | 源输入框、源列表、搜索框、筛选面板折叠区、设置入口 | 独立滚动 |
| `ui/layout/BottomNav.tsx` | 3 项导航（列表 / 源 / 我的） | 每项 ≥44px 高；当前项 `aria-current="page"` |
| `ui/source/SourceInput.tsx` | 源输入 + 加载按钮 + 错误态高亮 | `enterKeyHint="go"`；提交后 `blur()` 收起软键盘 |
| `ui/source/SourceList.tsx` | 源列表项：状态徽标、详情、删除、形态切换 | 删除需二次确认；「全部源」入口 |
| `ui/list/VideoGrid.tsx` | 虚拟滚动网格（`lanes`）+ 滚动位置恢复 | `overscan=2` 行；卡片 DOM ≤12 节点 |
| `ui/list/VideoCard.tsx` | 单张卡片：缩略图（懒加载+占位）、标题 2 行、时长角标、格式徽标、标签（≤3 + N）、状态徽标、来源标识 | 长按 500ms 弹操作菜单（安卓）；桌面右键菜单 |
| `ui/list/StatusBadge.tsx` | 状态徽标（6 态）+ 格式徽标 + 示例徽标 | 状态徽标必须有文本替代（§9.3） |
| `ui/list/ListStates.tsx` | `ListSkeleton`（骨架屏）、`EmptyState`（空态 + 动作按钮）、`LoadErrorState`（源加载失败态 + 「加载内置示例源」） | 永不空白（PRD §8.2.5） |
| `ui/search/SearchBox.tsx` | 搜索输入 + 防抖 + 一键清空 + 命中计数 | `role="searchbox"`；`/` 快捷键聚焦 |
| `ui/filter/FilterPanel.tsx` | 五维筛选面板（桌面内嵌 / 安卓抽屉复用）+ chips | 标签 >30 显示「更多」；「重置全部」 |
| `ui/player/PlayerHost.tsx` | 播放器容器（桌面右侧面板 / 安卓全屏页）+ 播放信息区 | **全局唯一实例**；不随断点重挂载 |
| `ui/player/VideoElement.tsx` | `<video>` 元素 + controller 绑定 + 事件订阅 | `playsInline`、`preload="metadata"`、无 `crossOrigin` |
| `ui/player/PlayerControls.tsx` | 播放/暂停、进度条（`role="slider"`）、音量、倍速、全屏、时间显示、错误条 | 全部按钮有 `aria-label`；进度条支持方向键 |
| `ui/settings/SettingsView.tsx` | 「我的」页：清除本地数据、免责声明、支持的格式、示例源入口、诊断信息 | 「本应用不提供下载功能」声明（Q-13） |

---

## 5. 双端兼容策略

### 5.1 断点实现方式

| 决策 | 内容 |
| --- | --- |
| **主机制：CSS media query（Tailwind `screens`）** | 布局切换是**视口驱动**的（PRD §7.1 按宽度划分），media query 是最直接、零 JS 成本、SSR 友好、无布局抖动的方案 |
| **辅助：容器查询（`@container`）** | 仅用于**卡片内部**自适应（标题行数、徽标换行）：桌面端播放器面板窄、列表区宽，卡片所在容器宽度与视口宽度不一致，media query 无法表达 |
| **JS 侧：`useBreakpoint()`** | 仅在需要**行为分叉**时使用（虚拟滚动的列数、播放器呈现形态、是否挂载 BottomSheet、是否启用快捷键）。**不用于**决定「渲染哪套布局」——布局由 CSS 决定，避免 JS 滞后一帧造成的闪烁 |

**Tailwind 配置（与 PRD §7.1 严格对齐）**

```js
// tailwind.config.js
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    screens: {
      xs: '360px',   // 安卓竖屏
      sm: '600px',   // 安卓横屏 / 小平板
      md: '900px',   // 平板 / 小窗桌面
      lg: '1024px',  // 桌面
    },
    extend: {
      spacing: { touch: '44px', nav: '56px' },
      minWidth: { touch: '44px' },
      minHeight: { touch: '44px' },
    },
  },
  plugins: [],
};
```

**基础样式（< 360px，即 320–359px）**：Tailwind 的 base 层（无断点前缀的类）承担 320–359px 的样式；`xs:` 及以上为增强。**320px 不破版的保障方式**：所有横向布局使用 `flex-wrap` 或 `min-w-0` + `truncate`，禁止写死宽度；`VideoGrid` 列数由容器宽度计算，320px 时为 1 列。

> **⚠️ 修订注记（2026-12-05，实现依据更正）**
>
> 本行原文写作 `Math.max(1, Math.floor(containerWidth / 240))`，**与 `src/ui/list/VideoGrid.tsx:82-84` 的实现不符**。实现实际为：
>
> ```ts
> const cardWidth = GRID_SPEC.desktopCardWidth;   // 248
> const gap = GRID_SPEC.desktopGap;               // 16
> const lanes = Math.max(1, Math.floor((containerWidth + gap) / (cardWidth + gap)));
> ```
>
> 即 **`floor((w + gap) / (cardWidth + gap))`**，而非 `floor(w / 240)`。**两者的差异不是风格问题**：`floor(720/240) = 3` 会判 3 列，而实现的 `floor((720+16)/264) = 2` 判 2 列。**按原文重新实现会得到与 AC-72 的 776px 裁决冲突的结果**。
>
> `240` 是 UI 设计 §3.3 的 `minCardWidth`（卡片**内容**下限 231.5px），**不是列数算法的除数**。详见 §5.11 表格与 §9.3「列数计算」行的修订注记。

**高度断点**：`@media (max-height: 479px)`（安卓横屏）→ 播放器优先全宽，列表区折叠为可展开区域。Tailwind 无内置高度断点，用任意值变体：`max-h-[479px]:...`（Tailwind 3.4 支持 `max-h` 变体）。

### 5.2 布局切换机制（关键设计）

```
AppShell（唯一顶层容器，常驻）
├── <Sidebar />           桌面可见（lg:flex），安卓 hidden —— CSS 控制显隐，不卸载
├── <main> 列表区          两端共用同一 DOM 节点（滚动位置天然保留）
│     ├── <TopBar />      安卓顶部搜索栏（md:hidden）
│     ├── <SearchBox />   桌面在 Sidebar 内，安卓在 TopBar 内 —— 两个挂载点，状态在 store
│     └── <VideoGrid />
├── <PlayerHost />        ★ 全局唯一实例，CSS 决定呈现：
│                           桌面：右侧固定面板（lg:w-[480px] xl:w-[560px]）
│                           安卓：view==='player' 时 fixed inset-0 全屏页
└── <BottomNav />         安卓可见（lg:hidden），桌面 hidden —— CSS 控制显隐
```

**为什么不用 `isDesktop ? <DesktopLayout/> : <MobileLayout/>` 条件渲染**
- 条件渲染会卸载/重建子树：`<video>` 元素被销毁 → 播放中断、进度丢失（违反 AC-78 / AC-79）。
- 列表滚动容器被重建 → 滚动位置丢失（违反 AC-51 / AC-78）。
- 侧栏中的筛选面板输入态、焦点位置丢失。

**采用方案**：`DesktopLayout` / `MobileLayout` 仍是独立组件，但它们**只负责各自区域的静态结构与 className**，由 `AppShell` **同时渲染**两者并用 CSS 显隐（`hidden lg:flex` / `flex lg:hidden`）。这样：
- `<video>` 只有一个实例，跨断点与旋转**永不卸载**（AC-78/79 的根本保障）。
- 列表 `<main>` 只有一个实例，滚动位置跨断点保留（配合 `uiStore.listScrollTop` 做跨容器恢复）。
- 侧栏与底部导航同时存在于 DOM（各约 20~40 节点），对 DOM 预算影响可接受（预算见 §9.3）。

**唯一真正需要 JS 分叉的地方**：`PlayerHost` 的「桌面面板 / 安卓全屏页」——用 `useBreakpoint().isMobile` + `uiStore.view` 决定 className（不是决定是否渲染）。

### 5.3 导航切换

| 端 | 导航 | 实现 |
| --- | --- | --- |
| 桌面（lg/md） | 左侧固定侧边栏 264px | `<Sidebar />`：`lg:flex lg:w-[264px] lg:shrink-0`；`md` 断点下可折叠为 64px 图标栏（`uiStore.ui.sidebarCollapsed`） |
| 安卓（xs/sm） | 底部固定导航栏 56px + 安全区 | `<BottomNav />`：`fixed bottom-0 inset-x-0 h-[56px] pb-[env(safe-area-inset-bottom)]`；3 项（列表 / 源 / 我的），每项 `min-h-[44px]` |
| 视图同步 | `useHashView()` | hash 值：`#/`（列表）、`#/sources`、`#/me`、`#/play/{videoId}`。`hashchange` → 写 `uiStore.view`；`uiStore.view` 变化 → `location.hash` 更新（`replaceState` 避免污染历史栈，除播放页用 `pushState`）。**安卓硬件返回键**从 `#/play/x` 回到 `#/` 而不是退出应用 |

### 5.4 触摸热区 ≥44px 保障

| 手段 | 说明 |
| --- | --- |
| 统一封装 | 所有可点击元素必须通过 `ui/common/primitives.tsx` 的 `IconButton` / `Button`，其基础类含 `min-h-touch min-w-touch`（44px） |
| 视觉小于热区 | 图标 20px 但按钮 44px：用 `p-3`（12px）实现 20+24=44px，热区与视觉分离 |
| 间距 | 相邻可点元素间距 ≥8px（`gap-2`），在 `BottomNav` 中用 `justify-around` 保证 |
| 列表卡片 | 整卡可点（卡片高度 ≥120px，天然满足） |
| 播放器控制条 | 控制按钮 44×44；进度条**触摸命中区高 44px**（视觉高度 4px，用 `::before` 扩大命中区） |
| 自动化校验 | E2E 测试中遍历 `[role="button"], button, a, [role="slider"]`，断言 `getBoundingClientRect()` 的 `width/height ≥ 44`（AC-75） |

### 5.5 视频内联与全屏

| 项 | 实现 |
| --- | --- |
| `playsInline` | `<video playsInline>`（React 属性名 `playsInline`）——**必须**，否则安卓 Chrome 会强制全屏（AC-80） |
| 禁止自动播放 | 无 `autoPlay`；播放必须由用户手势触发（PRD R-12） |
| `preload` | `preload="metadata"`（§9.1）；列表中**绝不**创建 `<video>` |
| 全屏 | `element.requestFullscreen()`；竖屏点击全屏 → 尝试 `screen.orientation.lock('landscape')`（失败静默）；退出 → `screen.orientation.unlock()` |
| 横屏自动全屏式布局 | **纯 CSS**：`@media (orientation: landscape) and (max-height: 479px)` → 播放器区域 `w-full`，列表区折叠。**不调用 Fullscreen API**（避免打断播放） |
| 沉浸播放页（安卓） | `view === 'player'` 时 `<PlayerHost>` 使用 `fixed inset-0 z-40 bg-black`；返回按钮左上角 44×44 |
| 字幕挂载点 | `VideoElement` 预留 `children` 插槽（v2.0 挂 `<track>`），v1.0 不渲染任何 `<track>`（§9.3） |

### 5.6 安全区（刘海屏 / 手势条）

```html
<!-- index.html -->
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
```

```css
/* src/index.css */
:root {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
  --kb-inset: 0px;   /* 软键盘高度，由 AppShell 动态写入 */
}
```

| 区域 | 处理 |
| --- | --- |
| 底部导航 | `padding-bottom: var(--safe-bottom)`；背景色延伸到底（`pb-[env(safe-area-inset-bottom)]` + 背景在 padding 内） |
| 顶部搜索栏 | `padding-top: var(--safe-top)` |
| 播放器控制条 | 全屏时 `padding-left/right: var(--safe-left/right)`，`padding-bottom: var(--safe-bottom)` |
| 横向 | 横屏时左右安全区可能非 0（刘海侧），容器统一加 `px-[max(1rem,var(--safe-left))]` |
| 页面根容器 | `min-height: 100dvh`（**不用** `100vh`，避免安卓浏览器地址栏导致的溢出） |

### 5.7 软键盘处理

| 场景 | 处理 |
| --- | --- |
| 输入框聚焦时页面被顶乱 | `AppShell` 监听 `window.visualViewport` 的 `resize`：当 `window.innerHeight - visualViewport.height > 120` 视为键盘弹出，写 `--kb-inset: {差值}px` 到 `:root`；列表滚动容器加 `padding-bottom: var(--kb-inset)`，底部导航在键盘弹出时隐藏（`data-kb="open"`） |
| 输入框被键盘遮挡 | 聚焦时 `el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })`（延迟 150ms 等键盘动画） |
| 提交后收起键盘 | 提交成功后 `inputRef.current?.blur()` |
| 输入法「回车」语义 | `enterKeyHint="go"`（安卓显示「前往」）；`inputMode="url"`、`autoCapitalize="off"`、`autoCorrect="off"`、`spellCheck={false}` |
| 布局高度 | 使用 `100dvh`；**禁止** `position: fixed` + `100vh` 组合（安卓 Chrome 下会被地址栏遮挡） |

### 5.8 横竖屏旋转与断点切换时的状态保持

| 状态 | 保持方式 |
| --- | --- |
| **播放不中断、进度不丢** | `<video>` DOM 节点全局唯一且不随布局切换卸载（D-07）。旋转只改变 CSS，媒体元素不受影响（AC-79 偏差 ≤1s 天然满足） |
| **播放控制条状态** | 音量、倍速、静音存在 `uiStore.playerPrefs`（会话内），不随重渲染丢失 |
| **列表滚动位置** | `<main>` 单一实例 → 桌面↔安卓切换时滚动位置天然保留；安卓「列表 ↔ 播放页」切换时，`VideoGrid` 卸载前把 `scrollTop` 写入 `uiStore.listScrollTop`，挂载后恢复（AC-51） |
| **当前源 / 当前视频 / 搜索 / 筛选** | 全部在 `appStore` / `uiStore`，与布局组件生命周期解耦（AC-78） |
| **筛选面板展开态** | 桌面内嵌面板与安卓抽屉共用 `uiStore.filters`，切换布局时条件不丢；抽屉开合态 `uiStore.filterSheetOpen` 在切到桌面时自动置 false |
| **输入框内容** | `SourceInput` 的未提交文本存 `uiStore.sourceInputDraft`，切换布局不丢 |

### 5.9 消除 300ms 延迟与双击缩放干扰

| 项 | 实现 |
| --- | --- |
| 300ms 点击延迟 | 全局 CSS：`html { touch-action: manipulation; }`（现代浏览器已无 300ms 延迟，此举为兜底）；视口 `width=device-width` 本身已消除延迟 |
| 禁用用户缩放 | **不做**（PRD §7.5 明确禁止 `user-scalable=no` / `maximum-scale=1`，无障碍要求） |
| 双击缩放干扰播放页 | 播放器容器与控制条设置 `touch-action: manipulation`（禁用双击缩放，保留双指缩放）；视频画面区域额外设置 `touch-action: none`（避免双击放大画面影响手势） |
| 双击画面切换全屏 | `VideoElement` 用 `pointerup` 事件 + 300ms 窗口内的两次点击判定（不依赖 `dblclick`，因其在触摸端有延迟且受 `touch-action` 影响） |
| 滚动性能 | 列表容器 `overscroll-behavior: contain`；隐藏滚动条但保留原生惯性滚动（`scrollbar-width: none` + `::-webkit-scrollbar { display: none }`） |

### 5.10 桌面快捷键方案

| 按键 | 动作 | 实现 |
| --- | --- | --- |
| `Space` / `K` | 播放 / 暂停 | `useKeyboardShortcuts` |
| `←` / `→` | 快退 / 快进 5s | 同上 |
| `↑` / `↓` | 音量 +10% / -10% | 同上 |
| `M` | 静音切换 | 同上 |
| `F` | 全屏切换 | 同上 |
| `/` | 聚焦搜索框 | 同上 |
| `Esc` | 退出全屏 / 关闭抽屉 / 关闭对话框（优先级：对话框 > 抽屉 > 全屏） | 同上 |
| `Enter`（源输入框） | 提交加载 | `SourceInput` 内部处理 |

**规则**
- 监听 `window` 的 `keydown`；**当 `event.target` 是 `INPUT` / `TEXTAREA` / `SELECT` / `isContentEditable` 时，全部快捷键不触发**（AC-77）。
- 快捷键仅在「有当前视频」时对播放类按键生效；`/` 与 `Esc` 始终生效。
- `Space` 在按钮获得焦点时**不**触发全局播放（避免与按钮激活冲突）——判断 `target.tagName === 'BUTTON'` 时跳过。
- 使用 `event.key`（非 `keyCode`），`event.preventDefault()` 仅在确实处理了按键时调用。
- 安卓端不注册（PRD §7.3：v1.0 不做外接键盘适配）；但桌面端检测到触摸设备时仍注册（混合设备）。

### 5.11 双端实现要点对照表

#### 桌面端（lg ≥1024px / md 900–1023px）

| # | 要点 | 实现 |
| --- | --- | --- |
| 1 | 三栏布局 | 侧边栏 264px（`md` 可折叠为 64px）+ 列表区 `flex-1 min-w-0` + 播放器面板 `lg:w-[480px] xl:w-[560px]` |
| 2 | 列表网格 | 列数 = `max(1, floor((容器宽 + 16) / (248 + 16)))`，卡片宽 **248px**、列间距 **16px**，**3 列需 ≥776px**（AC-72 折叠态）。⚠️ 原文已更正，见下方修订注记 |
| 3 | 独立滚动 | 侧边栏、列表区、播放器信息区各自 `overflow-y-auto`；页面本身不滚动（`h-dvh overflow-hidden`） |
| 4 | 播放器与列表同屏 | `<PlayerHost>` 在 `lg` 下为右侧常驻面板（无视频时显示「选择一个视频开始播放」占位） |
| 5 | 悬停反馈 | 卡片 `hover:` 显示播放按钮与简介；`focus-visible:` 显示 2px 焦点环 |
| 6 | 右键菜单 | 卡片 `onContextMenu` 弹出「复制直链 / 复制源链接 / 查看详情」（PRD §7.3） |
| 7 | 快捷键 | 全套 8 个快捷键（§5.10） |
| 8 | 自定义滚动条 | `scrollbar-width: thin` + `::-webkit-scrollbar` 8px 圆角 |
| 9 | 筛选 | 侧边栏内可折叠面板 + 列表区顶部 chips |
| 10 | 断点回退 | `md`（900–1023px）：侧边栏默认折叠，播放器面板宽度收窄到 400px；`<900px` 走安卓布局 |

> **⚠️ 修订注记（2026-12-05，上表第 2 行「列表网格」实现依据更正）**
>
> **原文**：列数 = `max(1, floor(容器宽 / 240))`，最小卡宽 240px，3~5 列（AC-72）
>
> **问题**：该算式与 `src/ui/list/VideoGrid.tsx:82-84` 的实现不符，且**会误导后续评审与重新实现**：
> - 按原文 `floor(720/240) = 3` → 720px 判 **3 列**；
> - 实现 `floor((720+16)/(248+16)) = floor(736/264) = 2` → 720px 判 **2 列**（**实测确认**）。
>
> 若有人照原文重新实现，会得到与 **AC-72 的 776px 裁决直接冲突**的结果。
>
> **实现实际**（`VideoGrid.tsx:82-84`）：
> ```ts
> const cardWidth = GRID_SPEC.desktopCardWidth;   // 248
> const gap = GRID_SPEC.desktopGap;               // 16
> const lanes = Math.max(1, Math.floor((containerWidth + gap) / (cardWidth + gap)));
> ```
>
> **`threeColumnMinWidth: 776` 的推导**：`3 × 248（desktopCardWidth）+ 2 × 16（desktopGap）= 776px`。
> `VideoGrid.tsx:39` 定义该常量，`:86` 有防御性守卫：
> ```ts
> if (containerWidth >= GRID_SPEC.threeColumnMinWidth && lanes < 3) {
>   console.warn(`[AC-72] 容器宽 ${containerWidth}px ≥ ${GRID_SPEC.threeColumnMinWidth}px 但仅 ${lanes} 列`);
> }
> ```
> 该守卫**理论上不可达**（776 恰好放得下 3 列），触发即说明 `desktopCardWidth` / `desktopGap` 被改动过 —— 供 QA 定位回归。
>
> **`240` 的正确含义**：UI 设计 §3.3 的 `minCardWidth`（卡片**内容**下限 231.5px），**不是列数算法的除数**。这也是 680px 阈值被更正为 776px 的原因：`680px 放 3 列 → 卡宽 (680−32)/3 = 216px < 240` → 破版。
>
> **列数对照（实测）**：`775px → 2 列`、`776px → 3 列`（边界精确）；`680~775px` 全区间 2 列属**正确行为**。
> 相关同步见 `docs/05-test-plan.md` §2.13 AC-72 行、§4.2 第 3 项、`docs/01-PRD.md` §10.9 AC-72 修订注记。

#### 安卓端（xs 360–599px / sm 600–899px，兼容 320px）

| # | 要点 | 实现 |
| --- | --- | --- |
| 1 | 单列/双列卡片 | 默认双列（`listMode='grid'`）；用户可切单列（`listMode='list'`）；320px 时强制单列 |
| 2 | 底部导航 | 固定 56px + `env(safe-area-inset-bottom)`；3 项；当前项 `aria-current="page"` |
| 3 | 顶部搜索栏 | 吸顶（`sticky top-0`）+ `padding-top: env(safe-area-inset-top)` |
| 4 | 整页滚动 | 列表区不设独立滚动容器（避免嵌套滚动）；底部导航 `fixed` |
| 5 | 播放页独立跳转 | `view==='player'` → `<PlayerHost>` 全屏覆盖；左上角 44×44 返回按钮；hash 同步支持硬件返回键 |
| 6 | 触摸热区 | 所有可点元素 ≥44×44px；相邻间距 ≥8px（AC-75） |
| 7 | 内联播放 | `playsInline` + 无 `autoPlay`（AC-80）；全屏按钮 → 横屏全屏（AC-41） |
| 8 | 抽屉 | 筛选/倍速/长按菜单统一用 `BottomSheet`；支持下滑关闭 |
| 9 | 长按菜单 | 卡片 `useLongPress(500ms)` → 「复制直链 / 复制源链接 / 查看详情」 |
| 10 | 软键盘 | `--kb-inset` + `scrollIntoView` + 提交后 `blur()`（§5.7） |
| 11 | 横屏（高度 <480px） | 播放器全宽，列表折叠；`BottomNav` 隐藏（`max-h-[479px]:hidden`） |
| 12 | 滚动条 | 隐藏（`scrollbar-width: none`），使用原生惯性滚动 |
| 13 | 字体 | 正文最小 14px；`text-size-adjust: 100%`（避免系统字体缩放破版） |
| 14 | 流量 | 视频 `preload="metadata"`；缩略图 `loading="lazy"` + `decoding="async"`；列表中绝不自动播放 |

---

## 6. 异常处理设计

### 6.1 错误码集中管理

- **唯一目录**：`src/error/errorCatalog.ts` 的 `ERROR_CATALOG`（`Record<ErrorCode, ErrorSpec>`）。**禁止**在组件或服务中硬编码用户可见文案（PRD §8.2.7、Q-16）。
- **唯一抛错方式**：`throw new AppError(code, context)`。禁止 `throw new Error('中文文案')`。
- **禁止裸 `catch {}`**：`catch (e)` 后必须 `AppError.from(e, 'GVH-E-00')` 或明确记录后重抛。
- **文案模板占位符**：`{resetTime}` `{status}` `{size}` `{reason}` `{detail}` `{count}` `{total}` `{container}`；`presentError` 用 `context` 填充，缺失占位符替换为「—」。

### 6.2 错误传播路径

```
L1 基础设施（fetch 抛 TypeError / AbortError / HTTP 状态）
   │  转换为 AppError（GVH-E-01/02/03/04/05/14）
   ▼
L2 服务（sourceLoader / probeService / videoPlayerController）
   │  补充上下文（sourceId / url / httpStatus / resetAt）；决定是否降级
   ▼
L3 状态（appStore）
   │  成功 → 写 playlist；失败 → 写 sourceEntries[].error（保留已加载数据）
   │  局部失败（rejected / status）→ 只写对应条目，不影响整体
   ▼
L4 UI
   ├─ 源级错误 → SourceList 项内联错误态 + 「重试 / 删除源 / 加载内置示例源」
   ├─ 条目级错误 → StatusBadge（卡片）+ Toast（首次发生）
   ├─ 播放错误 → PlayerControls 错误条（含「重试」从当前进度继续）
   └─ 全局兜底 → ErrorBoundary（渲染异常）+ Toast（GVH-E-00）
```

**不升级原则（PRD §8.2.1）的代码级保障**
- `normalizer` 单项失败 → `rejected[]`，不抛。
- `sourceLoader` 单源失败 → `LoadSourceOutcome.ok=false`，不影响其他源。
- `videoPlayerController` 单视频失败 → `onStatusChange` + `onError`，不清空播放列表。
- `appStore.loadSource` 的 `catch` 只更新**该源**的 `SourceEntry`，不动其他源与当前筛选。

### 6.3 重试策略

| 错误码 | 自动重试 | 退避 | 用户重试 |
| --- | --- | --- | --- |
| `GVH-E-01` 网络不可用 | ✅ 1 次 | 500ms ± 20% jitter | ✅ |
| `GVH-E-02` 超时 | ✅ 1 次 | 500ms ± 20% jitter | ✅ |
| `GVH-E-03` 限流 | ❌ | — | ✅（提示含重置时间） |
| `GVH-E-04` 404 | ❌ | — | ✅ |
| `GVH-E-05` 私有仓库 | ❌ | — | ❌（仅「删除源」，AC-55） |
| `GVH-E-06` / `E-08` / `E-09` / `E-14` | ❌ | — | ❌ |
| `GVH-E-10` 链接失效 | ❌ | — | ✅（重新探测） |
| `GVH-E-11` CORS | ❌ | — | ✅ |
| `GVH-E-12` 格式不兼容 | ❌ | — | ❌ |
| `GVH-E-13` 播放出错 | ✅ 1 次（自动重新 `load()` + 恢复进度） | 立即 | ✅（从当前进度继续，AC-60） |
| `GVH-E-15` LFS | ❌ | — | ❌ |
| `GVH-E-16` 无可播视频 | ❌ | — | ✅（重新加载源） |
| 其他 | ❌ | — | 视 `ErrorSpec.retryable` |

**实现**：`githubClient` 内部 `withRetry(fn, { maxRetries: 1, baseDelayMs: 500, jitter: 0.2, retryOn: ['GVH-E-01','GVH-E-02'] })`。`videoPlayerController` 的 E-13 自动重试在 controller 内部实现（`element.load()` + `loadedmetadata` 时恢复 `resumeTime`）。

**不重试的场景**：4xx（含 403 限流）、解析类错误、用户主动取消（`AbortError` 由 `signal` 触发时**不**包装为错误）。

### 6.4 降级链路

```
目录源加载：
  contents API ──403 限流──▶ raw 候选文件直读（playlist.json / index.json / videos.json /
                             playlist.m3u / playlist.m3u8 / index.m3u8 / README.md / readme.md）
                                │ 命中 → 正常解析 + notice「已回退为文件直链读取」
                                │ 未命中 → 有上次成功结果（会话内）？ ─是→ { stale:true, notice:'数据可能已过期' }
                                                              └─否→ GVH-E-03（含 resetAt）
  404/401 ──▶ GVH-E-04 / GVH-E-05（不降级）

源解析：
  JSON 解析失败（GVH-E-06）──▶ 若源为目录 → 回退尝试 alternatives 中的 M3U / Markdown / 目录视频（PRD E-06 回退行为）
  M3U 语法错误（GVH-E-08）──▶ 宽松解析可提取条目；提取为 0 → 回退其他形态
  全部条目被拒绝 ──▶ GVH-E-16 + 前 5 条 rejected 原因

源加载失败（任何原因）：
  ──▶ 错误态提供「加载内置示例源」──▶ 网络示例源失败 ──▶ 静态内置 Playlist（STATIC_SAMPLE_PLAYLIST）
                                                        ──▶ 仍失败（视频不可播）──▶ 静态说明文案 + 「复制诊断信息」（AC-63）
```

### 6.5 播放错误的 status 状态机落地

```
                    ┌──────────────────────────────────────────┐
                    │                                          │
   播放尝试          ▼                                          │ 用户点击「重试」
  ─────────▶  unknown ──loadedmetadata/playing──▶ playable      │
                    │                                          │
                    ├─ 探测 404/403/410 ──────▶ link_broken ────┤
                    ├─ 探测 CORS 阻断 ────────▶ cors_blocked ──┤
                    ├─ SRC_NOT_SUPPORTED ────▶ format_incompatible ─┤
                    ├─ 前 200 字节为 LFS 指针 ─▶ lfs_unavailable ───┤
                    │                                          │
                    └──────────────────────────────────────────┘
   源重新加载成功（reloadSource）→ 该源所有视频 status 重置为 unknown（AC-71）
```

**实现要点**
- `statusMap` 存在 `appStore`（`Record<videoId, { status, statusReason }>`），**不写回 `Video` 对象**（避免 500 条数组重建）。
- `selectors` 在派生时把 `statusMap` 合并到 `Video` 视图对象（`{ ...video, ...override }`）。
- `unknown` 是唯一初始态；**不做预探测**（D-09）。
- 「源刷新成功且 URL 变化 → 回到 unknown」：v1.0 每次重新加载都重置为 `unknown`（因为不持久化解析结果，URL 变化即 id 变化，旧 id 自然失效）。

### 6.6 错误边界（React Error Boundary）

| 层级 | 覆盖范围 | 兜底行为 |
| --- | --- | --- |
| 根级 `ErrorBoundary`（`AppShell` 外层） | 整个应用 | 全屏错误页：文案「应用遇到了问题（错误码 GVH-E-00）」+ 「复制诊断信息」+ 「重新加载页面」；**不白屏** |
| 列表区 `ErrorBoundary` | `VideoGrid` | 列表区显示错误态 + 「重试」；侧边栏与播放器不受影响 |
| 播放器区 `ErrorBoundary` | `PlayerHost` | 播放器区显示错误态 + 「重试」；列表不受影响 |

**约定**：`componentDidCatch` 中 `logger.error('GVH-E-00', message, { componentStack })`；不吞异常；不自动重试（避免错误循环）。

### 6.7 用户可见文案集中管理位置

| 文案类型 | 位置 |
| --- | --- |
| 错误标题 / 正文 / 动作 | `src/error/errorCatalog.ts` |
| 状态徽标文案（可播放/链接失效/…） | `src/error/errorCatalog.ts` 的 `STATUS_LABELS`（同文件，避免散落） |
| 格式徽标文案 | `src/ui/list/StatusBadge.tsx` 顶部常量 |
| 空态 / 骨架屏 / 占位文案 | `src/ui/list/ListStates.tsx` 顶部常量 |
| 按钮与标签文案 | 各组件顶部 `const LABELS = { ... } as const` |
| 设置页声明（免责声明、不提供下载） | `src/ui/settings/SettingsView.tsx` 顶部常量 |

**i18n 预留（PRD Q-16）**：所有文案常量以 `Record<string, string>` 或 `as const` 对象形式组织，未来替换为 `t('key')` 时无需改动调用点结构。

---

## 7. 数据流与时序

### 7.1 时序图一：添加源到列表展示

```mermaid
sequenceDiagram
  autonumber
  actor User as 用户
  participant SI as SourceInput
  participant Store as appStore
  participant Loader as sourceLoader
  participant Parser as sourceInputParser
  participant GH as githubClient
  participant Detect as formatDetector
  participant P as parsers/*
  participant Norm as normalizer
  participant Sel as selectors
  participant Grid as VideoGrid

  User->>SI: 粘贴 https://github.com/o/r/blob/main/playlist.json
  User->>SI: 回车 / 点击「加载」
  SI->>SI: blur() 收起软键盘
  SI->>Store: addSource(input)
  Store->>Store: setSourceStatus(sourceId?, 'loading')<br/>（尚无 sourceId 时用临时 key）
  Store->>Loader: loadSource(input, { signal })
  Loader->>Parser: parseSourceInput(input)
  Parser-->>Loader: { ok:true, descriptor }（rawUrl、sourceId、kind=file）
  Loader->>GH: fetchRawContent(rawUrl, sourceId, { timeoutMs:10000, maxBytes:5MB })
  GH->>GH: fetch(credentials:'omit', cache:'no-store')
  alt 网络类错误
    GH->>GH: 500ms±20% 退避后自动重试 1 次
  end
  GH-->>Loader: RawSourceContent { text, contentType, baseUrl }
  Loader->>Detect: detectFileFormat(content, path)
  Detect-->>Loader: { primary:'json', alternatives:[] }
  Loader->>P: parseJsonPlaylist(text, ctx)
  P-->>Loader: RawParseOutput { items, warnings, detectedTitle }
  Loader->>Norm: normalizeToPlaylist(raw, ctx, { fallbackTitle })
  Norm->>Norm: 逐项：validateMediaUrl → 字段归一 → createVideoId → 去重
  Norm-->>Loader: ParseResult { playlist, videos:4, rejected:1, warnings:3 }
  Loader-->>Store: LoadSourceOutcome { ok:true, playlist, videos, alternatives, notice }
  Store->>Store: canAddSource(entries, source) 判定
  alt 重复（GVH-E-18）
    Store->>Store: setActiveSource(existing.sourceId)
    Store-->>SI: toast「该源已添加」
  else 超上限（GVH-E-17）
    Store-->>SI: toast「最多保存 20 个源…」
  else 正常
    Store->>Store: entries.push({ source, loadStatus:'success', playlist })
    Store->>Store: saveSources()（localStorage gvh.sources.v1）
    Store->>Store: setActiveSource(source.sourceId)
    Store-->>SI: toast GVH-E-07「共 5 个视频，其中 1 个因配置不完整被跳过」
  end
  Store-->>Grid: 订阅变更（sources / activeSourceId / query / filters）
  Grid->>Sel: selectVisibleVideos(state)
  Sel->>Sel: aggregateVideos → searchVideos → applyFilters → mergeStatus
  Sel-->>Grid: { videos, hitCount, totalCount }
  Grid->>Grid: useVirtualizer 计算可见行（lanes = 列数，overscan=2）
  Grid-->>User: 渲染卡片（缩略图懒加载）+ 命中计数「4 / 4」
```

### 7.2 时序图二：播放视频与错误回退

```mermaid
sequenceDiagram
  autonumber
  actor User as 用户
  participant Card as VideoCard
  participant Store as appStore
  participant Host as PlayerHost
  participant VE as VideoElement
  participant Ctrl as videoPlayerController
  participant Fmt as formatSupport
  participant HLS as hlsAdapter
  participant Probe as probeService
  participant Toast as ToastHost

  User->>Card: 点击卡片
  Card->>Store: selectVideo(videoId) + setView('player')
  Store-->>Host: currentVideo 变更
  Host->>VE: 渲染 <video playsInline preload="metadata">（全局唯一实例，不卸载）
  VE->>Ctrl: createPlayerController(element, callbacks)
  VE->>Ctrl: controller.load(video)
  Ctrl->>Fmt: detectFormatSupport(video, env)
  alt containerFormat === 'hls'
    Fmt-->>Ctrl: strategy='hlsjs'
    Ctrl->>HLS: attachHls(element, url, onFatalError)
    HLS->>HLS: await import('hls.js')  // 独立 chunk，不影响首屏
    HLS-->>Ctrl: HlsHandle
  else 已知不支持容器（flv/wmv/…）
    Fmt-->>Ctrl: strategy='none', knownUnsupported=true
    Ctrl->>Store: onStatusChange(id, 'format_incompatible', '当前设备不支持该视频格式（FLV）…')
    Ctrl->>Toast: onError(GVH-E-12)
  else 原生播放
    Fmt-->>Ctrl: strategy='native'
    Ctrl->>Ctrl: element.src = url; element.load()
  end

  alt 播放成功
    Ctrl-->>Store: onStatusChange(id, 'playable', null)（loadedmetadata/playing）
    Ctrl-->>User: onPlaying → 2 秒内开始播放（AC-35）
  else 播放失败（element error 事件）
    Ctrl->>Ctrl: resumeTime = lastStableTime
    Ctrl->>Probe: diagnoseMediaUrl(url)
    Probe->>Probe: 0. onLine? → 1. HEAD(cors) → 2. GET(no-cors) → 3. Range 前 200 字节
    alt 404 / 403 / 410
      Probe-->>Ctrl: not_found → GVH-E-10
      Ctrl->>Store: onStatusChange(id, 'link_broken', '视频链接已失效（HTTP 404）')
    else CORS 阻断
      Probe-->>Ctrl: cors_blocked → GVH-E-11
      Ctrl->>Store: onStatusChange(id, 'cors_blocked', '该视频受跨域限制，无法在线播放')
    else LFS 指针
      Probe-->>Ctrl: lfs_pointer → GVH-E-15
      Ctrl->>Store: onStatusChange(id, 'lfs_unavailable', '该文件通过 Git LFS 存储，无法直接播放')
    else 2xx 但 SRC_NOT_SUPPORTED
      Probe-->>Ctrl: reachable → GVH-E-12
      Ctrl->>Store: onStatusChange(id, 'format_incompatible', '当前设备不支持该视频格式（疑似 H.265/HEVC）…')
    end
    Ctrl->>Toast: onError(error, resumeTime)
    Toast-->>User: 非模态提示 + 「重试」/「复制直链」
    Store-->>Card: statusMap 变更 → 卡片显示状态徽标 + 禁用播放按钮
  end

  User->>Toast: 点击「重试」
  Toast->>Store: retryVideo(videoId)
  Store->>Ctrl: controller.retry()
  Ctrl->>Ctrl: element.load() → loadedmetadata 时 currentTime = resumeTime
  Ctrl->>Store: onStatusChange(id, 'unknown' → 重新探测结果)
  Ctrl-->>User: 从约 30% 位置继续（偏差 ≤2s，AC-60）
```

### 7.3 时序图三：搜索筛选联动

```mermaid
sequenceDiagram
  autonumber
  actor User as 用户
  participant SB as SearchBox
  participant Deb as useDebouncedValue(200ms)
  participant UI as uiStore
  participant FP as FilterPanel
  participant Sel as selectors
  participant SE as searchEngine
  participant FE as filterEngine
  participant Grid as VideoGrid

  User->>SB: 输入「css 布局」
  SB->>UI: setQuery('css 布局')            // 立即更新输入框受控值
  SB->>Deb: 传入 query
  Deb-->>UI: setDebouncedQuery('css 布局')  // 200ms 后
  UI-->>Sel: 订阅变更（sources / activeSourceId / debouncedQuery / filters / statusMap）
  Sel->>Sel: base = aggregateVideos(entries, activeSourceId)
  Sel->>SE: searchVideos(base, debouncedQuery)
  SE->>SE: tokens=['css','布局']；haystack 预计算；AND 匹配
  SE-->>Sel: { videos: searched, hitCount, totalCount }
  Sel->>FE: applyFilters(searched, filters)
  FE-->>Sel: filtered
  Sel->>Sel: mergeStatus(filtered, statusMap)
  Sel-->>Grid: { videos, hitCount, totalCount, tagOptions }
  Grid->>Grid: useVirtualizer 重新计算（列表高度变化）
  Grid-->>User: 列表更新 + 「命中 3 / 共 20」+ 标题命中片段高亮（<mark>）

  User->>FP: 勾选 格式=mp4、状态=仅可播放、时长=5–20min
  FP->>UI: setFilters({ ...prev, formats:['mp4'], status:'playable_only', duration:'5to20m' })
  UI-->>Sel: 订阅变更
  Sel->>FE: applyFilters(searched, filters)
  FE-->>Sel: filtered（AND 叠加）
  Sel-->>Grid: 新结果
  Grid-->>User: 列表更新 + chips 显示生效条件
  User->>Grid: 点击 chips 上的 ×
  Grid->>UI: setFilters(移除该条件)
  UI-->>Sel: 订阅变更
  Sel-->>Grid: 新结果
  Grid-->>User: 列表更新

  User->>SB: 点击清空 / 输入空串
  SB->>UI: setQuery('')
  Deb-->>UI: setDebouncedQuery('')
  Sel->>SE: searchVideos(base, '') → 全部
  Sel-->>Grid: 全部视频（AC-46）

  Note over User,Grid: 切换视频 → 返回列表：query/filters 在 uiStore 中保持（AC-51）<br/>刷新页面：uiStore 不持久化筛选 → 重置（AC-52）
```

### 7.4 时序图四：目录源限流降级（补充）

```mermaid
sequenceDiagram
  autonumber
  participant Store as appStore
  participant Loader as sourceLoader
  participant GH as githubClient
  participant Detect as formatDetector
  participant Norm as normalizer

  Store->>Loader: loadSource('owner/repo')
  Loader->>GH: listDirectory(desc)
  GH->>GH: GET api.github.com/repos/owner/repo/contents?ref=HEAD
  GH-->>Loader: throw AppError(GVH-E-03, { resetAt })
  Loader->>GH: fetchRawByCandidates(desc, CANDIDATE_CONFIG_NAMES)
  loop 每个候选名
    GH->>GH: GET raw.githubusercontent.com/owner/repo/HEAD/{candidate}
    alt 命中 playlist.json
      GH-->>Loader: { name:'playlist.json', content }
    else 404
      GH-->>Loader: null（继续下一个）
    end
  end
  alt 命中候选文件
    Loader->>Detect: detectFileFormat(content, 'playlist.json')
    Loader->>Norm: normalizeToPlaylist(...)
    Loader-->>Store: { ok:true, notice:'GitHub 访问受限，已回退为文件直链读取' }
  else 全部未命中
    alt 会话内有上次成功结果
      Loader-->>Store: { ok:true, stale:true, notice:'数据可能已过期' }
      Store->>Store: entry.stale = true（UI 显示「数据可能已过期」徽标）
    else 无上次结果
      Loader-->>Store: { ok:false, error:GVH-E-03(resetAt) }
      Store->>Store: entry.loadStatus='error'（保留在源列表，可删除）
    end
  end
```

---

## 8. 状态管理设计

### 8.1 全局状态结构（TypeScript）

```ts
// src/store/appStore.ts
import { create } from 'zustand';

export type SourceLoadStatus = 'idle' | 'loading' | 'success' | 'error';

export interface SourceEntry {
  source: SourceRef;
  loadStatus: SourceLoadStatus;
  error: AppError | null;
  playlist: Playlist | null;
  videos: Video[];
  /** 限流降级后沿用旧数据时为 true（UI 显示「数据可能已过期」） */
  stale: boolean;
  lastSuccessAt: string | null;
  /** 目录源检测到的可切换形态（AC-24） */
  alternatives: AlternativeFormat[];
  notice: string | null;
}

export interface StatusOverride {
  status: VideoStatus;
  statusReason: string | null;
  updatedAt: string;
}

export interface Toast {
  id: string;
  presented: PresentedError;
  /** 关联的视频 id（用于播放器错误条的「重试」） */
  videoId?: string;
  createdAt: number;
}

export interface PlayerPrefs {
  volume: number;      // 0~1，默认 1
  muted: boolean;      // 默认 false
  rate: PlaybackRate;  // 默认 1
}

export interface AppState {
  // ── 数据域 ──
  sources: SourceEntry[];
  /** 'ALL' 表示全部源聚合视图 */
  activeSourceId: string | 'ALL' | null;
  /** 播放/探测得到的 status 覆盖（不写回 Video 对象） */
  statusMap: Record<string, StatusOverride>;
  currentVideoId: string | null;
  /** 当前播放失败时的续播位置（AC-60） */
  resumeTime: number | null;

  // ── UI 域 ──
  query: string;
  debouncedQuery: string;
  filters: FilterState;
  view: 'list' | 'sources' | 'me' | 'player';
  listMode: 'grid' | 'list';
  filterSheetOpen: boolean;
  sidebarCollapsed: boolean;
  sourceInputDraft: string;
  listScrollTop: number;
  playerPrefs: PlayerPrefs;
  toasts: Toast[];

  // ── 存储域 ──
  storageAvailable: boolean;
  hydrated: boolean;

  // ── 动作 ──
  hydrate(): void;
  addSource(input: string): Promise<void>;
  reloadSource(sourceId: string): Promise<void>;
  removeSource(sourceId: string): void;
  setActiveSource(id: string | 'ALL'): void;
  switchSourceFormat(sourceId: string, format: SourceFormat): Promise<void>;
  loadSample(index?: number): Promise<void>;
  selectVideo(videoId: string | null): void;
  retryVideo(videoId: string): Promise<void>;
  updateVideoStatus(videoId: string, status: VideoStatus, reason: string | null): void;
  resetSourceStatuses(sourceId: string): void;
  clearAllLocalData(): void;

  setQuery(q: string): void;
  setDebouncedQuery(q: string): void;
  setFilters(f: FilterState): void;
  resetFilters(): void;
  setView(v: AppState['view']): void;
  setListMode(m: 'grid' | 'list'): void;
  setFilterSheetOpen(open: boolean): void;
  setSidebarCollapsed(c: boolean): void;
  setSourceInputDraft(v: string): void;
  setListScrollTop(top: number): void;
  setPlayerPrefs(p: Partial<PlayerPrefs>): void;
  pushToast(presented: PresentedError, videoId?: string): void;
  dismissToast(id: string): void;
}

export const useAppStore = create<AppState>()((set, get) => ({ /* 实现 */ }));
```

### 8.2 全局 vs 组件本地

| 状态 | 归属 | 理由 |
| --- | --- | --- |
| 源列表、播放列表、statusMap、当前源、当前视频 | **全局**（appStore） | 跨视图共享；持久化；播放器与列表需同步 |
| 搜索词（原始 + 防抖后）、筛选条件、视图、列表模式、抽屉开关、侧栏折叠、输入草稿、列表滚动位置、播放器偏好、Toast 队列 | **全局**（appStore） | AC-51 要求「进入播放页返回后条件保持」；AC-78 要求跨断点不丢失；跨组件共享 |
| 断点信息（`useBreakpoint`） | **Hook（全局订阅，单例）** | 由 `matchMedia` 驱动；`useSyncExternalStore` 实现，避免重复监听 |
| 虚拟滚动的 `scrollElement` / `measurements` | **组件本地**（`useVirtualizer` 内部） | 与渲染强绑定，无需共享 |
| 播放器 `HTMLVideoElement` 引用、controller 实例 | **组件本地**（`useRef`） | DOM 引用不应进 store（避免序列化与重渲染） |
| 播放器 UI 瞬时态（`isBuffering`、`currentTime` 显示值） | **组件本地**（`useState`） | 高频更新，放全局会触发大范围重渲染 |
| 卡片 hover / 长按计时器 / 右键菜单开合 | **组件本地** | 纯展示态 |
| 搜索输入框的受控值 | **全局**（`query`） | 与防抖值分离，保证输入框即时响应且跨视图保持 |
| 单个 Toast 的自动消失计时器 | **组件本地** | 生命周期与组件绑定 |

### 8.3 派生数据计算（避免不必要重渲染）

```ts
// src/store/selectors.ts —— 全部为纯函数，不在 selector 内创建新引用给 zustand 直接订阅

/** 基础视频集：当前源 or 全部源聚合 */
export function selectBaseVideos(s: Pick<AppState, 'sources' | 'activeSourceId'>): Video[];

/** 搜索 */
export function selectSearched(s: Pick<AppState, 'sources'|'activeSourceId'|'debouncedQuery'>): SearchResult;

/** 搜索 + 筛选 + status 合并（最终列表） */
export interface VisibleVideos {
  videos: Video[];
  hitCount: number;
  totalCount: number;
  allCount: number;
  tokens: string[];
  isEmpty: boolean;
  isFiltered: boolean;
}
export function selectVisibleVideos(s: Pick<AppState,
  'sources'|'activeSourceId'|'debouncedQuery'|'filters'|'statusMap'
>): VisibleVideos;

/** 标签选项（按出现次数降序，≤30） */
export function selectTagOptions(s: Pick<AppState, 'sources'|'activeSourceId'>): TagOption[];

/** 源选项（筛选面板的「源」维度） */
export function selectSourceOptions(s: Pick<AppState, 'sources'>): SourceRef[];

/** 当前视频（含 status 覆盖） */
export function selectCurrentVideo(s: Pick<AppState, 'sources'|'currentVideoId'|'statusMap'>): Video | null;

/** 计数：源数量（不含示例）、失效视频数 */
export function selectCounts(s: Pick<AppState, 'sources'|'statusMap'>): { userSourceCount: number; brokenCount: number };
```

**使用约定（关键）**

```tsx
// ✅ 正确：订阅原始引用（引用稳定），派生在 useMemo 中计算
const sources = useAppStore(s => s.sources);
const activeSourceId = useAppStore(s => s.activeSourceId);
const debouncedQuery = useAppStore(s => s.debouncedQuery);
const filters = useAppStore(s => s.filters);
const statusMap = useAppStore(s => s.statusMap);
const visible = useMemo(
  () => selectVisibleVideos({ sources, activeSourceId, debouncedQuery, filters, statusMap }),
  [sources, activeSourceId, debouncedQuery, filters, statusMap]
);

// ❌ 错误：在 selector 内返回新数组（每次渲染都会触发重渲染）
const visible = useAppStore(s => selectVisibleVideos(s));
```

**性能保障**
- `sources` / `statusMap` / `filters` 在 store 中**只在实际变化时**替换引用（`set` 时保持未变字段的引用）。
- `VideoGrid` 的 `videos` prop 引用稳定 → `useVirtualizer` 的 `count` 变化才重算布局。
- `VideoCard` 用 `React.memo`，props 为 `video`（引用稳定）+ 4 个回调（`useCallback` 稳定引用）+ `isActive` 布尔。
- `statusMap` 变化时 `selectVisibleVideos` 会重算（500 条 O(n) map 合并，<2ms），但卡片只在 `video` 引用变化时重渲染。

### 8.4 列表虚拟化

| 项 | 决策 |
| --- | --- |
| 是否需要 | **需要**。AC-84 要求 500 条时 DOM ≤300，AC-83 要求 ≥40fps；不虚拟化无法满足 |
| 方案 | `@tanstack/react-virtual` 的 `useVirtualizer({ count, getScrollElement, estimateSize, lanes, overscan })` |
| 列数计算 | **桌面**：`lanes = max(1, floor((containerWidth + 16) / (248 + 16)))`（`desktopCardWidth 248` + `desktopGap 16`），**3 列需 ≥776px**（`threeColumnMinWidth`，`:86` 有守卫）。**安卓网格**：`lanes = clamp(floor((containerWidth + 12) / (162 + 12)), 1, 3)`（`mobileGap 12` + `minCardWidth 162`），卡宽自适应。**安卓列表模式**：固定 `lanes = 1`。用 `ResizeObserver` 监听列表容器宽度。⚠️ 原文已更正，见下方修订注记 |
| 行高 | 固定行高（**桌面 `desktopRowHeight` 232px** / **安卓网格 `mobileRowHeight` 204px** / **安卓列表 `mobileListRowHeight` 120px**），`estimateSize` 返回常量，**不用** `measureElement`（避免 500 条的测量开销与布局抖动）。卡片内部用 CSS 保证不超出固定高度（标题 2 行 `line-clamp-2`）。⚠️ 原文的 248/216/132 已更正，见下方修订注记 |
| overscan | **动态计算**（不是固定 2 行）：`overscan = max(0, floor(24 / lanes) - visibleRows)`，另有 `computeMaxRows(lanes) = max(1, floor(24 / lanes))` 作兜底钳制。⚠️ 原文的「固定 2 行」与 `Math.max(1, …)` 下限已更正，见下方修订注记 |
| 卡片 DOM 预算 | 单卡 ≤12 个元素节点（见 §9.3），故同时渲染 ≤24 张卡片 → 卡片区 DOM ≤288。**⚠️ QA-D-07 实测：全失效 + 有缩略图的卡片形态为 13~14 节点，24 卡 = 312~336 超预算**（边界场景，已登记为已知限制，见 `06-release-plan.md` §6.5） |
| 滚动位置 | 桌面：列表区独立滚动容器；安卓：整页滚动（`getScrollElement` 返回 `document.scrollingElement` 或列表容器）。卸载前写 `uiStore.listScrollTop`，挂载后 `virtualizer.scrollToOffset(listScrollTop)` |
| 缩略图 | `<img loading="lazy" decoding="async">`；虚拟滚动天然只渲染可见卡片，无需额外 IntersectionObserver |

> **⚠️ 修订注记（2026-12-05，§8.4 表格 4 行实现依据更正）**
>
> 本表原有 4 行与 `src/ui/list/VideoGrid.tsx` 的实现不符，**均已按实现更正**。原文保留在「原文」列供追溯。
>
> **① 列数计算**
>
> | 项 | 内容 |
> | --- | --- |
> | **原文** | `lanes = max(1, floor(containerWidth / minCardWidth))`，`minCardWidth = 240`（桌面）/ `160`（安卓双列）/ `320`（安卓单列） |
> | **问题** | ① 桌面实现用 `desktopCardWidth 248` + `desktopGap 16`，**不是** `minCardWidth 240`；② 安卓实现用 `mobileGap 12` + `minCardWidth 162` + `maxLanes 3` 上限，**不是** 160/320 两档；③ 原文算式会让 `720px → floor(720/240) = 3 列`，而实现 `floor(736/264) = 2 列`。**按原文重新实现会与 AC-72 的 776px 裁决冲突** |
> | **实现（桌面）** | `VideoGrid.tsx:82-84`：`lanes = max(1, floor((containerWidth + 16) / (248 + 16)))` |
> | **实现（安卓网格）** | `VideoGrid.tsx:103-109`：`lanes = max(1, min(3, floor((containerWidth + 12) / (162 + 12))))`，卡宽再自适应为 `max(162, floor((w - 12×(lanes-1)) / lanes))` |
> | **实现（安卓列表）** | `VideoGrid.tsx:70-78`：固定 `lanes = 1`，`cardWidth = containerWidth` |
> | **`776` 的推导** | `3 × 248（desktopCardWidth）+ 2 × 16（desktopGap）= 776px`。`VideoGrid.tsx:39` 定义 `threeColumnMinWidth: 776`；`:86` 有守卫 `if (containerWidth >= threeColumnMinWidth && lanes < 3) console.warn(...)` —— **理论上不可达**，触发即说明 248/16 被改动，供 QA 定位回归 |
> | **`240` 的正确含义** | UI 设计 §3.3 的 `minCardWidth`（卡片**内容**下限 231.5px），**不是列数算法的除数**。这也是 680px 阈值被更正为 776px 的原因：`680px 放 3 列 → 卡宽 (680−32)/3 = 216px < 240` → 破版 |
> | **实测边界** | `775px → 2 列`、`776px → 3 列`（边界精确）；`680~775px` 全区间 2 列属**正确行为** |
>
> **② 行高**
>
> | 项 | 内容 |
> | --- | --- |
> | **原文** | 桌面 248px / 安卓双列 216px / 安卓单列 132px |
> | **实现** | `GRID_SPEC`：`desktopRowHeight: 232`（含 gap）/ `mobileRowHeight: 204`（含 gap）/ `mobileListRowHeight: 120`（含 gap）。**原文的 248 疑似误用了 `desktopCardWidth`（卡宽）当作行高** |
>
> **③ overscan**
>
> | 项 | 内容 |
> | --- | --- |
> | **原文** | 「**2 行**（不是默认 5~10）」；§9.3 另写 `Math.max(1, Math.floor(24 / lanes) - visibleRows)` |
> | **实现** | `VideoGrid.tsx:138-144`：`computeOverscan = max(0, floor(maxRenderedCards / lanes) - max(0, visibleRows))` |
> | **关键差异** | **下限是 `max(0, …)` 而非 `max(1, …)`**。代码注释（`:127-132`）记录了原因（QA-D-03 修正）：原下限为 1 时，`lanes ≥ 5` 会使 `floor(24/5) - 4 = 0` 被抬成 1，导致 `5 列 × (4 可见 + 1 overscan) = 25 > 24` **必然突破硬约束**。故移除下限，**允许 overscan 为 0** |
> | **兜底钳制** | 另有 `computeMaxRows(lanes) = max(1, floor(24 / lanes))`（`:155-157`），在超高视口使 `visibleRows × lanes > 24` 时钳制渲染窗口 |
>
> **④ 卡片 DOM 预算（QA-D-07）**
>
> 原文「单卡 ≤12 节点」在**默认路径**成立（24 卡 = 264~288 ≤ 300）。但 **QA 实测全失效 + 有缩略图的卡片形态为 13~14 节点**，24 卡 = **312~336 超预算**。根因：失效卡主按钮 `disabled` **不可聚焦**，「更多操作」是键盘用户唯一入口，必须常驻 DOM（`VideoCard.tsx:205` 的 `renderMoreButton = focusWithin || broken`）。**QA 与主理人一致判断该实现正确 —— 不应为 DOM 预算牺牲键盘可达性**。已登记为 P2 已知限制，见 `docs/06-release-plan.md` §6.5。
>
> **相关同步**：`docs/05-test-plan.md` §2.13 AC-72 行 / §4.2 第 3 项 / §2.17 映射表；`docs/01-PRD.md` §10.9 AC-72 修订注记；`docs/06-release-plan.md` §6.5 QA-D-07。

---

## 9. 性能设计

### 9.1 首屏（TTI：桌面 ≤1.5s / 安卓 4G 中端机 ≤2.5s，AC-82）

| 措施 | 说明 |
| --- | --- |
| 首屏包预算 | 主 chunk **≤ 120KB gzip**（React 45 + Zustand 1 + react-virtual 5 + lucide 图标按需 + 业务代码 ~40 + Tailwind CSS ~10）。**不含** hls.js |
| 代码分割 | ① `hls.js` 独立 chunk（`manualChunks`），仅播放 m3u8 时加载；② `SettingsView` 用 `React.lazy`（「我的」页低频）；③ `SourceDetailDialog` 随 `SourceList` 懒加载 |
| 关键路径 | `index.html` 内联最小骨架背景色（避免白屏闪烁）；`<script type="module" crossorigin>` 置于 `<head>`（Vite 默认），`defer` 语义 |
| 预连接 | `<link rel="preconnect" href="https://raw.githubusercontent.com" crossorigin>`；`<link rel="dns-prefetch" href="https://api.github.com">` |
| 首屏数据 | 首次访问无源 → 不发任何请求，直接展示「添加源」引导 + 「加载示例源」按钮（示例源由用户点击触发，不自动请求） |
| 字体 | 使用系统字体栈（`system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans SC", sans-serif`），**零字体文件** |
| 图标 | `lucide-react` 按需导入（`import { Play } from 'lucide-react'`），Vite tree-shake 后仅保留用到的 SVG 路径 |

### 9.2 列表渲染

| 措施 | 说明 |
| --- | --- |
| 虚拟滚动 | §8.4 |
| 固定行高 | 避免动态测量 |
| `React.memo` + 稳定回调 | 卡片重渲染仅在 `video` / `isActive` / `status` 变化时 |
| 搜索索引预计算 | `buildSearchIndex` 在 `sources` 变化时计算一次（`useMemo`），搜索时只做 `includes` |
| 派生计算 memo | `selectVisibleVideos` 在 `useMemo` 中，依赖引用稳定 |
| 状态合并 | `statusMap` 合并为 O(n) 浅拷贝，仅在 `statusMap` 变化时执行 |
| 避免长任务 | 解析 ≥512KB 的 JSON 时，`sourceLoader` 在 `JSON.parse` 前 `await yieldToMain()`（`scheduler.yield` 或 `MessageChannel`），解析后同样让出主线程；`normalizer` 对 >2000 项的输入按每 500 项分批 yield（PRD §9.1：单个长任务 ≤100ms） |

### 9.3 DOM 预算（AC-84）

**AC-84 口径（本方案采用）**：500 条视频时，**视频卡片区域的 DOM 节点总数 ≤ 300**（含卡片自身及其全部后代）。测量方法：
```js
document.querySelectorAll('[data-video-card], [data-video-card] *').length
```

**预算分配**

| 项 | 节点数 |
| --- | --- |
| 单张卡片（`VideoCard`） | ≤12 |
| 同时渲染卡片数（可见行 + overscan 2 行） | 桌面 5 列 × (4 可见行 + 2) = 30 张 → **超出预算** |
| 修正 | 桌面 3~5 列时，`overscan` 降为 **1 行**；或限制「同时渲染卡片 ≤ 24 张」 |

**最终规则**：`overscan` 按 `Math.max(0, Math.floor(24 / lanes) - Math.max(0, visibleRows))` 动态计算，保证「同时渲染卡片数 ≤ 24」。24 × 12 = 288 ≤ 300 ✅

> **⚠️ 修订注记（2026-12-05）**：本行原文写作 `Math.max(1, Math.floor(24 / lanes) - visibleRows)`，**下限 `1` 与实现不符**。`VideoGrid.tsx:138-144` 的 `computeOverscan` 用的是 **`max(0, …)`**。代码注释（`:127-132`，QA-D-03 修正）记录了原因：原下限为 1 时，`lanes ≥ 5` 会使 `floor(24/5) - 4 = 0` 被抬成 1，导致 `5 列 × (4 可见 + 1 overscan) = 25 > 24` **必然突破 AC-84 硬约束**。故移除下限，**允许 overscan 为 0**。另有 `computeMaxRows(lanes) = max(1, floor(24 / lanes))`（`:155-157`）作超高视口的兜底钳制。详见 §8.4 修订注记 ③。

**单卡 DOM 结构（12 节点上限）**

```html
<article data-video-card>                          <!-- 1 -->
  <button type="button" aria-label="...">           <!-- 2 -->
    <div class="thumb">                             <!-- 3 -->
      <img loading="lazy" decoding="async" />       <!-- 4 -->
      <span class="duration">14:35</span>           <!-- 5 -->
      <span class="status">链接失效</span>           <!-- 6 -->
    </div>
    <h3 class="title">标题</h3>                      <!-- 7 -->
    <div class="meta">                              <!-- 8 -->
      <span class="fmt">MP4</span>                  <!-- 9 -->
      <span class="tags">基础教程 · CSS</span>       <!-- 10 -->
      <span class="src">owner/repo</span>            <!-- 11 -->
    </div>
  </button>
</article>
<!-- 12 = 文本节点不计入元素节点统计；标签与来源标识合并为单节点，避免超出 -->
```

> 若标签超过 3 个，`+N` 与标签合并在同一个 `<span class="tags">` 内（文本 `基础教程 · CSS · HTML +2`），不增加节点。

**其他 DOM 预算**：侧边栏 ≤60、底部导航 ≤20、顶部栏 ≤15、播放器面板 ≤80、Toast ≤30 → 页面总 DOM ≈ 500，远低于 3000 的浏览器舒适区。

### 9.4 缩略图与视频加载

| 项 | 规则 |
| --- | --- |
| 缩略图 | `<img loading="lazy" decoding="async" referrerpolicy="no-referrer">`；`width`/`height` 属性固定（16:9）避免布局偏移（CLS） |
| 失败降级 | `onError` → 切换为占位封面（纯 CSS 渐变 + 标题首字），**不显示破图图标**（AC-31）；占位封面为 CSS 绘制，零额外请求 |
| `srcset` | v1.0 **不使用**（GitHub raw 不提供多尺寸图；PRD §7.5「若有 srcset 能力」→ 无） |
| 视频 | `preload="metadata"`；列表中**绝不**创建 `<video>`；仅 `PlayerHost` 内一个 `<video>` 实例 |
| 视频切换 | 切换视频时 `element.src` 替换 + `load()`；hls.js 实例必须 `destroy()` 后重建 |
| 播放中页面隐藏 | `document.visibilitychange` → 隐藏时**不暂停**（用户可能切后台听音频）；`pagehide` 时无需处理 |

### 9.5 防抖与节流

| 场景 | 策略 |
| --- | --- |
| 搜索输入 | **防抖 200ms**（`useDebouncedValue`）；`query` 立即更新（输入框受控），`debouncedQuery` 延迟更新（参与计算） |
| 列表滚动 | 虚拟滚动库内部用 `requestAnimationFrame`；`uiStore.listScrollTop` 写入节流 200ms |
| 播放器 `timeupdate` | controller 内部节流 250ms 更新 `lastStableTime`；UI 显示值用 `requestAnimationFrame` 驱动 |
| 窗口 resize / 断点 | `matchMedia` 事件驱动（浏览器已优化），不额外防抖 |
| `visualViewport` resize | 节流 100ms |
| Toast 自动消失 | 定时器（info 4s / warning 6s / error 8s）；hover 时暂停 |

### 9.6 代码分割与 chunk 规划

```ts
// vite.config.ts
export default defineConfig({
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          vendor: ['zustand', '@tanstack/react-virtual', 'js-sha1'],
          hls: ['hls.js'],          // ★ 独立 chunk，仅动态 import 触发
        },
      },
    },
    chunkSizeWarningLimit: 400,
  },
});
```

**验证方式（DoD）**：`vite build` 后检查 `dist/assets/*.js`，确认 `hls-*.js` 与入口 chunk 分离；入口 chunk gzip ≤120KB。

---

## 10. 安全设计

### 10.1 URL 校验链（唯一实现：`domain/schema.ts` 的 `validateMediaUrl`）

```
输入值
  │
  ├─ 1. 类型与空值      非 string / 空串 / 纯空白           → reject('empty')
  ├─ 2. 长度            > 2048 字符                        → reject('too_long')
  ├─ 3. 相对路径        以 ./ 或 ../ 或无协议开头
  │                        ├─ baseUrl 存在 → resolveAgainstBase → 继续 4
  │                        └─ baseUrl 缺失 / 越出仓库根      → reject('relative_unresolvable')
  ├─ 4. 可解析性        new URL() 抛错                     → reject('unparsable')
  ├─ 5. 协议            http:  → 升级为 https:（upgraded=true，继续）
  │                     https: → 继续
  │                     其他（javascript:/data:/file:/blob:/vbscript:/ftp:/magnet:/rtmp:/rtsp:）
  │                                                        → reject('bad_protocol')
  ├─ 6. 主机黑名单      私有网段 / 回环 / localhost        → reject('private_address')
  └─ 7. 通过            返回规整后的绝对 https URL
```

**源输入（`parseSourceInput`）额外前置**：主机必须在白名单 `github.com` / `www.github.com` / `raw.githubusercontent.com` / `gist.githubusercontent.com`（AC-06）。

### 10.2 内网地址黑名单实现

```ts
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');   // 去掉 IPv6 方括号
  // 名称类
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === 'metadata.google.internal') return true;
  // IPv4
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 127) return true;                       // 127.0.0.0/8
    if (a === 10) return true;                        // 10.0.0.0/8
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true;          // 192.168.0.0/16
    if (a === 169 && b === 254) return true;          // 169.254.0.0/16
    if (a === 0) return true;                         // 0.0.0.0/8
    return false;
  }
  // IPv6
  if (h === '::1' || h === '::') return true;
  if (/^f[cd][0-9a-f]{2}:/.test(h)) return true;      // fc00::/7
  if (/^fe[89ab][0-9a-f]:/.test(h)) return true;      // fe80::/10
  // IPv4 映射的 IPv6（::ffff:192.168.1.1）
  const mapped = h.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped) return isPrivateHost(mapped[1]);
  return false;
}
```

> 补充说明：PRD §9.4 黑名单列了 6 类，本实现在其基础上增加 `0.0.0.0/8`、`::`、`*.local`、`*.internal`、`metadata.google.internal` 与 IPv4-mapped IPv6，属于**加强**而非放宽，不违反 PRD。

### 10.3 禁止执行仓库内容

| 红线 | 落地方式 |
| --- | --- |
| 禁止 `eval` / `new Function` | ESLint 规则 `no-eval`、`no-implied-eval`、`no-new-func` 设为 `error`；代码评审检查 |
| 禁止 `innerHTML` / `dangerouslySetInnerHTML` / `outerHTML` / `insertAdjacentHTML` | ESLint `no-restricted-properties` 设为 `error`（含 `document.write`）；React 默认文本转义，标题/描述一律作为文本子节点渲染（AC-88） |
| Markdown 不渲染为 HTML | 不引入任何 Markdown 渲染库；`markdownLinkParser` 只产出 `{title, url}` 字符串（D-05） |
| 仓库内容仅作数据解析 | 解析器只使用 `JSON.parse`（`JSON.parse` 本身不执行代码）+ 正则/状态机；不构造 DOM（不 `document.createElement` 承载仓库内容） |
| 不执行 `<script>` | 不使用 `DOMParser` / `innerHTML` 解析仓库 HTML；`<video>/<source>` 的 `src` 只用正则提取字符串 |
| 链接展示防伪造 | 「复制直链」等展示 URL 的场景一律作为纯文本渲染（React 文本节点），**不渲染为 `<a href>`**（避免用户误点）；若必须提供可点击链接，仅对通过 `validateMediaUrl` 的 https URL 渲染，并加 `rel="noopener noreferrer nofollow"` + `target="_blank"` |

### 10.4 CSP 建议（`index.html` 的 `<meta>`）

```html
<meta
  http-equiv="Content-Security-Policy"
  content="
    default-src 'self';
    script-src 'self';
    style-src 'self' 'unsafe-inline';
    img-src 'self' https: data: blob:;
    media-src 'self' https: blob:;
    connect-src 'self' https://raw.githubusercontent.com https://api.github.com https:;
    font-src 'self' data:;
    worker-src 'self' blob:;
    object-src 'none';
    base-uri 'self';
    form-action 'none';
    frame-ancestors 'none';
    manifest-src 'self';
  "
/>
```

| 指令 | 说明 |
| --- | --- |
| `script-src 'self'` | 禁止内联脚本与 `eval`；Vite 生产构建产物为外链 module，符合 |
| `style-src 'self' 'unsafe-inline'` | React 内联 `style` 属性（虚拟滚动定位）需要 `unsafe-inline`；**这是唯一保留的 unsafe 指令**，且仅作用于样式，不构成脚本执行风险 |
| `img-src 'self' https: data: blob:` | 缩略图可来自任意 https 主机（Q-02）；`data:`/`blob:` 用于占位封面 |
| `media-src 'self' https: blob:` | 视频直链 + hls.js 的 MSE blob URL |
| `connect-src ... https:` | 允许 raw / api.github.com 与任意 https（视频探测、第三方 CDN 分片） |
| `worker-src 'self' blob:` | **hls.js 的 `enableWorker` 使用 Blob URL Worker**，必须放行 |
| `object-src 'none'` / `base-uri 'self'` / `frame-ancestors 'none'` / `form-action 'none'` | 禁止插件、禁止 base 劫持、禁止被嵌套、禁止表单外发 |

**开发模式差异**：Vite dev server 需要 `ws:`（HMR）与内联脚本。方案：`index.html` 中的 CSP meta 由 `vite.config.ts` 的 `transformIndexHtml` 钩子按 `mode` 注入——`production` 注入上述严格 CSP，`development` 注入放宽版（`script-src 'self' 'unsafe-inline' 'unsafe-eval'`、`connect-src` 加 `ws:`）。**生产构建产物必须包含严格 CSP**（DoD 检查项）。

### 10.5 localStorage 数据校验与防污染

| 措施 | 说明 |
| --- | --- |
| 键名隔离 | 仅 `gvh.sources.v1`、`gvh.ui.v1`（+ 探测用 `gvh.__probe`，用完即删） |
| 读入校验 | `JSON.parse` → 结构校验（`version === 1`、`sources` 为数组、每项 `validateSourceRef`）；不合法 → 丢弃该项或整体重置（AC-91/AC-92） |
| 写前校验 | 写入前对每项再跑一次 `validateSourceRef`（防止 store 被异常数据污染） |
| 容量守卫 | `estimateGvhBytes() > 100KB` → 拒绝写入（PRD F-14） |
| 不存敏感数据 | 仅源描述符（owner/repo/ref/path/input/时间戳）与 UI 偏好；**无视频内容、无解析结果、无播放历史、无任何用户身份信息**（§9.5） |
| 一键清除 | `clearAllGvhKeys()` 仅删除 `gvh.` 前缀键；设置页提供入口 + 二次确认（AC-92） |
| 隐私模式 | 探测失败 → 内存态 + `GVH-E-19` 提示（AC-70） |

### 10.6 其他安全项

| 项 | 落地 |
| --- | --- |
| 不携带凭据 | 所有 `fetch` 显式 `credentials: 'omit'`；不设 `Authorization` / `Cookie`（§9.4） |
| 不使用 Token | v1.0 无任何 Token 入口（F-37） |
| 无遥测 | 无任何统计/分析/广告 SDK；无 `sendBeacon`；`connect-src` 虽允许 `https:`，但代码中仅 `githubClient` / `probeService` 发起请求（AC-90） |
| 依赖安全 | S5 发布前执行 `npm audit --production`；`hls.js` / `js-sha1` / `react` 需无高危漏洞 |
| 诊断信息 | `AppError.toDiagnosticString(env)` 仅输出：错误码、平台（UA 简化）、浏览器版本、时间戳、源 URL（若有）。**不含**设备指纹、不含用户输入的其他内容（§9.5） |
| 剪贴板 | `navigator.clipboard.writeText`；不可用时降级为 `document.execCommand('copy')`（带隐藏 textarea）；**只写不读** |

---

## 11. 文件清单

### 11.1 完整文件树

```
github-video-hub/
├── index.html                                  入口 HTML：viewport-fit=cover、preconnect、CSP meta（按 mode 注入）、#root
├── package.json                                依赖与脚本（§2.3）
├── tsconfig.json                               TS 配置：strict、路径别名 @/*
├── tsconfig.node.json                          Vite/配置文件专用 TS 配置
├── vite.config.ts                              Vite 配置：alias、manualChunks（hls 独立）、CSP 注入、vitest 配置
├── tailwind.config.js                          Tailwind 配置：自定义断点 xs/sm/md/lg、touch 尺寸
├── postcss.config.js                           PostCSS：tailwindcss + autoprefixer
├── eslint.config.js                            ESLint 9 flat config：含分层依赖禁令（§13.4）
├── .prettierrc.json                            Prettier 配置
├── .gitignore                                  忽略 node_modules / dist / coverage / .env*
├── README.md                                   项目说明：启动、构建、测试、目录结构、免责声明
├── public/
│   └── favicon.svg                             站点图标（零额外请求）
├── docs/
│   ├── 01-PRD.md                               （已有）产品需求文档
│   ├── 02-architecture.md                      （本文档）架构设计
│   ├── 03-data-format.md                       数据格式规范
│   └── 07-process-log.md                       流程节点追踪
├── src/
│   ├── main.tsx                                React 入口：createRoot、挂载 App、注册 ErrorBoundary
│   ├── App.tsx                                 应用装配：hydrate store、hash 路由同步、全局快捷键、AppShell
│   ├── index.css                               全局样式：Tailwind 指令、安全区变量、触摸/滚动条/动效偏好
│   ├── vite-env.d.ts                           Vite 类型声明
│   │
│   ├── config/
│   │   ├── constants.ts                        全局常量：超时/上限/候选文件名/扩展名白名单/断点/存储键/版本
│   │   ├── env.ts                              运行环境探测：UA、onLine、触摸、reduced-motion、dvh 支持
│   │   └── logger.ts                           结构化日志（level+code+message+context），生产默认关闭
│   │
│   ├── domain/
│   │   ├── types.ts                            全部类型定义（Video/Playlist/SourceRef/RejectedItem/…）
│   │   ├── schema.ts                           校验与归一纯函数：URL 安全链、字段归一、类型守卫
│   │   ├── normalizer.ts                       F-04：RawParseOutput → ParseResult（归一/校验/去重/收集）
│   │   └── idGenerator.ts                      稳定 ID：sha1 前 16 位（sourceId/videoId/playlistId）
│   │
│   ├── github/
│   │   ├── sourceInputParser.ts                F-01：输入解析、URL 规整、域名白名单、raw 转换
│   │   └── githubClient.ts                     F-02：raw 直读、contents API、限流检测、超时/大小/重试
│   │
│   ├── parsers/
│   │   ├── jsonPlaylistParser.ts               F-03a：3 种顶层形态 + 字段别名归一
│   │   ├── m3uParser.ts                        F-03b：#EXTM3U/#EXTINF/#EXT-X-STREAM-INF/#EXT-X-KEY 状态机
│   │   ├── markdownLinkParser.ts               F-03c：纯文本链接提取（不渲染 HTML）、标题分组、跳过图片/代码块
│   │   └── directoryVideoParser.ts             F-03d：扩展名过滤、标题规整、LFS 疑似识别
│   │
│   ├── services/
│   │   ├── formatDetector.ts                   形态识别 + 目录多形态优先级（JSON>M3U>MD>目录）
│   │   ├── sourceLoader.ts                     加载编排：解析输入→读取→识别→解析→归一→LFS 确认→降级链路
│   │   └── probeService.ts                     播放失败诊断阶梯（HEAD→no-cors→Range 前 200 字节）
│   │
│   ├── player/
│   │   ├── formatSupport.ts                    容器/编码兼容性判定 + 播放策略选择 + E-12 文案片段
│   │   ├── videoPlayerController.ts            F-06/F-07：播放控制、媒体事件→status 映射、进度保留
│   │   └── hlsAdapter.ts                       唯一允许 import('hls.js') 的模块（独立 chunk）
│   │
│   ├── search/
│   │   └── searchEngine.ts                     F-08：大小写不敏感子串、多词 AND、搜索索引、高亮片段
│   │
│   ├── filter/
│   │   └── filterEngine.ts                     F-09：五维筛选、标签选项统计、chips 构建
│   │
│   ├── error/
│   │   ├── errors.ts                           AppError 类、ErrorCode/ErrorAction 类型、from/is 工厂
│   │   └── errorCatalog.ts                     GVH-E-00~E-20 目录（文案/动作/可重试/呈现）+ presentError + STATUS_LABELS
│   │
│   ├── storage/
│   │   └── sourceStore.ts                      F-14：gvh.* 读写、结构校验、容量守卫、损坏降级、一键清除
│   │
│   ├── sources/
│   │   ├── sourceManager.ts                    F-11 纯逻辑：20 上限、重复判定、全部源聚合、排序
│   │   └── sampleSources.ts                    F-12：2 个网络示例源 + 静态兜底 Playlist + 静态说明文案
│   │
│   ├── store/
│   │   ├── appStore.ts                         Zustand 全局 store（数据域 + UI 域 + 存储域 + 全部动作）
│   │   └── selectors.ts                        派生纯函数：基础集/搜索/筛选/status 合并/标签选项/计数
│   │
│   ├── hooks/
│   │   ├── useBreakpoint.ts                    matchMedia 驱动的断点信息（useSyncExternalStore）
│   │   ├── useDebouncedValue.ts                通用防抖（搜索 200ms）
│   │   ├── useHashView.ts                      hash ↔ view 双向同步（支持安卓返回键）
│   │   ├── useKeyboardShortcuts.ts             桌面快捷键（输入框聚焦时不触发）
│   │   └── useLongPress.ts                     长按 500ms 手势（安卓卡片菜单）
│   │
│   └── ui/
│       ├── common/
│       │   ├── ErrorBoundary.tsx               渲染异常边界（根级/列表/播放器三层复用）
│       │   ├── ToastHost.tsx                   非模态提示队列（aria-live=polite，最多 3 条）
│       │   ├── ConfirmDialog.tsx               破坏性操作二次确认（焦点锁定与还原）
│       │   ├── BottomSheet.tsx                 安卓底部抽屉（筛选/倍速/长按菜单，支持下滑关闭）
│       │   └── primitives.tsx                  IconButton（≥44px）/ Badge / Spinner / VisuallyHidden
│       ├── layout/
│       │   ├── AppShell.tsx                    顶层容器：双布局同时挂载 + CSS 显隐、软键盘内边距、唯一 PlayerHost
│       │   ├── DesktopLayout.tsx               桌面区域结构与 className（侧栏 + 列表 + 播放器面板）
│       │   ├── MobileLayout.tsx                安卓区域结构与 className（顶部栏 + 列表 + 底部导航）
│       │   ├── Sidebar.tsx                     源输入、源列表、搜索、筛选折叠区、设置入口
│       │   └── BottomNav.tsx                   3 项底部导航（56px + 安全区）
│       ├── source/
│       │   ├── SourceInput.tsx                 源输入框 + 加载按钮 + 错误态 + 软键盘处理
│       │   └── SourceList.tsx                  源列表项：状态/详情/删除/形态切换 + 「全部源」入口
│       ├── list/
│       │   ├── VideoGrid.tsx                   虚拟滚动网格（lanes、overscan 动态、滚动恢复）
│       │   ├── VideoCard.tsx                   卡片（≤12 DOM 节点）：缩略图/标题/角标/徽标/长按与右键菜单
│       │   ├── StatusBadge.tsx                 状态徽标（6 态）+ 格式徽标 + 示例徽标 + 来源标识
│       │   └── ListStates.tsx                  ListSkeleton / EmptyState / LoadErrorState（含「加载内置示例源」）
│       ├── search/
│       │   └── SearchBox.tsx                   搜索框：防抖接线、一键清空、命中计数、/ 聚焦
│       ├── filter/
│       │   └── FilterPanel.tsx                 五维筛选面板（桌面内嵌 / 安卓抽屉复用）+ FilterChips
│       ├── player/
│       │   ├── PlayerHost.tsx                  ★ 全局唯一播放器容器（桌面面板 / 安卓全屏页）+ 播放信息区
│       │   ├── VideoElement.tsx                <video> 元素 + controller 绑定 + 双击全屏 + 字幕挂载点
│       │   └── PlayerControls.tsx              播放/暂停、进度条(role=slider)、音量、倍速、全屏、时间、错误条
│       └── settings/
│           └── SettingsView.tsx                「我的」页：清除本地数据、免责声明、支持格式、示例源、诊断信息
│
└── tests/
    ├── setup.ts                                Vitest 全局 setup：jest-dom、MSW server、matchMedia/ResizeObserver 桩
    ├── mocks/
    │   ├── handlers.ts                         MSW handlers：raw / api.github.com / 视频直链 的成功与各类失败
    │   └── fixtures.ts                         测试固件：JSON/M3U/Markdown 源文本、目录条目、期望 Playlist
    ├── unit/
    │   ├── sourceInputParser.test.ts           AC-01~AC-09
    │   ├── githubClient.test.ts                AC-10~AC-14（MSW）
    │   ├── jsonPlaylistParser.test.ts          AC-15~AC-18、AC-25、AC-26
    │   ├── m3uParser.test.ts                   AC-19、AC-20
    │   ├── markdownLinkParser.test.ts          AC-21、AC-22
    │   ├── directoryVideoParser.test.ts        AC-23、AC-24
    │   ├── normalizer.test.ts                  AC-25~AC-29、AC-88、AC-89
    │   ├── schema.test.ts                      URL 安全链、内网黑名单、duration/date/tags 归一
    │   ├── idGenerator.test.ts                 sha1 已知向量、id 长度 16、稳定性
    │   ├── searchEngine.test.ts                AC-44~AC-46
    │   ├── filterEngine.test.ts                AC-47~AC-50
    │   ├── formatSupport.test.ts               容器/编码判定、hls 策略
    │   ├── probeService.test.ts                诊断阶梯 6 种 outcome
    │   ├── errorCatalog.test.ts                20+1 条目录完整性、模板占位符、presentError
    │   ├── sourceManager.test.ts               AC-66、AC-67、AC-69
    │   ├── sourceStore.test.ts                 AC-65、AC-70、AC-91、AC-92
    │   └── selectors.test.ts                   派生计算正确性与引用稳定性
    ├── integration/
    │   ├── addSource.test.tsx                  添加源到列表展示全链路（MSW）
    │   ├── playback.test.tsx                   播放与错误回退（模拟 MediaError）
    │   └── searchFilter.test.tsx               搜索筛选联动与条件保持
    └── e2e/
        ├── desktop.spec.ts                     AC-72、AC-76、AC-77、AC-78、AC-82（桌面视口 1440×900）
        ├── mobile.spec.ts                      AC-73~AC-75、AC-79~AC-80（安卓视口 360×800 + 旋转）
        ├── a11y.spec.ts                        AC-85~AC-87、AC-95（axe-core 扫描 + 键盘遍历）
        └── security.spec.ts                    AC-88~AC-92（无外部请求、localStorage 键、CSP 生效）
```

### 11.2 源文件统计

| 目录 | 源文件数 | 说明 |
| --- | --- | --- |
| 根（`src/*.tsx` / `*.css` / `*.d.ts`） | 4 | 入口与全局样式 |
| `config/` | 3 | 常量、环境、日志 |
| `domain/` | 4 | 类型、校验、归一、ID |
| `github/` | 2 | 输入解析、读取 |
| `parsers/` | 4 | 4 类源形态各一 |
| `services/` | 3 | 形态识别、加载编排、探测 |
| `player/` | 3 | 兼容性、控制器、HLS |
| `search/` | 1 | 搜索引擎 |
| `filter/` | 1 | 筛选引擎 |
| `error/` | 2 | 错误类、错误目录 |
| `storage/` | 1 | 本地持久化 |
| `sources/` | 2 | 多源逻辑、示例源 |
| `store/` | 2 | store、selectors |
| `hooks/` | 5 | 断点、防抖、hash、快捷键、长按 |
| `ui/common/` | 5 | 错误边界、Toast、确认框、抽屉、原语 |
| `ui/layout/` | 5 | 壳、桌面、安卓、侧栏、底部导航 |
| `ui/source/` | 2 | 输入、列表 |
| `ui/list/` | 4 | 网格、卡片、徽标、状态页 |
| `ui/search/` | 1 | 搜索框 |
| `ui/filter/` | 1 | 筛选面板 + chips |
| `ui/player/` | 3 | 容器、视频元素、控制条 |
| `ui/settings/` | 1 | 我的页 |
| **合计** | **59** | 源文件（不含配置文件与测试） |

> **关于「建议 35–55 个源文件」的说明**：本方案为 59 个，略超建议上限。超出部分主要来自 ① 双端布局需要同时存在两套区域结构（+3）；② 20 类错误需要独立目录与呈现层（+2）；③ 4 类源形态必须各有独立解析器（PRD §9.6 明确要求「每类形态独立」）；④ 无障碍与安全要求的独立组件（ErrorBoundary / ToastHost / ConfirmDialog / BottomSheet，+4）。若强行压缩到 55 以下，会出现「单文件承担多类形态解析」或「UI 组件超过 400 行」的情况，反而违反 PRD §9.6 的模块化要求。**如主理人要求严格 ≤55，建议合并项**：`ui/common/primitives.tsx` 并入 `BottomSheet.tsx`（−1）、`ui/settings/SettingsView.tsx` 并入 `ui/layout/Sidebar.tsx`（−1）、`config/logger.ts` 并入 `config/constants.ts`（−1）→ 56；再把 `hooks/useLongPress.ts` 并入 `ui/common/primitives.tsx`（−1）→ 55。**本方案默认不合并**（保持职责单一）。

### 11.3 配置文件清单

| 文件 | 职责 |
| --- | --- |
| `index.html` | 视口（含 `viewport-fit=cover`）、`preconnect`、CSP meta（按 mode 注入）、`#root` |
| `package.json` | 依赖与脚本 |
| `tsconfig.json` | `strict: true`、`noUncheckedIndexedAccess: true`、`paths: { "@/*": ["./src/*"] }` |
| `tsconfig.node.json` | `vite.config.ts` / `tailwind.config.js` 的 TS 环境 |
| `vite.config.ts` | `resolve.alias`、`build.rollupOptions.output.manualChunks`、`transformIndexHtml`（CSP 注入）、`test`（Vitest 配置） |
| `tailwind.config.js` | `screens`（xs/sm/md/lg）、`spacing.touch`、`minWidth/minHeight.touch` |
| `postcss.config.js` | `tailwindcss` + `autoprefixer` |
| `eslint.config.js` | flat config：TS 严格规则 + 分层依赖 `no-restricted-imports` + 安全禁令（`no-eval`、`no-restricted-properties`） |
| `.prettierrc.json` | `printWidth: 100`、`singleQuote: true`、`semi: true`、`trailingComma: 'all'` |
| `.gitignore` | `node_modules`、`dist`、`coverage`、`playwright-report`、`.env*` |

---

## 12. 任务列表

> 按实现顺序排列。每条任务给出「任务 ID / 标题 / 涉及文件 / 完成判据（DoD）/ 依赖」。
> 任务分组对应 §3 的分层；**每个任务至少涉及 3 个文件**；任务链尽量扁平（T02 与 T03 可并行）。

### T01 — 项目基础设施

| 项 | 内容 |
| --- | --- |
| **任务 ID** | T01 |
| **标题** | 项目基础设施：脚手架、配置、入口、样式基线、测试环境 |
| **涉及文件** | `package.json`、`index.html`、`tsconfig.json`、`tsconfig.node.json`、`vite.config.ts`、`tailwind.config.js`、`postcss.config.js`、`eslint.config.js`、`.prettierrc.json`、`.gitignore`、`README.md`、`public/favicon.svg`、`src/main.tsx`、`src/App.tsx`、`src/index.css`、`src/vite-env.d.ts`、`src/config/constants.ts`、`src/config/env.ts`、`src/config/logger.ts`、`tests/setup.ts`、`tests/mocks/handlers.ts` |
| **依赖** | 无 |
| **优先级** | P0 |
| **完成判据（DoD）** | ① `npm install && npm run dev` 可启动，页面渲染出带「GitHub Video Hub」标题的占位壳；② `npm run build` 成功且无警告（`chunkSizeWarningLimit` 未被触发）；③ `npm run typecheck` 0 错误；④ `npm run lint` 0 错误（含分层依赖禁令与安全禁令规则已生效，可通过故意写一条违规 import 验证会报错）；⑤ `npm test` 可运行（至少 1 个占位测试通过）；⑥ Tailwind 断点类 `xs:/sm:/md:/lg:` 可用（页面中放 4 个测试块验证）；⑦ `index.css` 含安全区变量、`touch-action: manipulation`、`prefers-reduced-motion` 规则；⑧ `index.html` 含 `viewport-fit=cover` 与生产 CSP；⑨ 路径别名 `@/*` 在 TS 与 Vite 中均生效；⑩ MSW handlers 覆盖 raw / api.github.com / 视频直链三类端点 |

### T02 — 领域核心层（纯函数，零 IO）

| 项 | 内容 |
| --- | --- |
| **任务 ID** | T02 |
| **标题** | 领域核心：类型、校验归一、稳定 ID、4 类解析器、形态识别、搜索、筛选、错误目录、存储、多源逻辑、示例源 |
| **涉及文件** | `src/domain/types.ts`、`src/domain/schema.ts`、`src/domain/normalizer.ts`、`src/domain/idGenerator.ts`、`src/parsers/jsonPlaylistParser.ts`、`src/parsers/m3uParser.ts`、`src/parsers/markdownLinkParser.ts`、`src/parsers/directoryVideoParser.ts`、`src/services/formatDetector.ts`、`src/search/searchEngine.ts`、`src/filter/filterEngine.ts`、`src/error/errors.ts`、`src/error/errorCatalog.ts`、`src/storage/sourceStore.ts`、`src/sources/sourceManager.ts`、`src/sources/sampleSources.ts` + 对应 `tests/unit/*.test.ts`（16 个）与 `tests/mocks/fixtures.ts` |
| **依赖** | T01 |
| **优先级** | P0 |
| **完成判据（DoD）** | ① `domain/types.ts` 与 `docs/03-data-format.md` §4 完全一致（逐字段核对）；② `schema.ts` 的 URL 安全链覆盖 7 类拒绝原因，内网黑名单单测覆盖 PRD 列出的 6 类 + IPv6 + IPv4-mapped；③ `idGenerator` 单测包含 SHA-1 已知向量（`sha1("abc") = a9993e364706816aba3e25717850c26c9cd0d89d`），且所有 id 长度恒为 16、同一输入恒定；④ 4 个解析器单测通过对应 AC（AC-15~AC-24）；⑤ `normalizer` 单测通过 AC-25~AC-29、AC-88、AC-89，且 `rejected[].reason` 为中文可读文案；⑥ `searchEngine` 通过 AC-44~AC-46（AND 语义、大小写不敏感、命中计数）；⑦ `filterEngine` 通过 AC-47~AC-50（时长闭区间 `[300,1200]`、null 排除、状态分组）；⑧ `errorCatalog` 含 21 条（E-00~E-20），单测断言每条的 `code/title/actions/retryable` 与 §6.1 表一致，且 `presentError` 正确填充占位符；⑨ `sourceStore` 通过 AC-65、AC-70、AC-91、AC-92（含损坏数据重置、隐私模式降级、仅 `gvh.` 前缀、<100KB 守卫）；⑩ `sourceManager` 通过 AC-66、AC-67、AC-69；⑪ `sampleSources` 导出 2 个网络示例源 + 1 个静态 Playlist（5 个视频、schemaVersion '1.0'、全部通过 `validateVideo`）；⑫ **本任务所有模块不 import 任何带 IO 或 DOM 的模块**（由 ESLint 规则保证）；⑬ 单元测试覆盖率：领域层语句覆盖率 ≥ 90% |

> **【偏差补记 · 2026-12-05 · 主理人裁决】DoD ⑬ 的覆盖率阈值由 90% 下调为 80%**
>
> **现状**：`vite.config.ts` 的 `coverage.thresholds.statements` 实际配置为 **80**，与本 DoD 原定的 90% 不一致。
>
> **裁决**：**保持 80，不修改 `vite.config.ts`**；本 DoD ⑬ 的判据以 80% 为准。
>
> **理由**：
> 1. DoD 是在代码编写之前设定的**目标值**，不是实测值。实际阈值的确定应基于已交付代码的真实测试充分性，而非预先拍定的数字。
> 2. 覆盖率是**手段而非目的**。为凑覆盖率数字而补写的测试可能只是「跑过代码行」，并不代表验证了行为；低覆盖率但断言精准的测试，其价值高于高覆盖率但断言宽泛的测试。
> 3. 当前 416 个测试全部通过，`lint` / `typecheck` 双清零，测试充分性由 §12 的各条 DoD 行为判据（①~⑫）逐条保证。
>
> **后续动作**：A 路执行 `npm run test:coverage` 报告实际数值。若实际覆盖率远高于 80%，本分歧自然消解；若实际落在 80~90% 区间，以 80% 为门禁线并在测试报告中记录实测值。
>
> **【实测结果 · 2026-12-05 · A 路报告】分歧已自然消解**
>
> 统计范围：`src/domain/** | src/parsers/** | src/search/** | src/filter/**`（L0 纯函数层，符合「领域层必须有覆盖率门禁」的意图）
>
> | 目录 | Statements | Branch | Functions | Lines |
> | --- | --- | --- | --- | --- |
> | **All files** | **94.13%** | 86.42% | 94.38% | **94.13%** |
> | `domain` | 90.80% | 84.18% | **100%** | 90.80% |
> | `parsers` | 97.52% | 84.58% | 96% | 97.52% |
> | `search` | 98.07% | 92.85% | **100%** | 98.07% |
> | `filter` | 95.97% | 98.83% | 69.23% | 95.97% |
>
> **结论**：
> 1. **statements 94.13% > DoD ⑬ 原定的 90%** —— DoD ⑬ 的数值要求**已满足**。配置阈值 80 是**下限**，实测远超，80 vs 90 的分歧自然消解。
> 2. `branches` 86.42% 略低于 90，但 **DoD ⑬ 只对 statements 提数值要求**（`vite.config.ts` 的 `coverage.thresholds` 也只对 `statements` 设 threshold），**不构成未达标**。
> 3. 唯一偏低项是 `filterEngine.ts` 的 **functions 69.23%**（`buildFilterChips` 附近少数分支）。**非阻塞**；QA 若要求可补测。
> 4. 测试总数 416 → **443**（A 路新增 5 个 R-D1b 单测 + 22 个其他补充）。
>
> **依赖补记**：A 路新增 `@vitest/coverage-v8@^2.1.6`。`vite.config.ts` 的 `coverage.provider` 是 `v8`，但该 provider 包原先未安装——**只加 `test:coverage` 脚本会直接报错**，必须同时声明该依赖。
>
> **关联登记**：`docs/05-test-plan.md` §1.4 覆盖率目标表、`docs/06-release-plan.md` §2.1 Q-5、`docs/07-process-log.md` 风险台账 R-C9 / R-D1c（状态由「待裁决」改为「已裁决：保持 80」）。

### T03 — 基础设施与编排层

| 项 | 内容 |
| --- | --- |
| **任务 ID** | T03 |
| **标题** | 源读取、加载编排、播放探测、播放控制、HLS、状态层 |
| **涉及文件** | `src/github/sourceInputParser.ts`、`src/github/githubClient.ts`、`src/services/sourceLoader.ts`、`src/services/probeService.ts`、`src/player/formatSupport.ts`、`src/player/videoPlayerController.ts`、`src/player/hlsAdapter.ts`、`src/store/appStore.ts`、`src/store/selectors.ts`、`src/hooks/useBreakpoint.ts`、`src/hooks/useDebouncedValue.ts`、`src/hooks/useHashView.ts` + `tests/unit/{sourceInputParser,githubClient,formatSupport,probeService,selectors}.test.ts`、`tests/integration/*.test.tsx` |
| **依赖** | T01、T02 |
| **优先级** | P0 |
| **完成判据（DoD）** | ① `parseSourceInput` 通过 AC-01~AC-09（含 AC-05 的 `ref` 含斜杠、AC-02 的 rawUrl 精确相等、AC-06/07 不发起请求）；② `githubClient` 通过 AC-10~AC-14（raw 优先且仅 1 次请求、contents API 字段完整、10s 超时、限流检测、5MB 上限），且 `credentials:'omit'`、无 Token；③ 自动重试仅对 `GVH-E-01`/`GVH-E-02` 生效且最多 1 次（单测断言请求次数）；④ `sourceLoader` 完整实现 §4.21 的编排流程，含限流降级链路（单测覆盖「命中候选文件」「沿用上次结果 stale」「抛 GVH-E-03」三条分支）与目录多形态优先级（AC-24）+ `forceFormat` 手动切换；⑤ `probeService` 单测覆盖 6 种 `ProbeOutcome`（reachable / not_found / forbidden / cors_blocked / offline / timeout / lfs_pointer）；⑥ `videoPlayerController` 实现 §4.12 的事件→status 映射表，进度保留与 `retry()` 恢复（单测断言 `currentTime` 恢复偏差 ≤2s）；⑦ `hlsAdapter` 是唯一 `import('hls.js')` 处，`vite build` 后 hls 独立 chunk 且入口 chunk 不含 hls 代码；⑧ `appStore` 全部动作实现，`hydrate()` 从 localStorage 恢复源与 UI 偏好，`statusMap` 不写回 `Video`；⑨ `selectors` 为纯函数且不在 zustand selector 内创建新引用（单测断言引用稳定性）；⑩ `useBreakpoint` 用 `useSyncExternalStore`，单测覆盖 4 个断点 + 高度 <480px + 320px；⑪ `useHashView` 支持 `#/play/{id}` 并在 `hashchange` 时更新 view（安卓返回键场景）；⑫ 集成测试通过「添加源到列表」「播放与错误回退」「搜索筛选联动」三条链路 |

### T04 — UI 组件与双端布局

| 项 | 内容 |
| --- | --- |
| **任务 ID** | T04 |
| **标题** | 全部 UI 组件、双端布局、虚拟列表、播放器 UI、设置页 |
| **涉及文件** | `src/ui/common/{ErrorBoundary,ToastHost,ConfirmDialog,BottomSheet,primitives}.tsx`、`src/ui/layout/{AppShell,DesktopLayout,MobileLayout,Sidebar,BottomNav}.tsx`、`src/ui/source/{SourceInput,SourceList}.tsx`、`src/ui/list/{VideoGrid,VideoCard,StatusBadge,ListStates}.tsx`、`src/ui/search/SearchBox.tsx`、`src/ui/filter/FilterPanel.tsx`、`src/ui/player/{PlayerHost,VideoElement,PlayerControls}.tsx`、`src/ui/settings/SettingsView.tsx`、`src/hooks/useKeyboardShortcuts.ts`、`src/hooks/useLongPress.ts` |
| **依赖** | T02、T03 |
| **优先级** | P0 |
| **完成判据（DoD）** | ① `AppShell` **同时挂载** `DesktopLayout` 与 `MobileLayout` 并用 CSS 显隐；`<PlayerHost>` 在 `AppShell` 中**只渲染一次**（代码中 `grep -c "<PlayerHost"` 结果为 1）；② 断点布局通过 **AC-72 修订后的两条判定**（**默认态**：≥1024px 时侧边栏可见 240–280px + 播放器与列表同屏，**不断言列数**；**折叠态**：播放器面板折叠后列表区容器宽 **≥776px** 时 ≥3 列）、AC-73（360–599 底部导航 56px 3 项 + 顶部搜索栏）、AC-74（320px 无横向滚动/溢出/重叠）。⚠️ 原文已更正，见下方修订注记；③ `VideoGrid` 使用 `useVirtualizer`，`overscan` 动态计算保证同时渲染卡片 ≤24，单卡 DOM ≤12 节点，500 条时 `[data-video-card], [data-video-card] *` 节点数 ≤300（AC-84）；④ 卡片满足 AC-30~AC-34（缩略图/占位封面/标题 2 行省略/时长角标/格式徽标/来源标识/失效禁用播放）；⑤ 播放器 UI 满足 AC-35~AC-43（内联播放、5 项控制、进度条 `role="slider"` + `aria-valuenow/valuetext`、时长未知时 `--:-- / --:--` 且进度条禁用、无 NaN）；⑥ 触摸热区：所有可点元素 ≥44×44px（AC-75），由 `primitives.tsx` 统一保证；⑦ 桌面快捷键 AC-76 全部生效，AC-77 输入框聚焦时不触发；⑧ 搜索框防抖 200ms、命中计数「N / M」、标题高亮用 `<mark>`（无 `innerHTML`）；⑨ 筛选面板五维齐全、chips 可单个移除、「重置全部」、标签 >30 显示「更多」；⑩ 安卓抽屉（筛选/倍速/长按菜单）支持下滑关闭且焦点锁定；⑪ 设置页含「清除本地数据」（二次确认）、「本应用不提供下载功能」声明、支持格式说明、示例源入口、诊断信息复制；⑫ `prefers-reduced-motion` 下非必要动画关闭（AC-95）；⑬ 所有图标按钮有非空 `aria-label`（AC-87）；⑭ 语义标签使用正确（`<nav>/<main>/<aside>/<article>/<button>`），标题层级连续 |

> **⚠️ 修订注记（2026-12-05，T04 DoD ② 实现依据更正）**
>
> **原文**：② 断点布局通过 AC-72（**≥1024 侧栏 + ≥3 列** + 播放器同屏）
>
> **问题**：该 DoD 是**物理不可满足**的条件 —— `1024 − 264（侧栏）− 480（播放器面板）= 280px` 列表区，**放不下 3 列**（3 列需 `3×248 + 2×16 = 776px`）。**把不可满足的条件当完成判据，会让后续验收永远卡住**。
>
> **AC-72 已被主理人拆为两条判定**（阈值经二次更正：680px → 776px）：
>
> | 态 | 判定 | 说明 |
> | --- | --- | --- |
> | **默认态** | ≥1024px 时侧边栏可见（240–280px）+ 播放器与列表同屏，**不断言列数** | 280px 列表区物理上不可能 3 列 |
> | **折叠态** | 播放器面板折叠后，列表区容器宽 **≥776px** 时 ≥3 列 | 折叠后列表区可扩展到 776px 以上，AC-72 的原始意图才能达成 |
>
> **阈值推导**：`3 × 248（desktopCardWidth）+ 2 × 16（desktopGap）= 776px`。初版裁决写 680px，经 QA 独立复算确认**物理不可达** —— `680px 放 3 列 → 卡宽 (680−32)/3 = 216px`，低于 UI 设计 §3.3 的 `minCardWidth 240`（内容需 231.5px）→ **破版**。
>
> **对应 E2E**：默认态 `E2E-D-20`（实际 ID `E2E-D-01`）、折叠态 `E2E-D-21`（实际 ID `E2E-D-02`）。**ID 换算见 `docs/05-test-plan.md` §2.17 映射表**。
>
> ---
>
> **🔴 另：DoD ① 存在一处架构级违反（2026-12-05 E2E 实测发现，修复中）**
>
> DoD ① 要求「`AppShell` **同时挂载** `DesktopLayout` 与 `MobileLayout` 并用 CSS 显隐」—— 这是 **D-07** 的核心：双布局同时挂载 + CSS 显隐，保证 `<PlayerHost>` 与列表 `<main>` **各只有一个实例**（§5.2 第 1697 行：「列表 `<main>` 只有一个实例，滚动位置跨断点保留」）。
>
> **D-07 必须拆成两部分表述 —— 两者的验证状态完全不同**：
>
> | D-07 的组成部分 | 要求 | 验证用例 | 当前状态 |
> | --- | --- | --- | --- |
> | **① 播放器 / `<video>` 全局唯一** | `<PlayerHost>` 全局只渲染一次，`<video>` 跨断点与旋转**永不卸载**（§5.2 第 1696 行） | **`E2E-M-04`（AC-79 旋转播放不中断）** | ✅ **已验证通过**（主理人实跑确认）—— **D-07 的播放器部分已有自动化证据** |
> | **② 列表 `<main>` 单实例** | 列表区只有一个实例，滚动位置跨断点保留（§5.2 第 1697 行） | **`E2E-D-01`（AC-72 默认态）/ `E2E-D-05`（AC-78 窗口缩放）** | 🔴 **当前被违反，且无证据** |
>
> **⚠️ 不要笼统说「D-07 无证据」** —— 播放器部分已由 `E2E-M-04` 验证通过；**无证据且被违反的只有列表区这一半**。
>
> **E2E 实测违反**：`src/App.tsx:643` 与 `:664` **各渲染了一次** `renderListArea(...)`（`:603` 定义），导致 DOM 中存在**两个** `data-testid="video-grid"`，实测 `count() → 2`。
>
> **影响**：
> - 违反架构 §5.2「列表 `<main>` 只有一个实例」与 §5.8；
> - 使 **`E2E-D-05`（AC-78 窗口缩放不丢状态）失败** —— 但**根因不是 D-07 的 `<PlayerHost>` 部分**（那部分已由 `E2E-M-04` 验证通过），而是列表区双挂载；
> - R-A11（旋转/断点切换时播放中断）的缓解措施 ②「列表 `<main>` 单一实例」失效（**缓解措施 ①「D-07 单一 `<PlayerHost>` 常驻」仍有效**）；
> - AC-51（滚动位置保持）失去架构保障。
>
> **修复方向（已派工）**：B 路改 `AppShellProps` 增加 `listArea` 槽位，由 `AppShell` 渲染**唯一**一份列表区并把 ref 交给当前布局；A 路随后改回单 ref。
>
> **修复后必须重跑**：
> 1. **`E2E-D-05`**（AC-78 窗口缩放不丢状态）—— 验证列表区单实例；
> 2. **`E2E-D-01`**（AC-72 默认态）—— 同上；
> 3. **`E2E-M-04`**（AC-79 旋转播放不中断）—— **虽已通过，但修复涉及 `AppShellProps` 结构变更，需回归确认播放器部分未被破坏**。
>
> **状态**：登记为 `docs/06-release-plan.md` §2.10 / §11 的**架构级违反**，**阻塞 v1.0 发布**。

### T05 — 异常处理接线、双端适配验证、联调与测试补全

| 项 | 内容 |
| --- | --- |
| **任务 ID** | T05 |
| **标题** | 错误呈现全链路、双端适配细节、性能与安全验证、E2E 与发布前检查 |
| **涉及文件** | 修订 `src/error/errorCatalog.ts`、`src/ui/common/{ErrorBoundary,ToastHost}.tsx`、`src/ui/list/ListStates.tsx`、`src/ui/player/PlayerControls.tsx`、`src/store/appStore.ts`、`src/services/sourceLoader.ts`、`src/ui/layout/{AppShell,MobileLayout}.tsx`、`index.html`、`vite.config.ts` + `tests/e2e/{desktop,mobile,a11y,security}.spec.ts` + 补充 `tests/unit/errorCatalog.test.ts` |
| **依赖** | T04 |
| **优先级** | P0 |
| **完成判据（DoD）** | ① 20 类错误全部有可见呈现，且每条都提供至少一个可执行动作（PRD §8.2.4），无「未知错误」「操作失败」类无信息量文案（除 `GVH-E-00` 兜底，且带错误码与「复制诊断信息」）；② 错误提示不遮挡导航与播放控制条，模态框仅用于破坏性确认（AC-64）；③ 三层 `ErrorBoundary` 生效（根/列表/播放器），渲染异常不白屏；④ 源加载失败态提供「加载内置示例源」（AC-62）；示例源也失败时展示静态说明文案 + 「复制诊断信息」（AC-63）；⑤ 局部失败不升级：5 个视频中 2 个失效时其余 3 个可正常播放（AC-61）；⑥ `GVH-E-05` 私有仓库**不提供**重试按钮（AC-55）；⑦ 旋转屏幕（竖→横）播放不中断、进度偏差 ≤1s（AC-79）；窗口 1440→360 连续缩放布局平滑且源/视频/搜索/筛选不丢失（AC-78）；⑧ 软键盘：输入框聚焦不被顶乱、提交后收起、底部导航在键盘弹出时隐藏；⑨ 安全：`grep -rn "innerHTML\|dangerouslySetInnerHTML\|eval(\|new Function" src/` 结果为 0；生产构建 CSP 生效且控制台无 CSP 违规；AC-88（`<script>` 标题以文本显示）、AC-89（`javascript:` 被拒）、AC-90（无额外域名请求）、AC-91（仅 `gvh.` 键且 <100KB）、AC-92（清除本地数据）全部通过；⑩ 性能：桌面 TTI ≤1.5s、安卓 4G 中端机 ≤2.5s（AC-82）；100 条 ≥50fps、500 条 ≥40fps（AC-83）；解析 1MB JSON 不产生 >100ms 长任务；⑪ E2E：桌面/安卓/a11y/安全 4 个 spec 全部通过；⑫ 可访问性：键盘可完成「添加源→浏览→播放→搜索→筛选」全流程且焦点可见（AC-85）；对比度达标（AC-86）；⑬ 跨浏览器：Chrome/Edge/Firefox/Safari 最新两版 P0 功能可用且无控制台报错（AC-93）；⑭ Android 8.0+ 实机或模拟器通过安卓相关 AC（AC-94）；⑮ `npm run build && npm run lint && npm run typecheck && npm test && npm run test:e2e` 全部通过；⑯ 产出「示例源人工验证记录」（Q-01 / R-08） |

### 12.1 任务依赖图

```mermaid
graph LR
  T01["T01 项目基础设施<br/>22 文件"]
  T02["T02 领域核心层<br/>16 源文件 + 16 单测"]
  T03["T03 基础设施与编排<br/>12 源文件 + 8 测试"]
  T04["T04 UI 与双端布局<br/>24 源文件 + 2 hooks"]
  T05["T05 异常/双端/联调<br/>修订 + 4 E2E"]

  T01 --> T02
  T01 --> T03
  T02 --> T03
  T02 --> T04
  T03 --> T04
  T04 --> T05

  classDef p0 fill:#ffebee,stroke:#c62828
  class T01,T02,T03,T04,T05 p0
```

**并行建议**：T02 与 T03 可由两名工程师并行（T03 的 `sourceInputParser` 依赖 T02 的 `idGenerator` 与 `schema`，需先交付这两个文件；其余 T03 模块可先行）。T04 需等 T02 + T03 的接口稳定（接口签名已在本文档 §4 固化，可先按签名开发 UI 骨架，用 mock 数据）。

### 12.2 与主理人任务系统的对应

| 本文档任务 | 团队任务系统 | 说明 |
| --- | --- | --- |
| T01~T05 | #3 S3 代码实现 | 工程师按 T01→T05 顺序执行 |
| T05 的 E2E 与 AC 验证 | #4 S4 测试验证 | QA 以 PRD §10 的 95 条 AC 为基线；T05 的 DoD ⑨⑩⑬⑭ 由 QA 复核 |
| T05 的 ⑯ 示例源验证 | #5 S5 发布计划 | 发布前人工验证项 |

---

## 13. 共享知识（跨文件约定）

### 13.1 命名约定

| 对象 | 约定 | 示例 |
| --- | --- | --- |
| 文件名 | 组件 `.tsx`；模块 `.ts`；**kebab-case**（除组件用 PascalCase） | `videoPlayerController.ts`、`VideoCard.tsx` |
| 组件名 | PascalCase，与文件名一致 | `VideoCard` |
| 函数 / 变量 | camelCase | `parseSourceInput`、`activeSourceId` |
| 常量 | `SCREAMING_SNAKE_CASE` | `MAX_SOURCES`、`DEFAULT_TIMEOUT_MS` |
| 类型 / 接口 | PascalCase；**接口不加 `I` 前缀** | `SourceRef`、`ParseResult` |
| 联合类型字面量 | 小写 snake_case（与 PRD §5 枚举值一致） | `'link_broken'`、`'format_incompatible'` |
| 错误码 | `GVH-E-NN`（两位数字） | `'GVH-E-10'` |
| CSS 类 | Tailwind 工具类；自定义类用 `gvh-` 前缀 | `gvh-safe-bottom` |
| CSS 变量 | `--gvh-` 前缀（除安全区变量沿用 `--safe-*`） | `--gvh-kb-inset` |
| 事件回调 prop | `on` + 过去分词 | `onStatusChange`、`onDismiss` |
| 布尔 prop | `is` / `has` / `should` 前缀 | `isActive`、`hasError` |
| 测试文件 | `*.test.ts(x)`，与被测模块同名 | `normalizer.test.ts` |

### 13.2 错误处理约定

1. **只抛 `AppError`**：`throw new AppError('GVH-E-10', { httpStatus: 404, url })`。禁止 `throw new Error('...')`。
2. **禁止裸 catch**：`catch (e) { /* noop */ }` 视为缺陷。必须 `AppError.from(e, 'GVH-E-00')` 或 `logger.error` 后重抛。
3. **纯函数不抛异常**：`domain/*`、`parsers/*`、`search/*`、`filter/*` 的校验类函数返回判别联合 `{ ok, value | reason }`；仅「整体不可恢复」的情况抛 `AppError`（如 `JSON.parse` 失败 → `GVH-E-06`）。
4. **错误文案只从 `errorCatalog` 取**：组件与服务中不得出现中文字符串形式的错误提示（`logger` 的 message 除外，logger 面向开发者）。
5. **`AbortError` 不算错误**：由 `signal` 触发的中止直接返回/忽略，不包装为 `AppError`。
6. **上下文放 `context`**：所有可用于填充文案模板或诊断的字段放 `AppError.context`，不放 `message`。
7. **日志必带 code**：`logger.error('GVH-E-10', 'probe failed', { url, httpStatus })`。

### 13.3 类型导入约定

1. **只用 `import type`**：类型导入必须写 `import type { Video } from '@/domain/types'`（ESLint `@typescript-eslint/consistent-type-imports` 强制）。
2. **类型单点定义**：所有业务类型只在 `src/domain/types.ts` 定义，其他文件不得重复定义同名字段结构。
3. **禁止 `any`**：需要动态值时用 `unknown` + 类型守卫（PRD §9.6）。`Record<string, unknown>` 是解析器处理原始 JSON 的标准类型。
4. **禁止类型断言绕过校验**：`as Video` 只允许在紧随 `validateVideo()` 成功之后使用；其他位置用类型守卫收窄。
5. **枚举用联合类型**：不使用 `enum`（避免运行时对象与 tree-shake 问题）；需要值列表时用 `as const` 数组 + `typeof arr[number]`。
6. **导入顺序**（Prettier + ESLint 排序）：① 外部包；② `@/` 绝对路径；③ 相对路径；④ 类型导入；⑤ 样式导入。

### 13.4 路径别名与分层依赖禁令

```ts
// tsconfig.json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": { "@/*": ["./src/*"] },
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "exactOptionalPropertyTypes": false,
    "verbatimModuleSyntax": true
  }
}
```

```js
// eslint.config.js（关键片段）
export default [
  {
    files: ['src/domain/**/*.ts', 'src/parsers/**/*.ts', 'src/search/**/*.ts', 'src/filter/**/*.ts', 'src/error/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@/github/*', '@/storage/*', '@/services/sourceLoader', '@/services/probeService', '@/player/*', '@/store/*', '@/ui/*', '@/hooks/*', 'react', 'react-dom'],
            message: 'L0 领域核心层不得依赖 IO / DOM / React / 状态层（架构 §3.2 R-2）' },
        ],
      }],
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['@/github/githubClient', '@/storage/*', '@/services/sourceLoader', '@/services/probeService', '@/player/videoPlayerController', '@/player/hlsAdapter'],
            message: 'UI 层只能通过 store/selectors 访问数据，不得直接调用 L1/L2（架构 §3.2 R-3）' },
        ],
      }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-properties': ['error',
        { object: 'document', property: 'write', message: '禁止 document.write' },
        { object: 'window', property: 'localStorage', message: '仅 storage/sourceStore.ts 可访问 localStorage' },
      ],
      'no-restricted-globals': ['error', { name: 'localStorage', message: '仅 storage/sourceStore.ts 可访问' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
];
```

### 13.5 时间与 URL 约定

| 项 | 约定 |
| --- | --- |
| 时间字段 | 一律 ISO 8601 UTC 字符串（`new Date().toISOString()`），如 `2026-12-05T12:00:00.000Z` |
| 时间比较 | 统一 `Date.parse(a) - Date.parse(b)`；不手写字符串比较 |
| URL | 一律 `https://`；`http://` 在归一阶段升级并记 warning；绝不存储或展示非 https 的媒体 URL |
| URL 展示 | 纯文本或 `rel="noopener noreferrer nofollow"` 的外链；不渲染用户可控的链接文本 |
| 时长 | 内部统一「秒（整数）」；展示用 `formatDuration`（`mm:ss` / `hh:mm:ss`）；`null` 显示 `--:--` |
| 字节 | 内部统一「字节（整数）」；展示用 `formatBytes`（`B/KB/MB/GB`，保留 1 位小数） |

### 13.6 提交信息约定

采用 Conventional Commits：

```
<type>(<scope>): <subject>

<body>

Refs: GVH-ARCH-001 §<章节> / AC-<编号>
```

| type | 用途 |
| --- | --- |
| `feat` | 新功能 |
| `fix` | 缺陷修复 |
| `refactor` | 重构（不改行为） |
| `test` | 测试 |
| `docs` | 文档 |
| `chore` | 构建/依赖/配置 |
| `perf` | 性能优化 |
| `a11y` | 无障碍改进 |
| `sec` | 安全相关 |

`scope` 取模块目录名：`domain` / `parsers` / `github` / `services` / `player` / `search` / `filter` / `error` / `storage` / `sources` / `store` / `hooks` / `ui` / `layout` / `test` / `build`。

**示例**：
```
feat(parsers): 支持 M3U #EXT-X-STREAM-INF 作为可播放条目

解析 Master Playlist 的 RESOLUTION/BANDWIDTH 作为 resolution 提示，
子播放列表按 hls 容器处理。

Refs: GVH-ARCH-001 §4.5 / AC-19
```

### 13.7 其他约定

| 项 | 约定 |
| --- | --- |
| 注释语言 | 简体中文；接口签名处用 TSDoc（`/** ... */`）标注职责、参数、返回、边界 |
| 魔法数字 | 全部提取到 `config/constants.ts`（如 `DEFAULT_TIMEOUT_MS = 10_000`） |
| 导出方式 | 具名导出（`export function`）；`default export` 仅用于 React 组件与配置文件 |
| barrel 文件 | **禁止** `index.ts` 汇总导出（避免 tree-shake 失效与循环依赖） |
| 循环依赖 | 禁止；若出现，用接口注入或把共享类型上移到 `domain/types.ts` 解决 |
| 无障碍 | 每个交互元素必须有可访问名称；每个状态变化必须有 `aria-live` 或 `role="alert"` 通知 |
| 性能预算 | 新增依赖前必须评估 gzip 体积；单文件不超过 400 行；单个函数不超过 60 行 |

---

## 14. 风险与缓解

| # | 风险 | 类别 | 影响 | 概率 | 缓解措施 | 责任任务 |
| --- | --- | --- | --- | --- | --- | --- |
| R-A1 | GitHub API 匿名限流 60 次/小时/IP，目录源加载失败 | 依赖 | 中（目录源不可用） | 高 | ① 文件类源走 raw（零配额）；② 限流时 `fetchRawByCandidates` 回退 raw；③ 会话内保留上次结果并标 `stale`；④ 提示含重置时间；⑤ 不递归、不预探测、不批量 HEAD；⑥ 目录 API 只在必要时调用 | T03、T05 |
| R-A2 | hls.js 分片受 CORS 限制（第三方 CDN 无 CORS 头） | 技术 | 中（m3u8 不可播） | 中 | ① 解析阶段即识别 `.m3u8` 并在卡片上提示；② 播放失败按 `GVH-E-11` 处理并提供「复制直链」；③ 示例源不使用 m3u8；④ `raw.githubusercontent.com` 有 CORS 头，仓库内 m3u8 可播 | T03、T05 |
| R-A3 | AC-84「DOM 节点数 ≤ 300」口径歧义（卡片数 vs 节点数） | 需求 | 中（验收争议） | 中 | ① 本方案采用最严口径「卡片区 DOM 节点总数 ≤300」（§9.3）；② 通过 `overscan` 动态计算保证 ≤24 张卡片 × ≤12 节点；③ 提供测量脚本；④ 在 §16 登记歧义并请产品确认 | T04、T05 |
| R-A4 | 示例源依赖第三方仓库（`mediaelement/mediaelement-files`）长期可用性 | 依赖 | 中（首次体验空白） | 中 | ① 静态兜底 `STATIC_SAMPLE_PLAYLIST`（列表渲染零网络依赖）；② 示例源失败展示静态说明文案（AC-63）；③ S5 发布前人工验证；④ 文档记录备选仓库 | T02、T05 |
| R-A5 | `localStorage` 损坏 / 不可用 / 配额满 | 技术 | 低 | 中 | ① 读入结构校验 + 逐项 `validateSourceRef`；② 损坏重置 + `GVH-E-19` 提示；③ 探测失败降级内存态；④ 容量守卫 <100KB；⑤ 仅 `gvh.` 前缀 | T02 |
| R-A6 | 500 条列表在中端安卓机滚动帧率不达标 | 性能 | 中 | 中 | ① 虚拟滚动 + 固定行高 + overscan 动态；② `React.memo` + 稳定回调；③ 搜索索引预计算；④ 派生计算 `useMemo`；⑤ 卡片 DOM ≤12 节点；⑥ 性能 AC 作为发布门槛 | T04、T05 |
| R-A7 | PRD §5.1 字段计数（16 vs 交接说明的 18）与 §5.2 缺 `ignored[]` | 需求 | 低 | 高 | ① 以 PRD §5.1 表格为准实现 16 字段；② `ignoredCount` 作为 `ParseResult` 扩展字段（不进 Playlist）；③ 在 §16 登记，请产品确认 | T02 |
| R-A8 | 视频托管稳定性差（第三方 CDN 挂掉、仓库删文件） | 依赖 | 中 | 高 | ① 失效项标记 + 禁用播放 + 不阻塞其他；② 提供「复制直链」；③ v1.1 F-22 源刷新 | T03、T04 |
| R-A9 | 安卓端视频编码兼容差异（H.265/AV1/AC-3） | 兼容性 | 中 | 高 | ① `probeCodecCapability()` 用 `MediaSource.isTypeSupported` 生成准确文案；② 不预判禁用，以实际 `error` 事件为准；③ 示例源只用 H.264/AAC 基线；④ 兼容性测试矩阵覆盖多机型 | T03、T05 |
| R-A10 | 浏览器自动播放策略导致体验不一致 | 技术 | 低 | 中 | ① 不自动播放；② `play()` 被拒时显示「点击播放」而非报错；③ 静音播放兜底提示 | T03、T04 |
| R-A11 | 旋转/断点切换时播放中断（React 重挂载） | 技术 | 高（违反 AC-78/79） | 中 | ① D-07 单一 `<PlayerHost>` 常驻 + CSS 切换；② 列表 `<main>` 单一实例；③ 侧栏/底部导航 CSS 显隐不卸载；④ E2E 断言旋转后 `currentTime` 偏差 ≤1s | T04、T05 |
| R-A12 | 恶意源内容（XSS / SSRF / 超大文件 / 加密流） | 安全 | 高 | 中 | ① 不执行不渲染（§10.3）；② URL 校验链 + 内网黑名单；③ 5MB / 1000 条上限；④ CSP；⑤ `npm audit`；⑥ E2E 安全 spec | T02、T05 |
| R-A13 | 双端工作量被低估导致 v1.0 延期 | 项目 | 中 | 中 | ① 统一数据层与业务逻辑，仅布局/交互分叉；② 双端共用同一套组件（`VideoCard`/`PlayerControls`），仅 className 与挂载位置不同；③ 优先保证 P0 全量两端可用，再打磨细节 | T04、T05 |
| R-A14 | `ref` 含 `/` 的简写解析歧义（AC-05） | 技术 | 低 | 中 | ① 「从末尾向前收集 path 直到遇到含已知扩展名的段」策略；② 单测覆盖 `owner/repo@feature/x/config/playlist.json`；③ 无法判定时优先用 GitHub API `?ref=` 参数 | T03 |
| R-A15 | 版权与合规风险 | 法律 | 高 | 中 | ① 不抓取第三方视频网站、不提供下载、不提供代理；② 设置页免责声明 + 「本应用不提供下载功能」；③ 不做内容推荐或公开索引 | T04、T05 |

---

## 15. 待明确事项

> 以下为 PRD 未明确或需架构师决策的技术问题。每条给出**默认决策**（已体现在本文档的设计中），如需推翻请在评审中明确。

### Q-01 内置示例源选哪 2 个公开仓库（PRD 要求架构师给出具体建议）

**默认决策：采用「网络示例源 + 内置静态兜底」双轨方案。**

#### 推荐的具体仓库与路径

| # | 类型 | 建议仓库 | 路径 | 说明 |
| --- | --- | --- | --- | --- |
| A | JSON 播放列表 | **`github-video-hub/gvh-sample-sources`**（本项目自建公开仓库，S5 发布前创建） | `playlist.json` | **首选**。自建仓库可完全控制内容与稳定性，不受第三方删库/改分支影响 |
| B | Markdown | 同上仓库 | `README.md` | 与 A 同仓库，便于统一维护与一次验证 |
| 备选 | 目录源 | **`mediaelement/mediaelement-files`** | 仓库根目录（`master` 分支） | 已于 2026-12-05 通过 GitHub contents API 在线核验可用（见下） |

#### 为什么选 `mediaelement/mediaelement-files` 作为视频直链来源

**已核验事实（2026-12-05，`GET /repos/mediaelement/mediaelement-files/contents/`）**

| 文件 | 大小 | 用途 |
| --- | --- | --- |
| `big_buck_bunny.mp4` | 5,510,872 B（5.3MB） | JSON 示例的第 1 条（基线 H.264/AAC） |
| `echo-hereweare.mp4` | 5,360,323 B（5.1MB） | 第 2 条 |
| `big_buck_bunny.webm` | 5,071,076 B（4.8MB） | 第 3 条（WebM 次基线） |
| `echo-hereweare.webm` | 3,389,922 B（3.2MB） | 第 4 条 |
| `echo-hereweare.ogv` | 5,378,134 B（5.1MB） | 第 5 条（Ogg，验证 `video/ogg` 推断） |
| `big_buck_bunny.jpg` / `echo-hereweare.jpg` | 69KB / 20KB | 缩略图（验证缩略图加载与占位降级） |
| 默认分支 | `master` | raw URL 必须用 `master` 而非 `main` |
| `guqin.flv`（62MB） | — | **不纳入示例**（FLV 属不支持格式，且体积大） |

**稳定性理由**
1. 该仓库是 MediaElement.js（广泛使用的开源播放器库）的**官方测试资源仓库**，存在 10 年以上，被大量项目引用，删库/改名的概率极低。
2. 文件体积小（3~5MB），首播 2 秒内可起播（AC-35），且不占用户流量。
3. 均为基线编码（H.264 + AAC / VP8），安卓 WebView 与桌面浏览器全兼容（R-06 缓解）。
4. 位于 `raw.githubusercontent.com`，返回 `access-control-allow-origin: *`，无 CORS 问题（R-02 缓解）。
5. **不是 Git LFS 文件**（体积与 API 返回的 `size` 一致，非指针文件），可直接播放。

**raw URL 模板**
```
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.webm
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.ogv
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.jpg
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.jpg
```

#### 为什么不选「第三方课程仓库」

- 无法保证长期稳定（个人仓库可能删库、改分支、转为私有）。
- 版权与合规风险（课程视频多为有版权内容，R-04）。
- 编码与体积不可控（可能含 HEVC/大文件，导致示例源在安卓端不可播，违反 AC-62「成功加载内置示例并可播放」）。

#### 双轨实现

```ts
// src/sources/sampleSources.ts
/** 网络示例源：需发布前人工验证（Q-01 / R-08） */
export const SAMPLE_SOURCES: readonly SourceRef[] = [
  { /* A: JSON 播放列表，isSample: true */ },
  { /* B: Markdown，isSample: true */ },
];

/** 静态兜底：列表渲染零网络依赖，仅视频播放需要网络 */
export const STATIC_SAMPLE_PLAYLIST: Playlist = {
  schemaVersion: '1.0',
  id: '<createPlaylistId("gvh-static-sample")>',
  title: 'GitHub Video Hub 示例视频',
  source: { /* sourceId = createSourceId('gvh-samples','static','HEAD','playlist.json'), isSample: true */ },
  videos: [ /* 5 条，url 指向上述 raw 地址，thumbnail 指向上述 jpg */ ],
  videoCount: 5,
  fetchedAt: '<构建时固定时间戳，或运行时 now>',
  rejected: [],
  warnings: [],
};

/** AC-63 的静态说明文案 */
export const SAMPLE_STATIC_NOTICE =
  '内置示例源暂时无法加载。你仍然可以粘贴任意公开 GitHub 仓库地址来添加视频源；' +
  '若问题持续，请点击「复制诊断信息」并反馈。';
```

**加载策略**：`loadSampleSource(i)` → 网络示例源；失败 → `loadStaticSample()`（同步、永不失败）→ 仍失败（视频不可播）→ 渲染 `SAMPLE_STATIC_NOTICE` + 「复制诊断信息」。

#### 发布前验证清单（S5 必做）

- [ ] `GET https://raw.githubusercontent.com/github-video-hub/gvh-sample-sources/main/playlist.json` 返回 200 且 JSON 合法
- [ ] 同上 `README.md` 返回 200
- [ ] 上述 7 个 `mediaelement/mediaelement-files` raw URL 全部返回 200 且 `Content-Type` 正确
- [ ] 在 Android 8.0+ 真机/模拟器上点击示例源，5 个视频全部可播
- [ ] 断网状态下打开应用，示例源失败时展示静态说明文案（AC-63）
- [ ] 若自建仓库未就绪：确认 `STATIC_SAMPLE_PLAYLIST` 单独可用（这是 v1.0 的**最低交付要求**）

> **若主理人希望 v1.0 完全不依赖自建仓库**：可只交付 `STATIC_SAMPLE_PLAYLIST`（PRD Q-01 的备选方案「只做静态内置数据」），网络示例源留到 v1.1。**本方案默认双轨**，因为静态数据无法演示「真实源加载」链路，而 AC-62 要求「点击后成功加载内置示例并可播放」——静态数据同样满足该 AC（可播）。

### Q-05 是否引入 hls.js

**默认决策：引入 `hls.js@^1.5.17`，但仅通过 `player/hlsAdapter.ts` 的动态 `import()` 加载，固定为独立 chunk，永不进入首屏包。**

理由见 §2.2 D-04。**若主理人决定不引入**：则 `containerFormat === 'hls'` 的条目在桌面 Chrome/Firefox/Edge 与全部安卓端都不可播，PRD F-03b 中「子播放列表本身也可作为可播放项（类型 hls）」的规格将无法实现，Q-05 的默认决策「支持」需回退为备选方案「仅支持 MP4/WebM，m3u8 标记为不兼容」。**建议维持引入**。

### Q-11 响应式 Web vs Android 壳 App

**默认决策：确认采用「响应式 Web」（与 PRD 默认决策一致），不打包 WebView 壳。**

**如何保证安卓端体验（不依赖壳 App）**

| 体验项 | 保障方式 |
| --- | --- |
| 首屏性能 | 主 chunk ≤120KB gzip；hls.js 独立 chunk；零字体文件；预连接 raw 域名；系统字体栈（§9.1） |
| 触摸体验 | 热区 ≥44px 统一封装；`touch-action: manipulation` 消除延迟；长按菜单；底部抽屉（§5.4、§5.9） |
| 导航 | 底部导航 56px + 安全区；hash 同步支持**硬件返回键**（`#/play/x` → `#/`）（§5.3） |
| 全屏与横屏 | `playsInline` + Fullscreen API + `screen.orientation.lock`（best-effort）；横屏 CSS 全宽布局（§5.5） |
| 沉浸感 | `theme-color` meta（`#0b0f19`）+ `apple-mobile-web-app-capable` 兼容声明；`viewport-fit=cover` + 安全区变量 |
| 离线/安装 | v1.0 不做 PWA（F-33 明确不做离线缓存）；但 `manifest.webmanifest` 可在 v1.1 补充以支持「添加到主屏幕」 |
| 视频解码 | 依赖系统 WebView 原生解码（PRD §7.5「不引入软件解码」）；Android 8.0+ 的 Chromium WebView 均支持 H.264/AAC |
| 壳 App 缺失的影响 | 无法使用 `screen.orientation.lock` 的强保证（已降级为 best-effort）；无法拦截系统返回键（已用 hash 路由缓解）；无推送、无原生分享（v1.0 均不需要） |

**若后续需要壳 App**：v2.0 单独立项，本架构无需改动（只需把 `index.html` 的 CSP 与 `manifest` 调整，并处理 WebView 的 `onPermissionRequest` 等宿主能力）。

### 其他待明确事项（本架构自行决策）

| # | 问题 | 默认决策 | 依据 |
| --- | --- | --- | --- |
| A-01 | `Playlist.id` 用 `sourceId` 还是其哈希？ | 用 `sha1("playlist::" + sourceId)` 前 16 位（与 §14.4 示例中 playlist.id ≠ source.sourceId 一致） | PRD §5.2「`sourceId` 或其稳定哈希」+ §14.4 示例 |
| A-02 | `Video.order` 的语义（去重/拒绝后是否重排）？ | `order` = 源内**原始序号**，被拒绝与被去重的条目仍占用序号 | PRD §5.1「源内原始顺序（从 0 开始）」+ §14.4 示例（0/1/2/3 + index=4 被拒） |
| A-03 | 源内 `id` 字段（`id`/`guid`/`uid`）是否采用？ | **不采用**，仅保留在 `raw` 中；应用内 `id` 一律由 `sha1(sourceId + "::" + url)` 生成 | PRD §5.1 明确 `id` 生成算法；F-03a 别名表列出 `id` 但未说明用途 → 见 §16 |
| A-04 | 是否做全量预探测以提前标记失效？ | **不做**。status 在首次播放尝试时更新 | PRD Q-04「不探测」+ §5.5「unknown 初始，需在播放/探测后更新」+ 限流风险 |
| A-05 | 目录源 LFS 检测的请求量控制？ | 仅对 `size ≤ 1024` 的视频文件做 Range 前 200 字节确认，上限 20 个 | 平衡准确性与请求量 |
| A-06 | 限流降级时「保留上次成功结果」的可用范围？ | **仅同一会话内**（v1.0 不持久化解析结果） | PRD F-14「不缓存解析结果」与 E-03「保留上次成功结果（若有）」的张力 → 见 §16 |
| A-07 | 缩略图是否允许任意 https 主机？ | **允许**（与视频 URL 规则一致） | PRD Q-02 + §9.4「视频 URL 允许任意 https 主机」；AC-90 口径见 §16 |
| A-08 | AC-84「DOM 节点数 ≤ 300」的测量口径？ | 采用最严口径：卡片区 DOM 节点总数（含卡片自身及全部后代）≤300 | 见 §9.3 与 §16 |
| A-09 | 视频 `crossOrigin` 属性？ | **不设置**（避免把可播的第三方视频变成 CORS 失败） | §2.2 D-08 |
| A-10 | 播放页在桌面端是否跳转？ | **不跳转**，播放器为右侧常驻面板（PRD §7.2） | PRD §7.2 |
| A-11 | 筛选条件是否写入 sessionStorage？ | **不写**。仅内存态（刷新即重置，AC-52）；「会话内保持」由 SPA 无刷新导航天然满足 | PRD F-09「会话内保持，刷新后重置」 |
| A-12 | 音量/倍速是否持久化？ | **不持久化**，仅会话内（`appStore.playerPrefs`） | PRD F-07「记忆上次音量（会话内）」 |
| A-13 | 解析 1MB JSON 的长任务切片方式？ | `JSON.parse` 前后各 `yieldToMain()`；normalizer 每 500 项 yield 一次 | PRD §9.1「≥50ms 的任务需切片」 |
| A-14 | 「复制直链」是否渲染为可点击链接？ | **否**，纯文本展示 + 复制按钮 | §10.3 链接展示防伪造 |
| A-15 | 桌面端 `md`（900–1023px）的播放器呈现？ | 右侧面板收窄至 400px；侧边栏默认折叠 | PRD §7.1「md：可折叠侧栏」 |
| A-16 | 是否提供「导出/导入源列表」？ | v1.0 不做（PRD Q-15） | PRD Q-15 |

---

## 16. 对 PRD 的反馈

> 以下为架构阶段发现的 PRD 歧义、不一致或不可实现之处。**均未私自修改 `docs/01-PRD.md`**；如需采纳，请由产品经理走变更流程（新增修订记录行 + 版本号递增）。

| # | 位置 | 问题 | 影响 | 建议 |
| --- | --- | --- | --- | --- |
| FB-01 | §5.1 | **字段计数不一致**：主理人交接说明称「18 个字段」，但 §5.1 表格实际列出 **16 个**字段（`id`/`title`/`url`/`thumbnail`/`duration`/`source`/`mimeType`/`resolution`/`size`/`tags`/`publishedAt`/`status`/`statusReason`/`description`/`containerFormat`/`order`），§14.4 示例也是 16 个 | 低（实现以表格为准） | 明确「Video 共 16 个字段」；若确实需要 18 个，请补充缺失的 2 个字段定义。**本架构按 16 个实现** |
| FB-02 | §5.2 / F-03c / AC-21 | **`ignored[]` 未定义**：F-03c 说非视频链接「进入 `ignored[]`」，AC-21 要求「`ignored` 数量正确」，但 §5.2 `Playlist` 模型只有 `rejected` 与 `warnings`，无 `ignored` 字段 | 中（QA 无法断言 AC-21） | 建议：① 在 §5.2 `Playlist` 增加 `ignoredCount: number`（只存数量，不存明细，避免膨胀）；或 ② 明确「`ignored` 数量通过 `warnings` 文本体现」。**本架构采用方案 ①的变体**：`ParseResult.ignoredCount`（不进 Playlist，因为 Playlist 是持久化/展示模型） |
| FB-03 | §8.1 E-03 / F-14 | **「保留上次成功结果」与「不缓存解析结果」冲突**：E-03 回退行为要求「保留上次成功结果（若有）」，但 F-14 明确「不缓存解析结果（v1.0 每次重新拉取）」，且不持久化 | 中（降级链路语义不清） | 明确「上次成功结果」= **同一会话内的内存态**（刷新后不可用）。**本架构按此实现**（`SourceEntry.stale` + `lastSuccessAt`） |
| FB-04 | §8.1 E-11 | **CORS 触发条件不准确**：E-11 触发条件写「媒体请求被 CORS 拦截（控制台 CORS policy 错误 / MediaError 且无网络错误）」。但浏览器对 `<video>` 的**跨域媒体播放不需要 CORS**（不设 `crossOrigin` 时），因此绝大多数第三方 CDN 视频不会触发 E-11 | 中（错误判定可能误报） | 明确 E-11 的实际触发场景：① hls.js 拉取分片被 CORS 拦截；② 探测请求（HEAD/Range）被 CORS 拦截导致无法判定链接状态。**本架构采用 `probeService` 的「cors fetch 失败 + no-cors 可达」阶梯判定**，并默认不设置 `crossOrigin`（D-08） |
| FB-05 | AC-84 / §9.1 | **DOM 节点数口径歧义**：AC-84「视频卡片 DOM 节点总数 ≤ 300」与 §9.1「列表 500 条时 DOM 节点数 ≤ 300」——「卡片数量」还是「DOM 节点数量」？若指节点数，桌面 5 列 × 6 行 = 30 张卡片 × 12 节点 = 360，已超预算 | 中（验收争议） | 建议明确为「**视频卡片区域的 DOM 节点总数（含卡片自身及全部后代）≤ 300**」，并补充测量方法。**本架构采用该最严口径**，通过动态 `overscan` 保证 ≤24 张卡片 × ≤12 节点 = 288 |
| FB-06 | AC-90 | **「无任何其他域名请求」与 Q-02 冲突**：AC-90 要求「除 raw/api.github.com 及视频直链外，无任何其他域名请求」，但 Q-02 允许视频托管在任意 https 主机，缩略图也可能来自第三方 CDN | 低 | 明确 AC-90 的判读为「**无任何统计/分析/广告请求，且除视频与缩略图直链外无其他域名请求**」。**本架构按此实现**（代码中仅 `githubClient`/`probeService` 发起请求；CSP 的 `connect-src` 虽含 `https:` 但无实际调用） |
| FB-07 | F-03a 别名表 | **`id` / `guid` / `uid` 别名的用途未说明**：别名表列出 `id`/`guid`/`uid` → 标准字段 `id`，但 §5.1 规定 `id` 必须由 `sha1(sourceId + "::" + url)` 生成 | 低 | 明确「源内 `id`/`guid`/`uid` **不采用**，仅保留在 `RejectedItem.raw` 与诊断信息中；应用内 `id` 一律由算法生成」。**本架构按此实现**（A-03） |
| FB-08 | §14.4 示例 | **warnings 编号不一致**：示例中 `条目 #3（index=3）` 与 `条目 #2（index=2）` 混用「#N」与「index=N」，且 `index=3` 实际是第 4 个条目（0 基） | 低（文案歧义） | 统一为 `条目 index={i}：...` 格式。**本架构采用统一格式** |
| FB-09 | §5.2 | **`Playlist.id` 定义模糊**：「`sourceId` 或其稳定哈希，长度 16」，但 §14.4 示例中 `playlist.id`（`9f2c4a7be13d8c05`）≠ `source.sourceId`（`3b7e1d2c9a4f6058`） | 低 | 明确为 `sha1("playlist::" + sourceId)` 前 16 位。**本架构按此实现**（A-01） |
| FB-10 | §5.1 / F-03a | **`duration` 上限 86400 与 M3U 直播流**：§5.1 规定 `duration ≤ 86400`，但 M3U 直播/长流可能超过 24h；F-03b 说 `-1` 归一为 `null` | 低 | 明确「`> 86400` 的 duration 归一为 `null` 并记 warning」（本架构实现）。或放宽上限 |
| FB-11 | §7.3 | **「双击画面切换全屏」与「禁用双击缩放」的交互冲突**：§7.3 要求安卓端双击画面切换全屏，§7.5 要求「禁用双击缩放对播放页的影响」 | 低 | 明确：播放器画面区域使用 `touch-action: none`（禁双击缩放）+ 自实现 300ms 窗口双击判定（不依赖 `dblclick`）。**本架构按此实现** |
| FB-12 | §7.1 | **最小支持宽度 320px 与 `xs` 断点 360px 的空档**：320–359px 无对应断点 | 低 | 明确「320–359px 使用 base 样式（单列卡片 + 底部导航）」。**本架构按此实现**（Tailwind base 层承担） |
| FB-13 | §12 Q-01 | **示例源要求「1 个 JSON + 1 个 Markdown」但未说明视频直链来源**：示例源仓库本身不含视频文件时，视频 URL 需指向外部仓库 | 中（发布阻塞） | 建议明确「示例源仓库可只含配置文件，视频直链指向稳定的公开测试视频仓库」。**本架构给出具体建议：`mediaelement/mediaelement-files`（已核验）**，见 §15 Q-01 |
| FB-14 | §9.1 | **「解析 1MB JSON 不阻塞 UI」与「解析器必须是纯函数（同步）」的张力**：§9.1 要求 ≥50ms 任务切片，但 §9.6 要求解析器为纯函数 | 低 | 明确「解析器本身同步纯函数；**切片由调用方（`sourceLoader`）在调用前后与分批循环中 `yieldToMain()` 实现**」。**本架构按此实现**（A-13） |
| FB-15 | §8.1 E-13 | **「自动尝试 1 次重新加载」的触发时机未定义**：是 `error` 事件后立即，还是 `stalled` 超时后？ | 低 | 明确：① `error` 事件（code 2/3）→ 立即自动重试 1 次并恢复进度；② `stalled` 持续 >8s 且离线 → 提示但不自动重试（避免循环）。**本架构按此实现** |
| FB-16 | §4.2 F-05 | **「列表 > 200 条 → 分页/虚拟滚动（由架构师定）」与 AC-84 的 500 条要求**：F-05 阈值 200，AC-84 测 500 | 低 | 明确「统一使用虚拟滚动，不分页，无数量阈值」。**本架构按此实现**（D-06） |

---

## 17. 文档结束

- 本文档为 S2 阶段产出，是 S3 代码实现与 S4 测试验证的技术基线。
- 任何与本文档不一致的实现，必须回到本文档走变更流程（新增修订记录行 + 版本号递增），并同步评估对 `docs/03-data-format.md` 与 PRD 的影响。
- 本文档 §15 的默认决策在评审通过后视为**已定**；§16 的 PRD 反馈若被采纳，需由产品经理更新 `docs/01-PRD.md` 并递增版本号。
- 评审通过后状态由「待评审」改为「已基线化」。
