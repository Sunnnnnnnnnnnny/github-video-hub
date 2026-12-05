# GitHub Video Hub — UI 设计规格

> 文档编号：GVH-UI-004　｜　阶段：S2.5（并行于 S2 架构补全）　｜　读者：前端工程师、QA

---

## 0. 文档元信息

| 项目 | 内容 |
| --- | --- |
| 文档编号 | GVH-UI-004 |
| 版本号 | v1.0.0 |
| 文档日期 | 2026-12-05 |
| 作者 | 许清楚（Xu）／产品经理 |
| 状态 | 待评审 |
| 上游依据 | `docs/01-PRD.md`（§7 双端适配、§8.1 错误矩阵、§9.3 可访问性、§9.4 安全红线）<br>`docs/02-architecture.md`（§4.23/§4.24 组件职责、§5 双端兼容策略、§8.4 虚拟化、§9.3 DOM 预算、§10.3 禁止执行仓库内容、§11.1 文件清单、§2.2 D-01/D-07） |
| 下游消费 | S3 代码实现（`src/ui/**`）、S4 测试验证（视觉与可访问性断言） |
| 适用范围 | 仅视觉与交互规格。**不包含**框架选型、状态管理、文件结构（由架构文档决定） |

### 0.1 修订记录

| 版本 | 日期 | 作者 | 变更摘要 |
| --- | --- | --- | --- |
| v1.0.0 | 2026-12-05 | 许清楚 | 首版：设计令牌、桌面/安卓线框、四断点差异表、31 个组件状态规格、卡片信息层级、状态徽标 6 态、错误与空态、播放控制条、手势与快捷键反馈、图标清单、可访问性检查表、Tailwind 实现提示 |

### 0.2 与上游文档的关系

| 关系 | 说明 |
| --- | --- |
| **不修改上游** | 本文档不修改 `01-PRD.md`、`02-architecture.md`、`03-data-format.md`、`07-process-log.md` |
| **不重复定义** | 组件名、文件路径、状态枚举、错误码一律沿用架构文档；本文档只补充「长什么样、多大、什么状态」 |
| **冲突处理** | 本文档发现的与 PRD/架构不一致之处，集中登记在 §14「待确认事项」，不私自改动上游 |
| **安全红线继承** | 所有设计不得违反 PRD §9.4：Markdown 不渲染为 HTML、仓库内容不作为 HTML 注入、用户可见链接以纯文本展示 |

### 0.3 术语与单位约定

| 项 | 约定 |
| --- | --- |
| 尺寸单位 | 统一使用 `px`（设计稿口径）；需要随根字号缩放的用 `rem` 并标注（`1rem = 16px`） |
| 断点 | `base`（320–359px）/ `xs`（360–599px）/ `sm`（600–899px）/ `md`（900–1023px）/ `lg`（≥1024px）/ `xl`（≥1280px，仅用于播放器面板加宽） |
| 触摸热区 | 可点击元素的**命中区域**（hit area）≥ 44×44px，与视觉尺寸无关；相邻可点元素间距 ≥ 8px |
| 「禁用播放按钮」 | 卡片主按钮 `disabled` + `aria-disabled="true"` + 光标 `not-allowed`；点击不触发任何动作 |
| 颜色记法 | HEX（不透明）/ `rgba()`（半透明）。所有前景/背景组合在 §12 给出实测对比度 |
| 令牌命名 | CSS 自定义属性统一 `--gvh-` 前缀（架构 §13.1）；安全区变量沿用 `--safe-*` |

---

## 1. 设计原则

| # | 原则 | 具体要求 |
| --- | --- | --- |
| P1 | **深色优先，单一主题** | v1.0 只做深色主题（`theme-color: #0b0f19`）。不提供浅色主题与主题切换入口 |
| P2 | **内容优先** | 视频缩略图与标题是视觉重心；控件、徽标、来源信息一律降级为次要层级（更小字号 + 更低对比度 + 更弱饱和度） |
| P3 | **失效可见但不刺眼** | 失效项必须被标记（PRD §8.2.2），但不得用大面积高饱和红色铺满卡片；用「小徽标 + 缩略图降饱和 + 禁用按钮」表达 |
| P4 | **状态永不空白** | 任何区域在加载中/空/错误时都必须有对应视觉（骨架屏/空态/错误态），禁止出现纯空白区域（PRD §8.2.5） |
| P5 | **触摸与指针同等对待** | 桌面端 hover 提供的功能，在安卓端必须有等价入口（长按菜单 / 抽屉 / 按钮） |
| P6 | **同一套令牌** | 桌面端与安卓端共用同一套设计令牌，仅尺寸与密度在断点处变化；不维护两套主题 |
| P7 | **文本即文本** | 任何来自 GitHub 仓库的内容（标题、描述、URL、JSON 片段）一律作为纯文本节点渲染，禁止作为 HTML 注入（PRD §9.4 / 架构 §10.3） |
| P8 | **可访问性内建** | 每个交互元素有可访问名称；每个状态变化有 `aria-live` 或 `role="alert"` 通知；焦点环 2px 且对比度 ≥3:1 |

---

## 2. 设计令牌

> 全部令牌定义在 `src/index.css` 的 `:root` 中，桌面端与安卓端共用同一套值。
> Tailwind 通过 `theme.extend` 引用这些变量（映射方式见 §13.1）。

### 2.1 色彩

#### 2.1.1 背景与表面

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--gvh-bg` | `#0b0f19` | 页面根背景（与 `theme-color` 一致，避免安卓地址栏/启动闪烁） |
| `--gvh-surface` | `#111827` | 卡片、侧边栏、底部导航、播放器信息区 |
| `--gvh-surface-2` | `#1a2233` | 悬浮态、输入框底色、抽屉、Toast、筛选面板 |
| `--gvh-surface-3` | `#232d42` | 按压态（active/pressed）、选中项底色、进度条轨道 |
| `--gvh-scrim` | `rgba(0,0,0,0.60)` | 抽屉/对话框背景遮罩 |
| `--gvh-scrim-strong` | `rgba(0,0,0,0.80)` | 播放器控制条渐变终点、沉浸播放页背景 |
| `--gvh-thumb-placeholder-from` | `#1a2233` | 占位封面渐变起点 |
| `--gvh-thumb-placeholder-to` | `#232d42` | 占位封面渐变终点 |

#### 2.1.2 边框

| 令牌 | 值 | 用途 | 对比度要求 |
| --- | --- | --- | --- |
| `--gvh-border` | `#232d42` | 装饰性分隔线、卡片描边（非语义） | 无（装饰） |
| `--gvh-border-control` | `#5a6b87` | **交互控件**边框（输入框、按钮、次要按钮、Checkbox） | ≥3:1（实测 3.55:1 vs `--gvh-bg`） |
| `--gvh-border-strong` | `#334155` | 悬浮态边框、已选 chips 边框 | 装饰 |

#### 2.1.3 文本

| 令牌 | 值 | 用途 | 对比度 vs `--gvh-bg` |
| --- | --- | --- | --- |
| `--gvh-text` | `#f1f5f9` | 主文本（标题、正文） | 17.5:1 |
| `--gvh-text-secondary` | `#a3b1c6` | 次要文本（描述、meta） | 8.8:1 |
| `--gvh-text-muted` | `#7d8ba1` | 弱化文本（来源、占位、禁用态文字） | 5.5:1 |
| `--gvh-text-on-brand` | `#ffffff` | 品牌色按钮上的文字 | 5.17:1（vs `--gvh-brand-strong`） |
| `--gvh-text-inverse` | `#0b0f19` | 浅色徽标上的深色文字 | — |

#### 2.1.4 品牌色

| 令牌 | 值 | 用途 | 对比度 |
| --- | --- | --- | --- |
| `--gvh-brand` | `#5b9dff` | 链接、焦点环、进度条已播放段、选中态图标/文字 | 7.0:1 vs `--gvh-bg` |
| `--gvh-brand-strong` | `#2563eb` | 主按钮背景（配 `#ffffff` 文字） | 5.17:1（白字） |
| `--gvh-brand-hover` | `#3b7bf0` | 主按钮 hover 背景 | — |
| `--gvh-brand-pressed` | `#1d4fc4` | 主按钮 pressed 背景 | — |
| `--gvh-brand-soft` | `rgba(91,157,255,0.16)` | 选中项底色、chips 选中底色、示例徽标底色 | — |

#### 2.1.5 语义色

| 令牌 | 值 | 用途 | 对比度 vs `--gvh-bg` |
| --- | --- | --- | --- |
| `--gvh-success` | `#34d399` | `playable` 态、成功提示 | 9.97:1 |
| `--gvh-success-soft` | `rgba(52,211,153,0.16)` | 成功态徽标底色 | — |
| `--gvh-warning` | `#fbbf24` | `cors_blocked` / `format_incompatible` 态、警告 Toast | 11.5:1 |
| `--gvh-warning-soft` | `rgba(251,191,36,0.16)` | 警告态徽标底色 | — |
| `--gvh-danger` | `#f87171` | `link_broken` 态、错误 Toast、错误条左边条 | 6.9:1 |
| `--gvh-danger-soft` | `rgba(248,113,113,0.16)` | 错误态徽标底色、错误条底色 | — |
| `--gvh-danger-strong` | `#dc2626` | 破坏性按钮背景（删除源 / 清除本地数据），配 `#ffffff` 文字 | 4.83:1（白字） |
| `--gvh-info` | `#60a5fa` | `unknown` 态、info Toast | 7.5:1 |
| `--gvh-info-soft` | `rgba(96,165,250,0.16)` | info 态徽标底色 | — |
| `--gvh-neutral-soft` | `rgba(148,163,184,0.16)` | `lfs_unavailable` 态、格式徽标底色 | — |

#### 2.1.6 焦点环

| 令牌 | 值 | 说明 |
| --- | --- | --- |
| `--gvh-focus-ring` | `0 0 0 2px #0b0f19, 0 0 0 4px #5b9dff` | 双层环：内 2px 页面底色描边 + 外 2px 品牌色。外环对比度 7.0:1（≥3:1） |
| `--gvh-focus-ring-inset` | `inset 0 0 0 2px #5b9dff` | 用于无法外扩的元素（如整卡按钮） |

### 2.2 字号阶梯

> 字体栈（架构 §9.1，零字体文件）：`system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans SC", sans-serif`
> 根字号 16px。**安卓端正文字号不得小于 14px**（PRD §7.5）。

| 令牌 | 字号 | 行高 | 字重 | 用途 |
| --- | --- | --- | --- | --- |
| `--gvh-fs-2xs` | 11px | 16px | 500 | 仅用于缩略图角标（时长）、进度条时间（辅助信息，非正文） |
| `--gvh-fs-xs` | 12px | 16px | 400/500 | 徽标文字、meta 行、来源标识、命中计数 |
| `--gvh-fs-sm` | 14px | 20px | 400/500 | **安卓端正文最小字号**；桌面端卡片标题、描述 |
| `--gvh-fs-base` | 16px | 24px | 400 | 桌面端正文、对话框正文、抽屉正文 |
| `--gvh-fs-lg` | 18px | 26px | 600 | 区块标题、播放页标题（安卓）、对话框标题 |
| `--gvh-fs-xl` | 20px | 28px | 600 | 播放页标题（桌面）、空态标题 |
| `--gvh-fs-2xl` | 24px | 32px | 700 | 页面级标题（「源」「我的」页 H1） |
| `--gvh-fs-3xl` | 30px | 38px | 700 | 根级错误页标题 |

**数字等宽**：时间显示、命中计数、时长角标一律 `font-variant-numeric: tabular-nums`，避免数值变化时宽度抖动。

### 2.3 间距

> 4px 基准。Tailwind 默认 spacing 已覆盖，此处只列语义令牌。

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--gvh-space-1` | 4px | 徽标内边距、图标与文字最小间距 |
| `--gvh-space-2` | 8px | 相邻可点元素最小间距（PRD §7.3）、chips 间距 |
| `--gvh-space-3` | 12px | 卡片内边距（安卓）、网格间距（安卓） |
| `--gvh-space-4` | 16px | 卡片内边距（桌面）、网格间距（桌面）、面板内边距 |
| `--gvh-space-5` | 20px | 区块间距 |
| `--gvh-space-6` | 24px | 页面级内边距（桌面列表区）、对话框内边距 |
| `--gvh-space-8` | 32px | 大区块分隔 |
| `--gvh-space-10` | 40px | 空态上下留白 |
| `--gvh-space-12` | 48px | 根级错误页居中留白 |
| `--gvh-touch` | 44px | 触摸热区最小边长 |
| `--gvh-nav-h` | 56px | 底部导航高度 |
| `--gvh-topbar-h` | 56px | 安卓顶部栏高度 |

### 2.4 圆角

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--gvh-radius-xs` | 4px | 徽标、时长角标、kbd 提示 |
| `--gvh-radius-sm` | 6px | chips、小按钮 |
| `--gvh-radius-md` | 8px | 输入框（桌面）、菜单项 |
| `--gvh-radius-lg` | 12px | 卡片、输入框（安卓）、Toast、chips（大） |
| `--gvh-radius-xl` | 16px | 对话框、抽屉（仅上两角）、播放器信息区容器 |
| `--gvh-radius-full` | 9999px | 圆形图标按钮、进度条、开关 |

### 2.5 阴影

> 深色主题下阴影需比浅色主题更深才有层次感。

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--gvh-shadow-sm` | `0 1px 2px rgba(0,0,0,0.40)` | 卡片静态阴影（可选，默认卡片用边框不用阴影） |
| `--gvh-shadow-md` | `0 4px 12px rgba(0,0,0,0.45)` | 卡片 hover 抬起、菜单、下拉 |
| `--gvh-shadow-lg` | `0 12px 32px rgba(0,0,0,0.55)` | Toast、抽屉、对话框 |
| `--gvh-shadow-player` | `0 8px 24px rgba(0,0,0,0.60)` | 播放器面板与列表区的分隔 |

### 2.6 动效

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--gvh-dur-instant` | 0ms | 进度条拖拽、播放/暂停图标切换（必须即时） |
| `--gvh-dur-fast` | 120ms | hover / pressed 反馈、徽标出现、chips 移除 |
| `--gvh-dur-base` | 200ms | 面板展开、筛选区折叠、卡片抬起、焦点环出现 |
| `--gvh-dur-slow` | 320ms | 抽屉进出、Toast 进出、播放页转场、全屏切换 |
| `--gvh-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | 通用（位移 + 缩放 + 透明度） |
| `--gvh-ease-decelerate` | `cubic-bezier(0, 0, 0.2, 1)` | 进入（抽屉滑入、Toast 出现） |
| `--gvh-ease-accelerate` | `cubic-bezier(0.4, 0, 1, 1)` | 退出（抽屉滑出、Toast 消失） |
| `--gvh-ease-linear` | `linear` | 骨架屏 shimmer、进度条缓冲段 |

**动效约束**

| 场景 | 规格 |
| --- | --- |
| 骨架屏 shimmer | 周期 1400ms，`linear`，背景位移 `translateX(-100%) → translateX(100%)` |
| 卡片 hover 抬起 | `translateY(-2px)` + `--gvh-shadow-md`，`--gvh-dur-base` |
| 卡片 pressed | `scale(0.98)`，背景 `--gvh-surface-3`，`--gvh-dur-fast` |
| 抽屉进入 | `translateY(100%) → translateY(0)`，`--gvh-dur-slow` + `--gvh-ease-decelerate`；遮罩同步淡入 |
| 抽屉退出 | `translateY(0) → translateY(100%)`，`--gvh-dur-base` + `--gvh-ease-accelerate` |
| Toast 进入 | `opacity 0→1` + `translateY(-8px)→0`，`--gvh-dur-slow` + `--gvh-ease-decelerate` |
| Toast 退出 | `opacity 1→0`，`--gvh-dur-base` + `--gvh-ease-accelerate` |
| Spinner | 旋转 1000ms `linear` 无限循环 |
| 播放控制条显隐 | `opacity` 切换，`--gvh-dur-base` |
| **`prefers-reduced-motion: reduce`** | 所有 `--gvh-dur-*` 覆盖为 `0.01ms`；骨架屏改为静态（无 shimmer）；卡片 hover 不位移；抽屉/Toast 不位移，仅保留 `opacity` 过渡（也设为 `0.01ms`，即直接切换） |

### 2.7 层级（z-index）

| 令牌 | 值 | 归属 |
| --- | --- | --- |
| `--gvh-z-base` | 0 | 普通内容 |
| `--gvh-z-sticky` | 10 | 安卓顶部栏（sticky）、列表区 chips 行（sticky） |
| `--gvh-z-bottomnav` | 20 | `BottomNav` |
| `--gvh-z-sidebar` | 30 | `Sidebar`（md 折叠态浮层） |
| `--gvh-z-player` | 40 | `PlayerHost` 安卓沉浸播放页（与架构 §5.5 的 `z-40` 一致） |
| `--gvh-z-toast` | 50 | `ToastHost` |
| `--gvh-z-sheet` | 60 | `BottomSheet` |
| `--gvh-z-dialog` | 70 | `ConfirmDialog`、解析详情面板（桌面 Dialog 形态） |
| `--gvh-z-player-controls` | 80 | 播放器控制条（全屏时） |

**约束**：Toast 位于播放器页之上（z 50 > 40），但**位置**必须避开控制条与导航（见 §8.2）；对话框与抽屉不得被 Toast 遮挡（Toast 在它们之下）。

### 2.8 断点令牌（与架构 §5.1 严格一致）

| 名称 | 宽度 | 归属 |
| --- | --- | --- |
| `base` | 320–359px | Tailwind base 层（无前缀类） |
| `xs` | 360px | `xs:` |
| `sm` | 600px | `sm:` |
| `md` | 900px | `md:` |
| `lg` | 1024px | `lg:` |
| `xl` | 1280px | `xl:`（仅用于播放器面板加宽，不改变布局结构） |
| 高度断点 | `max-height: 479px` | 安卓横屏（`max-h-[479px]:` 变体） |

---

## 3. 桌面端布局（≥1024px）

### 3.1 整体线框（lg，1440×900 基准）

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ AppShell  h-dvh  overflow-hidden  bg:--gvh-bg                                    │
│                                                                                  │
│ ┌────────────┬────────────────────────────────────────┬───────────────────────┐ │
│ │ Sidebar    │ <main> 列表区                           │ PlayerHost            │ │
│ │ 264px      │ flex-1  min-w-0  overflow-y-auto        │ lg:w-[480px]          │ │
│ │ shrink-0   │ px-6 (24px)                            │ xl:w-[560px]          │ │
│ │ overflow-  │                                        │ shrink-0              │ │
│ │ y-auto     │ ┌────────────────────────────────────┐ │ overflow-y-auto       │ │
│ │            │ │ 标题行 + FilterChips（sticky）      │ │                       │ │
│ │ ┌────────┐ │ │ h-12 (48px)  px-0  pb-3            │ │ ┌───────────────────┐ │ │
│ │ │ 品牌   │ │ └────────────────────────────────────┘ │ │ <video> 16:9       │ │ │
│ │ │ 44px   │ │                                        │ │ 480×270            │ │ │
│ │ └────────┘ │ ┌───────┬───────┬───────┬───────┐      │ │ (xl: 560×315)      │ │ │
│ │            │ │ card  │ card  │ card  │ card  │      │ │ └───────────────────┘ │ │
│ │ ┌────────┐ │ │ 240px │ 240px │ 240px │ 240px │      │ │ ┌───────────────────┐ │ │
│ │ │Source  │ │ │ ×232  │ ×232  │ ×232  │ ×232  │      │ │ 标题 20px/600     │ │ │
│ │ │Input   │ │ │       │       │       │       │      │ │ meta 12px         │ │ │
│ │ │40px    │ │ └───────┴───────┴───────┴───────┘      │ │ tags chips        │ │ │
│ │ └────────┘ │        gap 16px                        │ │ 操作按钮组 44px    │ │ │
│ │            │                                        │ │ └───────────────────┘ │ │
│ │ 源列表     │ ┌───────┬───────┬───────┬───────┐      │ │                       │ │
│ │ (独立滚动) │ │ card  │ card  │ card  │ card  │      │ │ 无视频时：            │ │
│ │            │ │       │       │       │       │      │ │ 占位「选择一个视频    │ │
│ │ 搜索框 40px│ └───────┴───────┴───────┴───────┘      │ │ 开始播放」            │ │
│ │            │                                        │ │                       │ │
│ │ 筛选折叠区 │                                        │ │                       │ │
│ │            │                                        │ │                       │ │
│ │ 设置入口   │                                        │ │                       │ │
│ └────────────┴────────────────────────────────────────┴───────────────────────┘ │
│                                                                                  │
│  三栏各自独立滚动；页面本身不滚动（h-dvh + overflow-hidden）                       │
└──────────────────────────────────────────────────────────────────────────────────┘
     264px          flex-1（1440 宽时 = 1440-264-480 = 696px）        480px
```

### 3.2 尺寸与占比

| 区域 | 宽度 | 高度 | 滚动 | 内边距 |
| --- | --- | --- | --- | --- |
| `Sidebar` | `lg`: 264px（固定，`shrink-0`）<br>`md` 折叠态: 64px 图标栏 | `100%`（撑满 AppShell） | **独立** `overflow-y-auto` | 16px |
| `<main>` 列表区 | `flex-1 min-w-0`（lg 下 1440px 视口时为 696px） | `100%` | **独立** `overflow-y-auto` | 左右 24px，上 0，下 24px |
| `PlayerHost` 面板 | `lg`: 480px<br>`xl`(≥1280): 560px<br>`md`: 400px | `100%` | **独立** `overflow-y-auto`（信息区） | 0（视频贴顶），信息区 16px |
| 页面根 | `100vw` × `100dvh` | — | **不滚动**（`overflow-hidden`） | — |

**占比校验（1440×900）**：264（12.5% 侧栏） + 696（48.3% 列表） + 480（33.3% 播放器）。

### 3.3 列表区网格规格

| 项 | 值 |
| --- | --- |
| 网格间距（gap） | 16px（行、列同） |
| 最小卡宽 `minCardWidth` | 240px |
| 最大卡宽 `maxCardWidth` | 248px（见 §15 OQ-11：卡宽 248px 时缩略图 139.5px + 标题 40px + meta 32px + 内边距 20px = 231.5px ≤ 卡片高 232px） |
| 列数 `lanes` | `floor((容器内容宽 + gap) / (minCardWidth + gap))` |
| 实际卡宽 | `min((容器内容宽 - gap × (lanes-1)) / lanes, maxCardWidth)`；超出部分留为右侧空白（网格左对齐） |
| 行高（虚拟滚动 `estimateSize`） | **248px**（= 卡片 232px + 行间距 16px） |
| 卡片高度 | 232px（固定） |
| 缩略图 | `aspect-video`（16:9）。卡宽 240 → 高 135px；卡宽 248 → 高 139.5px |
| 卡片内边距 | 上 0（缩略图贴边），左右 10px，下 10px；标题区上边距 10px |
| 标题 | 14px/20px，600 字重，最多 2 行（`line-clamp-2`），溢出省略号 |
| meta 行 | 12px/16px，单行，`truncate` |

**列数示例**

| 视口宽 | 侧栏 | 播放器 | 列表内容宽（扣 48px 内边距） | lanes | 卡宽 |
| --- | --- | --- | --- | --- | --- |
| 1024 | 264 | 480 | 1024-264-480-48 = 232 | 1 | 232 |
| 1280 | 264 | 560 | 1280-264-560-48 = 408 | 1 | 248（cap） |
| 1440 | 264 | 480 | 1440-264-480-48 = 648 | 2 | 248（cap） |
| 1920 | 264 | 560 | 1920-264-560-48 = 1048 | 4 | 248（cap） |
| 2560 | 264 | 560 | 2560-264-560-48 = 1688 | 6 | 248（cap） |

> `lanes = floor((内容宽 + 16) / (240 + 16))`；卡宽 = `min((内容宽 - 16 × (lanes-1)) / lanes, 248)`，超出部分留为右侧空白（网格左对齐）。

> **注意**：1024–1439px 区间列表区仅 1–2 列。这是「侧边栏 264 + 播放器 480 + 三者同屏」的必然结果（PRD §7.2 要求桌面端三栏同屏）。若评审要求 1024px 起即 ≥3 列，必须把播放器面板改为可折叠——已登记为 §15 OQ-02。

### 3.4 列表区顶部（标题行 + chips）

```
┌────────────────────────────────────────────────────────────┐
│ 当前源：owner/repo            [12 个视频]   [列表/网格切换] │  ← 48px 高，sticky top-0
│ ────────────────────────────────────────────────────────── │
│ [源: owner/repo ×] [标签: CSS ×] [格式: MP4 ×] [重置全部]  │  ← chips 行，36px 高（可折行）
└────────────────────────────────────────────────────────────┘
```

| 元素 | 规格 |
| --- | --- |
| 标题行 | 高 48px；左：源名 18px/600（`truncate`）；中：视频计数徽标；右：列表/网格切换 `IconButton` 44×44（仅安卓 sm/xs 生效，桌面端始终网格，此按钮在 lg 隐藏） |
| 标题行背景 | `--gvh-bg` + 底部 1px `--gvh-border`；`sticky top-0 z-[10]` |
| chips 行 | 位于标题行下方，随内容滚动（**不** sticky，避免与标题行叠加占高）；`flex-wrap`，`gap-2`（8px）；上边距 12px |
| 「重置全部」 | 仅在 `isFilterActive === true` 时渲染；文字按钮，高 32px（视觉）/ 44px（热区） |

### 3.5 独立滚动规则

| 区域 | 滚动容器 | 滚动条 | 备注 |
| --- | --- | --- | --- |
| `Sidebar` | 自身 | `scrollbar-width: thin`，`::-webkit-scrollbar` 宽 8px、圆角 4px、轨道透明、滑块 `--gvh-surface-3` | 源列表区可再嵌套一个 `max-h-[40vh]` 的子滚动区（当源 > 6 个时），避免侧栏整体过长 |
| `<main>` | 自身 | 同上 | `overscroll-behavior: contain` |
| `PlayerHost` 信息区 | 视频下方信息区自身 | 同上 | 视频区固定不滚动 |
| 页面根 | 不滚动 | — | `h-dvh overflow-hidden`（架构 §5.11） |

**禁止**：出现嵌套滚动（列表区内再套一个滚动容器），唯一例外是侧栏内的源列表子滚动区。

### 3.6 md 断点（900–1023px）差异

| 项 | 规格 |
| --- | --- |
| 侧边栏 | **默认折叠**为 64px 图标栏（`uiStore.sidebarCollapsed = true`）；点击展开按钮后以 264px **浮层**形式覆盖在列表区之上（`z-[30]`，带 `--gvh-scrim` 遮罩），点击遮罩或 `Esc` 收起 |
| 图标栏内容 | 4 个 `IconButton` 44×44：展开、添加源、搜索、设置；当前源以 24px 圆点指示 |
| 播放器面板 | 宽度收窄至 **400px**；视频区 400×225 |
| 列表区 | `flex-1`；内边距 16px；gap 12px；`minCardWidth` 200px、`maxCardWidth` 224px；行高 224px（卡片 212px） |
| 筛选面板 | 折叠态下移入「展开侧栏」后的浮层内；chips 行仍在列表区顶部 |
| 快捷键 | 全部保留 |

---

## 4. 安卓端布局（360–599px）

### 4.1 竖屏列表页

```
┌──────────────────────────────────────┐  ← 360px 宽
│ ▓▓▓ safe-area-inset-top ▓▓▓          │
├──────────────────────────────────────┤
│ [🔍 搜索视频            ✕] [＋] [▦]  │  TopBar 56px，sticky top-0
│  搜索框 flex-1 h-11(44px)   44  44   │  右侧两个 IconButton 44×44，间距 8px
├──────────────────────────────────────┤
│ owner/repo · 12 个视频               │  标题行 40px
│ [源×] [标签: CSS×] [重置全部]        │  chips 行（可折行，横向也可滚）
├──────────────────────────────────────┤
│ ┌────────────┐ ┌────────────┐        │
│ │  thumb     │ │  thumb     │        │  双列网格 gap 12px
│ │  162×91    │ │  162×91    │        │  卡宽 = (360-24-12)/2 = 162px
│ │  [14:35]   │ │  [链接失效]│        │  卡片高 204px，行高 216px
│ └────────────┘ └────────────┘        │
│  标题 2 行            标题 2 行      │
│  MP4 · 基础教程 · CSS  MP4 · 进阶     │
│  owner/repo          owner/repo      │
│                                      │
│ ┌────────────┐ ┌────────────┐        │
│ │            │ │            │        │
│ └────────────┘ └────────────┘        │
│                                      │
│              ⋮                       │
│                                      │
│  （底部留白 = 56 + safe-bottom + 16）│
├──────────────────────────────────────┤
│  ▦ 列表     🗂 源      👤 我的       │  BottomNav 56px + safe-bottom
│  (当前项)                             │  fixed bottom-0，每项 ≥44px 高
└──────────────────────────────────────┘
```

#### 尺寸规格

| 元素 | 规格 |
| --- | --- |
| `TopBar` | 高 56px + `padding-top: var(--safe-top)`；`sticky top-0 z-[10]`；背景 `--gvh-bg` + 底部 1px `--gvh-border`；左右内边距 12px；内部 `gap-2`（8px） |
| 搜索框 | `flex-1 min-w-0`，高 44px，圆角 12px，底色 `--gvh-surface-2`，边框 1px `--gvh-border-control`，左内边距 40px（放 18px 搜索图标），右内边距 4px（放 44×44 清除按钮，仅非空时渲染） |
| 「添加源」`IconButton` | 44×44，图标 `Plus` 20px；点击打开 `BottomSheet`（内含 `SourceInput`） |
| 列表/网格切换 `IconButton` | 44×44，图标 `LayoutGrid` / `Rows3` 20px |
| 标题行 | 高 40px；源名 16px/600 `truncate`；计数徽标 12px |
| chips 行 | `flex-wrap gap-2`；上边距 8px；单行最多容纳约 2.5 个 chip，超出折行（不横向滚动，避免与列表横向手势冲突） |
| 列表容器 | 左右内边距 12px；上内边距 8px；**下内边距 = `calc(56px + var(--safe-bottom) + 16px)`**（避免最后一行被底部导航遮挡） |
| 网格（`listMode='grid'`） | gap 12px；`minCardWidth` 160px；`maxCardWidth` 200px；行高 **216px**（卡片 204px）；360px 视口 → 2 列、卡宽 162px |
| 列表（`listMode='list'`） | 单列横向卡片；行高 **132px**（卡片 120px）；gap 12px；缩略图 160×90（16:9）固定在左侧；右侧为标题（2 行）+ meta（2 行） |
| `BottomNav` | `fixed bottom-0 inset-x-0`；高 56px + `padding-bottom: var(--safe-bottom)`；背景 `--gvh-surface` + 顶部 1px `--gvh-border`；3 项 `flex-1`，每项 `min-h-[44px]`，图标 22px + 文字 12px，`gap` 2px |

#### base（320–359px）差异

| 项 | 规格 |
| --- | --- |
| 网格 | **强制单列**（`lanes = 1`）：320px 时内容宽 = 320-24 = 296px，`floor((296+12)/172) = 1` |
| 卡片 | 横向列表卡片（`listMode` 强制为 `'list'`）：行高 132px；缩略图 128×72；正文宽 = 296-128-12 = 156px |
| `TopBar` | 搜索框 `flex-1 min-w-0`（可用宽 = 320-24-44-44-16 = 192px）；不隐藏任何按钮 |
| 标题行 | 源名 `truncate`，计数徽标固定在右侧不换行 |
| chips | 单行最多 1.5 个，超出折行 |
| 不破版保障 | 所有横向布局使用 `flex-wrap` 或 `min-w-0` + `truncate`；禁止写死宽度；`overflow-x: hidden` 挂在 AppShell 上作为最后兜底（正常情况不应触发） |

### 4.2 竖屏播放页（`view === 'player'`）

```
┌──────────────────────────────────────┐
│ ┌──────────────────────────────────┐ │
│ │ ←  (44×44, 左上, 半透明黑底)      │ │  ← 返回按钮叠在视频上
│ │                                  │ │
│ │        <video> 16:9              │ │  全宽 360×202.5
│ │        object-contain            │ │  背景纯黑 #000
│ │        touch-action: none        │ │
│ │                                  │ │
│ │ ┌──────────────────────────────┐ │ │
│ │ │ ▶  00:12 / 14:35      1×  ⛶  │ │ │  控制条 48px（自动隐藏）
│ │ │ ━━━━━━━━━●────────────────── │ │ │  进度条：视觉 4px / 热区 44px
│ │ └──────────────────────────────┘ │ │
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │ 第 2 课：CSS 布局（Flexbox…）    │ │  标题 18px/26px 600，最多 2 行
│ │ MP4 · 14:35 · owner/repo         │ │  meta 12px/16px --gvh-text-secondary
│ │ [基础教程] [CSS] [+2]            │ │  tags chips（最多 3 + N）
│ │ ──────────────────────────────── │ │
│ │ [复制直链] [复制源链接] [详情]   │ │  操作按钮组，每项 ≥44px 高，gap 8px
│ │ ──────────────────────────────── │ │
│ │ 描述文本（若有，最多 6 行）      │ │  14px/20px --gvh-text-secondary
│ │ ──────────────────────────────── │ │
│ │ 快捷键（桌面端才显示）           │ │  安卓端隐藏
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
   PlayerHost: fixed inset-0 z-40 bg-black，整页纵向滚动
```

#### 尺寸规格

| 元素 | 规格 |
| --- | --- |
| `PlayerHost` 容器 | `fixed inset-0 z-[40]`，背景 `#000000`；`overflow-y-auto`；`padding-bottom: calc(var(--safe-bottom) + 24px)` |
| 视频区 | 宽 `100%`，高 `auto`（16:9 → 360px 宽时 202.5px）；背景 `#000000`；`touch-action: none` |
| 返回按钮 | 绝对定位 `top: calc(var(--safe-top) + 8px) left: 8px`；44×44；圆角 8px；背景 `rgba(0,0,0,0.55)`；图标 `ArrowLeft` 22px `#ffffff`；`aria-label="返回列表"` |
| 控制条 | 见 §9 |
| 信息区容器 | 背景 `--gvh-bg`；内边距 16px；`display: flex; flex-direction: column; gap: 12px` |
| 标题 | 18px/26px，600 字重，`--gvh-text`，最多 2 行 `line-clamp-2`；纯文本渲染 |
| meta 行 | 12px/16px，`--gvh-text-secondary`；格式徽标 + ` · ` + 时长 + ` · ` + `owner/repo`（`truncate`） |
| tags | `flex-wrap gap-2`；最多 3 个 chip + `+N` chip；chip 高 28px（视觉），热区 44px（上下各 8px 透明外扩） |
| 操作按钮组 | 3 个次要按钮：`flex-1`，高 44px，圆角 12px，1px `--gvh-border-control`，文字 14px；图标 18px + 文字；`gap-2`（8px） |
| 描述 | 14px/20px，`--gvh-text-secondary`，最多 6 行 `line-clamp-6`；纯文本；为空则整块不渲染 |
| 错误条 | 见 §8.1 |

### 4.3 横屏（`orientation: landscape` 且 `max-height: 479px`）

```
┌────────────────────────────────────────────────────────────────────┐
│ ← │                                                                │
│   │                                                                │
│   │            <video>  object-contain                             │
│   │            宽 100%（如 800px），高 = min(100vw×9/16, 100dvh)    │
│   │            例：800×450 视口 → 视频区 800×450（占满）             │
│   │                                                                │
│   │ ┌────────────────────────────────────────────────────────────┐ │
│   │ │ ▶ 00:12 / 14:35   🔇  1×  ⛶                               │ │  控制条 48px
│   │ │ ━━━━━━━━━━━━●───────────────────────────────────────────── │ │
│   │ └────────────────────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
   高度 < 480px：视频优先全宽；信息区折叠为「展开详情」按钮；BottomNav 隐藏
```

#### 横屏规格

| 项 | 规格 |
| --- | --- |
| 视频区 | 宽 `100%`；高 `min(calc(100vw × 9 / 16), 100dvh)`；`object-contain`；背景 `#000000` |
| 信息区 | **默认折叠**。视频区右下角提供「展开详情」`IconButton` 44×44（图标 `ChevronUp`）；点击后信息区以 `BottomSheet` 形式（高 ≤85vh）从底部滑出，内含标题/meta/tags/操作按钮 |
| `BottomNav` | **隐藏**（`max-h-[479px]:hidden`）；列表页在横屏下改用顶部栏内的视图切换 `IconButton` 组（列表 / 源 / 我的，3 个 44×44） |
| 列表页（横屏） | `TopBar` 高度压缩为 48px；网格 `minCardWidth` 180px、`maxCardWidth` 240px、gap 12px、行高 216px；800px 宽 → 4 列 |
| 布局实现 | **纯 CSS**（`@media (orientation: landscape) and (max-height: 479px)`），**不调用 Fullscreen API**（避免打断播放，架构 §5.5） |
| 返回按钮 | 位置同竖屏（`top: 8px left: max(8px, var(--safe-left))`） |
| 控制条安全区 | `padding-left: var(--safe-left)`、`padding-right: var(--safe-right)`、`padding-bottom: var(--safe-bottom)` |

---

## 5. 四断点布局差异表

| 维度 | base（320–359px） | xs（360–599px） | sm（600–899px） | md（900–1023px） | lg（≥1024px） |
| --- | --- | --- | --- | --- | --- |
| **列数（列表区）** | 1（强制） | 2（360–599 均 2 列；≥480px 时 3 列） | 2–4（`floor((W+12)/192)`） | 1–2（`floor((W+12)/212)`） | 1–6（`floor((W+16)/256)`） |
| **最小/最大卡宽** | 横向卡片固定 128px 缩略图 | 160 / 200px | 180 / 240px | 200 / 224px | 240 / 248px |
| **网格 gap** | 12px | 12px | 12px | 12px | 16px |
| **行高（虚拟滚动）** | 132px（横向卡片 120px） | 216px（卡片 204px） | 216px（卡片 204px） | 224px（卡片 212px） | 248px（卡片 232px） |
| **卡片形态** | 横向（左图右文） | 纵向（图上文下） | 纵向 | 纵向 | 纵向 |
| **导航形态** | 底部导航 56px + safe-bottom，3 项 | 底部导航 56px + safe-bottom，3 项 | 底部导航 56px + safe-bottom，3 项 | 左侧图标栏 64px（默认折叠，可展开为 264px 浮层） | 左侧固定侧边栏 264px |
| **搜索框位置** | `TopBar` 内（`flex-1`） | `TopBar` 内（`flex-1`） | `TopBar` 内（`flex-1`，最大宽 480px） | 侧栏内（折叠态在图标栏，展开后在浮层内） | `Sidebar` 内 |
| **筛选形态** | `BottomSheet`（≤85vh） | `BottomSheet` | `BottomSheet` | 侧栏浮层内嵌面板 + 列表区 chips | `Sidebar` 内嵌折叠面板 + 列表区 chips |
| **播放器呈现** | 独立全屏页（`fixed inset-0`） | 独立全屏页 | 独立全屏页 | 右侧常驻面板 **400px**（视频 400×225） | 右侧常驻面板 **480px**（`xl` 560px） |
| **列表区内边距** | 12px | 12px | 12px | 16px | 24px |
| **列表滚动** | 整页滚动（`BottomNav` fixed） | 整页滚动 | 整页滚动 | 独立滚动容器 | 独立滚动容器 |
| **标题行高** | 40px | 40px | 44px | 48px | 48px |
| **正文字号** | 14px | 14px | 14px | 14px（卡片）/ 16px（面板） | 14px（卡片）/ 16px（面板） |
| **快捷键** | 不注册 | 不注册 | 不注册 | 全套 8 个 | 全套 8 个 |
| **长按菜单** | 启用（500ms） | 启用 | 启用 | 启用（触摸设备）/ 右键菜单（指针设备） | 右键菜单 |
| **hover 效果** | 无 | 无 | 无 | 有（`@media (hover: hover)` 保护） | 有（`@media (hover: hover)` 保护） |

> **hover 保护**：所有 `hover:` 样式必须包裹在 `@media (hover: hover) and (pointer: fine)` 中（或用 Tailwind `hover` 变体配合该媒体查询的任意值变体），避免触摸设备上出现「点击后 hover 态粘住」。

---

## 6. 组件清单与状态规格

> 组件名与文件路径严格沿用架构 §11.1。**共 31 个条目**（含 4 个「待架构确认」项，见 §14）。
> 状态列含义：`default` / `hover` / `active`（当前选中态）/ `pressed` / `disabled` / `loading` / `error` / `focus-visible`。

### 6.1 `ui/common/primitives.tsx`

#### 6.1.1 `IconButton`

| 项 | 规格 |
| --- | --- |
| 尺寸 | 视觉 40×40（桌面）/ 40×40（安卓），**命中区恒为 44×44**（`min-w-[44px] min-h-[44px]`，视觉通过内部 20px 图标 + 12px 内边距实现） |
| 图标 | `lucide-react` 20px（播放器控制条内 22px），`stroke-width: 2`，颜色继承 `currentColor` |
| 圆角 | 8px（独立按钮）/ `full`（圆形，位于播放器控制条内） |
| 变体 | `ghost`（默认，无底色）/ `surface`（底色 `--gvh-surface-2`）/ `overlay`（播放器内：`rgba(0,0,0,0.55)` + 白图标） |
| 相邻间距 | ≥8px（`gap-2`） |
| 无障碍 | `<button type="button">`；**必须**有 `aria-label`（非空、描述动作，如「播放」「静音」）；`aria-pressed` 用于开关型（静音、列表/网格切换）；`disabled` 时加 `aria-disabled="true"` |

| 状态 | 视觉 |
| --- | --- |
| default | `ghost`：透明底，图标 `--gvh-text-secondary`；`surface`：底 `--gvh-surface-2`，图标 `--gvh-text`；`overlay`：底 `rgba(0,0,0,0.55)`，图标 `#ffffff` |
| hover | 底色 → `--gvh-surface-3`（`overlay` 变体 → `rgba(0,0,0,0.75)`）；图标 → `--gvh-text`（`overlay` 保持白）；过渡 `--gvh-dur-fast` |
| active（`aria-pressed="true"`） | 底色 `--gvh-brand-soft`，图标 `--gvh-brand` |
| pressed | `scale(0.94)` + 底色 `--gvh-surface-3`；`--gvh-dur-fast` |
| disabled | `opacity: 0.4`；`cursor: not-allowed`；不响应 hover/pressed；`aria-disabled="true"` |
| loading | 图标替换为 16px `Spinner`；`aria-busy="true"`；`aria-label` 追加「（处理中）」 |
| error | 不适用（错误由 Toast/错误条承载，按钮本身无 error 态） |
| focus-visible | `box-shadow: var(--gvh-focus-ring)`；`outline: none` |

#### 6.1.2 `Button`

| 项 | 规格 |
| --- | --- |
| 尺寸 | 高 40px（桌面）/ **44px**（安卓）；内边距 左右 16px；`min-w-[44px]`；文字 14px/20px 600 |
| 变体 | `primary`（底 `--gvh-brand-strong`，字 `#ffffff`）/ `secondary`（底透明，1px `--gvh-border-control`，字 `--gvh-text`）/ `danger`（底 `--gvh-danger-strong`，字 `#ffffff`）/ `ghost`（无边框，字 `--gvh-brand`） |
| 圆角 | 12px |
| 图标 | 可选前置 18px 图标，与文字间距 8px |
| 无障碍 | `<button type="button">`；文字即无障碍名称；图标按钮必须 `aria-label` |

| 状态 | primary | secondary | danger | ghost |
| --- | --- | --- | --- | --- |
| default | 底 `#2563eb` 字 `#fff` | 透明底 + 1px `#5a6b87` 字 `#f1f5f9` | 底 `#dc2626` 字 `#fff` | 无底 字 `#5b9dff` |
| hover | 底 `#3b7bf0` | 底 `--gvh-surface-2` 边框 `#334155` | 底 `#b91c1c` | 底 `--gvh-surface-2` |
| pressed | 底 `#1d4fc4` + `scale(0.98)` | 底 `--gvh-surface-3` + `scale(0.98)` | 底 `#991b1b` + `scale(0.98)` | 底 `--gvh-surface-3` |
| disabled | `opacity 0.4` + `cursor not-allowed` | 同 | 同 | 同 |
| loading | 前置 16px `Spinner`（白）+ 文字变 70% 透明；`aria-busy="true"`；宽度保持不变（`min-w` 锁定） | 同（Spinner 用 `--gvh-text`） | 同 | 同 |
| focus-visible | `box-shadow: var(--gvh-focus-ring)` | 同 | 同 | 同 |

#### 6.1.3 `Badge`

| 项 | 规格 |
| --- | --- |
| 尺寸 | 高 20px；内边距 左右 6px；圆角 4px；文字 12px/16px 500 |
| 变体 | `neutral`（底 `--gvh-neutral-soft`，字 `--gvh-text-secondary`）/ `brand`（底 `--gvh-brand-soft`，字 `--gvh-brand`）/ `success` / `warning` / `danger` / `info`（底为对应 `-soft`，字为对应语义色） |
| 图标 | 可选前置 12px 图标，与文字间距 4px |
| 无障碍 | 纯展示，`aria-hidden="true"` **当且仅当**相邻文本已表达同样信息；否则作为文本节点正常暴露。**状态徽标必须有文本替代**（PRD §9.3），因此 `StatusBadge` 不可 `aria-hidden` |

| 状态 | 视觉 |
| --- | --- |
| default | 按变体 |
| hover / pressed / focus | 不适用（不可交互） |
| disabled | 不适用 |
| loading | 骨架屏中的徽标占位：宽 40px 高 20px 圆角 4px 底 `--gvh-surface-3` |
| error | 不适用 |

#### 6.1.4 `Spinner`

| 项 | 规格 |
| --- | --- |
| 尺寸 | 16px（按钮内/行内）/ 24px（区块内）/ 40px（空态、错误态中央） |
| 视觉 | `Loader2` 图标 + `animate-spin`（1000ms linear 无限）；颜色 `--gvh-brand`（按钮内为 `currentColor`） |
| 无障碍 | `role="status"`；内部 `VisuallyHidden` 文本「加载中」；`aria-live="polite"` |
| reduced-motion | 旋转改为 3 帧脉冲式 `opacity` 变化（1 → 0.4 → 1，周期 1200ms），不旋转 |

#### 6.1.5 `VisuallyHidden`

| 项 | 规格 |
| --- | --- |
| 实现 | `position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0` |
| 用途 | 为图标按钮、Spinner、骨架屏提供可访问名称 |

### 6.2 `ui/common/ToastHost.tsx`

| 项 | 规格 |
| --- | --- |
| 容器 | `fixed`，`z-[50]`，`pointer-events: none`（容器不拦截点击），`aria-live="polite"` + `aria-atomic="false"` + `role="status"` |
| 位置（桌面） | 右上：`top: 16px; right: 16px`；宽 360px（`max-w-[360px]`） |
| 位置（安卓，列表/源/我的页） | 顶部居中：`top: calc(var(--safe-top) + 56px + 8px)`；左右各 12px 边距；宽 `auto`（`max-w-[420px] mx-auto`） |
| 位置（安卓，播放页） | 顶部居中：`top: calc(var(--safe-top) + 8px)`；**必须避开**底部控制条（控制条在底部，天然不冲突）与左上返回按钮（Toast 居中，不冲突） |
| 最多条数 | **3 条**；超出时丢弃最旧的一条（架构 §4.24） |
| 堆叠 | 纵向堆叠，`gap-2`（8px） |
| 单条尺寸 | `min-h-[56px]`；内边距 12px 16px；圆角 12px；底 `--gvh-surface-2`；边框 1px（按 severity 取 `--gvh-border-control` / `--gvh-warning` / `--gvh-danger`）；`box-shadow: var(--gvh-shadow-lg)`；`pointer-events: auto` |
| 单条结构 | 左：20px 语义图标 → 中：`title`（14px/20px 600 `--gvh-text`）+ `message`（13px/18px `--gvh-text-secondary`，最多 2 行 `line-clamp-2`）→ 右：动作按钮（`ghost` 变体，高 32px，热区 44px）+ 关闭 `IconButton` 44×44 |
| 自动消失 | info 4000ms / warning 6000ms / error 8000ms；hover 或键盘焦点在 Toast 内时**暂停计时**；`prefers-reduced-motion` 不影响时长 |
| 无障碍 | 新 Toast 追加到 `aria-live="polite"` 区域；error 级 Toast 额外 `role="alert"`；关闭按钮 `aria-label="关闭提示"` |
| 安全 | `message` 与 `title` 一律纯文本渲染；动作按钮中的 URL 一律纯文本（不渲染 `<a href>`） |

| 状态 | 视觉 |
| --- | --- |
| default | 见上 |
| hover | 底色 → `--gvh-surface-3`；计时暂停 |
| pressed | 动作按钮按 `Button ghost` pressed 规则 |
| disabled | 动作按钮 `disabled` 时 `opacity 0.4` |
| loading | 动作按钮为 `retry` 且正在重试时显示 16px `Spinner` + `aria-busy="true"` |
| error | severity=error：左边条 3px `--gvh-danger`，图标 `CircleAlert` `--gvh-danger` |
| focus-visible | 动作按钮与关闭按钮均显示焦点环 |

### 6.3 `ui/common/ConfirmDialog.tsx`

| 项 | 规格 |
| --- | --- |
| 用途 | 仅用于**破坏性操作**二次确认：删除源、清除本地数据（架构 §4.24） |
| 容器 | 居中；宽 `min(400px, 100vw - 32px)`；圆角 16px；底 `--gvh-surface-2`；`box-shadow: var(--gvh-shadow-lg)`；内边距 24px；遮罩 `--gvh-scrim` |
| 结构 | 标题（18px/26px 600）→ 正文（14px/20px `--gvh-text-secondary`，最多 4 行）→ 动作区 |
| 动作区（桌面） | 右对齐，`gap-2`；主按钮（`danger`）在右，取消在左 |
| 动作区（安卓） | 纵向堆叠，全宽；**取消在上、破坏性按钮在下**（防误触）；每项高 44px；`gap-2` |
| 无障碍 | `role="alertdialog"`；`aria-modal="true"`；`aria-labelledby` → 标题 id；`aria-describedby` → 正文 id；打开时焦点移到「取消」按钮（破坏性操作默认焦点**不**落在危险按钮上）；焦点锁定在对话框内；`Esc` 关闭；关闭后焦点回到触发元素 |

| 状态 | 视觉 |
| --- | --- |
| default | 见上 |
| hover / pressed / disabled / loading / focus-visible | 按 `Button` 对应变体规则 |
| error | 不适用（确认框本身不承载错误） |

### 6.4 `ui/common/BottomSheet.tsx`

| 项 | 规格 |
| --- | --- |
| 用途 | 安卓端：筛选面板、倍速选择、添加源、长按菜单、解析详情；横屏播放页的「展开详情」 |
| 容器 | `fixed inset-x-0 bottom-0 z-[60]`；宽 `100%`；`max-h-[85vh]`；圆角 上 16px 下 0；底 `--gvh-surface-2`；`box-shadow: var(--gvh-shadow-lg)`；遮罩 `--gvh-scrim` |
| 拖拽把手 | 视觉 32×4px 圆角 full，居中，上边距 8px；**命中区 44×44**（用 `::before` 扩大）；颜色 `--gvh-surface-3`；`aria-hidden="true"` |
| 头部 | 高 56px；左：标题 18px/26px 600；右：关闭 `IconButton` 44×44（`aria-label="关闭"`） |
| 内容区 | `overflow-y-auto`；内边距 左右 16px 下 `calc(var(--safe-bottom) + 16px)`；`overscroll-behavior: contain` |
| 手势 | 下滑关闭：拖动距离 > 80px 或速度 > 0.5px/ms 时关闭；否则回弹 |
| 无障碍 | `role="dialog"`；`aria-modal="true"`；`aria-labelledby` → 标题 id；焦点锁定；`Esc` 关闭；关闭后焦点回到触发元素；打开时 `body` 锁定滚动 |

| 状态 | 视觉 |
| --- | --- |
| default | 见上 |
| hover | 关闭按钮按 `IconButton` 规则 |
| pressed | 把手拖动中：把手颜色 → `--gvh-border-strong`，内容区 `translateY` 跟手 |
| disabled | 不适用 |
| loading | 内容区替换为居中 24px `Spinner` + `aria-busy="true"` |
| error | 内容区替换为错误块（图标 40px + 文案 + 「重试」按钮） |
| focus-visible | 关闭按钮与内容区可聚焦元素显示焦点环 |

### 6.5 `ui/common/ErrorBoundary.tsx`

| 项 | 规格 |
| --- | --- |
| 三层复用 | 根级（全屏错误页）/ 列表区 / 播放器区（架构 §6.6） |
| 根级视觉 | 全屏居中；`min-h-dvh`；图标 `ServerCrash` 48px `--gvh-danger`；标题 30px/38px 700「应用遇到了问题」；副标题 14px/20px `--gvh-text-secondary`「错误码 GVH-E-00」；动作：「复制诊断信息」（`secondary`，44px 高）+「重新加载页面」（`primary`，44px 高）；上下留白 48px |
| 列表区视觉 | 在列表区容器内居中；图标 40px；标题 18px/26px；动作：「重试」+「复制诊断信息」 |
| 播放器区视觉 | 在播放器面板内居中；同列表区 |
| 无障碍 | `role="alert"`；`aria-live="assertive"`；动作按钮按 `Button` 规则 |
| 硬约束 | **永不白屏**（PRD §8.2.5）；不自动重试；不吞异常 |

### 6.6 `ui/layout/AppShell.tsx`

| 项 | 规格 |
| --- | --- |
| 容器 | `h-dvh`（**禁用 `100vh`**，架构 §5.6）；`overflow-hidden`（桌面）/ `overflow-x-hidden overflow-y-auto`（安卓）；底 `--gvh-bg`；`text-[16px]` |
| 安全区变量 | 在 `:root` 上提供 `--safe-top/right/bottom/left`；AppShell 自身 `padding-left: var(--safe-left)`、`padding-right: var(--safe-right)`（横屏刘海侧） |
| 软键盘 | 监听 `visualViewport`，键盘弹出时写 `--gvh-kb-inset`；列表容器 `padding-bottom: var(--gvh-kb-inset)`；键盘弹出时 `BottomNav` 加 `data-kb="open"` → 隐藏 |
| 唯一 `PlayerHost` | **只渲染一次**（D-07）；不得在 `DesktopLayout` / `MobileLayout` 中各写一份 |
| 三个区域同时挂载 | `Sidebar`（`hidden lg:flex` / `md:flex`）、`<main>`、`BottomNav`（`flex lg:hidden`）均常驻 DOM，用 CSS 显隐（架构 §5.2） |

### 6.7 `ui/layout/DesktopLayout.tsx`

| 项 | 规格 |
| --- | --- |
| 职责 | 仅提供桌面端静态结构与 className，不做条件渲染 |
| 结构 | `<div class="hidden md:flex h-full">` → `Sidebar` + `<main>` + `PlayerHost`（`PlayerHost` 由 AppShell 渲染，此处仅提供栅格容器） |
| 栅格 | `display: flex`；`Sidebar` `shrink-0`；`<main>` `flex-1 min-w-0`；`PlayerHost` `shrink-0` |
| 状态 | 无自身状态（纯结构） |

### 6.8 `ui/layout/MobileLayout.tsx`

| 项 | 规格 |
| --- | --- |
| 职责 | 仅提供安卓端静态结构与 className |
| 结构 | `<div class="flex md:hidden flex-col min-h-full">` → `TopBar`（sticky）+ `<main>` + `BottomNav`（fixed） |
| 列表区下内边距 | `padding-bottom: calc(56px + var(--safe-bottom) + 16px)` |

### 6.9 `ui/layout/Sidebar.tsx`

| 项 | 规格 |
| --- | --- |
| 尺寸 | `lg`: 宽 264px，`shrink-0`，`h-full`，`overflow-y-auto`，内边距 16px，底 `--gvh-surface`，右边 1px `--gvh-border` |
| `md` 折叠态 | 宽 64px；仅 4 个 `IconButton`（展开 / 添加源 / 搜索 / 设置），纵向排列，`gap-2`；当前源以 24px 圆点指示（`--gvh-brand`） |
| `md` 展开态 | 264px 浮层，`z-[30]`，`box-shadow: var(--gvh-shadow-lg)`，遮罩 `--gvh-scrim` |
| 区块顺序 | ① 品牌头（高 44px：logo 24px + 「Video Hub」16px/600 + 折叠/展开 `IconButton`）→ ② `SourceInput` → ③ 源列表（标题「源」+「全部源」入口 + `SourceList`）→ ④ `SearchBox` → ⑤ `FilterPanel`（折叠区）→ ⑥ 底部设置入口（`IconButton` + 「我的」） |
| 区块间距 | 20px；区块标题 12px/16px 500 `--gvh-text-muted` 大写字母间距 0.04em |
| 无障碍 | `<aside aria-label="侧边栏">`；区块用 `<section aria-labelledby>`；折叠按钮 `aria-expanded` + `aria-controls` |

| 状态 | 视觉 |
| --- | --- |
| default | 见上 |
| hover | 区块内可交互元素按各自规则 |
| active | 当前源项高亮（见 `SourceList`） |
| pressed | 按各自规则 |
| disabled | 不适用 |
| loading | 源列表区显示 3 条骨架（每条高 64px） |
| error | 源列表区显示内联错误块（图标 20px + 文案 + 「重试」） |
| focus-visible | 侧栏整体不聚焦；内部元素各自显示焦点环；折叠态下焦点环需 `overflow: visible` 不被裁切 |

### 6.10 `ui/layout/BottomNav.tsx`

| 项 | 规格 |
| --- | --- |
| 尺寸 | `fixed bottom-0 inset-x-0 z-[20]`；高 56px + `padding-bottom: var(--safe-bottom)`；底 `--gvh-surface`；顶部 1px `--gvh-border` |
| 项数 | 3 项：列表（`LayoutGrid`）/ 源（`Folder`）/ 我的（`User`） |
| 单项尺寸 | `flex-1`（每项宽 = 视口宽/3）；`min-h-[44px]`（实际 56px）；纵向布局：图标 22px + 文字 12px/16px，`gap` 2px |
| 当前项 | 图标与文字 `--gvh-brand`；顶部 2px `--gvh-brand` 指示条（宽 24px 居中）；`aria-current="page"` |
| 非当前项 | 图标与文字 `--gvh-text-muted` |
| 相邻间距 | 3 项等分，天然 ≥8px |
| 无障碍 | `<nav aria-label="主导航">`；每项为 `<a href="#/...">` 或 `<button>`；当前项 `aria-current="page"`；图标 `aria-hidden="true"`，文字提供可访问名称 |
| 隐藏规则 | 键盘弹出时（`data-kb="open"`）隐藏；横屏（`max-h-[479px]`）隐藏 |

| 状态 | 视觉 |
| --- | --- |
| default | 见上 |
| hover | 不适用（触摸） |
| active | 见「当前项」 |
| pressed | 底色 `--gvh-surface-3`（`active: `），图标 `--gvh-text` |
| disabled | 不适用 |
| loading | 不适用 |
| error | 不适用 |
| focus-visible | `box-shadow: var(--gvh-focus-ring-inset)`（外扩会被视口裁切，用内嵌） |

### 6.11 `ui/source/SourceInput.tsx`

| 项 | 规格 |
| --- | --- |
| 位置 | 桌面：`Sidebar` 顶部常驻；安卓：「源」页顶部常驻 + 列表页 `TopBar` 的「添加源」`IconButton` 打开的 `BottomSheet` 内 |
| 尺寸 | 输入框：桌面高 40px / 安卓高 44px；`flex-1 min-w-0`；圆角 桌面 8px / 安卓 12px；底 `--gvh-surface-2`；边框 1px `--gvh-border-control`；左内边距 12px；右内边距 4px（放清除 `IconButton`）；文字 14px/20px |
| 「加载」按钮 | 桌面：输入框右侧，高 40px，`primary` 变体，最小宽 64px；安卓：输入框下方全宽，高 44px |
| 输入属性 | `type="url"`、`inputMode="url"`、`enterKeyHint="go"`、`autoCapitalize="off"`、`autoCorrect="off"`、`spellCheck={false}`、`autoComplete="off"`、`maxLength={2048}` |
| 占位符 | 「粘贴 GitHub 仓库或文件链接」14px `--gvh-text-muted` |
| 提交 | 回车（`Enter`）或点击「加载」；提交后 `blur()` 收起软键盘 |
| 错误态 | 输入框边框 `--gvh-danger` + 底色 `rgba(248,113,113,0.08)`；下方错误文案 12px/16px `--gvh-danger`，图标 `CircleAlert` 14px；`aria-invalid="true"` + `aria-describedby` → 错误文案 id；错误文案容器 `role="alert"` |
| 无障碍 | `<label>`（`VisuallyHidden`）+ `aria-label="GitHub 源地址"`；错误时 `aria-invalid`；加载中 `aria-busy="true"` |

| 状态 | 视觉 |
| --- | --- |
| default | 边框 `--gvh-border-control` |
| hover | 边框 `--gvh-border-strong` |
| active（聚焦） | 边框 `--gvh-brand` + `box-shadow: var(--gvh-focus-ring)`；底色 `--gvh-surface-2` |
| pressed | 不适用（输入框） |
| disabled | `opacity 0.5`，`cursor not-allowed`（源数已达 20 上限时输入框仍可用，提交后才提示） |
| loading | 输入框右侧显示 16px `Spinner`；「加载」按钮 loading 态；`aria-busy="true"`；输入框 `readOnly` |
| error | 见「错误态」 |
| focus-visible | 见 active |

### 6.12 `ui/source/SourceList.tsx`

| 项 | 规格 |
| --- | --- |
| 单项尺寸 | `min-h-[64px]`；内边距 12px；圆角 12px；`display: flex; align-items: center; gap: 12px` |
| 单项结构 | 左：状态指示（16px 图标或 24px 骨架圆点）→ 中：`owner/repo`（14px/20px 600 `--gvh-text`，`truncate`）+ 副行（12px/16px `--gvh-text-muted`：`path · 形态 · N 个视频`，`truncate`；`stale` 时追加「· 数据可能已过期」`--gvh-warning`）→ 右：更多 `IconButton` 44×44（图标 `MoreVertical`） |
| 「全部源」入口 | 位于列表顶部；`min-h-[56px]`；图标 `Layers` 20px + 「全部源」14px + 计数徽标；当前选中时 `aria-current="true"` |
| 更多菜单 | 桌面：下拉菜单（宽 200px，`--gvh-shadow-md`，每项高 40px）；安卓：`BottomSheet`（每项高 48px）。菜单项：重试 / 查看详情 / 复制源链接 / 切换形态（有 `alternatives` 时）/ 删除 |
| 形态切换 | 有 `alternatives` 时，菜单顶部显示「当前形态：JSON」+ 可切换项（每项高 40/48px） |
| 删除 | 触发 `ConfirmDialog`（`danger`） |
| 计数 | 源列表标题右侧显示「N / 20」（`tabular-nums`，12px `--gvh-text-muted`） |
| 无障碍 | `<ul role="list">` + `<li>`；当前源 `aria-current="true"`；更多按钮 `aria-haspopup="menu"` + `aria-expanded`；菜单 `role="menu"` + `role="menuitem"`；错误源 `aria-describedby` → 错误文案 |

| 状态 | 视觉 |
| --- | --- |
| default | 底透明；状态图标按 `loadStatus`：`success` → `CircleCheck` `--gvh-success`；`error` → `CircleAlert` `--gvh-danger`；`idle` → `CircleHelp` `--gvh-text-muted` |
| hover | 底 `--gvh-surface-2` |
| active（当前源） | 底 `--gvh-brand-soft`；左边条 3px `--gvh-brand`；`owner/repo` 文字 `--gvh-brand` |
| pressed | 底 `--gvh-surface-3` + `scale(0.99)` |
| disabled | 不适用（源项始终可操作） |
| loading（`loadStatus='loading'`） | 状态图标替换为 16px `Spinner`；副行显示「加载中…」；`aria-busy="true"` |
| error（`loadStatus='error'`） | 底 `rgba(248,113,113,0.08)`；副行替换为错误文案（12px `--gvh-danger`，最多 2 行）；更多菜单中「重试」置顶 |
| focus-visible | 整项 `box-shadow: var(--gvh-focus-ring-inset)` |

### 6.13 `ui/list/VideoGrid.tsx`

| 项 | 规格 |
| --- | --- |
| 职责 | 虚拟滚动网格（`@tanstack/react-virtual`，`lanes`）+ 滚动位置恢复 |
| 容器 | `position: relative`；高度 = 虚拟列表总高；`data-testid="video-grid"` |
| 行容器 | `position: absolute; top: 0; left: 0; width: 100%; transform: translateY({offset}px)`；行内 `display: grid; grid-template-columns: repeat({lanes}, {cardWidth}px); gap: {gap}px` |
| `overscan` | 动态：`max(1, floor(24 / lanes) - visibleRows)`，保证同时渲染卡片 ≤ 24 张（架构 §9.3） |
| 行高 | 常量（见 §5 表），**不使用** `measureElement` |
| 空/加载/错误 | 分别渲染 `ListStates` 的 `EmptyState` / `ListSkeleton` / `LoadErrorState`（不渲染虚拟列表） |
| 无障碍 | 容器 `role="list"` + `aria-label="视频列表"`；每张卡片 `role="listitem"`（由 `VideoCard` 的 `<article>` 承担）；虚拟滚动下为屏幕阅读器提供 `aria-rowcount` / `aria-rowindex`（可选，v1.0 不强制） |
| 滚动位置 | 卸载前写 `uiStore.listScrollTop`（节流 200ms），挂载后 `scrollToOffset` 恢复 |

### 6.14 `ui/list/VideoCard.tsx`

见 §7（信息层级）与 §7.4（DOM 结构）。尺寸与状态：

| 项 | 规格 |
| --- | --- |
| 尺寸 | 宽 = 网格卡宽；高 = 行高 - gap（桌面 232 / md 212 / 安卓网格 204 / 安卓列表 120） |
| 圆角 | 12px；`overflow: hidden`；底 `--gvh-surface`；边框 1px `--gvh-border` |
| 命中区 | 整卡可点（`button` 铺满），高度 ≥120px，天然满足 ≥44×44 |
| 相邻间距 | 桌面 16px / 其他 12px |
| 无障碍 | `<article role="listitem" data-video-card>` → `<button type="button">`；`aria-label` = `{title}，{duration ? 时长 mm:ss : 时长未知}，{格式}，{状态文案}，来源 {owner}/{repo}`；禁用时 `disabled` + `aria-disabled="true"`；`aria-describedby` 指向状态徽标（当状态非 unknown/playable） |
| 长按（安卓） | `useLongPress(500ms)` → `BottomSheet` 菜单（复制直链 / 复制源链接 / 查看详情 / 重试（仅 link_broken、cors_blocked）） |
| 右键（桌面） | `onContextMenu` → 同菜单（下拉形态） |

| 状态 | 视觉 |
| --- | --- |
| default | 底 `--gvh-surface`；边框 `--gvh-border`；缩略图正常饱和度 |
| hover（仅指针设备） | `translateY(-2px)` + `box-shadow: var(--gvh-shadow-md)` + 边框 `--gvh-border-strong`；缩略图上浮现 40px 圆形播放按钮（`rgba(0,0,0,0.6)` 底 + 白色 `Play` 20px）；标题颜色 → `--gvh-brand` |
| active（当前播放的视频） | 边框 2px `--gvh-brand`；缩略图左上角 8px `Playing` 指示（`--gvh-brand` 圆点 + 「播放中」12px 文字） |
| pressed | `scale(0.98)` + 底 `--gvh-surface-3`；`--gvh-dur-fast` |
| disabled（`link_broken` / `format_incompatible` / `cors_blocked` / `lfs_unavailable`） | 缩略图 `filter: grayscale(0.8) brightness(0.6)`；`cursor: not-allowed`；不响应 hover/pressed；状态徽标可见；**点击不触发任何动作**（长按/右键菜单仍可用，用于「复制直链」） |
| loading（缩略图加载中） | 缩略图区底 `--gvh-surface-2` + shimmer；标题与 meta 正常渲染（不阻塞文字） |
| error（缩略图加载失败） | 缩略图替换为占位封面（见 §7.2）；**不显示破图图标**（AC-31） |
| focus-visible | `box-shadow: var(--gvh-focus-ring-inset)`（整卡内嵌 2px 品牌色环） |

### 6.15 `ui/list/StatusBadge.tsx`

见 §8（6 态规格）。补充：

| 项 | 规格 |
| --- | --- |
| 导出 | `StatusBadge`（状态徽标）/ `FormatBadge`（格式徽标）/ `SampleBadge`（示例徽标）/ `SourceLabel`（来源标识）——均在同一文件（架构 §11.1） |
| 尺寸 | 状态徽标：高 20px，内边距 左右 6px，圆角 4px，12px/16px 500，前置 12px 图标，间距 4px |
| 位置 | 状态徽标：缩略图**右上角**（`top: 6px; right: 6px`）；示例徽标：缩略图**左上角**（`top: 6px; left: 6px`） |
| 文案来源 | 状态文案来自 `errorCatalog.ts` 的 `STATUS_LABELS`（架构 §6.7）；格式文案来自本文件顶部常量 |
| 无障碍 | 状态徽标**不可** `aria-hidden`；文本即状态的可访问替代（PRD §9.3） |

### 6.16 `ui/list/ListStates.tsx`

三个导出：`ListSkeleton` / `EmptyState` / `LoadErrorState`；另含**解析详情面板**（`ParseDetailPanel`，同文件导出，待架构确认是否独立成文件，见 §15 OQ-03）。

#### 6.16.1 `ListSkeleton`

| 项 | 规格 |
| --- | --- |
| 数量 | = `lanes × 3` 行（桌面最多 5×3=15 张；安卓 2×3=6 张；base 1×4=4 张） |
| 单张 | 与真实卡片同尺寸同圆角；缩略图块（底 `--gvh-surface-2`）+ 2 条标题线（高 12px，宽 100% / 70%，间距 8px）+ 1 条 meta 线（高 10px，宽 50%） |
| 动效 | shimmer（1400ms linear）；`prefers-reduced-motion` → 静态 |
| 无障碍 | 容器 `aria-busy="true"` + `aria-label="正在加载视频列表"`；内部骨架 `aria-hidden="true"` |

#### 6.16.2 `EmptyState`

| 项 | 规格 |
| --- | --- |
| 容器 | 居中；`max-w-[320px]`；上下内边距 40px；`text-align: center` |
| 图标 | 48px `--gvh-text-muted` |
| 标题 | 20px/28px 600 `--gvh-text` |
| 描述 | 14px/20px `--gvh-text-secondary`，最多 3 行 |
| 动作 | 1–2 个按钮，纵向堆叠，`gap-2`，每个 `min-w-[160px]` 高 44px |
| 变体 | ① 无源：图标 `FolderPlus`（若无则 `Folder`）+「还没有添加视频源」+「粘贴 GitHub 仓库或文件链接即可开始」+ 动作「添加源」（`primary`）+「加载示例源」（`secondary`）<br>② 源无视频：图标 `Film` +「未找到可播放的视频」+ 前 5 条拒绝原因（12px 列表，最多 5 条，每条 `truncate`）+ 动作「查看解析详情」+「加载示例源」<br>③ 搜索无结果：图标 `SearchX`（若无则 `Search`）+「没有匹配的视频」+「关键词：{query}」+ 动作「清空搜索」<br>④ 筛选无结果：图标 `FilterX`（若无则 `Filter`）+「没有符合筛选条件的视频」+ 动作「重置筛选」 |
| 无障碍 | `role="status"` + `aria-live="polite"`；动作按钮按 `Button` 规则 |

#### 6.16.3 `LoadErrorState`

| 项 | 规格 |
| --- | --- |
| 容器 | 同 `EmptyState` 容器规格 |
| 图标 | 48px `--gvh-danger`（`WifiOff` 用于 E-01；`TriangleAlert` 用于其他；`ServerCrash` 用于 E-00） |
| 标题 | 20px/28px 600（来自 `errorCatalog` 的 `title`） |
| 文案 | 14px/20px `--gvh-text-secondary`（来自 `messageTemplate` 填充后），最多 4 行 |
| 错误码 | 12px `--gvh-text-muted`「错误码 GVH-E-NN」 |
| 动作 | 按 `errorCatalog.actions` 渲染，按钮纵向堆叠：<br>`retry` → 「重试」（`primary`）<br>`load_sample` → 「加载内置示例源」（`secondary`）<br>`copy_diagnostic` → 「复制诊断信息」（`secondary`）<br>`view_detail` → 「查看详情」（`secondary`）<br>`delete_source` → 「删除源」（`danger`）<br>`check_link` → 「检查链接」（`secondary`）<br>`manage_sources` → 「管理源」（`secondary`） |
| 兜底 | 示例源也失败时：展示 `SAMPLE_STATIC_NOTICE` 静态说明文案 + 「复制诊断信息」，**不空白**（AC-63） |
| 无障碍 | `role="alert"`；动作按钮按 `Button` 规则 |

#### 6.16.4 解析详情面板（`ParseDetailPanel`）

| 项 | 规格 |
| --- | --- |
| 用途 | 展示 `rejected[]` 条目与 `warnings`（PRD F-04、AC-15、AC-29） |
| 呈现 | 桌面：居中 Dialog（宽 `min(640px, 100vw - 48px)`，`max-h-[80vh]`）；安卓：`BottomSheet`（`max-h-[85vh]`） |
| 头部 | 标题「解析详情」18px/26px 600；副标题「共 {total} 个条目，{count} 个被跳过，{ignoredCount} 个非视频链接被忽略」12px `--gvh-text-muted`；关闭 `IconButton` 44×44 |
| 主体结构 | ① 警告区（`warnings`，最多 50 条）：每条 13px/18px `--gvh-warning`，前置 `TriangleAlert` 14px，列表项间距 6px<br>② 被跳过条目区（`rejected`）：每条 = 序号徽标（`index`，12px `tabular-nums`，宽 32px）+ `reason`（14px/20px `--gvh-text`，最多 3 行）+ 可折叠「原始数据」（`<details>`，展开后 `<pre>` 纯文本 JSON，`max-h-[160px] overflow-auto`，12px/18px 等宽字体，底 `--gvh-bg`，圆角 8px，内边距 8px） |
| 安全 | `raw` 一律 `JSON.stringify(raw, null, 2)` 后作为**纯文本**渲染（React 文本节点）；**禁止** `innerHTML` / `dangerouslySetInnerHTML`；`raw` 中的 URL 一律纯文本展示，不渲染为 `<a href>`（架构 §10.3） |
| 体积控制 | 单条 `raw` 序列化后超过 2000 字符时截断并追加「…（已截断）」 |
| 空态 | `rejected` 为空时显示「没有被跳过的条目」+ `CircleCheck` 20px `--gvh-success` |
| 无障碍 | `role="dialog"` + `aria-modal="true"` + `aria-labelledby`；`<details>` 原生可访问；`role="alert"` 不需要（面板由用户主动打开） |

### 6.17 `ui/search/SearchBox.tsx`

| 项 | 规格 |
| --- | --- |
| 尺寸 | 桌面（侧栏内）：高 40px，全宽；安卓（`TopBar` 内）：高 44px，`flex-1 min-w-0` |
| 视觉 | 圆角 桌面 8px / 安卓 12px；底 `--gvh-surface-2`；边框 1px `--gvh-border-control`；左 18px `Search` 图标（`--gvh-text-muted`），左内边距 36px；右内边距 4px |
| 清除按钮 | 非空时渲染 `IconButton` 44×44（视觉 32×32 圆角 full，图标 `X` 16px），`aria-label="清空搜索"` |
| 命中计数 | 位于输入框下方（桌面侧栏内）或 `TopBar` 下方标题行内：文字「{hitCount} / {totalCount}」12px `tabular-nums` `--gvh-text-muted`；`aria-live="polite"`（防抖后更新，避免逐字符播报） |
| 快捷键提示 | 桌面端在输入框右侧（清除按钮位置）显示 `kbd` 提示「`/`」（宽 20px 高 20px，圆角 4px，底 `--gvh-surface-3`，字 12px）；输入框非空时让位给清除按钮；安卓端不渲染 |
| 输入属性 | `type="search"`、`role="searchbox"`、`inputMode="search"`、`enterKeyHint="search"`、`autoCapitalize="off"`、`autoCorrect="off"`、`spellCheck={false}`、`maxLength={100}` |
| 防抖 | `query` 立即受控；`debouncedQuery` 延迟 200ms 参与计算 |
| 无障碍 | `<search>` 包裹或 `role="search"`；`aria-label="搜索视频"`；`aria-describedby` → 命中计数 id；清空后焦点回到输入框 |

| 状态 | 视觉 |
| --- | --- |
| default | 边框 `--gvh-border-control` |
| hover | 边框 `--gvh-border-strong` |
| active（聚焦） | 边框 `--gvh-brand` + 焦点环 |
| pressed | 不适用 |
| disabled | `opacity 0.5` |
| loading | 不适用（搜索为本地计算，无 loading 态） |
| error | 不适用 |
| focus-visible | 见 active |

### 6.18 `ui/filter/FilterPanel.tsx`（含 `FilterChips`）

#### 6.18.1 `FilterPanel`

| 项 | 规格 |
| --- | --- |
| 呈现 | 桌面：`Sidebar` 内折叠面板（每维一个 `<details>`，标题行高 40px，展开后选项区）；安卓：`BottomSheet`（标题「筛选」，高 ≤85vh，底部固定「重置全部」+「查看 {N} 个结果」双按钮） |
| 五个维度 | ① 源（多选 Checkbox 列表，每项 `owner/repo` + 计数）② 标签（多选，前 30 个按出现次数降序 + 「更多」展开剩余）③ 格式（多选：MP4 / WebM / HLS / 其他）④ 状态（单选 Radio：全部 / 仅可播放 / 仅失效）⑤ 时长（单选 Radio：全部 / <1 分钟 / 1–5 分钟 / 5–20 分钟 / >20 分钟） |
| 选项行尺寸 | 桌面：高 36px；安卓：高 **48px**（命中区）；`gap` 0；整行可点（`label` 包裹） |
| Checkbox / Radio | 视觉 18×18（圆角 4px / full），命中区由整行承担；选中色 `--gvh-brand`；未选中边框 `--gvh-border-control` |
| 「更多」 | 标签 >30 个时显示「更多（+{N}）」文字按钮（高 36/44px），点击展开剩余标签 |
| 「重置全部」 | 面板底部；`ghost` 变体；仅 `isFilterActive` 时可用（否则 `disabled`） |
| 计数 | 每个维度标题右侧显示已选数量徽标（如「标签 2」） |
| 无障碍 | 每维度用 `<fieldset>` + `<legend>`；Checkbox 用原生 `<input type="checkbox">`；Radio 用原生 `<input type="radio">`；折叠面板 `aria-expanded`；抽屉形态 `role="dialog"` + `aria-modal="true"` |

| 状态 | 视觉 |
| --- | --- |
| default | 选项文字 `--gvh-text-secondary` |
| hover | 选项行底 `--gvh-surface-2` |
| active（已选） | 选项行底 `--gvh-brand-soft`；文字 `--gvh-text`；Checkbox/Radio 填充 `--gvh-brand` |
| pressed | 选项行底 `--gvh-surface-3` |
| disabled | 选项 `opacity 0.4`（如某格式在当前列表中数量为 0） |
| loading | 标签选项区显示 5 条骨架（每条高 36/48px） |
| error | 不适用 |
| focus-visible | 选项行 `box-shadow: var(--gvh-focus-ring-inset)` |

#### 6.18.2 `FilterChips`

| 项 | 规格 |
| --- | --- |
| 位置 | 列表区标题行下方（桌面与安卓同位置） |
| 尺寸 | 视觉高 32px；内边距 左 12px 右 4px；圆角 9999px；**命中区 44px**（上下各 6px 透明外扩，用 `py-[6px]` 包裹层实现）；`gap-2`（8px） |
| 结构 | 文字（13px/18px `--gvh-text`）+ 移除 `IconButton`（视觉 24×24，命中 44×44，图标 `X` 14px，`aria-label="移除筛选：{label}"`） |
| 底色 | `--gvh-surface-2`；边框 1px `--gvh-border-control` |
| 「重置全部」 | 位于 chips 末尾；`ghost` 变体文字按钮，13px `--gvh-brand`；命中区 44px |
| 换行 | `flex-wrap`（不横向滚动） |
| 无障碍 | 容器 `role="list"` + `aria-label="已应用的筛选"`；每个 chip `role="listitem"` |

| 状态 | 视觉 |
| --- | --- |
| default | 见上 |
| hover | 底 `--gvh-surface-3` |
| pressed | `scale(0.96)` |
| disabled | 不适用 |
| loading | 不适用 |
| error | 不适用 |
| focus-visible | 移除按钮 `box-shadow: var(--gvh-focus-ring)` |

### 6.19 `ui/player/PlayerHost.tsx`

| 项 | 规格 |
| --- | --- |
| 全局唯一 | **只渲染一次**（D-07）；跨断点与旋转永不卸载 |
| 桌面呈现 | 右侧常驻面板：`lg:w-[480px] xl:w-[560px] md:w-[400px]`；`shrink-0`；`h-full`；`overflow-y-auto`；左边 1px `--gvh-border`；`box-shadow: var(--gvh-shadow-player)` |
| 安卓呈现 | `view === 'player'` 时 `fixed inset-0 z-[40] bg-black overflow-y-auto`；否则 `hidden`（CSS 隐藏，不卸载） |
| 无视频时（桌面） | 占位：居中；图标 `PlayCircle` 48px `--gvh-text-muted`；文案「选择一个视频开始播放」16px/24px `--gvh-text-secondary`；副文案「或先添加一个 GitHub 视频源」14px `--gvh-text-muted` |
| 结构 | 视频区（`VideoElement` + `PlayerControls`）→ 错误条（条件）→ 信息区（标题/meta/tags/操作/描述/快捷键） |
| 信息区 | 桌面：内边距 16px；标题 20px/28px 600；meta 12px；tags chips；操作按钮组（3 个 `secondary`，高 40px，`gap-2`）；描述 14px/20px，最多 6 行 |
| 快捷键提示区 | 仅桌面：信息区底部折叠块「键盘快捷键」，展开后为 2 列网格（每格：`kbd` 标签 + 说明文字，13px），默认折叠 |
| 无障碍 | `<section aria-label="播放器">`；视频区 `aria-label="视频播放器"`；无视频占位 `role="status"` |

### 6.20 `ui/player/VideoElement.tsx`

| 项 | 规格 |
| --- | --- |
| 元素 | `<video>`（**全局唯一实例**） |
| 属性 | `playsInline`（必须）、`preload="metadata"`、**无** `autoPlay`、**无** `crossOrigin`（D-08）、`controls={false}`（使用自研控制条） |
| 尺寸 | 桌面：宽 100%，`aspect-video`；安卓竖屏：宽 100%，`aspect-video`；横屏：宽 100%，高 `min(100vw×9/16, 100dvh)`；`object-fit: contain`；背景 `#000000` |
| 触摸 | 视频画面区域 `touch-action: none`（禁双击缩放 + 允许自实现手势）；控制条区域 `touch-action: manipulation` |
| 双击全屏 | `pointerup` + 300ms 窗口内两次点击判定（不用 `dblclick`）；判定成功后调用 `toggleFullscreen()` |
| 单击画面 | 切换控制条显隐（播放中）/ 播放暂停（已暂停时） |
| 字幕挂载点 | 预留 `children` 插槽（v2.0 挂 `<track>`）；**v1.0 不渲染任何 `<track>`** |
| 缓冲指示 | `waiting` 事件 → 视频区中央 40px `Spinner`（白）+ `aria-live="polite"` 文本「缓冲中」 |
| 「点击播放」态 | `play()` 被 `NotAllowedError` 拒绝时：视频区中央显示 64px 圆形播放按钮（`rgba(0,0,0,0.6)` 底 + 白色 `Play` 28px），`aria-label="点击播放"`；不报错（PRD R-12） |
| 无障碍 | `aria-label="{title}"`；不设 `aria-hidden` |

### 6.21 `ui/player/PlayerControls.tsx`

见 §9（完整规格）。摘要：

| 项 | 规格 |
| --- | --- |
| 尺寸 | 控制条容器高 48px（含上下内边距各 2px）；按钮 44×44；进度条视觉高 4px、命中区 44px |
| 布局 | 进度条独占一行（贴容器上沿，左右各 12px 内边距）；按钮行在下 |
| 无障碍 | 进度条 `role="slider"` + `aria-valuemin/max/now/valuetext` + `aria-label="播放进度"` + `tabIndex={0}`；所有按钮有 `aria-label`；倍速按钮 `aria-haspopup` + `aria-expanded`；错误条 `role="alert"` |
| 自动隐藏 | 见 §9.5 |

### 6.22 `ui/settings/SettingsView.tsx`

| 项 | 规格 |
| --- | --- |
| 呈现 | 安卓「我的」页 / 桌面 `Sidebar` 底部入口打开的整页视图（`React.lazy`） |
| 结构 | ① 页头「我的」24px/32px 700 → ② 「数据」区块：「已保存 {N} / 20 个源」+「清除本地数据」（`danger`，触发 `ConfirmDialog`）→ ③ 「示例源」区块：「加载示例源」按钮（2 个示例源各一个）→ ④ 「支持的格式」区块：静态列表（MP4(H.264/AAC) ✅、WebM(VP8/VP9) ✅、HLS(m3u8) ✅（需 CORS）、H.265/HEVC ❌、AV1 ❌、FLV ❌、RTMP ❌、加密 HLS ❌）→ ⑤ 「关于」区块：免责声明（纯文本）、「本应用不提供下载功能」声明（Q-13）、「本应用仅解析公开 GitHub 配置，不存储、不分发视频内容」→ ⑥ 「诊断」区块：「复制诊断信息」按钮 |
| 尺寸 | 桌面：内容宽 `max-w-[640px]`，内边距 24px；安卓：内边距 16px，底部留白 `calc(56px + var(--safe-bottom) + 16px)` |
| 区块 | 每区块 `<section aria-labelledby>`；区块标题 12px/16px 500 `--gvh-text-muted` 大写；区块间距 24px；区块内项间距 12px |
| 无障碍 | 「支持的格式」用 `<ul>`；✅/❌ 用图标 `CircleCheck` / `CircleX` + `VisuallyHidden` 文本「支持」/「不支持」 |
| 安全 | 免责声明与所有文案为纯文本；不渲染任何外链为可点击 `<a>`（如需提供 GitHub 仓库链接，仅对通过校验的 https URL 渲染并加 `rel="noopener noreferrer nofollow" target="_blank"`） |

### 6.23 待架构确认的组件

| 组件 | 现状 | 本文档处理方式 | 登记 |
| --- | --- | --- | --- |
| `TopBar` | 架构 §5.2 结构图中出现 `<TopBar />`，但 §11.1 文件树未列出 | 本文档按「`MobileLayout.tsx` 内部子组件（不单独成文件）」处理，规格见 §4.1 | §15 OQ-01 |
| `SourceDetailDialog` | 架构 §9.1 提到「`SourceDetailDialog` 随 `SourceList` 懒加载」，但 §11.1 未列出 | 本文档按「`SourceList.tsx` 内部子组件」处理；规格：居中 Dialog（桌面）/ `BottomSheet`（安卓），展示 `owner/repo/ref/path/形态/视频数/最近加载时间/错误详情`，动作：复制源链接 / 重试 / 删除 | §15 OQ-01 |
| `ParseDetailPanel` | 架构未定义；PRD F-04/AC-15/AC-29 需要 | 本文档按「`ListStates.tsx` 同文件导出」处理，规格见 §6.16.4 | §15 OQ-03 |
| `FilterChips` | 架构 §11.1 注释「`FilterPanel.tsx` … + FilterChips」，未单独成文件 | 本文档按「`FilterPanel.tsx` 同文件导出」处理，规格见 §6.18.2 | 无（架构已明确同文件） |

---

## 7. 视频卡片信息层级

### 7.1 元素清单与优先级

| 优先级 | 元素 | 位置 | 尺寸/样式 | 何时渲染 |
| --- | --- | --- | --- | --- |
| 1 | **缩略图** | 卡片顶部，贴边 | `aspect-video`；`object-fit: cover`；圆角上 12px；`loading="lazy"` `decoding="async"` `referrerpolicy="no-referrer"`；`width`/`height` 属性固定避免 CLS | 始终（失败时替换为占位封面） |
| 2 | **标题** | 缩略图下方 | 14px/20px 600 `--gvh-text`；`line-clamp-2`；`overflow-wrap: anywhere`（长 URL 不断行溢出） | 始终（纯文本） |
| 3 | **状态徽标** | 缩略图右上角（`top: 6px; right: 6px`） | 高 20px，12px/16px 500，前置 12px 图标 | 仅 `status ∈ {link_broken, format_incompatible, cors_blocked, lfs_unavailable}` |
| 4 | **时长角标** | 缩略图右下角（`bottom: 6px; right: 6px`） | 高 20px，内边距 左右 6px，圆角 4px，底 `rgba(0,0,0,0.75)`，字 11px/16px 500 `#ffffff` `tabular-nums`；格式 `mm:ss` / `hh:mm:ss` | 仅 `duration !== null` |
| 5 | **示例徽标** | 缩略图左上角（`top: 6px; left: 6px`） | 高 20px，底 `--gvh-brand-soft`，字 12px `--gvh-brand`，前置 12px `Sparkles` 图标，文案「示例」 | 仅 `source.isSample === true` |
| 6 | **格式徽标** | meta 行首位 | 高 20px，底 `--gvh-neutral-soft`，字 12px/16px 500 `--gvh-text-secondary`，大写（`MP4`/`WEBM`/`HLS`/`OGG`/`MOV`/`MKV`/`未知`） | 始终 |
| 7 | **标签** | meta 行（格式徽标之后） | 13px/18px `--gvh-text-muted`；最多 3 个，用 ` · ` 连接；超出显示 `+N`；整体 `truncate` | `tags.length > 0` |
| 8 | **来源标识** | meta 行末位（独立行，安卓网格）或 meta 行末（桌面） | 12px/16px `--gvh-text-muted`，`truncate`，格式 `owner/repo` | 始终（「全部源」视图下尤为必要） |

**冲突消解规则（同一角位冲突时）**

| 角位 | 可能冲突 | 规则 |
| --- | --- | --- |
| 右上 | 状态徽标 | 状态徽标独占；不与其他元素共享 |
| 右下 | 时长角标 | 时长角标独占；`duration === null` 时不渲染（不留空位） |
| 左上 | 示例徽标 / 「播放中」指示 | 「播放中」指示（`active` 态）优先，示例徽标下移到底部左角（`bottom: 6px; left: 6px`） |
| 左下 | 示例徽标（降级时） / hover 播放按钮 | hover 播放按钮居中（不占角位）；示例徽标在左下 |

**meta 行排布**

- 桌面（卡宽 240–248px）：格式徽标 + ` · ` + 标签（`truncate`）在第一行；来源标识在第二行（12px）。两行合计 16+16 = 32px。
- 安卓网格（卡宽 162–200px）：格式徽标 + 标签在第一行；来源标识在第二行。
- 安卓列表（横向卡片）：格式徽标 + 标签第一行；来源标识第二行；正文宽 156–164px。

### 7.2 占位封面

| 项 | 规格 |
| --- | --- |
| 触发 | `thumbnail === null` **或** `<img>` 触发 `onError` |
| 视觉 | 纯 CSS 绘制，零额外请求：`background: linear-gradient(135deg, var(--gvh-thumb-placeholder-from), var(--gvh-thumb-placeholder-to))`；中央显示标题首字（1 个字符，24px/32px 700 `--gvh-text-muted`，大写，取 `title.trim()[0]`，若为空白或非字母数字则用 `Film` 图标 24px） |
| 实现约束 | **不新增 DOM 节点**：`<img>` 保持挂载但 `visibility: hidden`，占位内容通过缩略图容器的 `::after` + `content: attr(data-initial)` 绘制 |
| 降级 | 首字不可用时（`title` 为空）→ 只显示渐变 + `Film` 图标（用 `data-placeholder="icon"` 切换 CSS） |
| 无障碍 | 占位封面 `aria-hidden="true"`（标题已在下方以文本呈现） |
| 硬约束 | **绝不显示破图图标**（AC-31） |

### 7.3 失效卡的视觉降级

| 项 | 规格 |
| --- | --- |
| 缩略图 | `filter: grayscale(0.8) brightness(0.6)` |
| 标题 | 颜色降为 `--gvh-text-secondary`（仍满足 8.8:1） |
| 状态徽标 | 按 §8 渲染（这是唯一的高饱和元素，尺寸小，不刺眼） |
| 播放按钮 | `disabled` + `aria-disabled="true"` + `cursor: not-allowed`；hover 不显示播放按钮浮层 |
| 整卡 | 仍可长按/右键（用于「复制直链」）；不响应左键/单击 |
| 边框 | 保持 `--gvh-border`（不加红框，避免列表视觉噪音） |

### 7.4 DOM 结构（≤12 个元素节点，架构 §9.3）

```html
<article role="listitem" data-video-card>                    <!-- 1 -->
  <button type="button" aria-label="…" aria-describedby="…">  <!-- 2 -->
    <div class="thumb" data-initial="第">                     <!-- 3 -->
      <img loading="lazy" decoding="async" referrerpolicy="no-referrer"
           width="248" height="140" alt="" />                 <!-- 4 -->
      <span class="duration">14:35</span>                     <!-- 5  条件：duration !== null -->
      <span class="status">链接失效</span>                    <!-- 6  条件：异常态 -->
      <span class="sample">示例</span>                        <!-- 7  条件：isSample -->
    </div>
    <h3 class="title">第 2 课：CSS 布局（Flexbox 与 Grid）</h3>  <!-- 8 -->
    <div class="meta">                                        <!-- 9 -->
      <span class="fmt">MP4</span>                            <!-- 10 -->
      <span class="tags">基础教程 · CSS</span>                 <!-- 11 条件：tags.length > 0 -->
      <span class="src">owner/repo</span>                     <!-- 12 -->
    </div>
  </button>
</article>
```

**节点预算校验**：最大 12 个元素节点（当 `duration`、`status`、`sample`、`tags` 同时存在时）。典型态（无状态徽标、无示例徽标）= 10 个节点。文本节点不计入。

**预算约束**：
- 「播放中」指示、hover 播放按钮、占位封面首字 **不新增元素节点**，全部用 CSS 伪元素（`::before` / `::after`）实现。
- 标签超过 3 个时，`+N` 与标签文本合并在同一个 `<span class="tags">` 内（`基础教程 · CSS · HTML +2`），不增加节点。
- 卡片内**不渲染**任何 `<a href>`（URL 一律纯文本，防伪造与误点）。

---

## 8. 状态徽标 6 态视觉规格

> 文案来源统一为 `src/error/errorCatalog.ts` 的 `STATUS_LABELS`（架构 §6.7）；本表给出视觉与交互规格。

| status | 文案 | 图标（lucide） | 文字色 | 底色 | 边框 | 卡片是否渲染徽标 | 播放按钮 | 卡片缩略图降级 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `unknown` | 未验证 | `CircleHelp` | `--gvh-info` `#60a5fa` | `--gvh-info-soft` `rgba(96,165,250,0.16)` | 无 | **否**（默认态，避免视觉噪音） | 可用 | 否 |
| `playable` | 可播放 | `CircleCheck` | `--gvh-success` `#34d399` | `--gvh-success-soft` `rgba(52,211,153,0.16)` | 无 | **否**（默认态） | 可用 | 否 |
| `link_broken` | 链接失效 | `Link2Off` | `--gvh-danger` `#f87171` | `--gvh-danger-soft` `rgba(248,113,113,0.16)` | 无 | **是** | **禁用** | 是 |
| `format_incompatible` | 格式不兼容 | `Ban` | `--gvh-warning` `#fbbf24` | `--gvh-warning-soft` `rgba(251,191,36,0.16)` | 无 | **是** | **禁用** | 是 |
| `cors_blocked` | 跨域受限 | `ShieldAlert` | `--gvh-warning` `#fbbf24` | `--gvh-warning-soft` `rgba(251,191,36,0.16)` | 无 | **是** | **禁用** | 是 |
| `lfs_unavailable` | LFS 不可播 | `CloudOff` | `--gvh-text-secondary` `#a3b1c6` | `--gvh-neutral-soft` `rgba(148,163,184,0.16)` | 无 | **是** | **禁用** | 是 |

### 8.1 徽标尺寸与位置

| 项 | 规格 |
| --- | --- |
| 高 | 20px |
| 内边距 | 左右 6px |
| 圆角 | 4px |
| 文字 | 12px/16px 500，`white-space: nowrap` |
| 图标 | 12px，与文字间距 4px |
| 位置（卡片） | 缩略图右上角，`top: 6px; right: 6px`；`z-index: 1` |
| 位置（播放页信息区） | meta 行首位（所有 6 态均渲染，含 `unknown` / `playable`） |
| 位置（源列表项） | 不使用（源列表用 `loadStatus` 图标，见 §6.12） |
| 文字溢出 | 文案长度上限 6 个汉字（最长「格式不兼容」），不截断 |

### 8.2 「禁用播放按钮」的具体落地

| 项 | 规格 |
| --- | --- |
| DOM | `<button type="button" disabled aria-disabled="true" aria-describedby="{statusBadgeId}">` |
| 光标 | `cursor: not-allowed` |
| 视觉 | 缩略图降级（§7.3）；hover 不出现播放按钮浮层；标题降为 `--gvh-text-secondary` |
| 交互 | 左键/单击不触发任何动作；**长按（安卓）与右键（桌面）仍可用**，菜单含「复制直链」「复制源链接」「查看详情」；`link_broken` 与 `cors_blocked` 额外提供「重试」 |
| 键盘 | 按钮 `disabled` 时不可聚焦；键盘用户通过长按菜单的等价入口——**卡片额外提供一个仅键盘/读屏可见的「更多操作」按钮**（`VisuallyHidden` 样式的 44×44 按钮，聚焦时可见），保证键盘可达（PRD §9.3）<br>⚠️ 这会占用第 13 个节点。**取舍**：为满足 DOM ≤12 预算，「更多操作」按钮仅在卡片获得键盘焦点时渲染（`:focus-within` 触发条件渲染），常态不占节点 |
| 读屏 | `aria-label` 含状态文案（「…，链接失效」）；`aria-describedby` 指向状态徽标元素 |

### 8.3 状态文案与错误码的对应

| status | 对应错误码 | 用户可见错误文案（来自 `errorCatalog`，卡片上不显示，仅在 Toast/错误条/详情中显示） |
| --- | --- | --- |
| `unknown` | — | — |
| `playable` | — | — |
| `link_broken` | `GVH-E-10` | 视频链接已失效（HTTP {status}） |
| `format_incompatible` | `GVH-E-12` | 当前设备不支持该视频格式（{container}），建议改用 MP4(H.264) 或 WebM |
| `cors_blocked` | `GVH-E-11` | 该视频受跨域限制，无法在线播放 |
| `lfs_unavailable` | `GVH-E-15` | 该文件通过 Git LFS 存储，无法直接播放 |

---

## 9. 错误与空态视觉表达

### 9.1 播放器内错误条

| 项 | 规格 |
| --- | --- |
| 位置 | 播放器视频区**底部**，控制条**上方**（控制条显示时错误条上移 48px；控制条隐藏时错误条贴底） |
| 尺寸 | 宽 `100%`；`min-h-[48px]`；内边距 8px 12px；`padding-bottom: calc(8px + var(--safe-bottom))`（全屏时） |
| 视觉 | 底 `rgba(127,29,29,0.92)`（深红，保证白字对比度 ≥7:1）；左边条 4px `--gvh-danger`；顶部 1px `rgba(248,113,113,0.4)` |
| 结构 | 左：`CircleAlert` 20px `#fecaca` → 中：文案（14px/20px `#ffffff`，最多 2 行 `line-clamp-2`）→ 右：动作按钮组 |
| 动作按钮 | `retry` → 「重试」（底 `--gvh-danger-strong`，字 `#ffffff`，高 44px，最小宽 72px）；`copy_url` → 「复制直链」（底 `rgba(255,255,255,0.14)`，字 `#ffffff`，高 44px）；`copy_diagnostic` → 「复制诊断信息」（同上） |
| 动作间距 | 8px |
| 出现/消失 | 出现：`opacity 0→1` + `translateY(8px)→0`，`--gvh-dur-base`；消失：反向 |
| 重试中 | 「重试」按钮 loading 态（16px `Spinner` + `aria-busy="true"`），按钮宽度锁定不抖动 |
| 无障碍 | `role="alert"` + `aria-live="assertive"`；按钮按 `Button` 规则；`Esc` 不关闭错误条（需用户处理或播放恢复） |
| 自动重试 | `GVH-E-13`（播放出错）时先自动重试 1 次；自动重试期间错误条显示「正在重试…」（`aria-live="polite"`），失败后显示完整错误条 |
| 保留进度 | 错误条出现时**不卸载** `<video>`、不清空 `currentTime`；「重试」从 `resumeTime` 继续（AC-60） |

### 9.2 Toast

见 §6.2。补充呈现规则：

| 规则 | 规格 |
| --- | --- |
| 最多 3 条 | 第 4 条进入时移除最旧的一条（`aria-live` 区域只保留 3 条） |
| 去重 | 同一 `code` + 同一 `videoId` 的 Toast 在 3 秒内不重复推送 |
| 位置避让 | 桌面：右上（不遮挡侧栏导航与列表顶部 chips 行——chips 行在列表区左侧，Toast 在视口右上，1440px 下不重叠；1024–1279px 下 Toast 宽 360px 位于右上，可能覆盖列表区右上角 1 张卡片，**可接受**，因 Toast 4–8s 自动消失且可手动关闭）<br>安卓列表页：顶部居中（`TopBar` 下方 8px），不遮挡 `BottomNav`<br>安卓播放页：顶部居中（`safe-top + 8px`），**不遮挡**底部控制条与左上返回按钮（Toast 居中且宽 ≤420px；360px 视口下 Toast 宽 336px，返回按钮在左上 44×44，Toast 顶部 8px 起、返回按钮顶部 `safe-top+8px` 起 → **会重叠**。**修正**：播放页 Toast 位置改为 `top: calc(var(--safe-top) + 60px)`（返回按钮下方），确保不遮挡） |
| severity 视觉 | `info`：左边条 3px `--gvh-info`，图标 `Info`<br>`warning`：左边条 3px `--gvh-warning`，图标 `TriangleAlert`<br>`error`：左边条 3px `--gvh-danger`，图标 `CircleAlert` |
| 不遮挡原则 | Toast 容器 `pointer-events: none`；单条 `pointer-events: auto`；Toast **不得**使用模态遮罩（PRD §8.2.6） |

### 9.3 列表错误态（`LoadErrorState`）

见 §6.16.3。补充：

| 场景 | 视觉 |
| --- | --- |
| 源加载失败（列表区） | 列表区整块替换为 `LoadErrorState`；`Sidebar` / `BottomNav` / `TopBar` 保持可用；已加载的其他源不受影响（切到其他源可正常浏览） |
| 单个源失败（源列表项） | 项内联错误态（§6.12 error 态）；列表区**不**替换为错误态（若当前源是失败源，则列表区显示该源的错误态 + 「重试」+「加载内置示例源」） |
| 限流降级（`stale`） | 列表区顶部显示 40px 高的信息条：底 `--gvh-warning-soft`，左边条 3px `--gvh-warning`，图标 `TriangleAlert` 16px，文案「数据可能已过期（GitHub 访问受限）」12px/16px，右侧「重试」文字按钮（命中 44px）；`role="status"` |
| 局部条目失败 | **不**替换列表；仅卡片状态徽标 + 首次发生时 1 条 Toast（`GVH-E-07` / `GVH-E-10` / `GVH-E-11` / `GVH-E-12` / `GVH-E-15`） |

### 9.4 空态

见 §6.16.2。补充：

| 场景 | 图标 | 标题 | 描述 | 动作 |
| --- | --- | --- | --- | --- |
| 首次访问（无源） | `FolderPlus` / `Folder` | 还没有添加视频源 | 粘贴 GitHub 仓库或文件链接即可开始 | 「添加源」（`primary`）+「加载示例源」（`secondary`） |
| 源已加载但 `videos.length === 0` | `Film` | 未找到可播放的视频 | 列出前 5 条 `rejected[].reason`（12px，最多 5 条，每条 `truncate`） | 「查看解析详情」（`secondary`）+「加载示例源」（`secondary`） |
| 搜索无结果 | `SearchX` / `Search` | 没有匹配的视频 | 关键词：{query}（纯文本） | 「清空搜索」（`primary`） |
| 筛选无结果 | `FilterX` / `Filter` | 没有符合筛选条件的视频 | 已应用 {N} 个筛选条件 | 「重置筛选」（`primary`） |
| 「全部源」视图下无成功源 | `Layers` | 还没有可用的源 | 现有源均加载失败 | 「管理源」（`primary`）+「加载示例源」（`secondary`） |

### 9.5 解析详情面板

见 §6.16.4。

### 9.6 错误呈现位置决策表

| 错误码 | 呈现位置 | 组件 |
| --- | --- | --- |
| `GVH-E-00` | Toast（全局兜底）+ 根级 ErrorBoundary（渲染异常时） | `ToastHost` / `ErrorBoundary` |
| `GVH-E-01` / `GVH-E-02` | 源列表项内联 + 列表区错误态 | `SourceList` / `ListStates.LoadErrorState` |
| `GVH-E-03` | 源列表项内联 + 列表区顶部 `stale` 信息条 | `SourceList` / `VideoGrid` 顶部条 |
| `GVH-E-04` / `GVH-E-05` | 源列表项内联 + 列表区错误态 | 同上 |
| `GVH-E-06` / `GVH-E-08` | 源列表项内联 + 列表区错误态（含「查看详情」→ 解析详情面板） | 同上 |
| `GVH-E-07` | Toast（warning） | `ToastHost` |
| `GVH-E-09` | 卡片状态徽标（`format_incompatible`）+ Toast（首次） | `StatusBadge` / `ToastHost` |
| `GVH-E-10` / `GVH-E-11` / `GVH-E-12` / `GVH-E-15` | 卡片状态徽标 + Toast（首次发生） | `StatusBadge` / `ToastHost` |
| `GVH-E-13` | 播放器错误条 | `PlayerControls` |
| `GVH-E-14` | 源列表项内联 + 列表区错误态 | `SourceList` / `ListStates` |
| `GVH-E-16` | 列表区空态（变体②） | `ListStates.EmptyState` |
| `GVH-E-17` / `GVH-E-18` / `GVH-E-19` | Toast | `ToastHost` |
| `GVH-E-20` | `SourceInput` 输入框错误态（inline） | `SourceInput` |

---

## 10. 播放控制条规格

### 10.1 布局（桌面端）

```
┌──────────────────────────────────────────────────────────────────────┐
│  （视频画面）                                                         │
│                                                                      │
│  ░░░░░░░░░░░░░░░░░░░░░░░ 渐变遮罩（0 → rgba(0,0,0,0.8)）░░░░░░░░░░  │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ ━━━━━━━━━━━━━━━━━━━━━━━━●─────────────────────────────────────── │ │  进度条：视觉 4px，命中区 44px
│ │ ▶/⏸   🔊 ━━━━●──   00:12 / 14:35              1× ▾    ⛶        │ │  按钮行 44px
│ └──────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘
   容器：高 48px + 进度条命中区；左右内边距 12px；底 padding-bottom 4px
```

| 元素 | 尺寸 | 位置 | 无障碍 |
| --- | --- | --- | --- |
| 渐变遮罩 | 高 96px（从控制条顶部向上 48px 起算），`linear-gradient(to top, rgba(0,0,0,0.8), transparent)` | 控制条上方 | `aria-hidden="true"` |
| 进度条 | 视觉高 4px（hover/focus/拖拽时 6px）；圆角 full；**命中区高 44px**（`::before` 上下各 20px 扩展）；左右各 12px 内边距 | 控制条第一行 | `role="slider"` `tabIndex={0}` `aria-label="播放进度"` `aria-valuemin={0}` `aria-valuemax={duration}` `aria-valuenow={currentTime}` `aria-valuetext="{mm:ss} / {mm:ss}"` |
| 进度条轨道 | 底 `rgba(255,255,255,0.24)` | — | — |
| 进度条缓冲段 | 底 `rgba(255,255,255,0.45)` | — | — |
| 进度条已播放段 | 底 `--gvh-brand` `#5b9dff` | — | — |
| 进度条滑块 | 圆 12px（桌面 hover/focus 时显示；拖拽中 16px）；白 `#ffffff`；`box-shadow: 0 1px 4px rgba(0,0,0,0.5)` | 已播放段末端 | — |
| 播放/暂停 | 44×44；图标 `Play` / `Pause` 22px 白 | 按钮行最左 | `aria-label="播放"` / `"暂停"`；`aria-keyshortcuts="Space K"`（桌面） |
| 静音 | 44×44；图标 `Volume2`（>0）/ `Volume1`（<0.5）/ `VolumeX`（静音）22px 白 | 播放键右侧 8px | `aria-label="静音"` / `"取消静音"`；`aria-pressed={muted}`；`aria-keyshortcuts="M"` |
| 音量滑块 | 宽 80px；视觉高 4px；命中区 24px（桌面，指针设备）；圆角 full；滑块 12px | 静音键右侧 4px | `role="slider"` `aria-label="音量"` `aria-valuemin={0}` `aria-valuemax={100}` `aria-valuenow={volume×100}` `aria-valuetext="{N}%"` |
| 时间显示 | 12px/16px 500 白 `tabular-nums`；格式 `{current} / {duration}`；`min-w-[96px]`（避免宽度抖动）；未知时 `--:-- / --:--` | 音量滑块右侧 12px | 文本节点；同时由进度条 `aria-valuetext` 覆盖 |
| 倍速 | 44×44 按钮；显示「1×」14px/20px 600 白 + `ChevronDown` 14px | 按钮行右侧（距全屏键 8px） | `aria-label="播放速度，当前 1 倍"`；`aria-haspopup="menu"`；`aria-expanded`；`aria-keyshortcuts` 无 |
| 倍速菜单（桌面） | 下拉：宽 120px；6 项（0.5×/0.75×/1×/1.25×/1.5×/2×），每项高 40px；当前项 `aria-checked="true"` + `CircleCheck` 16px `--gvh-brand`；底 `--gvh-surface-2`；`--gvh-shadow-md`；圆角 12px | 倍速按钮上方 8px | `role="menu"` + `role="menuitemradio"` + `aria-checked` |
| 全屏 | 44×44；图标 `Maximize` / `Minimize` 22px 白 | 按钮行最右 | `aria-label="进入全屏"` / `"退出全屏"`；`aria-keyshortcuts="F"` |

### 10.2 布局（安卓端）

```
┌──────────────────────────────────────┐
│  （视频画面）                         │
│  ░░░░ 渐变遮罩 ░░░░                  │
│ ┌──────────────────────────────────┐ │
│ │ ━━━━━━━━━━━━●─────────────────── │ │  进度条：视觉 4px，命中区 44px
│ │ ▶/⏸  00:12 / 14:35      1×   ⛶  │ │  按钮行 44px
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
   无音量滑块（系统音量键负责）；倍速用 BottomSheet
```

| 差异项 | 桌面端 | 安卓端 |
| --- | --- | --- |
| 音量 | 静音按钮 + 80px 滑块 | **仅静音按钮**（无滑块，PRD §7.3：系统音量键负责音量） |
| 倍速 | 下拉菜单（每项 40px） | **`BottomSheet`**：标题「播放速度」，6 个选项每项 **48px** 高，当前项 `CircleCheck` + `--gvh-brand` + `aria-checked="true"`；底部留 `safe-bottom` |
| 时间显示 | `min-w-[96px]` | `min-w-[88px]`；12px |
| 进度条滑块 | 12px（拖拽 16px） | 14px（拖拽 18px）；**常显**（不依赖 hover） |
| 进度条命中区 | 44px | 44px |
| 快捷键提示 | 按钮 `title` + `aria-keyshortcuts` + 信息区折叠块 | 无（不显示任何快捷键提示） |
| 安全区 | 无 | `padding-left: var(--safe-left)`、`padding-right: var(--safe-right)`、`padding-bottom: var(--safe-bottom)` |
| 控制条高度 | 48px | 48px |

### 10.3 状态规格

| 元素 | 状态 | 视觉 |
| --- | --- | --- |
| 播放/暂停 | default | 图标白 22px，底透明 |
| | hover（桌面） | 底 `rgba(255,255,255,0.16)`，圆角 full |
| | pressed | 底 `rgba(255,255,255,0.28)` + `scale(0.94)` |
| | disabled | 无（播放键在无视频时整个控制条不渲染） |
| | loading（缓冲中） | 图标替换为 22px `Spinner`（白）；`aria-busy="true"`；`aria-label="缓冲中"` |
| | focus-visible | `box-shadow: 0 0 0 2px rgba(0,0,0,0.6), 0 0 0 4px #5b9dff` |
| 进度条 | default | 轨道 + 缓冲段 + 已播放段 + 滑块（安卓常显 / 桌面 hover 或 focus 时显） |
| | hover（桌面） | 视觉高 4→6px；滑块显示 |
| | focus-visible | 视觉高 6px；滑块显示；外环 `0 0 0 2px #5b9dff`（滑块上） |
| | dragging | 视觉高 6px；滑块 16px（安卓 18px）；时间显示跟随拖拽位置（`aria-valuetext` 实时更新）；控制条不自动隐藏 |
| | disabled（时长未知） | 轨道 `rgba(255,255,255,0.12)`；无滑块；`aria-disabled="true"`；`tabIndex={-1}`；时间显示 `--:-- / --:--`（AC-43，不得出现 `NaN`） |
| 静音/音量 | default / hover / pressed / focus-visible | 同播放键规则 |
| | active（`aria-pressed="true"` 静音） | 图标 `VolumeX`；音量滑块轨道降为 `rgba(255,255,255,0.24)`、滑块半透明 |
| 倍速 | default | 「1×」+ `ChevronDown` |
| | hover / pressed | 同播放键规则 |
| | active（菜单展开） | 底 `rgba(255,255,255,0.28)`；`aria-expanded="true"` |
| | focus-visible | 同播放键 |
| 全屏 | default / hover / pressed / focus-visible | 同播放键；全屏态图标换 `Minimize` |
| 时间显示 | 时长未知 | `--:-- / --:--`；宽度锁定不抖动 |
| | 直播/无时长 | 显示 `00:12 / --:--` |

### 10.4 键盘操作（进度条）

| 按键 | 动作 | 步长 |
| --- | --- | --- |
| `←` / `→` | 后退 / 前进 | 5 秒 |
| `Home` / `End` | 跳到开头 / 结尾 | — |
| `PageUp` / `PageDown` | 后退 / 前进 | 30 秒 |
| `↑` / `↓` | 音量 ±10%（在进度条聚焦时不改变进度） | — |

> 全局快捷键（`←`/`→` 5s、`↑`/`↓` 音量）在进度条聚焦时与进度条自身处理冲突。**规则**：进度条聚焦时，`←`/`→` 由进度条处理（`event.stopPropagation()`），`↑`/`↓` 仍由全局处理（音量）。

### 10.5 控制条自动隐藏规则

| 条件 | 行为 |
| --- | --- |
| 播放中 + 3 秒无操作（无指针移动、无触摸、无键盘操作） | 控制条 `opacity: 0` + `pointer-events: none`；过渡 `--gvh-dur-base` |
| 播放中 + 指针移动 / 触摸 / 键盘操作 | 立即显示；重置 3 秒计时 |
| 暂停 | **始终显示**（不隐藏） |
| 缓冲中（`waiting`） | 始终显示 |
| 错误条可见 | 始终显示 |
| 拖拽进度条中 | 始终显示；拖拽结束后重新计时 |
| 倍速菜单 / 抽屉打开 | 始终显示（抽屉打开时控制条保持可见） |
| 全屏态 + 隐藏 | 鼠标光标同步隐藏（`cursor: none`） |
| 隐藏时保留 | 底部保留 2px 已播放进度指示条（`aria-hidden="true"`），让用户知道播放位置 |
| 视频未开始播放（`readyState < 2`） | 始终显示 |
| `prefers-reduced-motion` | 显隐改为瞬时切换（无 `opacity` 过渡），隐藏规则不变 |
| 读屏/键盘 | 键盘 `Tab` 进入控制条时强制显示（`:focus-within`） |

---

## 11. 手势与快捷键的可视反馈

### 11.1 安卓手势

| 手势 | 触发区域 | 判定 | 视觉反馈 | 无障碍等价 |
| --- | --- | --- | --- | --- |
| 单击画面 | 视频区（`touch-action: none`） | `pointerup` 单次 | 播放中 → 切换控制条显隐；已暂停 → 显示控制条并开始播放 | 控制条按钮 / 全局快捷键 |
| 双击画面 | 视频区（`touch-action: none`） | `pointerup` 300ms 窗口内 2 次 | 切换全屏；同时控制条闪现 1.5s 后按规则隐藏；全屏切换瞬间画面有 320ms `opacity` 过渡（reduced-motion 时无过渡） | 全屏按钮 |
| 长按卡片 | `VideoCard` 整卡 | `useLongPress(500ms)`；移动 > 10px 取消 | ① 按下 0–500ms：卡片 `scale(0.98)` + 底 `--gvh-surface-3` + 缩略图轻微变暗（`brightness(0.85)`）<br>② 500ms 达成：卡片回弹 `scale(1.0)` + `BottomSheet` 菜单从底部滑入（`--gvh-dur-slow`）+ 遮罩淡入<br>③ 未达成即抬起：恢复 default，视为普通单击 | 右键菜单（桌面）/ 键盘「更多操作」按钮 / 播放页操作按钮组 |
| 长按菜单项 | `BottomSheet` 菜单项 | `pointerup` | 菜单项高 48px；pressed 态底 `--gvh-surface-3`；点击后菜单关闭（`--gvh-dur-base`）+ Toast 反馈（「已复制直链」） | 同上 |
| 下滑关闭抽屉 | `BottomSheet` 把手与头部 | 拖动 > 80px 或速度 > 0.5px/ms | 抽屉跟手 `translateY`；遮罩透明度随拖动距离线性降低；松手达标则滑出，否则回弹（`--gvh-dur-base`） | 关闭按钮 / `Esc`（外接键盘） |
| 拖拽进度条 | 进度条命中区（44px） | `pointerdown` + `pointermove` | 视觉高 4→6px；滑块 14→18px；时间显示实时跟随；松手后 `seek` | 进度条键盘操作（§10.4） |
| 滑动列表 | 列表区 | 原生滚动 | 无自定义反馈；`overscroll-behavior: contain` 阻止滚动穿透 | 键盘 `PageUp`/`PageDown`（列表聚焦时） |
| 双指缩放 | 全局 | 原生 | **不禁用**（PRD §7.5 禁止 `user-scalable=no`）；仅视频区 `touch-action: none` 禁用 | — |

**长按的取消条件**：手指移动 > 10px、`pointercancel`、第二个手指按下、`visibilitychange` → 取消并恢复 default 态。

**长按与滚动的冲突处理**：列表纵向滚动开始（`pointermove` 纵向位移 > 10px）时立即取消长按计时。

### 11.2 桌面端快捷键的可视反馈

| 按键 | 动作 | 可视反馈 |
| --- | --- | --- |
| `Space` / `K` | 播放 / 暂停 | ① 播放键图标即时切换（`--gvh-dur-instant`）② 视频区中央闪现 56px 圆形状态图标（`Play` / `Pause`，`rgba(0,0,0,0.6)` 底，白图标 28px），显示 600ms 后淡出（`--gvh-dur-base`）③ 控制条强制显示并重置 3 秒计时 |
| `←` / `→` | 快退 / 快进 5s | ① 进度条已播放段与滑块即时移动 ② 视频区中央闪现「« 5s」/「5s »」提示（14px/20px 600 白，`rgba(0,0,0,0.6)` 圆角 8px 内边距 6px 12px），600ms 后淡出 ③ 时间显示同步更新 |
| `↑` / `↓` | 音量 +10% / -10% | ① 音量滑块位置更新 ② 视频区中央闪现音量提示（图标 `Volume2`/`Volume1`/`VolumeX` + 「{N}%」），600ms 后淡出 ③ 音量滑块强制显示 2s |
| `M` | 静音切换 | ① 静音键图标切换 + `aria-pressed` ② 中央闪现 `VolumeX` / `Volume2` 图标提示，600ms 后淡出 |
| `F` | 全屏切换 | ① 全屏键图标 `Maximize` ↔ `Minimize` ② 全屏切换过渡 320ms（reduced-motion 时瞬时）③ 控制条显示并重置计时 |
| `/` | 聚焦搜索框 | ① 搜索框获得焦点并显示焦点环 ② 搜索框内已有文本时全选 ③ 桌面端 `kbd` 提示「`/`」在聚焦时隐藏 |
| `Esc` | 退出全屏 / 关闭抽屉 / 关闭对话框（优先级：对话框 > 抽屉 > 全屏） | ① 对应浮层关闭并把焦点还给触发元素 ② 若关闭的是对话框/抽屉，无额外提示 |

**快捷键提示的呈现方式（桌面端）**

| 位置 | 形式 |
| --- | --- |
| 控制条按钮 | `title` 属性（如「播放/暂停（空格或 K）」）+ `aria-keyshortcuts="Space K"` |
| `Sidebar` 搜索框 | 输入框右侧 `kbd` 提示「`/`」（空值时显示，非空时让位给清除按钮） |
| 播放器信息区 | 底部折叠块「键盘快捷键」（默认折叠），展开为 2 列网格：每格 `kbd`（宽 ≥24px 高 24px，圆角 4px，底 `--gvh-surface-3`，字 12px `--gvh-text`，边框 1px `--gvh-border-control`）+ 说明（13px/18px `--gvh-text-secondary`）。8 条：空格/K 播放暂停、←/→ 快退快进 5 秒、↑/↓ 音量、M 静音、F 全屏、`/` 搜索、Esc 退出/关闭 |
| 首次使用提示 | 首次播放视频时推送 1 条 info Toast：「提示：按空格播放/暂停，按 F 全屏，按 / 搜索」（仅桌面端，仅首次，`localStorage` 记录已提示，`gvh.ui.v1`） |
| 安卓端 | **不显示任何快捷键提示**（v1.0 不做外接键盘适配） |

**快捷键不触发的条件**（架构 §5.10）：`event.target` 为 `INPUT` / `TEXTAREA` / `SELECT` / `isContentEditable`；`Space` 在 `BUTTON` 聚焦时不触发全局播放。

---

## 12. 图标清单

> 全部来自 `lucide-react@^0.460.0`（架构 §2.3），按需具名导入（`import { Play } from 'lucide-react'`），Vite tree-shake。
> 若 0.460 中某些图标为旧名，表中同时给出旧名别名（旧名以 `（旧名：Xxx）` 标注）。
> **禁止**使用 `Download`、`Share2`、`Heart`、`MessageSquare`（v1.0 无下载/分享/收藏/评论功能，避免暗示不存在的能力）。

| 用途 | 图标名 | 尺寸 | 出现位置 |
| --- | --- | --- | --- |
| 播放 | `Play` | 22 / 20 / 28 | 控制条、卡片 hover 浮层、「点击播放」态、中央提示 |
| 暂停 | `Pause` | 22 / 28 | 控制条、中央提示 |
| 音量高 | `Volume2` | 22 / 20 | 控制条（volume > 0.5）、中央提示 |
| 音量低 | `Volume1` | 22 | 控制条（0 < volume ≤ 0.5） |
| 静音 | `VolumeX` | 22 / 20 | 控制条（muted）、中央提示 |
| 进入全屏 | `Maximize` | 22 | 控制条 |
| 退出全屏 | `Minimize` | 22 | 控制条（全屏态） |
| 搜索 | `Search` | 18 / 20 | `SearchBox`、空态变体③ |
| 搜索无结果 | `SearchX`（旧名：`SearchX`） | 48 | 空态变体③ |
| 清除/关闭 | `X` | 16 / 20 / 22 | 搜索清除、Toast 关闭、抽屉关闭、chips 移除 |
| 筛选 | `Filter` | 20 | `TopBar`（安卓）、筛选面板标题、空态变体④ |
| 筛选无结果 | `FilterX` | 48 | 空态变体④ |
| 网格视图 | `LayoutGrid` | 20 / 22 | `TopBar` 切换、`BottomNav`「列表」 |
| 列表视图 | `Rows3`（旧名：`List`） | 20 | `TopBar` 切换 |
| 返回 | `ArrowLeft` | 22 | 播放页返回按钮 |
| 展开 | `ChevronDown` | 14 / 20 | 倍速按钮、筛选折叠区 |
| 收起 | `ChevronUp` | 20 | 横屏「展开详情」 |
| 左/右 | `ChevronLeft` / `ChevronRight` | 20 | 侧栏折叠、分页（无） |
| 更多操作 | `MoreVertical` | 20 | `SourceList` 项菜单、卡片键盘「更多操作」 |
| 添加 | `Plus` | 20 | `TopBar`「添加源」、空态 |
| 复制 | `Copy` | 18 / 20 | 复制直链 / 复制源链接 / 复制诊断信息 |
| 链接 | `Link2` | 18 | 复制直链 |
| 链接失效 | `Link2Off` | 12 / 20 / 48 | `StatusBadge`（`link_broken`）、空态 |
| 重试 | `RefreshCw` | 18 / 20 | 错误态动作、源列表菜单 |
| 删除 | `Trash2` | 18 / 20 | 源列表菜单、设置页 |
| 警告 | `TriangleAlert`（旧名：`AlertTriangle`） | 14 / 20 / 40 / 48 | Toast（warning）、`stale` 信息条、错误态 |
| 错误 | `CircleAlert`（旧名：`AlertCircle`） | 14 / 20 / 40 / 48 | Toast（error）、播放器错误条、`SourceInput` 错误态、`SourceList` 错误态 |
| 信息 | `Info` | 20 | Toast（info） |
| 成功 | `CircleCheck`（旧名：`CheckCircle2`） | 12 / 16 / 20 / 48 | `StatusBadge`（`playable`）、倍速当前项、源列表成功态、解析详情空态 |
| 不支持 | `CircleX`（旧名：`XCircle`） | 16 | 设置页「支持的格式」 |
| 禁止 | `Ban` | 12 / 20 | `StatusBadge`（`format_incompatible`） |
| 未验证 | `CircleHelp`（旧名：`HelpCircle`） | 12 / 16 / 20 | `StatusBadge`（`unknown`）、源列表 idle 态 |
| 跨域 | `ShieldAlert` | 12 / 20 | `StatusBadge`（`cors_blocked`） |
| LFS | `CloudOff` | 12 / 20 | `StatusBadge`（`lfs_unavailable`） |
| 加载 | `Loader2` | 16 / 22 / 24 / 40 | `Spinner`（全部尺寸） |
| 视频 | `Film` | 24 / 48 | 占位封面（无首字时）、空态变体② |
| 视频文件 | `FileVideo` | 20 | 格式徽标（可选前置） |
| 文件夹/源 | `Folder` | 22 / 48 | `BottomNav`「源」、空态变体① |
| 添加文件夹 | `FolderPlus` | 48 | 空态变体①（无则用 `Folder`） |
| 聚合 | `Layers` | 20 / 48 | 「全部源」入口、空态变体⑤ |
| 用户/我的 | `User` | 22 | `BottomNav`「我的」 |
| 设置 | `Settings` | 20 | `Sidebar` 底部入口 |
| GitHub | `Github` | 20 | 品牌头（可选） |
| 时长 | `Clock` | 14 | 播放页 meta（可选前置） |
| 标签 | `Tag` | 14 | 筛选面板「标签」维度标题 |
| 播放列表 | `ListVideo` | 20 | 源列表形态标识（M3U） |
| JSON 文件 | `FileJson` | 20 | 源列表形态标识（JSON） |
| Markdown | `FileText` | 20 | 源列表形态标识（Markdown） |
| 目录 | `Folder` | 20 | 源列表形态标识（目录） |
| 速度 | `Gauge` | 14 | 倍速抽屉标题 |
| 滑块 | `SlidersHorizontal` | 20 | 筛选面板标题（安卓抽屉） |
| 快捷键 | `Keyboard` | 20 | 播放器信息区「键盘快捷键」折叠块标题 |
| 播放占位 | `PlayCircle`（旧名：`PlayCircle`） | 48 | 播放器面板无视频占位 |
| 离线 | `WifiOff` | 40 / 48 | 错误态（`GVH-E-01`） |
| 服务异常 | `ServerCrash` | 48 | 根级 ErrorBoundary |
| 面板收起 | `PanelLeftClose` | 20 | `Sidebar` 折叠按钮 |
| 面板展开 | `PanelLeftOpen` | 20 | `Sidebar` 展开按钮 |
| 示例 | `Sparkles` | 12 | `SampleBadge` |
| 诊断 | `Bug` | 18 | 复制诊断信息（可选前置） |
| 锁 | `Lock` | 16 | 设置页「仅支持公开仓库」声明（可选前置） |
| 地球 | `Globe` | 16 | 设置页「仅支持公开仓库」声明（可选前置） |
| 勾选 | `Check` | 16 | Checkbox 选中标记（若自绘） |

**图标通用规格**

| 项 | 规格 |
| --- | --- |
| `stroke-width` | 2（默认）；12px 小图标用 2.25 以保证辨识度 |
| 颜色 | 继承 `currentColor`（不硬编码颜色） |
| `aria-hidden` | 纯装饰图标一律 `aria-hidden="true"`；承载语义的图标（状态徽标）由相邻文本提供可访问名称 |
| 尺寸来源 | 统一用 Tailwind `w-{n} h-{n}`（`w-3`=12px、`w-3.5`=14px、`w-4`=16px、`w-5`=20px、`w-5.5`=22px、`w-6`=24px、`w-7`=28px、`w-10`=40px、`w-12`=48px） |
| 缺图标降级 | 若某图标在 0.460 中不存在，用表中给出的备选图标；不得引入其他图标库 |

---

## 13. 可访问性检查表

> QA 的 `tests/e2e/a11y.spec.ts` 直接据此断言（架构 §11.1）。

### 13.1 对比度

| # | 检查项 | 要求 | 实测/目标值 | 验证方式 |
| --- | --- | --- | --- | --- |
| A1 | 正文文字 vs 背景 | ≥ 4.5:1 | `--gvh-text` on `--gvh-bg` = 17.5:1；on `--gvh-surface` = 16.4:1 | axe-core `color-contrast` |
| A2 | 次要文字 vs 背景 | ≥ 4.5:1 | `--gvh-text-secondary` = 8.8:1（bg）/ 8.2:1（surface） | axe-core |
| A3 | 弱化文字 vs 背景 | ≥ 4.5:1 | `--gvh-text-muted` = 5.5:1（bg）/ 5.1:1（surface） | axe-core |
| A4 | 大字（≥18px 或 ≥14px 粗体） | ≥ 3:1 | 全部文本令牌均 ≥ 5:1 | axe-core |
| A5 | 交互控件边框 | ≥ 3:1 | `--gvh-border-control` = 3.55:1 vs bg | 手动测量 |
| A6 | 焦点环 | ≥ 3:1 | `--gvh-brand` 外环 = 7.0:1 vs bg | 手动测量 |
| A7 | 语义色文字（徽标） | ≥ 4.5:1 | success 9.97:1、warning 11.5:1、danger 6.9:1、info 7.5:1 | axe-core |
| A8 | 按钮文字 vs 按钮底 | ≥ 4.5:1 | `#ffffff` on `--gvh-brand-strong` = 5.17:1；on `--gvh-danger-strong` = 4.83:1 | axe-core |
| A9 | 播放器控制条图标 vs 遮罩 | ≥ 3:1 | 白图标 on `rgba(0,0,0,0.8)` 遮罩 ≥ 15:1 | 手动测量 |
| A10 | 播放器错误条文字 | ≥ 4.5:1 | `#ffffff` on `rgba(127,29,29,0.92)` ≈ 7.4:1 | axe-core |
| A11 | 禁用态元素 | 不适用（WCAG 豁免） | `opacity 0.4` 导致的低对比度不计入 | — |
| A12 | 缩略图上的角标文字 | ≥ 4.5:1 | `#ffffff` on `rgba(0,0,0,0.75)` ≈ 10:1 | 手动测量 |

### 13.2 焦点与键盘

| # | 检查项 | 要求 |
| --- | --- | --- |
| B1 | 焦点可见 | 所有可聚焦元素 `:focus-visible` 显示 `--gvh-focus-ring`（2px 外环 + 2px 内描边），不得 `outline: none` 后无替代 |
| B2 | 焦点环不被裁切 | 焦点环不被 `overflow: hidden` 裁切；容器内元素用 `--gvh-focus-ring-inset` |
| B3 | Tab 顺序 | 顺序符合视觉顺序（桌面：侧栏 → 列表 → 播放器；安卓：TopBar → 列表 → BottomNav） |
| B4 | 无键盘陷阱 | 抽屉/对话框内焦点循环，但 `Esc` 始终可退出 |
| B5 | 全流程键盘可达 | 「添加源 → 浏览 → 播放 → 搜索 → 筛选」可仅用键盘完成（AC-85） |
| B6 | 播放控制键盘可达 | 播放/暂停、进度、音量、倍速、全屏均有键盘路径；进度条支持方向键/Home/End/PageUp/PageDown |
| B7 | 快捷键不劫持输入 | 输入框聚焦时全部快捷键不触发（AC-77）；`Space` 在按钮聚焦时不触发全局播放 |
| B8 | 焦点还原 | 抽屉/对话框/菜单关闭后焦点回到触发元素 |
| B9 | 破坏性操作默认焦点 | `ConfirmDialog` 打开时焦点在「取消」按钮 |
| B10 | 禁用卡片键盘可达 | 禁用播放的卡片仍可通过键盘「更多操作」按钮访问「复制直链」等动作 |
| B11 | 跳过导航 | 提供 `VisuallyHidden` 的「跳到视频列表」链接（`SkipLink`），聚焦时可见 |

### 13.3 语义化与 ARIA

| # | 检查项 | 要求 |
| --- | --- | --- |
| C1 | 地标标签 | 使用 `<nav>`（BottomNav/侧栏导航）、`<main>`（列表区）、`<aside>`（Sidebar）、`<section>`（播放器/设置区块）、`<search>` 或 `role="search"`（搜索） |
| C2 | 标题层级 | 每页有且仅有一个 `<h1>`；层级连续不跳级（h1 → h2 → h3）；卡片标题用 `<h3>` |
| C3 | 按钮语义 | 可点击元素一律 `<button type="button">`，不得用 `<div onClick>` |
| C4 | 可访问名称 | 每个交互元素有非空可访问名称；图标按钮必须有 `aria-label`（AC-87） |
| C5 | 进度条 | `role="slider"` + `aria-valuemin` + `aria-valuemax` + `aria-valuenow` + `aria-valuetext`（AC-87） |
| C6 | 音量滑块 | 同 C5，`aria-valuetext="{N}%"` |
| C7 | 开关型按钮 | `aria-pressed`（静音、列表/网格切换） |
| C8 | 展开型控件 | `aria-expanded` + `aria-controls`（侧栏折叠、筛选折叠区、倍速菜单） |
| C9 | 当前项 | `BottomNav` 当前项 `aria-current="page"`；`SourceList` 当前源 `aria-current="true"` |
| C10 | 状态通知 | Toast 容器 `aria-live="polite"`；错误条与错误态 `role="alert"`；命中计数 `aria-live="polite"`；Spinner `role="status"` |
| C11 | 加载态 | 骨架屏容器 `aria-busy="true"` + `aria-label`；按钮 loading 时 `aria-busy="true"` |
| C12 | 对话框 | `role="alertdialog"`（ConfirmDialog）/ `role="dialog"`（BottomSheet、解析详情）+ `aria-modal="true"` + `aria-labelledby` + `aria-describedby` |
| C13 | 菜单 | `role="menu"` + `role="menuitem"` / `role="menuitemradio"` + `aria-checked` |
| C14 | 状态徽标 | **不可** `aria-hidden`；文本即状态的可访问替代 |
| C15 | 装饰元素 | 纯装饰图标/分隔线/骨架块 `aria-hidden="true"` |
| C16 | 列表语义 | `VideoGrid` `role="list"` + 卡片 `role="listitem"` |
| C17 | 表单 | `SourceInput` / `SearchBox` 有 `<label>`（可为 `VisuallyHidden`）；错误时 `aria-invalid` + `aria-describedby` |
| C18 | 视频元素 | `<video>` 有 `aria-label="{title}"`；不设 `aria-hidden` |

### 13.4 动效与触摸

| # | 检查项 | 要求 |
| --- | --- | --- |
| D1 | `prefers-reduced-motion` | 所有 `--gvh-dur-*` → `0.01ms`；骨架屏无 shimmer；卡片 hover 不位移；Spinner 改脉冲；控制条显隐瞬时（AC-95） |
| D2 | 无自动播放 | 无 `autoPlay`；播放必须由用户手势触发 |
| D3 | 无强制闪烁 | 无每秒 >3 次的闪烁（WCAG 2.3.1） |
| D4 | 触摸目标尺寸 | 所有可点击元素命中区 ≥ 44×44 CSS px（AC-75）；E2E 遍历 `[role="button"], button, a, [role="slider"], [role="menuitem"]` 断言 `getBoundingClientRect()` |
| D5 | 相邻目标间距 | 相邻可点元素间距 ≥ 8px |
| D6 | 不禁用缩放 | 无 `user-scalable=no` / `maximum-scale=1`（PRD §7.5） |
| D7 | 触摸延迟 | `html { touch-action: manipulation }` |
| D8 | 视频区手势 | 视频画面 `touch-action: none`；控制条 `touch-action: manipulation` |

### 13.5 其他

| # | 检查项 | 要求 |
| --- | --- | --- |
| E1 | 最小字号 | 安卓端正文 ≥ 14px（PRD §7.5）；11px 仅用于角标/进度条时间等辅助信息 |
| E2 | 文本缩放 | `text-size-adjust: 100%`；200% 缩放下不破版（列表区可横向滚动兜底） |
| E3 | 语言属性 | `<html lang="zh-CN">` |
| E4 | 页面标题 | `<title>` 随视图变化（列表「GitHub Video Hub」/ 播放页「{title} — GitHub Video Hub」） |
| E5 | 无障碍声明 | 设置页「关于」区块包含无障碍说明（支持键盘操作、支持屏幕阅读器、已知限制） |

---

## 14. 实现提示（Tailwind class 建议）

> 以下为**建议**，非强制。工程师可直接落地，也可等价替换。前提：Tailwind 配置已按架构 §5.1 定义 `screens`（xs/sm/md/lg）与 `spacing.touch = 44px`、`spacing.nav = 56px`。

### 14.1 令牌接入

```js
// tailwind.config.js —— theme.extend 片段（建议）
colors: {
  bg: 'var(--gvh-bg)',
  surface: { DEFAULT: 'var(--gvh-surface)', 2: 'var(--gvh-surface-2)', 3: 'var(--gvh-surface-3)' },
  border: { DEFAULT: 'var(--gvh-border)', control: 'var(--gvh-border-control)', strong: 'var(--gvh-border-strong)' },
  text: { DEFAULT: 'var(--gvh-text)', secondary: 'var(--gvh-text-secondary)', muted: 'var(--gvh-text-muted)' },
  brand: { DEFAULT: 'var(--gvh-brand)', strong: 'var(--gvh-brand-strong)', hover: 'var(--gvh-brand-hover)', pressed: 'var(--gvh-brand-pressed)', soft: 'var(--gvh-brand-soft)' },
  success: 'var(--gvh-success)', warning: 'var(--gvh-warning)', danger: 'var(--gvh-danger)', info: 'var(--gvh-info)',
},
borderRadius: { xs: '4px', sm: '6px', md: '8px', lg: '12px', xl: '16px' },
boxShadow: { sm: 'var(--gvh-shadow-sm)', md: 'var(--gvh-shadow-md)', lg: 'var(--gvh-shadow-lg)', focus: 'var(--gvh-focus-ring)', 'focus-inset': 'var(--gvh-focus-ring-inset)' },
transitionDuration: { fast: '120ms', base: '200ms', slow: '320ms' },
transitionTimingFunction: { standard: 'cubic-bezier(0.2,0,0,1)', decelerate: 'cubic-bezier(0,0,0.2,1)', accelerate: 'cubic-bezier(0.4,0,1,1)' },
```

### 14.2 关键组件 class 建议

| 组件 | 建议 class |
| --- | --- |
| `AppShell` 根 | `h-dvh overflow-hidden bg-bg text-text md:flex md:flex-row flex flex-col` |
| `Sidebar`（lg） | `hidden md:flex md:w-[64px] lg:w-[264px] shrink-0 h-full overflow-y-auto bg-surface border-r border-border p-4 flex-col gap-5` |
| `Sidebar`（md 折叠） | `md:w-[64px] lg:w-[264px]`；展开浮层：`md:absolute md:inset-y-0 md:left-0 md:z-[30] md:w-[264px] md:shadow-lg` |
| `<main>` 列表区 | `flex-1 min-w-0 md:overflow-y-auto md:px-6 md:pb-6 px-3 pb-[calc(56px+var(--safe-bottom)+16px)] overscroll-contain` |
| `TopBar` | `md:hidden sticky top-0 z-[10] flex items-center gap-2 h-[56px] pt-[var(--safe-top)] px-3 bg-bg border-b border-border` |
| `BottomNav` | `md:hidden fixed bottom-0 inset-x-0 z-[20] flex h-[56px] pb-[var(--safe-bottom)] bg-surface border-t border-border max-h-[479px]:hidden` |
| `BottomNav` 项 | `flex-1 min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-xs aria-[current=page]:text-brand aria-[current=page]:border-t-2 aria-[current=page]:border-brand` |
| `IconButton` | `inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-text-secondary hover:bg-surface-3 hover:text-text active:scale-[0.94] disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:shadow-focus transition duration-fast` |
| `Button` primary | `inline-flex items-center justify-center gap-2 min-w-[44px] h-[44px] md:h-[40px] px-4 rounded-lg bg-brand-strong text-white font-semibold text-sm hover:bg-brand-hover active:bg-brand-pressed active:scale-[0.98] disabled:opacity-40 focus-visible:outline-none focus-visible:shadow-focus transition duration-fast` |
| `Button` secondary | `… bg-transparent border border-border-control text-text hover:bg-surface-2 hover:border-border-strong active:bg-surface-3 …` |
| `Button` danger | `… bg-[var(--gvh-danger-strong)] text-white hover:bg-[#b91c1c] active:bg-[#991b1b] …` |
| `SearchBox` 输入框 | `w-full min-w-0 h-[44px] md:h-[40px] pl-9 pr-1 rounded-lg md:rounded-md bg-surface-2 border border-border-control text-sm text-text placeholder:text-text-muted hover:border-border-strong focus:border-brand focus:outline-none focus:shadow-focus` |
| `VideoCard` 根 | `group relative w-full h-full rounded-lg bg-surface border border-border overflow-hidden text-left transition duration-base [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-md [@media(hover:hover)]:hover:border-border-strong active:scale-[0.98] active:bg-surface-3 focus-within:shadow-focus-inset disabled:cursor-not-allowed` |
| `VideoCard` 缩略图容器 | `relative aspect-video w-full overflow-hidden bg-surface-2` |
| `VideoCard` `<img>` | `h-full w-full object-cover [filter:none] group-disabled:grayscale-[0.8] group-disabled:brightness-[0.6]` |
| `VideoCard` 占位封面 | 容器加 `data-initial` + CSS：`[data-initial]::after{content:attr(data-initial);position:absolute;inset:0;display:grid;place-items:center;font-size:24px;font-weight:700;color:var(--gvh-text-muted);background:linear-gradient(135deg,var(--gvh-thumb-placeholder-from),var(--gvh-thumb-placeholder-to))}` |
| `VideoCard` 时长角标 | `absolute bottom-1.5 right-1.5 h-5 px-1.5 rounded-xs bg-black/75 text-white text-[11px] leading-4 font-medium tabular-nums` |
| `VideoCard` 状态徽标 | `absolute top-1.5 right-1.5 h-5 px-1.5 rounded-xs inline-flex items-center gap-1 text-xs font-medium` + 按状态加底色/文字色 class |
| `VideoCard` 标题 | `mt-2.5 px-2.5 text-sm leading-5 font-semibold text-text line-clamp-2 [overflow-wrap:anywhere] group-disabled:text-text-secondary` |
| `VideoCard` meta | `mt-1 px-2.5 pb-2.5 flex flex-col gap-1 text-xs leading-4 text-text-muted` |
| `VideoGrid` 行 | `absolute left-0 top-0 w-full grid gap-3 md:gap-3 lg:gap-4` + 内联 `gridTemplateColumns` / `transform` |
| `ListSkeleton` 块 | `rounded-lg bg-surface-2 animate-[shimmer_1400ms_linear_infinite] motion-reduce:animate-none` |
| `ToastHost` 容器 | `fixed z-[50] pointer-events-none flex flex-col gap-2 top-[calc(var(--safe-top)+64px)] inset-x-3 mx-auto max-w-[420px] md:top-4 md:right-4 md:left-auto md:mx-0 md:max-w-[360px]` |
| `Toast` 单条 | `pointer-events-auto min-h-[56px] p-3 px-4 rounded-lg bg-surface-2 border border-border-control shadow-lg flex items-start gap-3 border-l-[3px] data-[severity=error]:border-l-danger data-[severity=warning]:border-l-warning data-[severity=info]:border-l-info` |
| `BottomSheet` | `fixed inset-x-0 bottom-0 z-[60] max-h-[85vh] flex flex-col rounded-t-xl bg-surface-2 shadow-lg pb-[calc(var(--safe-bottom)+16px)]` |
| `BottomSheet` 把手 | `mx-auto mt-2 h-1 w-8 rounded-full bg-surface-3 relative before:absolute before:-inset-x-6 before:-inset-y-5 before:content-['']` |
| `ConfirmDialog` | `fixed inset-0 z-[70] grid place-items-center p-4 bg-[var(--gvh-scrim)]` + 面板 `w-[min(400px,100vw-32px)] rounded-xl bg-surface-2 p-6 shadow-lg` |
| `PlayerHost`（桌面） | `hidden md:flex md:w-[400px] lg:w-[480px] xl:w-[560px] shrink-0 h-full flex-col overflow-y-auto border-l border-border shadow-[var(--gvh-shadow-player)]` |
| `PlayerHost`（安卓播放页） | `fixed inset-0 z-[40] flex flex-col overflow-y-auto bg-black pb-[calc(var(--safe-bottom)+24px)]` |
| `VideoElement` | `w-full aspect-video max-h-[479px]:h-[min(calc(100vw*9/16),100dvh)] bg-black object-contain [touch-action:none]` |
| `PlayerControls` 容器 | `absolute inset-x-0 bottom-0 z-[80] flex flex-col px-3 pb-1 pt-8 bg-gradient-to-t from-black/80 to-transparent [touch-action:manipulation] transition-opacity duration-base data-[hidden=true]:opacity-0 data-[hidden=true]:pointer-events-none` |
| 进度条 | `relative h-1 w-full rounded-full bg-white/25 before:absolute before:-inset-y-5 before:inset-x-0 before:content-[''] hover:h-1.5 focus-visible:h-1.5 focus-visible:outline-none` |
| 控制条按钮 | `inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-white hover:bg-white/15 active:bg-white/25 active:scale-[0.94] focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_rgba(0,0,0,0.6),0_0_0_4px_#5b9dff]` |
| 播放器错误条 | `absolute inset-x-0 bottom-12 z-[80] min-h-[48px] px-3 py-2 flex items-center gap-2 bg-[rgba(127,29,29,0.92)] border-l-4 border-l-danger text-white text-sm` |
| `SourceInput` 输入框 | `w-full min-w-0 h-[44px] md:h-[40px] px-3 pr-1 rounded-lg md:rounded-md bg-surface-2 border border-border-control text-sm text-text placeholder:text-text-muted aria-[invalid=true]:border-danger aria-[invalid=true]:bg-[rgba(248,113,113,0.08)] focus:border-brand focus:outline-none focus:shadow-focus` |
| `SourceList` 项 | `flex min-h-[64px] items-center gap-3 p-3 rounded-lg hover:bg-surface-2 active:bg-surface-3 aria-[current=true]:bg-brand-soft aria-[current=true]:border-l-[3px] aria-[current=true]:border-l-brand focus-visible:shadow-focus-inset` |
| `FilterChips` chip | `inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full bg-surface-2 border border-border-control text-[13px] leading-[18px] text-text hover:bg-surface-3 active:scale-[0.96]` + 外层 `py-1.5`（使命中区达 44px） |

### 14.3 关键 CSS 片段建议（`src/index.css`）

```css
/* 焦点环统一（避免逐组件重复） */
:focus-visible { outline: none; box-shadow: var(--gvh-focus-ring); }

/* 触摸与滚动 */
html { touch-action: manipulation; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { overscroll-behavior-y: none; }

/* 桌面滚动条 */
@media (min-width: 900px) {
  * { scrollbar-width: thin; scrollbar-color: var(--gvh-surface-3) transparent; }
  *::-webkit-scrollbar { width: 8px; height: 8px; }
  *::-webkit-scrollbar-thumb { background: var(--gvh-surface-3); border-radius: 4px; }
  *::-webkit-scrollbar-track { background: transparent; }
}
/* 安卓隐藏滚动条 */
@media (max-width: 899px) {
  * { scrollbar-width: none; }
  *::-webkit-scrollbar { display: none; }
}

/* 骨架屏 shimmer */
@keyframes gvh-shimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }

/* 动效偏好 */
@media (prefers-reduced-motion: reduce) {
  :root { --gvh-dur-instant: 0.01ms; --gvh-dur-fast: 0.01ms; --gvh-dur-base: 0.01ms; --gvh-dur-slow: 0.01ms; }
  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}

/* hover 保护 */
@media (hover: none) { .gvh-hover-only { display: none; } }
```

### 14.4 工程师必须特别注意的实现约束

| # | 约束 | 原因 |
| --- | --- | --- |
| 1 | **`PlayerHost` 与 `<video>` 全局唯一**，不得在 `DesktopLayout` / `MobileLayout` 中各写一份 | D-07；AC-78/AC-79 要求跨断点与旋转时播放不中断、进度不丢 |
| 2 | **布局切换用 CSS 显隐，不用条件渲染**：`Sidebar` / `BottomNav` / `<main>` 同时挂载，用 `hidden md:flex` / `flex md:hidden` 控制 | 架构 §5.2；条件渲染会卸载子树导致滚动位置与播放状态丢失 |
| 3 | **所有可点击元素必须走 `primitives.tsx` 的 `IconButton` / `Button`**，不得散落写 `min-h-[44px]` | 架构 §5.4；AC-75 的统一保障 |
| 4 | **卡片 DOM ≤ 12 个元素节点**；占位封面首字、「播放中」指示、hover 播放按钮、标签 `+N` 全部用 CSS 伪元素或文本合并实现，不新增节点 | 架构 §9.3；AC-84 |
| 5 | **视频卡片固定行高**（桌面 248 / md 224 / 安卓网格 216 / 安卓列表 132），`estimateSize` 返回常量，**不用** `measureElement` | 架构 §8.4；避免 500 条的测量开销与布局抖动 |
| 6 | **`overscan` 动态计算**为 `max(1, floor(24 / lanes) - visibleRows)`，保证同时渲染卡片 ≤ 24 张 | 架构 §9.3；DOM 预算 |
| 7 | **任何来自仓库的内容（title / description / url / raw JSON / warnings / reason）一律作为 React 文本子节点渲染**；禁止 `innerHTML` / `dangerouslySetInnerHTML` / `DOMParser`；Markdown 不渲染为 HTML | PRD §9.4 安全红线；架构 §10.3；AC-88 |
| 8 | **用户可见 URL 一律纯文本展示，不渲染为 `<a href>`**（避免伪造与误点）；如确需可点击链接，仅对通过 `validateMediaUrl` 的 https URL 渲染并加 `rel="noopener noreferrer nofollow" target="_blank"` | 架构 §10.3 |
| 9 | **错误文案只从 `errorCatalog.ts` 取**（含 `STATUS_LABELS`）；组件内不得硬编码中文错误提示 | 架构 §6.7、§13.2 |
| 10 | **进度条必须 `role="slider"` + 键盘可调**（方向键 5s、PageUp/PageDown 30s、Home/End）；`aria-valuetext` 用 `mm:ss / mm:ss` 格式 | AC-42、AC-87 |
| 11 | **时长未知时**进度条禁用、时间显示 `--:-- / --:--`，**不得出现 `NaN` / `Infinity`** | AC-43 |
| 12 | **`playsInline` 必须设置**；**禁止** `autoPlay`；**禁止**给 `<video>` 设 `crossOrigin` | AC-80；架构 D-08、R-12 |
| 13 | **进度条触摸命中区 44px**（视觉 4px，用 `::before` 上下扩展），不能只把视觉做高 | AC-75 |
| 14 | **横屏（`max-height: 479px`）的「全屏式布局」是纯 CSS**，不调用 Fullscreen API | 架构 §5.5；避免打断播放 |
| 15 | **视频画面区 `touch-action: none`**，控制条 `touch-action: manipulation`；双击全屏用 `pointerup` + 300ms 窗口，**不用 `dblclick`** | 架构 §5.9；PRD §7.3、FB-11 |
| 16 | **Toast 最多 3 条**、`aria-live="polite"`、容器 `pointer-events: none`；**不得使用模态遮罩** | 架构 §4.24；PRD §8.2.6 |
| 17 | **Toast 在安卓播放页的位置必须是 `top: calc(var(--safe-top) + 60px)`**（返回按钮下方），避免遮挡返回按钮 | 本文档 §9.2 |
| 18 | **对话框/抽屉必须焦点锁定 + `Esc` 关闭 + 焦点还原**；`ConfirmDialog` 默认焦点在「取消」 | PRD §9.3；架构 §4.24 |
| 19 | **不新增图标库**；只用 `lucide-react`；图标按需具名导入 | 架构 §2.3、§9.1（首屏包预算） |
| 20 | **不使用 `100vh`**，统一 `100dvh`；禁止 `position: fixed` + `100vh` 组合 | 架构 §5.6、§5.7（安卓地址栏遮挡） |
| 21 | **安全区**：底部导航/播放器控制条/抽屉/Toast 必须处理 `--safe-*`；横屏左右安全区用 `px-[max(1rem,var(--safe-left))]` | 架构 §5.6 |
| 22 | **软键盘**：`--gvh-kb-inset` + 聚焦时 `scrollIntoView({block:'nearest'})` + 提交后 `blur()`；键盘弹出时 `BottomNav` 隐藏 | 架构 §5.7 |
| 23 | **hover 样式必须包裹 `@media (hover: hover) and (pointer: fine)`**，避免触摸设备 hover 态粘住 | 本文档 §5 |
| 24 | **`prefers-reduced-motion` 必须生效**：时长归零、骨架屏静态、Spinner 改脉冲 | AC-95 |
| 25 | **状态徽标不可 `aria-hidden`**；禁用卡片必须 `disabled` + `aria-disabled` + `aria-describedby` 指向徽标 | PRD §9.3；AC-34 |
| 26 | **失效卡片不得从列表中移除**；播放按钮禁用但长按/右键菜单仍可用 | PRD §8.2.2、AC-34、AC-61 |
| 27 | **`overflow-x: hidden` 只作为 AppShell 的最后兜底**，正常布局不得依赖它（否则会掩盖 320px 破版问题） | 本文档 §4.1 base |
| 28 | **单文件 ≤ 400 行、单个函数 ≤ 60 行**；新增依赖前评估 gzip 体积 | 架构 §13.7 |

---

## 15. 待确认事项（Open Questions）

> 本文档发现的与 PRD / 架构的不一致或需决策之处。**均未私自修改上游文档**；如需采纳，请由产品经理走变更流程（新增修订记录行 + 版本号递增）。

| # | 问题 | 涉及 | 影响 | 默认决策（本文档已按此实现） | 备选方案 |
| --- | --- | --- | --- | --- | --- |
| OQ-01 | `TopBar` 与 `SourceDetailDialog` 在架构 §5.2/§9.1 中被提及，但 §11.1 文件树未列出 | 架构 §11.1 | 低（文件归属） | 视为 `MobileLayout.tsx` / `SourceList.tsx` 的**内部子组件**（不单独成文件） | 架构补充两个文件到 §11.1 |
| OQ-02 | PRD AC-72 要求「≥1024px 时列表为 ≥3 列网格」且「侧边栏 + 列表 + 播放器同屏」。但 1024px 下 264（侧栏）+ 480（播放器）后列表区仅 232px，物理上无法 3 列 | PRD AC-72 / §7.2 | 中（验收争议） | 本文档按「侧边栏 264 + 播放器 480/560 + 列表 flex-1」实现；**1024–1439px 为 1–2 列，≥1440px 为 2–6 列**。建议把 AC-72 的「≥3 列」判定基准改为「列表区容器宽度 ≥ 680px 时为 ≥3 列」或「1440×900 基准视口下 ≥2 列且 ≥1440px 时 ≥3 列」 | ① 播放器面板可折叠（折叠后列表占满，1024px 可 3 列）② 侧栏在 lg 改为 64px 图标栏（1024-64-480-48=432 → 仍 1 列）③ 降低 `minCardWidth` 到 160px（1024-264-480-48=232 → 1 列，仍不达标）→ 结论：**只有方案 ① 可满足** |
| OQ-03 | 解析详情面板（展示 `rejected[]`）在架构中无对应组件 | PRD F-04 / AC-15 / AC-29 | 中（QA 无法定位实现） | 作为 `ListStates.tsx` 的同文件导出 `ParseDetailPanel` | 架构新增 `ui/list/ParseDetailPanel.tsx` |
| OQ-04 | 架构 §8.4 规定桌面 `minCardWidth = 240`，但本文档为满足列数与固定行高，引入 `maxCardWidth = 248` 并在 md 断点用 200 | 架构 §8.4 | 低 | 保留 `minCardWidth` 不变，新增 `maxCardWidth` 上限（网格左对齐，右侧留白）；md 断点 `minCardWidth` 降为 200 | 架构 §8.4 补充 `maxCardWidth` 与 md 断点值 |
| OQ-05 | 架构 §8.4 规定「桌面行高 248 / 安卓双列 216 / 安卓单列 132」，与本文档 §5 表一致；但 md 断点（900–1023px）架构未给行高 | 架构 §8.4 | 低 | md 行高 224px（卡片 212px），`minCardWidth` 200 / `maxCardWidth` 224 | 架构补充 md 断点行高 |
| OQ-06 | 禁用卡片的键盘「更多操作」按钮会占用第 13 个 DOM 节点，与「≤12 节点」预算冲突 | 架构 §9.3 / PRD §9.3 | 中（键盘可达 vs DOM 预算） | 仅在卡片获得键盘焦点（`:focus-within`）时条件渲染该按钮，常态不占节点 | ① 把卡片 `aria-label` 中的动作信息做完整、放弃键盘菜单 ② 把「复制直链」提升到播放页（但禁用卡片无法进入播放页）→ 建议采纳默认方案 |
| OQ-07 | PRD §7.2 说安卓端「首页顶部输入框 + 加载按钮」，而架构把 `TopBar` 定义为搜索栏 | PRD §7.2 / 架构 §5.2 | 中（布局冲突） | `TopBar` 只放搜索框 + 「添加源」`IconButton`（44×44，打开 `BottomSheet` 内的 `SourceInput`）；`SourceInput` 在「源」页顶部常驻 | ① `TopBar` 内并排放搜索框与源输入框（360px 下两者均 < 120px，不可用）② 列表页顶部放可展开的源输入区（占高） |
| OQ-08 | PRD §7.3 要求安卓端「长按 500ms 弹操作菜单」，但未说明菜单内具体项；本文档给出 4 项（复制直链 / 复制源链接 / 查看详情 / 重试） | PRD §7.3 | 低 | 按本文档 §11.1 的 4 项实现；「重试」仅在 `link_broken` / `cors_blocked` 时出现 | 由产品补充菜单项清单 |
| OQ-09 | 桌面端首次快捷键提示 Toast 需写入 `gvh.ui.v1`；架构 §10.5 限定该键只存 UI 偏好 | 架构 §10.5 | 低 | 增加一个布尔字段 `shortcutHintShown: boolean`（属于 UI 偏好，符合限定） | 改为每次会话首次提示（不持久化） |
| OQ-10 | 「播放中」指示（`active` 态）与示例徽标在缩略图左上角冲突 | 本文档 §7.1 | 低 | 「播放中」优先，示例徽标降级到左下角 | 「播放中」改为缩略图底部整条进度指示（不占角位） |
| OQ-11 | 桌面卡片高度 232px 是否足够容纳「缩略图 + 2 行标题 + 2 行 meta」 | 本文档 §3.3 | 低 | **已核算并修正**：`maxCardWidth` 定为 **248px**（缩略图 139.5px + 标题 40px + meta 32px + 内边距 20px = 231.5px ≤ 232px）。卡宽 240px 时合计 227px，同样满足 | 卡片高度提升至 240px（行高 256px），代价是首屏可见行数减少 |
| OQ-12 | `lfs_unavailable` 与 `format_incompatible` 的视觉区分度 | 本文档 §8 | 低 | `lfs_unavailable` 用**中性灰**（`--gvh-neutral-soft` + `--gvh-text-secondary` + `CloudOff`），`format_incompatible` 用**警告色**（`--gvh-warning-soft` + `--gvh-warning` + `Ban`）——颜色与图标双重区分 | 两者同为 warning，仅靠图标与文案区分 |

> **OQ-11 结论已回写到 §3.3 / §5 / §7.1 / §7.4**：`maxCardWidth = 248px`，`minCardWidth = 240px`，`lanes = floor((内容宽 + 16) / 256)`。
> 复核：1440px → 内容宽 648 → `lanes = 2` → 卡宽 `min((648-16)/2, 248) = 248`；1920px → 1048 → `lanes = 4` → `min((1048-48)/4, 248) = 248`；2560px → 1688 → `lanes = 6` → `min((1688-80)/6, 248) = 248`。

---

## 16. 文档结束

- 本文档为 S2.5 阶段产出，是 S3 代码实现（`src/ui/**`）与 S4 视觉/可访问性测试的基线。
- 组件命名、文件路径、状态枚举、错误码一律以 `docs/02-architecture.md` 为准；本文档只补充视觉与交互规格。
- 任何与本文档不一致的实现，必须回到本文档走变更流程（新增修订记录行 + 版本号递增）。
- §15 的 12 条待确认事项在评审通过后视为**已定**；若涉及 PRD 或架构变更，需由产品经理 / 架构师分别更新对应文档并递增版本号。
- 评审通过后状态由「待评审」改为「已基线化」。
