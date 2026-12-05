# GitHub Video Hub — 发布计划

> 代号：GitHub Video Hub　｜　文档编号：GVH-REL-006　｜　阶段：S5 测试计划与发布计划

---

## 0. 文档元信息

| 项目 | 内容 |
| --- | --- |
| 产品名称 | GitHub Video Hub（GitHub 视频源聚合播放应用） |
| 文档编号 | GVH-REL-006 |
| 版本号 | v1.4.1 |
| 文档日期 | 2026-12-05 |
| 作者 | 高见远（Gao）／架构师 |
| 状态 | 待评审（Draft → Review） |
| 适用范围 | v1.0 发布准入、部署、回滚、发布后观测 |
| 读者 | 发布负责人、主理人、QA、前端工程师 |
| 配套文档 | `docs/05-test-plan.md`（GVH-TEST-005）、`docs/07-process-log.md`（GVH-PROC-001） |

### 0.1 修订记录

| 版本 | 日期 | 作者 | 变更摘要 | 状态 |
| --- | --- | --- | --- | --- |
| v0.1.0 | 2026-12-05 | 高见远 | 初稿：发布范围、发布前检查清单、构建与产物 | 草稿 |
| v1.0.0 | 2026-12-05 | 高见远 | 补全部署方式（含 HTTP 头级 CSP）、免责声明与合规、已知限制、回滚方案、发布后观测、v1.1 展望、风险 | 待评审 |
| **v1.2.0** | 2026-12-05 | 高见远 | ① **风险定性纠正（R-D1b′）**：正则的真实暴露面是 **path / owner / repo 段与简写形态**，**不是 hostname**（WHATWG URL 的 IDNA 规范化静默丢弃 U+00AD/U+2060）。§2.4 的 SEC-6 补注保护来源、SEC-6b 标为已通过、**新增 SEC-6c** 覆盖真实暴露面；清单 74/71 → **75/72**；② **R-D1b 关闭**（A 路已修 + 5 个单测，主理人实测确认），新增 **R-D1b′** 记录定性纠正；③ Q-5 补入**覆盖率实测值 94.13%**；④ **新增 §2.9 发布相关依赖清单**（原本缺失），特别标注 `@vitest/coverage-v8` 与 `@axe-core/playwright` 两个「缺失即报错」的依赖 | 待评审 |
| **v1.3.0** | 2026-12-05 | 高见远 | **S5 收尾 · 文档同步**。① **新增 §2.10「E2E 执行状态与发布前必补项（阻塞）」**：42 个 E2E 用例**全部 0 执行**，唯一阻塞为 chromium 二进制下载（53 分钟仅 53MB/150MB）；`routes.ts` 拦截层已解除真实网络依赖。登记 3 项必补跑：**`E2E-D-05`**（窗口缩放不丢状态，验证架构 **D-07**）、**`E2E-M-04`**（旋转播放不中断，同）、**`E2E-A-01`**（axe-core 扫描，54 条 a11y 中 12 条的唯一自动化覆盖）。Q-7 / Q-8 / A11Y-1 / A11Y-2 / A11Y-9 同步标注「待 chromium 就绪后补跑」；清单 75/72 → **78/75**；② **§6.5 登记 QA-D-07（P2）与 QA-D-08（P3）**，不路由给工程师。QA-D-07 附详细说明：根因是失效卡主按钮 `disabled` 不可聚焦、「更多操作」为键盘用户唯一入口必须常驻 DOM（`VideoCard.tsx:205`），**QA 与主理人一致判断 B 路处理正确，不应为 DOM 预算牺牲键盘可达性**；v1.1 方向为 `::after` + `attr(aria-label)` 伪元素或全失效场景动态降 `maxRenderedCards`；③ **§6.3 新增 T-06**（E2E 层未验证）；④ **新增 §11 发布结论**：明确「**单元/集成层已验证（694 测试全通过），E2E 层未验证，发布前必须补跑上述 3 项**」，**不写「可发布」**，并给出转为可发布的 5 项最小条件；§10.2 补 3 条决策建议 | 待评审 |
| **v1.4.0** | 2026-12-05 | 高见远 | **E2E 首次执行后的状态更新 + QA-D-08 ② 提级**。① **§2.10 状态由「0 / 42 执行」更新为「已执行，非全绿」**：chromium 换 `npmmirror.com` 镜像后 40 秒下载完成；首次 `24 passed / 17 failed / 1 skipped`，最新 `35 passed / 6 failed / 1 skipped`（修复中）。**新增「架构级违反：列表区双挂载」专项说明** —— `App.tsx:643`/`:664` 各渲染一次 `renderListArea(...)` → DOM 存在两个 `data-testid="video-grid"`（`count() → 2`），违反 `02-architecture.md` §5.2「列表 `<main>` 只有一个实例」/§5.8/T04 DoD ①，使 R-A11 缓解措施 ② 失效；B 路改 `AppShellProps` 加 `listArea` 槽、A 路改回单 ref。**明确「D-07 结论是待验证而非已违反」** —— 根因是列表双挂载，不是 `<PlayerHost>` 部分，不得据此断言设计有误；② **§11 发布结论更新**：由「E2E 层未验证」改为「**E2E 层已执行，发现 1 项架构级违反 + 5 项其他失败**」，**「不得写可发布」口径不变**；§11.3 最小条件新增「列表双挂载修复 + `count() === 1`」；③ **QA-D-08 由 P3 提至 P2**：② `E2E-M-04` 实际是 AC-79（D-07 验证用例且在必补跑清单内）而非 AC-73，误判会漏掉旋转验证 —— 属「会导致错误结论」而非「增加操作成本」。§6.5 补提级说明；④ Q-7 / Q-8 / §6.3 T-06 / §10.2 同步更新 | 待评审 |
| **v1.4.1** | 2026-12-05 | 高见远 | **D-07 拆分为「播放器（已验证 ✅）/ 列表区（被违反 🔴）」两部分表述**（主理人裁决 3 + 实测证据）。<br>**证据**：`E2E-M-04`（AC-79 旋转播放不中断）**已通过** —— 它验证的正是 D-07 的「`<video>` 跨断点/旋转永不卸载」，故 **D-07 的播放器部分已有自动化证据**；而列表 `<main>` 单实例**无证据且当前被违反**（`E2E-D-01` / `E2E-D-05` 失败）。<br>**表述纪律**：**不得笼统说「D-07 无证据」** —— 无证据且被违反的只有列表区这一半。<br>**改动**：① §2.10 新增「D-07 两部分验证状态」对照表；② 「修复后必须重跑」由 2 项扩为 3 项（`E2E-D-05` + `E2E-D-01` 验证列表区，**`E2E-M-04` 虽已通过但需回归确认播放器部分未被 `AppShellProps` 结构变更破坏**）；③ 必补跑表 `E2E-M-04` 状态由「⚠️ 待修复后重跑」改为「✅ 已通过，需回归」；④ §11.2 理由 2 改为拆分表述；⑤ §11.3 最小条件由 6 项增至 **7 项**（新增 `E2E-D-01`）；⑥ §2.10 连带影响补注「R-A11 缓解措施 ① 仍有效，仅 ② 失效」。<br>**同步**：`02-architecture.md` 升 **v1.1.0**（主理人裁决 1）—— 修订记录写明 5 处实现依据更正的变更摘要与触发原因（E2E 首次真实执行后反查实现与文档一致性），并在其中 2 处标注「按原文实现会导致错误结果」 | 待评审 |

### 0.2 输入文档引用

| 文档 | 版本 | 用途 |
| --- | --- | --- |
| `docs/01-PRD.md` | GVH-PRD-001 v1.0.0 | §11.1 v1.0 包含/不包含；§11.2 v1.1 展望；§11.4「本次交付不做」总清单；§9 非功能要求；§12 Q-12（无遥测）；§13 风险 |
| `docs/02-architecture.md` | GVH-ARCH-001 v1.0.0 | §10.4 CSP meta 建议；§9.6 代码分割；§11.3 配置文件清单；§15 Q-01 示例源验证清单；§14 风险 |
| `docs/03-data-format.md` | GVH-DATA-001 v1.0.0 | §6.4 localStorage 键的 schemaVersion 兼容（回滚依据） |
| `docs/04-ui-design.md` | GVH-UI-004 | §13 可访问性检查表（发布前扫描依据） |
| `docs/05-test-plan.md` | GVH-TEST-005 **v1.1.0** | §10.2 准入条件；§10.3 准出条件；§8 手工清单；§11.1 阻塞项复核；**§12 QA 执行顺序建议（B0~B12 批次）** |
| `docs/08-source-candidates.md` | v1.0 | §4 未核验清单（已知限制依据）；§2.4 版权评估 |
| `docs/07-process-log.md` | GVH-PROC-001 **v1.1.0** | 节点 3/4/5 的实际执行情况；决策台账 D-005-01~18；风险台账 R-Cxx / R-Dxx |

### 0.3 本阶段摘要

| 维度 | 内容 |
| --- | --- |
| **输入** | ① 上表 7 份文档；② 代码库实际状态（2026-12-05 实测）：`src/` 60 源文件、`tests/` 27 测试文件（17 单元 + 3 集成 + 4 E2E + 3 mock/setup）、`playwright.config.ts` 已就位（80 行，3 project）、`vite.config.ts` 已含 CSP 注入插件与 hls 独立 chunk 配置、`index.html` 已含 `<!--GVH-CSP-->` 占位与 `viewport-fit=cover`；③ 主理人 7 项裁决；④ 测试计划 §11.1 的 2 个 P0 阻塞项（**A 路已在 S5 期间补齐，2026-12-05 复核通过**） |
| **关键决策** | **D-005-09** 发布形态为**纯静态站点**（无后端、无 SSR、无边缘函数）；**D-005-10** 部署时 CSP **必须用 HTTP 响应头**（meta 只作兜底），并给出完整 header 配置；**D-005-11** 示例源用 `mediaelement/mediaelement-files`（`master`），**不用 `iptv-org/iptv`**（版权）；**D-005-12** 发布后观测**仅靠用户主动反馈**（PRD Q-12 无遥测），给出诊断信息格式与反馈入口设计；**D-005-13** 回滚采用「保留上一版本构建产物 + 蓝绿切换」，localStorage 兼容靠 `schemaVersion` 与键名版本；**D-005-14** 「复制直链」只复制 URL 文本，不触发下载、不渲染为可点击链接；**D-005-15** 已知限制如实登记 9 项未核验项与 v1.0 边界；**D-005-16** 新增一条安全阻塞项：`INVISIBLE_CHARS` 正则需补 `\u00AD` / `\u2060`（见 §2.4 S-19b） |
| **产出** | ① 本文档（发布计划）；② `docs/05-test-plan.md`；③ `docs/07-process-log.md` 节点 3/4/5 补全 |
| **风险** | **R-D1** ~~E2E 基础设施缺失~~（**已关闭**，A 路已补齐）；**R-D1b** `INVISIBLE_CHARS` 正则缺 `\u00AD`/`\u2060`，可被用于 URL 视觉伪装（**已关闭**，A 路已修 + 5 个单测）；**R-D17** **E2E 层完全未验证（42 用例 0 执行）—— 本轮新增，P0 阻塞发布**，唯一阻塞为 chromium 二进制下载，见 §2.10 与 §11；**R-D18** QA-D-07 全失效场景 DOM 312~336 > 300（**不阻塞**，已登记 §6.5）；**R-D19** QA-D-08 E2E ID 语义错位（**已缓解**，§2.17 映射表已补）；**R-D2** 静态托管平台的 HTTP 头配置能力差异（部分平台不支持自定义 CSP 头）；**R-D3** 示例源依赖第三方仓库长期可用性；**R-D4** 9 项未核验项缺真实端到端验证；**R-D5** GitHub API 限流在发布初期可能集中触发；**R-D6** 无遥测导致问题发现滞后；**R-D7** 版权合规风险（已通过不用 `iptv-org/iptv` 缓解） |
| **后续事项** | ① ~~A 路必须修 `INVISIBLE_CHARS` 正则~~（**已完成**）；② ~~A 路补 `test:coverage` 脚本 + 裁决覆盖率阈值~~（**已完成**，阈值保持 80）；③ **QA 必须补跑 §2.10 的 3 项 E2E**（`E2E-D-05` / `E2E-M-04` / `E2E-A-01`），前置为 `npx playwright install chromium`；④ 发布负责人逐项勾选 §2 检查清单；⑤ 主理人确认 §5.4 的免责声明文案；⑥ 发布后按 §8 的反馈入口收集问题 |

### 0.4 阅读指引

| 你想知道 | 去看 |
| --- | --- |
| v1.0 到底发什么、不发什么 | §1 发布范围 |
| 发布前必须逐项确认什么 | §2 发布前检查清单 |
| **E2E 到底跑没跑、发布前必须补什么** | **§2.10 E2E 执行状态与发布前必补项** |
| **现在能不能发布** | **§11 发布结论（唯一出处）** |
| 怎么构建、怎么验证产物 | §3 构建与产物 |
| 部署到哪里、CSP 怎么配 | §4 部署方式 |
| 免责声明怎么写 | §5 免责声明与合规 |
| v1.0 有哪些已知限制 | §6 已知限制 |
| 出问题怎么回滚 | §7 回滚方案 |
| 发布后怎么收集反馈 | §8 发布后观测 |
| v1.1 做什么 | §9 v1.1 展望 |

---

## 1. 发布范围

### 1.1 v1.0 包含（对照 PRD §11.1）

| # | 能力 | 对应 PRD | 验证 AC |
| --- | --- | --- | --- |
| 1 | 4 类源配置形态的查找、读取、解析（JSON / M3U(8) / Markdown / 视频文件目录） | F-01~F-03 | AC-01~AC-24 |
| 2 | 4 种输入形态（简写 / raw / blob / tree）+ 仓库首页链接 | F-01 | AC-01~AC-05 |
| 3 | 统一标准数据格式转换与校验 | F-04 | AC-25~AC-29 |
| 4 | 视频列表展示（桌面网格 / 安卓卡片流） | F-05 | AC-30~AC-34 |
| 5 | 在线播放 + 5 项基础播放控制（播放暂停、进度、音量、倍速、全屏） | F-06、F-07 | AC-35~AC-43 |
| 6 | 搜索（标题+标签）+ 5 维筛选（源/标签/格式/状态/时长） | F-08、F-09 | AC-44~AC-52 |
| 7 | 20 类异常处理与回退 | F-10 | AC-53~AC-64 |
| 8 | 多源管理（最多 20 个）+ localStorage 持久化 | F-11、F-14 | AC-65~AC-71、AC-91、AC-92 |
| 9 | 内置示例源（兜底 + 首次引导） | F-12 | AC-62、AC-63 |
| 10 | 双端自适应（桌面 ≥1024px / 安卓 360–599px + 横竖屏） | F-13 | AC-72~AC-81 |
| 11 | 桌面端基础快捷键（空格/K、←/→、↑/↓、M、F、/、Esc） | F-07、F-13 | AC-76、AC-77 |
| 12 | 全部非功能要求（性能、兼容性、可访问性、安全、隐私、可维护性） | §9 | AC-82~AC-95 |
| 13 | HLS（m3u8）播放（hls.js 按需加载，不含加密流） | Q-05 | AC-35（m3u8 变体） |
| 14 | 状态机 6 态与失效项标记 | §5.5 | AC-34、AC-57、AC-59、AC-61、AC-71 |

### 1.2 v1.0 明确不包含（对照 PRD §11.1 不包含表 + §11.4）

| # | 不包含项 | 原因（PRD 原文） | 发布计划中的处理 |
| --- | --- | --- | --- |
| 1 | **账号体系 / 登录** | 与「免登录纯前端」定位冲突；引入后端与合规成本 | 无任何登录入口；无用户身份数据 |
| 2 | **评论 / 点赞 / 社交分享** | 非核心链路，需后端与内容审核 | 无相关 UI |
| 3 | **下载 / 离线缓存** | 版权与合规风险；复杂度与 v1.0 收益不匹配 | 「复制直链」只复制 URL 文本，**不触发下载**；设置页明确声明 |
| 4 | **投屏 / AirPlay / Chromecast** | 依赖平台私有 API，跨端一致成本高 | 无相关 UI；`<video>` 不设置 `disablePictureInPicture` 之外的投屏能力 |
| 5 | **字幕** | 源配置形态中未包含；留 v2.0 | `VideoElement` 预留 `children` 插槽但不渲染 `<track>` |
| 6 | **私有仓库 / Token 访问** | 凭据存储与安全风险 | 无 Token 入口；所有 fetch `credentials: 'omit'`；私有仓库按 `GVH-E-05` 处理 |
| 7 | **递归子目录扫描** | API 调用量与限流压力 | 目录源只扫当前层；记 warning「子目录未扫描」 |
| 8 | **播放进度记忆 / 续播** | 依赖 v1.1 历史记录功能 | 进度仅在**同一次播放会话内**保留（用于 AC-60 重试），不跨会话 |
| 9 | **视频转码 / 代理 / 中转** | 需后端算力，与纯前端定位冲突 | 无任何转码/代理；浏览器原生解码 |
| 10 | **第三方视频网站抓取** | 合规风险；明确不做 | 源输入域名白名单仅 `github.com` / `raw.githubusercontent.com` / `gist.githubusercontent.com` |
| 11 | **视频元数据探测（时长/分辨率自动探测）** | 需全量加载或额外探测请求 | 仅用配置字段；缺失即 `null`；UI 显示 `--:--` |
| 12 | **iOS / 微信内置浏览器专项适配** | 本次仅承诺桌面 + 安卓；保证不崩溃即可 | 不做专项测试；iOS Safari 列为 P2 优先级 |
| 13 | **播放列表（多 Playlist 分组）** | 列入 v1.1 | 一个源 = 一个 Playlist |
| 14 | **排序功能** | 列入 v1.1 | 列表按 `order`（源内顺序）排列 |
| 15 | **收藏 / 观看历史** | 列入 v1.1 | 无相关 UI |
| 16 | **源刷新 + 变更 diff** | 列入 v1.1 | 用户可手动重新加载源；无 diff 提示 |
| 17 | **完整键盘快捷键 + 帮助面板** | 列入 v1.1 | v1.0 只有 8 个基础快捷键；无帮助面板 |
| 18 | **搜索式标签选择** | 列入 v1.1 | 标签选项按出现次数降序，最多 30 个 |
| 19 | **PWA 离线安装** | 列入 v2.0 | 无 `manifest.webmanifest`、无 Service Worker |
| 20 | **加密 HLS 播放** | PRD Q-05「不支持加密流」 | 按 `GVH-E-09` 处理 |
| 21 | **FLV / DASH / WMV / RMVB / AVI** | PRD §6.2 不支持清单 | 按 `GVH-E-12` 或条目级拒绝处理（主理人裁决 4） |
| 22 | **HEVC / AV1（取决于设备）** | PRD §9.2 明确不支持 | 播放失败按 `GVH-E-12` 处理 |
| 23 | **导出 / 导入源列表** | PRD Q-15 | 无相关 UI |
| 24 | **任何遥测 / 统计 / 分析** | PRD Q-12 明确无遥测 | 无第三方 SDK；无 `sendBeacon`；见 §8 |

> **范围守卫**：任何 S3 实现若超出上表「包含」范围，必须回到 PRD 走变更流程（PRD §11.4 明确要求）。发布评审时需核对「不包含」清单。

### 1.3 发布形态

| 项 | 决定 |
| --- | --- |
| 形态 | **纯静态单页应用（SPA）** |
| 后端 | **无**。所有请求由浏览器直连 GitHub（`raw.githubusercontent.com` / `api.github.com`）与视频直链 |
| SSR / SSG | **无**。`index.html` 固定一个，路由用 hash（`#/`、`#/sources`、`#/me`、`#/play/{id}`） |
| 边缘函数 | **无** |
| 数据库 | **无**。仅 `localStorage`（`gvh.sources.v1` / `gvh.ui.v1`） |
| 构建产物大小 | 入口 chunk ≤120KB gzip；hls.js 独立 chunk（按需）；总计预计 <400KB gzip |
| 运行时依赖 | 浏览器 + 静态文件服务器。**不需要 Node.js 运行时** |

---

## 2. 发布前检查清单

> 发布负责人逐项勾选。**任何「阻塞」项未通过，不得发布。**

### 2.1 六项质量门（全部阻塞）

| # | 检查项 | 命令 / 判定方式 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- | --- |
| **Q-1** | 依赖安装 | `npm ci` | 退出码 0；无 `ERR!` | ✅ | ☐ |
| **Q-2** | 类型检查 | `npm run typecheck` | **0 错误** | ✅ | ☐ |
| **Q-3** | Lint | `npm run lint` | **0 错误**（含分层依赖禁令 `no-restricted-imports` 与安全禁令 `no-eval`/`no-restricted-properties`） | ✅ | ☐ |
| **Q-4** | 构建与包体积 | `npm run build` + 测试计划 §7.4 验证脚本 | ① 构建成功；② **主 chunk gzip ≤120KB（122880 字节）**；③ **主 chunk 不含 hls.js 特征串**；④ `dist/assets/hls-*.js` 存在 | ✅ | ☐ |
| **Q-5** | 单元/集成测试 | `npm test` + `npm run test:coverage` | 全通过（当前 **443** 个测试）；领域层覆盖率 **≥80%**。**主理人裁决（2026-12-05）：阈值保持 80**，架构 §12 T02 DoD ⑬ 已补记偏差与理由（原定 90%）。<br>**实测值（A 路报告）：statements 94.13%** ／ branch 86.42% ／ functions 94.38% ／ lines 94.13%（范围 `domain`/`parsers`/`search`/`filter`）—— **远超 DoD ⑬ 的 90%，分歧自然消解**。<br>**依赖**：`test:coverage` 脚本 + `@vitest/coverage-v8@^2.1.6` 均已由 A 路补齐（`coverage.provider` 是 `v8`，缺该包会直接报错） | ✅ | ☐ |
| **Q-6** | 全局一致性审查 | 主理人执行 | `IS_PASS: YES` | ✅ | ☐ |

**补充质量门（阻塞）**

| # | 检查项 | 判定方式 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- | --- |
| Q-7 | E2E 基础设施就位 | 文件 + 依赖检查 | ✅ **2026-12-05 复核通过**：① `playwright.config.ts` 存在（80 行，3 project：desktop 1440×900 / mobile Pixel 7 360×800 / a11y）；② `package.json:27` 含 `@axe-core/playwright@^4.10.0` 且已安装；③ `npx playwright test --list` → **42 tests in 4 files**（用例已全部就位）。<br>**✅ chromium 阻塞已解除**：换 `npmmirror.com` 镜像后 **40 秒**下载完成（此前 53 分钟仅 53MB/150MB）。`routes.ts` 拦截层已解除真实网络依赖 | ✅ | ☐ |
| Q-7b | **E2E spec 自行拦截外部请求** | 人工核对 4 个 spec | 4 个 spec 均已 `page.route()` 拦截外部请求（否则 R-D3 真实源 flaky 风险成立）。**注**：`playwright.config.ts` 的 `use` 中未配置全局拦截，依赖各 spec 自行处理。<br>✅ **2026-12-05 确认**：`routes.ts` 拦截层已覆盖全部外部请求，E2E 不再依赖真实网络可达性 | ✅ | ☐ |
| **Q-8** | **E2E 测试** | `npm run test:e2e` | ⚠️ **已执行，非全绿**：首次 `24 passed / 17 failed / 1 skipped`；修复进行中，最新 `35 passed / 6 failed / 1 skipped`。**含 1 项架构级违反（列表区双挂载，见 §2.10）**。通过标准仍为「4 个 spec 全通过 + 同一 commit 连跑 3 次全绿」 | ✅ | ☐ |
| Q-9 | 无 P0 缺陷 | 缺陷库查询 | P0 = 0 | ✅ | ☐ |
| Q-10 | 无 P1 缺陷 | 缺陷库查询 | P1 = 0 | ✅ | ☐ |
| Q-11 | P2 缺陷登记 | 缺陷库 + 本文档 §6 | P2 ≤5 且全部登记到已知限制 | ✅ | ☐ |

### 2.2 AC 通过率（全部阻塞）

| # | 检查项 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- |
| A-1 | 95 条 AC 全部有执行记录 | AC 覆盖矩阵回填完成率 100% | ✅ | ☐ |
| A-2 | **P0 优先级 AC 通过率 100%**（62 条） | 逐条核对 | ✅ | ☐ |
| A-3 | P1 优先级 AC 通过率 ≥95%（33 条中 ≥32 条） | 未通过项需有 P2 缺陷登记 | ✅ | ☐ |
| A-4 | 手工测试 18 项全部执行 | 测试计划 §8 清单回填 | ✅ | ☐ |
| A-5 | 跨浏览器矩阵通过（AC-93） | MT-10 记录：Chrome/Edge/Firefox/Safari 各最新 2 版 | ✅ | ☐ |
| A-6 | Android 8.0+ 全量安卓 AC 通过（AC-94） | MT-11 记录 | ✅ | ☐ |

**AC 通过率记录表**（发布负责人填写）

| 优先级 | AC 总数 | 通过 | 未通过 | 未执行 | 通过率 | 未通过项说明 |
| --- | --- | --- | --- | --- | --- | --- |
| P0 | 62 | ___ | ___ | ___ | ___% | |
| P1 | 33 | ___ | ___ | ___ | ___% | |
| **合计** | **95** | ___ | ___ | ___ | ___% | |

### 2.3 内置示例源人工验证（全部阻塞）

> 依据架构 §15 Q-01 的 6 项验证清单 + 主理人裁决 5（用 `mediaelement/mediaelement-files`，`master` 分支）。

| # | 验证项 | 命令 / 步骤 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- | --- |
| **S-1** | 示例源配置文件可访问 | `curl -sI "https://raw.githubusercontent.com/{owner}/{repo}/{ref}/playlist.json"`（JSON 示例源） | HTTP 200；`Content-Type` 含 `json` 或为 `text/plain` | ✅ | ☐ |
| **S-2** | 示例源 Markdown 可访问 | `curl -sI "https://raw.githubusercontent.com/{owner}/{repo}/{ref}/README.md"` | HTTP 200 | ✅ | ☐ |
| **S-3** | 5 个视频 raw URL 可访问 | 逐个 `curl -sI -H "Origin: https://example.com" <url>` | 全部 HTTP 200；`Content-Length` 与预期一致；**`Access-Control-Allow-Origin: *`**（**必须带 `Origin` 头**，见 08 文档 §2.2） | ✅ | ☐ |
| **S-4** | 2 个缩略图可访问 | 同上 | 全部 HTTP 200 | ✅ | ☐ |
| **S-5** | **安卓真机 5 个视频全部可播** | 真机加载示例源，逐个点击播放 | 5 个全部起播；无 `format_incompatible`（`echo-hereweare.ogv` 在部分安卓 WebView 可能不兼容，需记录实际结果） | ✅ | ☐ |
| **S-6** | **断网时静态兜底文案展示** | ① 开启飞行模式；② 清空 localStorage；③ 打开应用；④ 点击「加载内置示例源」 | 展示静态说明文案（不空白页）+「复制诊断信息」入口；列表区不报错 | ✅ | ☐ |

**示例源 raw URL 清单**（主理人裁决 5：`mediaelement/mediaelement-files`，`master`）

```bash
# 视频（5 个）
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4     # 5,510,872 B
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4      # 5,360,323 B
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.webm     # 5,071,076 B
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm     # 3,389,922 B
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.ogv      # 5,378,134 B

# 缩略图（2 个）
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.jpg      # 69,084 B
https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.jpg      # 19,675 B
```

**验证命令模板**（S-3）：
```bash
for f in big_buck_bunny.mp4 echo-hereweare.mp4 big_buck_bunny.webm echo-hereweare.webm echo-hereweare.ogv; do
  url="https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/$f"
  printf "%-24s " "$f"
  curl -sI -H "Origin: https://example.com" "$url" \
    | grep -iE "^HTTP/1.1 [0-9]{3}|^content-length|^access-control-allow-origin" \
    | tr -d '\r' | tr '\n' ' '
  echo
done
```

**S-5 的降级方案**：若 `echo-hereweare.ogv`（Ogg/Theora）在目标安卓设备上不兼容，**不阻塞发布**，但需：① 在已知限制（§6）中登记；② 从静态兜底 Playlist 中移除该条目（保留 4 个视频），避免首屏出现「5 个里 1 个播不了」的体验。

### 2.4 安全红线复检（全部阻塞）

| # | 红线 | 检查方式 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- | --- |
| **SEC-1** | 禁止 `eval` / `new Function` | `grep -rn "eval(\|new Function" src/` | 结果为 **0** | ✅ | ☐ |
| **SEC-2** | 禁止 `innerHTML` / `dangerouslySetInnerHTML` / `outerHTML` / `insertAdjacentHTML` / `document.write` | `grep -rn "innerHTML\|dangerouslySetInnerHTML\|outerHTML\|insertAdjacentHTML\|document\.write" src/` | 结果为 **0** | ✅ | ☐ |
| **SEC-3** | 禁止 Markdown 渲染库 | `grep -E "marked\|remark\|markdown-it\|react-markdown\|rehype\|showdown" package.json` | `dependencies` 中结果为 **0** | ✅ | ☐ |
| **SEC-4** | 仅 https | `grep -rn "http://" src/ --include=*.ts --include=*.tsx` | 仅注释/文档字符串中出现；无实际请求用 `http://` | ✅ | ☐ |
| **SEC-5** | 内网地址黑名单生效 | 测试计划 UT-027/077/078/079 | 全部通过（IPv4 5 类 + IPv6 4 类 + 主机名 5 类 + IPv4-mapped） | ✅ | ☐ |
| **SEC-6** | 零宽字符绕过防护（**hostname 段**） | 测试计划 UT-080/081 + E2E-S-14 | `INVISIBLE_CHARS` 正则覆盖 `\u200B-\u200D\uFEFF\u00AD\u2060`；绕过用例被拒绝。**⚠️ 注意（2026-12-05 纠正）**：hostname 段的保护来自 **WHATWG URL 的 IDNA 规范化**（浏览器/Node 内建，静默丢弃 U+00AD/U+2060），**不是正则的功劳**——A 路回退正则后 UT-080/081 与 E2E-S-14 **依然通过** | ✅ | ☐ |
| **SEC-6b** | **`INVISIBLE_CHARS` 正则补齐 `\u00AD` / `\u2060`（path / owner / repo 段与简写形态）** | `grep -n "INVISIBLE_CHARS" src/github/sourceInputParser.ts` + 5 个 R-D1b 单测 | ✅ **已通过（2026-12-05 主理人实测确认）**：`src/github/sourceInputParser.ts:36` 为 `/[\u200B-\u200D\uFEFF\u00AD\u2060\u0000-\u001F\u007F]/g`；A 路新增 5 个 R-D1b 单测（`sourceInputParser.test.ts` 20 → 25），测试总数 438 → **443**。<br>**风险定性（已纠正）**：正则的真实暴露面是 **path / owner / repo 段**（URL 解析器不做 IDNA，字符以 `%C2%AD` / `%E2%81%A0` 残留）与**简写形态**（`o\u2060/r@main` 完全不经过 URL 解析器，**正则为唯一防线**）。**不是** hostname 段 | ✅ | ☐ |
| **SEC-6c** | **path / owner / repo 段无不可见字符残留** | 测试计划 §5.2 的 **S-20b / S-20c**（`UT-R-D1b-3` / `UT-R-D1b-5`） | ① `https://github.com/o/r/blob/main/vid\u00ADeos/a.mp4` → `ref.path === 'videos/a.mp4'`（**不留 `%C2%AD`**）<br>② `https://github.com/o\u00ADwner/repo` → `ref.owner === 'owner'`<br>③ `o\u2060/r@main` → `ref.owner === 'o'`、`ref.repo === 'r'`<br>④ 序列化后的 descriptor **不含任何** U+00AD / U+2060 | ✅ | ☐ |
| **SEC-7** | 协议拦截 | 测试计划 UT-007/053/073~076 | `javascript:`/`data:`/`file:`/`blob:`/`vbscript:`/`ftp:`/`magnet:`/`rtmp:`/`rtsp:` 全部拒绝 | ✅ | ☐ |
| **SEC-8** | localStorage 仅 `gvh.` 前缀且 <100KB | 测试计划 E2E-S-02 | 通过 | ✅ | ☐ |
| **SEC-9** | localStorage 不含视频内容/解析结果 | 测试计划 E2E-S-03 | 通过 | ✅ | ☐ |
| **SEC-10** | 无外部统计/分析/广告请求 | 测试计划 E2E-S-09 + `grep -E "google-analytics\|gtag\|fbq\|hm\.baidu\|sentry\|mixpanel\|segment" package.json src/` | 结果为 **0**；E2E 通过 | ✅ | ☐ |
| **SEC-11** | 无 `sendBeacon` | `grep -rn "sendBeacon" src/` | 结果为 **0** | ✅ | ☐ |
| **SEC-12** | 所有 fetch `credentials: 'omit'` | 测试计划 E2E-S-16 | 通过 | ✅ | ☐ |
| **SEC-13** | 无 `Authorization` / `Cookie` 请求头 | 测试计划 E2E-S-17 | 通过 | ✅ | ☐ |
| **SEC-14** | **生产 CSP 生效** | 测试计划 E2E-S-18 + §4.3 的 header 验证 | 控制台无 CSP 违规；无内联脚本执行 | ✅ | ☐ |
| **SEC-15** | `<video>` 不设 `crossOrigin` | 测试计划 E2E-M-13 + `grep -rn "crossOrigin\|crossorigin" src/` | 结果为 **0**（08 文档 I-10） | ✅ | ☐ |
| **SEC-16** | 依赖漏洞扫描 | `npm audit --production` | **无 high / critical 漏洞** | ✅ | ☐ |
| **SEC-17** | XSS 不执行 | 测试计划 E2E-S-05/10/11/12/13 | 全部通过 | ✅ | ☐ |
| **SEC-18** | 「复制直链」不触发下载 | 测试计划 E2E-S-19 | 通过 | ✅ | ☐ |
| **SEC-19** | 卡片内不渲染 `<a href>` | 测试计划 E2E-S-06 | 通过 | ✅ | ☐ |
| **SEC-20** | 诊断信息不含敏感数据 | 测试计划 UT-088 | 仅含错误码/平台/浏览器/时间戳/源 URL | ✅ | ☐ |

### 2.5 无障碍扫描（全部阻塞）

| # | 检查项 | 方式 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- | --- |
| **A11Y-1** | axe-core 扫描 8 次（4 视图 × 2 视口） | 测试计划 §6.2 / **实际 ID `E2E-A-01`** | `results.violations.length === 0`（标签：`wcag2a`/`wcag2aa`/`wcag21a`/`wcag21aa`）。**⚠️ 待 chromium 就绪后补跑**（见 §2.10） | ✅ | ☐ |
| **A11Y-2** | 对比度（AC-86） | axe-core `color-contrast`（**实际 ID `E2E-A-01`**）+ MT-17 手动测量 | 正文 ≥4.5:1；大字与控件 ≥3:1。**⚠️ 自动化部分待 chromium 就绪后补跑**；MT-17 手动测量可先行 | ✅ | ☐ |
| **A11Y-3** | 纯键盘全流程（AC-85） | 测试计划 E2E-A-02 | 「添加源 → 浏览 → 播放 → 搜索 → 筛选」可完成；焦点始终可见 | ✅ | ☐ |
| **A11Y-4** | 可访问名称（AC-87） | 测试计划 E2E-A-04 | 所有按钮/图标按钮有非空 `aria-label` | ✅ | ☐ |
| **A11Y-5** | 进度条 ARIA（AC-87） | 测试计划 E2E-A-05 | `role="slider"` + `aria-valuenow` + `aria-valuetext` | ✅ | ☐ |
| **A11Y-6** | `prefers-reduced-motion`（AC-95） | 测试计划 E2E-A-06 | 动画时长归零 | ✅ | ☐ |
| **A11Y-7** | 触摸热区 ≥44px（AC-75） | 测试计划 E2E-M-06 | 全部可点元素 ≥44×44 | ✅ | ☐ |
| **A11Y-8** | 不禁用缩放 | 测试计划 E2E-A-07 | 无 `user-scalable=no` / `maximum-scale=1` | ✅ | ☐ |
| **A11Y-9** | 54 项检查表全部通过 | 测试计划 §6 | 逐条核对。**⚠️ 其中 12 条的唯一自动化覆盖来源是 `E2E-A-01`（axe-core），待 chromium 就绪后补跑** | ✅ | ☐ |
| **A11Y-10** | 200% 文本缩放不破版 | MT-18 | 通过 | ⚠️ 非阻塞 | ☐ |

### 2.6 性能门禁（全部阻塞）

| # | 检查项 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- |
| PERF-1 | 桌面 TTI（AC-82） | ≤1.5s（生产构建，无缓存） | ✅ | ☐ |
| PERF-2 | 安卓 4G 中端机 TTI（AC-82） | ≤2.5s（Lighthouse Mobile） | ✅ | ☐ |
| PERF-3 | 列表帧率（AC-83） | 100 条 ≥50fps；500 条 ≥40fps（中端安卓真机） | ✅ | ☐ |
| PERF-4 | **卡片区 DOM ≤300（AC-84）** | `document.querySelectorAll('[data-video-card], [data-video-card] *').length <= 300`（DevTools 实测） | ✅ | ☐ |
| PERF-5 | 主 chunk ≤120KB gzip | 测试计划 §7.4 脚本 | ✅ | ☐ |
| PERF-6 | 主 chunk 不含 hls.js | 同上 | ✅ | ☐ |
| PERF-7 | 1MB JSON 解析无 >100ms 长任务 | MT-19 | ⚠️ 非阻塞 | ☐ |

### 2.7 配置与文档（全部阻塞）

| # | 检查项 | 通过标准 | 阻塞 | 勾选 |
| --- | --- | --- | --- | --- |
| CFG-1 | `.gitignore` 完整 | 含 `node_modules`/`dist`/`coverage`/`playwright-report`/`test-results`/`.env*`/`*.local` | ✅ | ☐ |
| CFG-2 | **无 `.env` 文件被提交** | `git ls-files \| grep -E "^\.env"` 结果为空 | ✅ | ☐ |
| CFG-3 | 无 `console.log` 残留 | `grep -rn "console\.log" src/` 结果为 0（`logger` 除外） | ✅ | ☐ |
| CFG-4 | `README.md` 存在且含启动/构建/测试/免责声明 | 人工检查 | ✅ | ☐ |
| CFG-5 | `index.html` 含 `viewport-fit=cover` + `theme-color` + `lang="zh-CN"` | 人工检查 | ✅ | ☐ |
| CFG-6 | `index.html` 含 `<!--GVH-CSP-->` 占位（供 Vite 插件注入） | 人工检查 | ✅ | ☐ |
| CFG-7 | `index.html` 含 `referrer` meta = `no-referrer` | 人工检查 | ✅ | ☐ |
| CFG-8 | `package.json` 的 `version` 为 `1.0.0` | 人工检查 | ✅ | ☐ |
| CFG-9 | 部署配置（§4）已落地 | CSP header 已配置并验证 | ✅ | ☐ |
| CFG-10 | 免责声明文案已放入设置页 | §5.4 文案已实现 | ✅ | ☐ |
| CFG-11 | 已知限制已登记 | §6 完整 | ✅ | ☐ |
| CFG-12 | 回滚方案已演练 | §7 演练记录 | ⚠️ 非阻塞 | ☐ |

### 2.8 检查清单统计

| 分组 | 条数 | 阻塞条数 |
| --- | --- | --- |
| §2.1 质量门 | 12（Q-1~Q-11 + Q-7b） | 12 |
| §2.2 AC 通过率 | 6 | 6 |
| §2.3 示例源验证 | 6 | 6 |
| §2.4 安全红线 | 22（SEC-1~SEC-20 + SEC-6b + SEC-6c） | 22 |
| §2.5 无障碍 | 10 | 9 |
| §2.6 性能门禁 | 7 | 6 |
| §2.7 配置与文档 | 12 | 11 |
| §2.10 E2E 必补项 | 3（E2E-D-05 / E2E-M-04 / E2E-A-01） | 3 |
| **合计** | **78** | **75** |

> **清单变化记录**
>
> | 阶段 | 变化 | 合计 / 阻塞 |
> | --- | --- | --- |
> | S5 初稿 | 基线 | 72 / 69 |
> | S5 复核后 | 新增 **Q-7b**（E2E spec 自行拦截外部请求）+ **SEC-6b**（`INVISIBLE_CHARS` 补 `\u00AD`/`\u2060`），均为对代码库实际状态复核后新发现 | 74 / 71 |
> | 2026-12-05 纠正 | 新增 **SEC-6c**（path / owner / repo 段无不可见字符残留）。**SEC-6b 已由 A 路修复并通过**，但风险定性从「绕过主机名白名单」纠正为「path / owner / repo 段的视觉伪装与字符残留」，需独立检查项覆盖真实暴露面 | **75 / 72** |
> | 2026-12-05 E2E 状态登记 | 新增 **§2.10**（3 项 E2E 必补项）。**42 个 E2E 用例 0 执行**（唯一阻塞：chromium 二进制未下载完成；`routes.ts` 拦截层已解除真实网络依赖）。原 Q-8「4 个 spec 全通过」无法在发布前自然满足，改为显式登记 3 项必补跑清单 | **78 / 75** |
>
> **SEC-6 / SEC-6b / SEC-6c 的分工**（避免后人误判）：
> - **SEC-6** — hostname 段不被绕过。保护来自 **WHATWG URL 的 IDNA 规范化**（浏览器/Node 内建），**不依赖 `INVISIBLE_CHARS` 正则**
> - **SEC-6b** — 正则本身已覆盖 `\u00AD` / `\u2060`（**已通过**）
> - **SEC-6c** — **path / owner / repo 段与简写形态**无残留字符。这才是正则的**真实暴露面**（URL 解析器不管这些段）

### 2.9 发布相关依赖清单

> 构建、测试与发布门禁所需的**全部** npm 依赖。发布负责人需确认 `package.json` 与 `node_modules` 均已就位。
> **特别注意**：某些依赖缺失时脚本会**直接报错**而非降级，容易在发布前最后一刻才暴露。

| 依赖 | 版本 | 用途 | 缺失后果 | 状态 |
| --- | --- | --- | --- | --- |
| `react` / `react-dom` | ^18.3.1 | UI 框架 | 构建失败 | ✅ |
| `zustand` | ^4.5.5 | 状态管理 | 构建失败 | ✅ |
| `@tanstack/react-virtual` | ^3.10.8 | 虚拟滚动（AC-84 的实现基础） | 构建失败 | ✅ |
| `hls.js` | ^1.5.17 | m3u8 播放（**动态 `import()`，独立 chunk**） | m3u8 在桌面 Chrome/Firefox/Edge 与全部安卓端不可播 | ✅ |
| `js-sha1` | ^0.7.0 | ID 生成（同步，替代异步的 `crypto.subtle`） | 构建失败 | ✅ |
| `vite` | ^5.4.11 | 构建 | — | ✅ |
| `typescript` | ^5.6.3 | 类型检查 | `npm run typecheck` 失败 | ✅ |
| `vitest` | ^2.1.6 | 单元/集成测试 | `npm test` 失败 | ✅ |
| **`@vitest/coverage-v8`** | **^2.1.6** | **覆盖率 provider**（`vite.config.ts` 的 `coverage.provider` 是 `v8`） | ⚠️ **`npm run test:coverage` 直接报错**（不是降级）。**A 路已于 2026-12-05 补齐** | ✅ |
| `@playwright/test` | ^1.49.0 | E2E | `npm run test:e2e` 失败 | ✅ |
| **`@axe-core/playwright`** | **^4.10.0** | **无障碍扫描**（AC-85/86/87/95） | `a11y.spec.ts` **import 即编译失败** | ✅ |
| `msw` | ^2.6.8 | 网络模拟（单元/集成） | 集成测试无法拦截请求 | ✅ |
| `jsdom` | ^25.0.1 | DOM 环境 | 单元/集成测试失败 | ✅ |
| `@testing-library/react` 等 | ^16.1.0 | 组件测试 | 集成测试失败 | ✅ |
| `eslint` / `typescript-eslint` / `prettier` | 9.x / 8.x / 3.x | Lint 与格式 | `npm run lint` 失败 | ✅ |
| `tailwindcss` / `postcss` / `autoprefixer` | 3.4.x | 样式 | 构建失败 | ✅ |
| `lighthouse` | ^12.x（`npx` 调用，不入 `package.json`） | MT-09 安卓 TTI 测量 | 需联网 `npx` 下载 | ⚠️ 手工项 |

**构建前必查的 2 个「缺失即报错」依赖**：
1. **`@vitest/coverage-v8`** — `vite.config.ts` 声明 `coverage.provider: 'v8'`，但该 provider 包原先未安装。**只加 `test:coverage` 脚本会直接报错**，必须同时声明依赖（已补）。
2. **`@axe-core/playwright`** — `a11y.spec.ts` 顶部 `import`，缺失时**编译阶段即失败**，整份 spec 无法执行（已补）。

### 2.10 E2E 执行状态与发布前必补项（阻塞）

> **⚠️ 2026-12-05 状态更新（第二次）**：chromium 已换 `npmmirror.com` 镜像下载完成，**E2E 已首次真实执行**。**结果不是绿灯** —— 见下方「架构级违反」。
>
> **历史状态（第一次，保留供追溯）**：`npx playwright test --list` → 42 tests in 4 files 就位，但**实际执行数为 0**（阻塞点为 chromium 二进制下载，53 分钟仅 53MB/150MB）。

**已验证层 vs 未验证层（2026-12-05 更新）**

| 层 | 命令 | 状态 |
| --- | --- | --- |
| 类型检查 | `npx tsc --noEmit` | ✅ **exit 0** |
| Lint | `npx eslint src tests` | ✅ **exit 0** |
| **单元 / 集成** | `npx vitest run` | ✅ **25 文件 / 694 测试全通过** |
| **E2E** | `npx playwright test` | ⚠️ **已执行，非全绿**。首次执行 `24 passed / 17 failed / 1 skipped`；修复进行中，最新 `35 passed / 6 failed / 1 skipped` |

**阻塞点状态变化**

| 阻塞点 | 状态 | 说明 |
| --- | --- | --- |
| chromium 二进制下载 | ✅ **已解除** | 换 `npmmirror.com` 镜像后 **40 秒**下载完成（此前 53 分钟仅 53MB/150MB） |
| 真实网络可达性 | ✅ **已解除** | `tests/e2e/routes.ts` 拦截层已覆盖全部外部请求，`raw.githubusercontent.com` 不可达不再阻塞（原 R-D3 flaky 风险不成立） |
| 配置与依赖 | ✅ **已就位** | `playwright.config.ts`（80 行 / 3 project）+ `@axe-core/playwright@^4.10.0` + 42 个用例全部编译通过 |
| **架构级违反** | 🔴 **新增阻塞** | **列表区双挂载**，见下方专项说明 |

---

#### 🔴 架构级违反：列表区双挂载（P0，阻塞发布）

**D-07 必须拆成两部分表述 —— 两者的验证状态完全不同**（主理人实测确认）

| D-07 的组成部分 | 架构要求 | 验证用例 | 当前状态 |
| --- | --- | --- | --- |
| **① 播放器 / `<video>` 全局唯一** | `<PlayerHost>` 全局只渲染一次，`<video>` 跨断点与旋转**永不卸载**（`02-architecture.md` §5.2 第 1696 行） | **`E2E-M-04`（AC-79 旋转播放不中断）** | ✅ **已验证通过**（主理人实跑确认）—— **D-07 的播放器部分已有自动化证据** |
| **② 列表 `<main>` 单实例** | 列表区只有一个实例，滚动位置跨断点保留（§5.2 第 1697 行） | **`E2E-D-01`（AC-72 默认态）/ `E2E-D-05`（AC-78 窗口缩放）** | 🔴 **当前被违反，且无证据** |

> **⚠️ 表述纪律：不要笼统说「D-07 无证据」** —— 播放器部分已由 `E2E-M-04` 验证通过；**无证据且被违反的只有列表区这一半**。

| 项 | 内容 |
| --- | --- |
| **现象** | DOM 中存在**两个** `data-testid="video-grid"`，实测 `count() → 2` |
| **根因** | `src/App.tsx:643` 与 `:664` **各渲染了一次** `renderListArea(...)`（`:603` 定义），即桌面与安卓布局各持有一份列表区实例 |
| **违反的架构条款** | `02-architecture.md` **§5.2 第 1697 行**「列表 `<main>` 只有一个实例，滚动位置跨断点保留」；**§5.8**；**T04 DoD ①**（「`AppShell` 同时挂载双布局并用 CSS 显隐」的正确含义是**布局壳**双挂载，**不是**列表区内容双份） |
| **连带影响** | ① **`E2E-D-05`（AC-78 窗口缩放不丢状态）失败** —— 但**根因不是 D-07 的 `<PlayerHost>` 部分**（那部分已由 `E2E-M-04` 验证通过），而是列表区双挂载；<br>② R-A11（旋转/断点切换时播放中断）的缓解措施 ②「列表 `<main>` 单一实例」**失效**（**缓解措施 ①「D-07 单一 `<PlayerHost>` 常驻」仍有效**）；<br>③ AC-51（滚动位置保持）失去架构保障 |
| **修复方向（已派工）** | B 路改 `AppShellProps` 增加 **`listArea` 槽位**，由 `AppShell` 渲染**唯一**一份列表区并把 ref 交给当前布局；A 路随后改回**单 ref** |
| **修复后必须重跑** | ① **`E2E-D-05`**（AC-78 窗口缩放）—— 验证列表区单实例；<br>② **`E2E-D-01`**（AC-72 默认态）—— 同上；<br>③ **`E2E-M-04`**（AC-79 旋转）—— **虽已通过，但修复涉及 `AppShellProps` 结构变更，需回归确认播放器部分未被破坏** |
| **状态** | 🔴 **修复中**。**阻塞 v1.0 发布** |

> **⚠️ 判断纪律**：D-07 目前的结论是「**待验证**」而非「已违反」或「已成立」。列表双挂载是**实现偏离架构**，修掉后 D-07 仍需重新验证。**不得因这两条当前失败就断言 D-07 设计有误** —— 设计是对的，实现没做到。

---

**发布前必须补跑的 3 项（全部阻塞）**

| 实际 ID | 语义 ID | 语义 | 为什么关键 | 当前状态 |
| --- | --- | --- | --- | --- |
| **E2E-D-05** | E2E-D-24 | **窗口 1440px → 360px 缩放不丢状态** | 验证 **D-07 的列表区部分**（`<main>` 单实例）。**失败意味着布局层重构**，且连带影响 AC-51 / AC-78 / AC-79 | 🔴 **失败**（根因：列表双挂载，修复中） |
| **E2E-M-04** | E2E-M-07 | **旋转屏幕播放不中断、进度不丢失** | 验证 **D-07 的播放器部分**（`<video>` 跨旋转永不卸载） | ✅ **已通过**（主理人实跑确认）。**但修复涉及 `AppShellProps` 结构变更，需回归重跑确认未被破坏** |
| **E2E-A-01** | E2E-A-03 | **axe-core 扫描无违规（含对比度）** | **§2.5 的 54 条可访问性检查表中，有 12 条的唯一自动化覆盖来源** | ⚠️ 待确认 |

> **ID 换算提醒（QA-D-08 ② 已提至 P2）**：语义 ID 与实际 ID **不是同一套编号**，执行前必须查 `docs/05-test-plan.md` **§2.17 映射表**。
>
> **🔴 特别警惕 `E2E-M-04`**：`05-test-plan.md` §2.13 把**语义** `E2E-M-04` 登记给 **AC-73（底部导航）**，但 `tests/e2e/mobile.spec.ts:141` 的**实际** `E2E-M-04` 是 **AC-79（旋转播放不中断）**。**若按语义 ID 理解会漏掉旋转验证** —— 而这条正是 **D-07 播放器部分目前唯一的自动化证据**，误判会让该证据被误认为不存在。该条已由 P3 提至 **P2**，详见 `05-test-plan.md` §2.17 专项说明。
>
> **建议补跑顺序**：先完成列表双挂载修复 → 重跑 `E2E-D-05` → `E2E-D-01` → **回归 `E2E-M-04`** → `E2E-A-01` → 最后跑全量 42 项并连跑 3 次确认无 flaky。
>
> **若修复后仍有失败**：不得发布。应在发布说明中明确声明「v1.0 的 E2E 层存在 N 项未通过用例」，并把失败项列为发布后第一优先修复项。

---

## 3. 构建与产物

### 3.1 构建命令

```bash
# 1. 干净安装（使用 lockfile，保证可复现）
npm ci

# 2. 类型检查
npm run typecheck

# 3. Lint
npm run lint

# 4. 单元/集成测试 + 覆盖率
npm test
npx vitest run --coverage

# 5. 构建
npm run build          # 内部执行 tsc --noEmit && vite build

# 6. 验证产物（测试计划 §7.4）
bash scripts/verify-bundle.sh

# 7. E2E
npm run test:e2e

# 8. 依赖漏洞扫描
npm audit --production
```

### 3.2 产物目录

```
dist/
├── index.html                    入口 HTML（已注入 CSP meta）
├── favicon.svg                   站点图标
└── assets/
    ├── index-[hash].js           入口 chunk（≤120KB gzip）★ 首屏必载
    ├── vendor-react-[hash].js    React + ReactDOM + scheduler
    ├── hls-[hash].js             hls.js 独立 chunk ★ 仅播放 m3u8 时动态加载
    ├── [lazy]-[hash].js          其他懒加载 chunk（如 SettingsView）
    ├── index-[hash].css          Tailwind CSS 产物
    └── *.woff2                   （预期为 0 个：使用系统字体栈）
```

**chunk 规划**（`vite.config.ts` 的 `manualChunks` 已实现）：

| chunk | 内容 | 加载时机 | 大小目标 |
| --- | --- | --- | --- |
| `index` | 业务代码 + Zustand + react-virtual + js-sha1 + lucide（按需） | 首屏 | ≤120KB gzip |
| `vendor-react` | `react` + `react-dom` + `scheduler` | 首屏 | ~45KB gzip |
| **`hls`** | `hls.js` 完整包 | **仅当播放 `containerFormat === 'hls'` 的视频时** | ~70KB gzip |
| `[lazy]` | `SettingsView` 等低频组件 | 路由切换时 | <10KB gzip |

### 3.3 验证首屏包不含 hls.js

**方法一：脚本验证**（推荐，见测试计划 §7.4）
```bash
entry=$(ls dist/assets/index-*.js | head -1)
# 特征串检查：hls.js 的独有标识
if grep -qE "hlsDefaultConfig|EXT-X-STREAM-INF|Hls\.js|hls\.js v" "$entry"; then
  echo "❌ 入口 chunk 含 hls.js 代码"; exit 1
fi
echo "✅ 入口 chunk 不含 hls.js"
# 独立 chunk 必须存在
ls dist/assets/hls-*.js >/dev/null && echo "✅ hls 独立 chunk 存在"
```

**方法二：运行时验证**（更可靠）
```ts
// E2E 用例：加载应用后不播放 m3u8，断言 hls chunk 未被请求
const requests: string[] = [];
page.on('request', (r) => requests.push(r.url()));
await page.goto('/');
await page.waitForLoadState('networkidle');
expect(requests.some((u) => /hls-.*\.js/.test(u))).toBe(false);

// 播放一个 m3u8 视频后，断言 hls chunk 被请求
await page.click('[data-video-card][data-format="hls"]');
await page.waitForTimeout(2000);
expect(requests.some((u) => /hls-.*\.js/.test(u))).toBe(true);
```

**方法三：DevTools Network 面板**（人工）
1. 打开生产构建，`Network` 面板勾选 `JS`。
2. 加载首页，确认请求列表中**没有** `hls-*.js`。
3. 播放一个 m3u8 视频，确认此时才出现 `hls-*.js` 请求。

### 3.4 产物大小预算

| 项 | 预算 | 实际（发布时填写） |
| --- | --- | --- |
| 入口 chunk（`index-*.js`）gzip | ≤120KB | ______ KB |
| `vendor-react-*.js` gzip | ≤50KB | ______ KB |
| `hls-*.js` gzip | ≤80KB（不计入首屏） | ______ KB |
| `index-*.css` gzip | ≤15KB | ______ KB |
| `index.html` | ≤5KB | ______ KB |
| **首屏总计**（index + vendor-react + css + html）gzip | **≤190KB** | ______ KB |
| 懒加载 chunk 合计 gzip | ≤20KB | ______ KB |
| 字体文件 | **0 个** | ______ |

### 3.5 构建注意事项

| 项 | 说明 |
| --- | --- |
| **必须用生产构建** | 性能测量、CSP 验证、E2E 都必须针对 `dist/`，**不能测 dev server**（dev 有 HMR、ws 连接、放宽的 CSP） |
| CSP 注入依赖占位符 | `index.html` 必须保留 `<!--GVH-CSP-->` 注释；`vite.config.ts` 的 `cspPlugin` 用 `transformIndexHtml` 替换它。**若占位符被删，CSP 不会注入** |
| CSP 严格版只在生产生效 | `cspPlugin` 通过 `ctx.server !== undefined` 判断 dev；`vite build` 时走 `CSP_PRODUCTION` |
| `build.target` | 当前为 `es2022`（架构 §9.6 建议 `es2020`）。对「Chrome/Edge/Firefox/Safari 最新两版」无影响；若需支持更旧浏览器需改回 `es2020` |
| sourcemap | v1.0 建议**关闭**（`build.sourcemap: false`，默认）以减小产物体积；若需线上调试可临时开启 |
| 缓存策略 | 见 §4.4 |

---

## 4. 部署方式

### 4.1 静态托管选项

| 平台 | 优点 | 注意事项 | 推荐度 |
| --- | --- | --- | --- |
| **GitHub Pages** | 与项目同平台；免费；天然支持自定义 header（通过 `_headers` 不可用，需用 Actions 或 CDN） | GitHub Pages **不支持自定义 HTTP 响应头**，CSP 只能靠 meta。**这是主要限制** | ⭐⭐⭐（需接受 meta-only CSP） |
| **Cloudflare Pages** | 支持 `_headers` 文件自定义响应头；全球 CDN；免费额度充足 | 需绑定域名（可用 `*.pages.dev` 子域） | ⭐⭐⭐⭐⭐ **推荐** |
| **Vercel** | 支持 `vercel.json` 配置 headers；部署体验好 | 免费额度对静态站足够 | ⭐⭐⭐⭐⭐ **推荐** |
| **Netlify** | 支持 `_headers` / `netlify.toml`；表单等功能（不需要） | — | ⭐⭐⭐⭐ |
| **自建 Nginx** | 完全控制 | 需运维成本；需 HTTPS 证书 | ⭐⭐⭐（有运维能力时） |
| **对象存储 + CDN**（S3 + CloudFront / OSS + CDN） | 完全控制 header；成本低 | 配置复杂度较高 | ⭐⭐⭐⭐ |

**推荐**：**Cloudflare Pages 或 Vercel**（两者都支持 HTTP 头级 CSP，且免费额度对静态站充足）。

### 4.2 部署配置：Cloudflare Pages

**目录结构**（构建产物根目录）
```
dist/
├── _headers          ← Cloudflare Pages 的响应头配置
├── index.html
├── favicon.svg
└── assets/
```

**`public/_headers`**（需在构建前放入 `public/`，Vite 会原样复制到 `dist/`）
```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; connect-src 'self' https://raw.githubusercontent.com https://api.github.com https:; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'; manifest-src 'self'
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: cross-origin

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/index.html
  Cache-Control: public, max-age=0, must-revalidate

/favicon.svg
  Cache-Control: public, max-age=86400
```

### 4.3 部署配置：Vercel

**`vercel.json`**
```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        {
          "key": "Content-Security-Policy",
          "value": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; connect-src 'self' https://raw.githubusercontent.com https://api.github.com https:; font-src 'self' data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'; manifest-src 'self'"
        },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "Referrer-Policy", "value": "no-referrer" },
        {
          "key": "Permissions-Policy",
          "value": "accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()"
        },
        { "key": "Strict-Transport-Security", "value": "max-age=31536000; includeSubDomains; preload" },
        { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" },
        { "key": "Cross-Origin-Resource-Policy", "value": "cross-origin" }
      ]
    },
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    },
    {
      "source": "/index.html",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }
      ]
    }
  ]
}
```

### 4.4 CSP 配置详解

**为什么必须用 HTTP 头而不是只用 meta**

| 项 | meta CSP | HTTP 头 CSP |
| --- | --- | --- |
| 生效范围 | 仅当前文档 | 当前文档 + Worker + iframe（`frame-ancestors` 必须用头） |
| `frame-ancestors` | **无效**（meta 不支持） | ✅ 有效 |
| `report-uri` / `report-to` | **无效** | ✅ 有效 |
| 绕过风险 | 若有 `innerHTML` 注入点，meta 可能被移除 | 无法从页面内修改 |
| 优先级 | 与 HTTP 头同时存在时，**两者取交集**（更严格者生效） | 同左 |

**结论**：**HTTP 头是主防线，meta 是兜底**。两者内容保持一致（`vite.config.ts` 的 `CSP_PRODUCTION` 与 `_headers`/`vercel.json` 必须相同）。

**CSP 指令逐条说明**

| 指令 | 值 | 理由 |
| --- | --- | --- |
| `default-src` | `'self'` | 默认只允许同源 |
| `script-src` | `'self'` | **禁止内联脚本与 `eval`**；Vite 生产产物为外链 module |
| `style-src` | `'self' 'unsafe-inline'` | React 内联 `style` 属性（虚拟滚动定位）需要 `'unsafe-inline'`。**这是唯一保留的 unsafe 指令**，仅作用于样式，不构成脚本执行风险 |
| `img-src` | `'self' https: data: blob:` | 缩略图可来自任意 https 主机（PRD Q-02）；`data:`/`blob:` 用于占位封面 |
| `media-src` | `'self' https: blob:` | 视频直链 + hls.js 的 MSE blob URL |
| `connect-src` | `'self' https://raw.githubusercontent.com https://api.github.com https:` | 允许 raw / api.github.com 与任意 https（视频探测、第三方 CDN 分片） |
| `font-src` | `'self' data:` | 系统字体栈；预留 `data:` |
| `worker-src` | `'self' blob:` | **hls.js 的 `enableWorker` 使用 Blob URL Worker，必须放行** |
| `object-src` | `'none'` | 禁止 `<object>`/`<embed>`/`<applet>` |
| `base-uri` | `'self'` | 禁止 base 标签劫持 |
| `form-action` | `'none'` | 禁止表单外发（应用无表单提交） |
| `frame-ancestors` | `'none'` | 禁止被嵌套（防点击劫持）。**必须用 HTTP 头，meta 无效** |
| `manifest-src` | `'self'` | 预留（v1.0 无 manifest） |

**其他安全响应头**

| 头 | 值 | 作用 |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | 禁止 MIME 嗅探 |
| `X-Frame-Options` | `DENY` | 与 `frame-ancestors` 双重防护（兼容旧浏览器） |
| `Referrer-Policy` | `no-referrer` | **不向 GitHub / 视频 CDN 泄露页面 URL**（与 `index.html` 的 meta 一致） |
| `Permissions-Policy` | 全部禁用 | 禁止加速度计/摄像头/定位/麦克风等（应用不需要） |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` | 强制 HTTPS |
| `Cross-Origin-Opener-Policy` | `same-origin` | 隔离浏览上下文（防 Spectre） |
| `Cross-Origin-Resource-Policy` | `cross-origin` | **必须为 `cross-origin`**，否则视频/缩略图跨域加载会被拦截 |

**部署后验证命令**
```bash
# 1. 验证 CSP 头存在且内容正确
curl -sI https://your-domain.example/ | grep -i "content-security-policy"

# 2. 验证全部安全头
curl -sI https://your-domain.example/ | grep -iE "x-content-type|x-frame|referrer-policy|permissions-policy|strict-transport|cross-origin"

# 3. 验证缓存策略
curl -sI https://your-domain.example/assets/index-abc123.js | grep -i "cache-control"
# 预期：public, max-age=31536000, immutable

curl -sI https://your-domain.example/ | grep -i "cache-control"
# 预期：public, max-age=0, must-revalidate

# 4. 浏览器验证：打开 DevTools Console，确认无 CSP 违规报错
# 5. 播放一个 m3u8 视频，确认 worker-src blob: 未被拦截（hls.js Worker 正常）
```

### 4.5 缓存策略

| 路径 | `Cache-Control` | 理由 |
| --- | --- | --- |
| `/assets/*`（带 hash） | `public, max-age=31536000, immutable` | 文件名含内容 hash，内容变更即文件名变更，可永久缓存 |
| `/index.html` | `public, max-age=0, must-revalidate` | **必须每次校验**，否则发布新版本后用户拿到旧入口 + 新 chunk 引用（404 白屏） |
| `/favicon.svg` | `public, max-age=86400` | 可能变更，缓存 1 天 |

> **关键风险**：若 `index.html` 被强缓存，用户在发布新版本后会加载旧的 `index.html`，其引用的 `index-[旧hash].js` 已被 CDN 清理 → **白屏**。因此 `index.html` 的 `max-age=0` 是发布正确性的关键。

### 4.6 `theme-color` 与其他 meta

| meta | 值 | 位置 | 说明 |
| --- | --- | --- | --- |
| `theme-color` | `#0b0f19` | `index.html`（已有） | 安卓 Chrome 地址栏/状态栏颜色；与 `--gvh-bg` 一致 |
| `color-scheme` | `dark` | `index.html`（已有） | 声明深色主题，避免系统级浅色表单控件 |
| `referrer` | `no-referrer` | `index.html`（已有） | 与 HTTP 头 `Referrer-Policy` 双重保障 |
| `viewport` | `width=device-width, initial-scale=1, viewport-fit=cover` | `index.html`（已有） | `viewport-fit=cover` 是 `env(safe-area-inset-*)` 生效的前提 |
| `<html lang>` | `zh-CN` | `index.html`（已有） | 无障碍要求（E3） |
| `apple-mobile-web-app-capable` | — | **不加** | v1.0 不做 PWA，不声明为可安装应用 |
| `manifest` | — | **不加** | v1.0 不做 PWA（列入 v1.1 展望） |

### 4.7 `.gitignore` 检查

**当前内容**（已核验）：
```
node_modules
dist
coverage
playwright-report
test-results
.vite
.env
.env.*
!.env.example
*.local
.DS_Store
Thumbs.db
*.log
npm-debug.log*
```

**发布前需确认**
| # | 检查项 | 状态 |
| --- | --- | --- |
| 1 | `dist` 被忽略（构建产物不入库） | ✅ |
| 2 | `node_modules` 被忽略 | ✅ |
| 3 | `.env` / `.env.*` 被忽略（但 `.env.example` 例外） | ✅ |
| 4 | `coverage` / `playwright-report` / `test-results` 被忽略 | ✅ |
| 5 | **`.workbuddy` 未被忽略** | ⚠️ 建议加入 `.workbuddy/`（IDE/工具本地目录，不应入库） |
| 6 | 无 `.env` 文件被提交（`git ls-files \| grep -E "^\.env"` 为空） | 发布前确认 |

### 4.8 部署流程

```bash
# 1. 本地全量验证
npm ci && npm run typecheck && npm run lint && npm test && npm run build
bash scripts/verify-bundle.sh

# 2. 覆盖率（A 路已补 test:coverage 脚本；阈值 80，主理人裁决保持 80）
npm run test:coverage

# 3. E2E（playwright.config.ts 与 @axe-core/playwright 已就位；首次需装浏览器二进制）
npx playwright install chromium
npm run test:e2e

# 4. 依赖漏洞扫描
npm audit --production

# 5. 打 tag
git tag -a v1.0.0 -m "GitHub Video Hub v1.0.0"
git push origin v1.0.0

# 6. 部署（Cloudflare Pages / Vercel 会在 push 后自动构建，或手动）
# Cloudflare Pages: npx wrangler pages deploy dist --project-name=github-video-hub
# Vercel: npx vercel --prod

# 6. 部署后验证（§4.4 的验证命令 + 冒烟测试）
curl -sI https://your-domain.example/ | grep -i "content-security-policy"
# 打开生产 URL，执行 P0 冒烟：添加示例源 → 播放 → 搜索 → 筛选 → 清除数据

# 7. 保留上一版本产物（回滚用，见 §7）
# 建议在 CI 中归档 dist/ 为 artifact，或用平台自带的「部署历史」功能
```

---

## 5. 免责声明与合规

### 5.1 产品行为边界

| 行为 | v1.0 是否做 | 说明 |
| --- | --- | --- |
| **托管视频内容** | ❌ 不做 | 应用不存储、不分发任何视频文件；所有视频由浏览器直接从用户指定的 URL 加载 |
| **代理 / 中转** | ❌ 不做 | 无后端；所有请求由浏览器直连 GitHub 与视频 CDN |
| **转码** | ❌ 不做 | 使用浏览器原生解码；不引入软件解码 |
| **绕过站点限制** | ❌ 不做 | 不抓取第三方视频网站；不伪造 User-Agent/Referer（`#EXTVLCOPT` 指令被跳过，不生效）；不绕过付费墙/地域限制 |
| **下载** | ❌ 不做 | 无下载入口；「复制直链」只复制 URL 文本到剪贴板，**不触发浏览器下载** |
| **录制 / 截屏** | ❌ 不做 | 无 MediaRecorder、无 canvas 抓帧 |
| **上传** | ❌ 不做 | 无上传入口 |
| **账号 / 身份** | ❌ 不做 | 无登录；无用户身份数据 |
| **遥测 / 统计 / 分析** | ❌ 不做 | PRD Q-12 明确；无第三方 SDK；无 `sendBeacon`；无 Cookie |
| **数据收集** | ❌ 不做 | 仅 `localStorage` 存源描述符与 UI 偏好；不上报任何数据 |
| **解析用户粘贴的源内容** | ✅ 做 | **仅作为数据解析**（`JSON.parse` + 正则/状态机）；不执行、不渲染为 HTML、不构造 DOM |
| **展示源中的标题/描述文本** | ✅ 做 | 作为纯文本渲染（React 自动转义）；不渲染为 HTML |

### 5.2 「复制直链」的行为定义

| 项 | 规定 |
| --- | --- |
| 行为 | 将视频的原始 URL 字符串写入系统剪贴板 |
| 实现 | `navigator.clipboard.writeText(url)`；不可用时降级为隐藏 textarea + `document.execCommand('copy')` |
| **不触发下载** | 不创建 `<a download>`；不调用 `window.open`；不触发 `page.on('download')` |
| **不渲染为可点击链接** | 卡片与错误条中，URL 以**纯文本**展示（React 文本节点），不渲染 `<a href>`（防链接伪造，见架构 §10.3） |
| 剪贴板内容 | 完整的 `https://` URL（含 query 与 fragment，原样） |
| 权限 | **只写不读**。不调用 `navigator.clipboard.readText()` |
| 验证 | 测试计划 E2E-S-19（断言无 download 事件）+ E2E-S-06（断言列表区无 `<a href>`） |

### 5.3 版权与合规

| 层面 | 立场 |
| --- | --- |
| **应用自身代码** | 项目自有代码；许可证由项目所有者决定（发布前需在仓库根目录添加 `LICENSE`） |
| **内置示例源** | 使用 `mediaelement/mediaelement-files`（MediaElement.js 官方测试资源仓库）。该仓库文件为开源测试素材（Big Buck Bunny 为 Blender 基金会 CC-BY 3.0 开源动画；Echo Here We Are 为开源音乐短片）。**不内置 `iptv-org/iptv`**（其 Unlicense 只覆盖仓库自身索引数据，不覆盖收录的第三方广播机构内容） |
| **用户添加的源** | 用户自行粘贴的 GitHub 仓库地址；应用仅解析其公开可访问的配置数据。**应用不主动分发任何视频内容，也不主动索引任何第三方内容** |
| **第三方视频 URL** | 允许指向任意 `https` 主机（PRD Q-02）。应用不抓取、不转码、不存储；播放由浏览器直接向该主机发起请求 |
| **DMCA / 侵权投诉** | 应用无内容托管，无法响应针对具体视频内容的删除请求。投诉渠道应指向**视频实际托管方**（GitHub 或第三方 CDN）。设置页需说明这一点 |
| **责任边界** | 应用是「GitHub 公开仓库视频源配置的浏览与播放工具」，不提供内容；用户对其添加的源内容负责 |

### 5.4 设置页免责声明文案（建议实现）

> 位置：`src/ui/settings/SettingsView.tsx` 的「关于」区块。以下为建议文案，需主理人确认后由工程师实现。

**标题**：`关于 GitHub Video Hub`

**正文**：

```
GitHub Video Hub 是一个纯前端的浏览与播放工具，用于查看和播放 GitHub 公开仓库中的视频源配置。

本应用：
• 不托管、不存储、不分发任何视频内容 —— 所有视频由您的浏览器直接从您指定的地址加载
• 不提供下载功能 ——「复制直链」只会把视频地址复制到剪贴板，不会下载文件
• 不代理、不转码、不录制任何视频 —— 播放完全依赖您设备的浏览器原生解码能力
• 不抓取第三方视频网站，不绕过任何站点的访问限制
• 不收集任何个人信息，无账号体系、无遥测、无统计、无 Cookie
• 仅在本机浏览器存储您添加的源地址与界面偏好（localStorage，可用「清除本地数据」一键删除）

您添加的源内容仅作为数据被解析（JSON / M3U / Markdown），不会被执行，也不会被渲染为网页。

本应用对您添加的视频源内容不承担版权责任。若您认为某个视频侵犯了您的权利，请直接联系该视频的实际托管方（GitHub 或相应 CDN）。

已知限制：
• 不支持加密的 HLS 播放列表
• 不支持 FLV、DASH、WMV、RMVB、AVI 等格式
• H.265/HEVC 与 AV1 的播放能力取决于您的设备
• 目录源只扫描当前层，不递归子目录
• 私有仓库与需要登录的仓库无法访问
• 视频时长与分辨率仅来自源配置，不做自动探测
• 本地存储的源列表最多 20 个
```

**无障碍声明区块**（`04-ui-design.md` §13.5 E5 要求）：

```
无障碍说明

• 支持完整的键盘操作：Tab 遍历、Enter/Space 激活、方向键调整进度、Esc 关闭弹层
• 桌面端快捷键：空格/K 播放暂停、←/→ 快退快进 5 秒、↑/↓ 音量、M 静音、F 全屏、/ 聚焦搜索、Esc 退出
• 支持屏幕阅读器：所有交互元素均有可访问名称；播放进度条提供 role="slider" 与 aria-valuetext
• 文字对比度符合 WCAG 2.1 AA 标准（正文 ≥ 4.5:1）
• 尊重系统的「减少动态效果」设置
• 已知限制：安卓端不提供外接键盘的完整快捷键支持；触摸手势（长按、双击）无键盘等价操作
```

**诊断信息区块**（§8.2）：

```
遇到问题？

点击「复制诊断信息」可将以下内容复制到剪贴板，便于反馈问题时提供：
• 错误码（如 GVH-E-10）
• 您的浏览器与操作系统版本
• 出错时间
• 出错的源地址（若有）

诊断信息不包含任何视频内容、播放记录或个人身份信息。
```

### 5.5 发布前的合规确认

| # | 确认项 | 负责人 | 勾选 |
| --- | --- | --- | --- |
| C-1 | 仓库根目录已添加 `LICENSE`（项目自有代码的许可证） | 项目所有者 | ☐ |
| C-2 | `README.md` 含免责声明段落（与 §5.4 一致） | 发布负责人 | ☐ |
| C-3 | 设置页已实现 §5.4 的三段文案 | 工程师 | ☐ |
| C-4 | 确认内置示例源不包含 `iptv-org/iptv` | 工程师 | ☐ |
| C-5 | 确认无下载入口（`grep -rn "download" src/` 结果为 0 或仅注释） | 工程师 | ☐ |
| C-6 | 确认无第三方 SDK（`package.json` 无 analytics 类依赖） | 工程师 | ☐ |
| C-7 | 确认「复制直链」不触发下载（E2E-S-19） | QA | ☐ |
| C-8 | 确认无遥测（E2E-S-09/15/16/17） | QA | ☐ |

---

## 6. 已知限制

> v1.0 发布时必须如实登记的限制。**不得隐瞒未验证项。**

### 6.1 功能边界限制（PRD 已明确）

| # | 限制 | 影响 | 规避方式 | 计划版本 |
| --- | --- | --- | --- | --- |
| L-01 | 不支持加密 HLS 播放列表（`#EXT-X-KEY`） | 加密流源整体失败或条目被跳过 | 提示「该播放列表为加密流，暂不支持播放」 | v2.0 评估 |
| L-02 | 不支持 FLV / DASH(`.mpd`) / WMV / RMVB / AVI / MPG / TS | 此类文件被条目级拒绝或标记「格式不兼容」 | 提示「建议改用 MP4(H.264) 或 WebM」+「复制直链」 | 不计划（浏览器无原生支持） |
| L-03 | H.265/HEVC 与 AV1 的播放能力**取决于设备** | 部分设备无法播放 | 播放失败时按 `GVH-E-12` 处理，文案给出建议格式 | 不计划（依赖设备能力） |
| L-04 | 目录源**不递归子目录** | 子目录中的视频不可见 | 记 warning「子目录未扫描」；用户可单独添加子目录为源 | v2.0（需限流策略评估） |
| L-05 | **不做视频元数据自动探测** | `duration`/`resolution` 缺失时为 `null`；UI 显示 `--:--` | 依赖源配置字段；播放时浏览器会加载 metadata 但不回填 | v1.1 评估（PRD Q-04） |
| L-06 | **无离线缓存** | 断网时完全不可用（除已渲染的列表） | 错误态提供「加载内置示例源」→ 静态兜底文案 | v2.0（PWA） |
| L-07 | **无账号体系** | 源列表不跨设备同步 | 用户可手动重新添加 | 不计划（与定位冲突） |
| L-08 | 源列表最多 20 个 | 超出时提示删除 | — | 不计划（PRD F-11） |
| L-09 | 私有仓库 / 需要登录的仓库不可访问 | 401 错误 | 提示「该仓库为私有或需要登录」 | v2.0（需安全评审） |
| L-10 | 无播放进度记忆 / 续播 | 刷新页面后播放位置丢失 | 进度仅在同一次播放会话内保留（用于重试） | v2.0 |
| L-11 | 无字幕支持 | 源配置中的字幕字段被忽略 | `VideoElement` 预留插槽 | v2.0 |
| L-12 | 无排序功能 | 列表按源内顺序排列 | 用户可用筛选缩小范围 | v1.1 |
| L-13 | 无播放列表分组 | 一个源 = 一个 Playlist | — | v1.1 |
| L-14 | 无收藏 / 观看历史 | — | — | v1.1 |
| L-15 | 桌面快捷键仅 8 个基础键 | 无快捷键帮助面板 | — | v1.1 |
| L-16 | 标签筛选最多 30 个选项 | 超出需用搜索缩小范围 | 按出现次数降序 | v1.1（搜索式标签选择） |
| L-17 | 不支持 iOS / 微信内置浏览器专项适配 | 保证不崩溃，但不保证体验 | — | v2.0 |
| L-18 | 无导出 / 导入源列表 | 源列表迁移需手动重新添加 | — | 不计划（PRD Q-15） |

### 6.2 验证覆盖限制（9 项未核验项，如实登记）

> 依据 `docs/08-source-candidates.md` §4。**以下 9 项在 v1.0 发布前未完成真实端到端验证，仅用合成 fixture 覆盖逻辑。**

| # | 未核验项 | 对应错误码/AC | 已做的验证 | 风险 | 发布后建议 |
| --- | --- | --- | --- | --- | --- |
| **U-01** | 真实 Git LFS 指针文件实例 | `GVH-E-15` | 合成 fixture（依据 git-lfs spec v1 公开格式）覆盖单测 | 真实 LFS 仓库的 contents API `size` 字段行为可能有差异 | 若用户提供已知 LFS 仓库，补充端到端验证 |
| **U-02** | 加密 HLS（`#EXT-X-KEY`）真实实例 | `GVH-E-09` | 合成 M3U fixture 覆盖单测（全加密 / 混合 / `METHOD=NONE` 三分支） | 真实加密流的指令组合可能更复杂 | 用 ffmpeg 生成加密 HLS 并上传测试仓库验证 |
| **U-03** | >5MB 配置文件真实实例 | `GVH-E-14` | 合成 5MB+ 文本覆盖单测（`Content-Length` 预判 + 流式累计双路径） | 极低（已核验的最大真实配置仅 123KB） | 无需补充 |
| **U-04** | HEVC / AV1 编码不兼容实例 | `GVH-E-12`、AC-59 | mock `MediaError(4)` + `MediaSource.isTypeSupported` mock 覆盖单测 | **真实设备上的文案与状态未验证** | MT-05 需人工提供 HEVC 样本；若无样本，**在发布说明中声明「HEVC/AV1 兼容性未在 v1.0 发布前完成真机验证」** |
| **U-05** | WMV / RMVB / AVI 实例 | `GVH-E-12` | 扩展名判定单测（判定发生在发请求之前，无需真实文件） | 极低 | 无需补充 |
| **U-06** | 真实 `cors_blocked` 实例（无 CORS 头的第三方视频） | `GVH-E-11`、AC-58 | MSW 模拟「cors fetch 抛错 + no-cors 可达」覆盖单测与集成测试 | **真实第三方 CDN 的 CORS 行为未验证** | 用户反馈渠道收集真实案例 |
| **U-07** | `iptv-org/iptv` 的 `streams/*.m3u` 全量扫描 | — | 仅扫 26 个 a–b 开头的文件 | **不影响**（主理人已裁决不用该仓库） | 不适用 |
| **U-08** | `iptv-org/iptv` 的 DMCA 处置历史 | — | 未检索 | **不影响**（已裁决不用该仓库） | 不适用 |
| **U-09** | `iptv-org/iptv` 的 `streams/` 总文件数与总大小 | — | 仅抽样 | **不影响** | 不适用 |

**发布说明中必须包含的声明**（建议原文）：

```
v1.0 的验证覆盖说明

以下场景在发布前仅通过合成测试数据（fixture）验证了处理逻辑，未获得真实样本进行端到端验证：
• Git LFS 指针文件（GVH-E-15）
• 加密 HLS 播放列表（GVH-E-09）
• 超过 5MB 的配置文件（GVH-E-14）
• H.265/HEVC 与 AV1 编码（GVH-E-12）
• WMV / RMVB / AVI 容器（GVH-E-12）
• 第三方 CDN 的跨域阻断（GVH-E-11）

若您在使用中遇到上述场景并发现处理不符合预期，请通过应用内「复制诊断信息」反馈。
```

### 6.3 测试覆盖限制

| # | 限制 | 影响 | 缓解 |
| --- | --- | --- | --- |
| T-01 | 手工测试 18 项无自动化替代 | 回归成本高 | 每项给出可执行步骤与测量脚本；v1.1 评估用 Playwright 模拟器覆盖部分项 |
| T-02 | 性能 AC 依赖真实设备，CI 无法覆盖 | 安卓 TTI/帧率只能人工测 | 保留 Lighthouse 与 DevTools 测量脚本 |
| T-03 | 跨浏览器矩阵 8 组需人工执行 | 回归成本高 | P0 冒烟流程标准化；Safari/Firefox 只测 P0 冒烟 |
| T-04 | Android 模拟器无法验证真实硬件解码 | HEVC/Theora/AV1 必须用真机 | MT-05/MT-11 强制真机 |
| T-05 | 真实源（尤其直播流）不稳定 | E2E 可能 flaky | E2E 默认拦截网络；仅 1 个冒烟用例放行真实网络。**2026-12-05 更新**：`routes.ts` 拦截层已覆盖全部外部请求，E2E 不再依赖真实网络可达性 |
| **T-06** | **E2E 层已执行但非全绿（最新 `35 passed / 6 failed / 1 skipped`）** | **发现 1 项架构级违反（列表区双挂载）** + 5 项其他失败。**D-07 需拆分表述**：播放器部分**已由 `E2E-M-04` 验证通过**；列表区部分**被违反且无证据** | **§2.10 已登记 3 项必补跑清单**（E2E-D-05 / E2E-M-04 / E2E-A-01）+ 架构级违反专项说明 + **D-07 两部分验证状态对照表**。chromium 阻塞已解除（镜像后 40 秒）；**当前阻塞是修复列表双挂载后重跑 `E2E-D-05` / `E2E-D-01` 并回归 `E2E-M-04`** |

### 6.4 平台与兼容限制

| # | 限制 | 说明 |
| --- | --- | --- |
| P-01 | Android WebView 的视频解码能力因机型而异 | Theora（`.ogv`）在部分 WebView 不支持；HEVC 依赖硬件 |
| P-02 | iOS Safari 未做专项适配 | PRD §11.1 明确「保证不崩溃即可」；实际可能存在布局/播放差异 |
| P-03 | 微信内置浏览器未做适配 | 同上 |
| P-04 | Firefox 的 `MediaSource.isTypeSupported` 行为可能与 Chromium 不同 | 影响 `formatSupport` 的编码能力探测文案准确性（不影响播放本身） |
| P-05 | Safari 的 `100dvh` 支持需验证 | 若不支持，回退到 `100vh`（安卓 Chrome 地址栏场景会有轻微溢出） |
| P-06 | 浏览器自动播放策略 | 应用不自动播放，需用户手势；`play()` 被拒时显示「点击播放」 |

### 6.5 已知 P2 / P3 缺陷（发布时填写）

| # | 级别 | 现象 | 影响 | 规避方式 | 计划修复版本 |
| --- | --- | --- | --- | --- | --- |
| **QA-D-07** | **P2** | **全失效 + 有缩略图的卡片形态，DOM 节点数 13~14 / 卡，24 卡 = 312~336，超出 AC-84 的 ≤300 预算** | 触发条件为「24 张卡片**全部失效**且**均带缩略图**」的边界场景；**默认路径达标（264~288）** | 见下方「QA-D-07 详细说明」 | **v1.1** |
| **QA-D-08** | **P2** ⬆️ | **E2E 用例 ID 语义错位**：`tests/e2e/*.spec.ts` 的实际 ID 是按文件内顺序重编号的，与 `05-test-plan.md` §2 的语义 ID 不是同一套 | 语义 ID 无法直接在 spec 中 grep 定位；QA 执行与缺陷登记需人工换算。**② `E2E-M-04` 冲突会直接导致错误结论**（见下方说明） | 已在 `docs/05-test-plan.md` **§2.17** 补「语义 ID ↔ 实际 ID」映射表；**不改测试代码、不重命名 spec** | **v1.1**（重编号与 QA 执行记录已绑定，改动成本大于收益） |
| — | — | *待 QA 补充执行后填写（≤5 个）* | — | — | — |

**QA-D-07 详细说明（P2，不路由给工程师修复）**

| 项 | 内容 |
| --- | --- |
| **实测数据** | 全失效 + 有缩略图的卡片形态 DOM = **13~14 节点 / 卡**；24 卡渲染时 **312~336 > 300**（AC-84 预算） |
| **根因** | 失效卡的主按钮是 `disabled`，**`disabled` 元素不可聚焦** —— 此时「更多操作」按钮是**键盘用户的唯一入口**，因此必须常驻 DOM。实现见 `src/ui/list/VideoCard.tsx:205`：`renderMoreButton = focusWithin \|\| broken`（失效态下强制渲染） |
| **为什么不修** | **QA 与主理人一致判断：B 路处理正确 —— 不应为 DOM 预算牺牲键盘可达性**。把「更多操作」改为条件渲染会让失效卡的键盘用户完全失去操作入口，属可访问性倒退，代价大于 AC-84 的边界超标 |
| **触发条件** | 需「24 张**全部**失效」**且**「全部带缩略图」同时成立。**默认路径（存在可播卡片或无缩略图）达标 264~288** |
| **AC-84 口径** | 主理人裁决 2：卡片区含后代节点总数 ≤300，用 `document.querySelectorAll('[data-video-card], [data-video-card] *').length` DevTools 实测 |
| **v1.1 优化方向（两选一）** | ① **`::after` + `attr(aria-label)` 伪元素方案** —— 保留可聚焦性但省掉真实 DOM 节点（伪元素不计入 `querySelectorAll`）；<br>② **全失效场景动态降级** —— 检测到「全部失效」时把 `maxRenderedCards` 从 24 降到 **23**（23 × 14 = 322 仍超，需配合 ① 或降到 21；最终取值以 v1.1 实测为准） |
| **发布处置** | **不阻塞 v1.0 发布**。作为已知限制登记；若用户反馈「列表滚动卡顿」，优先按 v1.1 方向 ① 优化 |

**QA-D-08 ② 提级说明（`E2E-M-04` 双重语义，P3 → P2，2026-12-05 主理人确认）**

| 项 | 内容 |
| --- | --- |
| **冲突** | `05-test-plan.md` §2.13 把**语义** `E2E-M-04` 登记给 **AC-73（底部导航）**；但 `tests/e2e/mobile.spec.ts:141` 的**实际** `E2E-M-04` 是 **AC-79（旋转播放不中断、进度不丢失）** |
| **为什么不是普通 ID 混乱** | ① **AC-79 是架构 D-07 的验证用例** —— D-07 是 AC-51/78/79 的根本保证，失败意味着布局层重构；<br>② **`E2E-M-04` 正好在 §2.10 的发布前必补跑清单里** |
| **误判后果** | 若补跑时按语义 ID 理解（以为是 AC-73），会**漏掉旋转验证**，让 **D-07 继续无自动化证据** —— 而 D-07 恰恰是本轮已发现架构级违反（列表双挂载）的同一决策域 |
| **提级理由** | P3 的判定前提是「仅增加操作成本、不影响正确性」。本条**直接影响必补跑清单的执行正确性**，且被误判的用例是架构级验证点 —— 属「**会导致错误结论**」而非「增加操作成本」，故提至 **P2** |
| **处置** | ① `05-test-plan.md` §2.17 已给出正确映射（语义 `E2E-M-07` → 实际 `E2E-M-04`）并新增专项说明；<br>② §2.10 必补跑清单用实际 ID 并标注语义 ID 与对应 AC；<br>③ **不改测试代码、不重命名 spec** |

---

## 7. 回滚方案

### 7.1 回滚触发条件

| # | 触发条件 | 严重度 | 回滚时限 |
| --- | --- | --- | --- |
| RB-1 | 生产环境白屏（任何主流浏览器） | P0 | 立即（≤15 分钟） |
| RB-2 | 核心功能不可用（无法添加源 / 无法播放） | P0 | 立即 |
| RB-3 | 安全漏洞（XSS 可执行 / CSP 失效 / 数据泄露） | P0 | 立即 |
| RB-4 | localStorage 数据损坏导致崩溃 | P0 | 立即 |
| RB-5 | 大量用户反馈同一 P1 问题（≥5 例） | P1 | 评估后 24 小时内 |
| RB-6 | 性能严重退化（TTI 超标 2 倍以上） | P1 | 评估后 24 小时内 |
| RB-7 | 布局严重破版（某断点完全不可用） | P1 | 评估后 24 小时内 |

### 7.2 回滚方式

| 部署平台 | 回滚操作 | 预计耗时 |
| --- | --- | --- |
| **Cloudflare Pages** | Dashboard → Deployments → 选上一版本 → `Rollback to this deployment` | <1 分钟 |
| **Vercel** | Dashboard → Deployments → 选上一版本 → `Promote to Production` | <1 分钟 |
| **Netlify** | Dashboard → Deploys → 选上一版本 → `Publish deploy` | <1 分钟 |
| **GitHub Pages** | 重新部署上一 commit（`git revert` + push，或 Actions 手动触发指定 ref） | 2~5 分钟 |
| **自建 Nginx** | 切换 `root` 指向备份的上一版本目录（保留 `dist-v1.0.0-prev/`） | <1 分钟 |
| **对象存储 + CDN** | 上传上一版本产物并刷新 CDN 缓存 | 5~15 分钟（CDN 生效时间） |

**通用兜底**（所有平台都适用）：
```bash
# 本地保留上一版本的完整产物
cp -r dist dist-backup-$(date +%Y%m%d-%H%M%S)

# 回滚到指定 commit 重新部署
git checkout v1.0.0-rc1
npm ci && npm run build
# 然后按平台方式部署 dist/
```

### 7.3 数据兼容（localStorage）

**当前持久化结构**（`docs/03-data-format.md` §6.4）

```json
// gvh.sources.v1
{ "version": 1, "sources": [ /* SourceRef[] */ ] }

// gvh.ui.v1
{ "version": 1, "ui": { "activeSourceId": "...", "listMode": "grid", "sidebarCollapsed": false } }
```

**回滚兼容性矩阵**

| 场景 | 是否兼容 | 处理 |
| --- | --- | --- |
| v1.0 → v1.0（补丁版本回滚） | ✅ 完全兼容 | 数据结构不变；用户无感 |
| v1.0 → v1.0-rc（回滚到发布候选） | ✅ 兼容 | 同上 |
| v1.1 → v1.0（**未来**回滚） | ⚠️ 取决于 v1.1 的变更类型 | 见下表 |
| 任何版本 → 读取到 `version !== 1` | ✅ 安全降级 | `corrupted=true` → 重置为空 + 提示 `GVH-E-19`（**不会崩溃**） |
| 任何版本 → 读到损坏 JSON | ✅ 安全降级 | 同上 |

**未来 v1.1 回滚到 v1.0 的兼容性规则**（提前约定）

| v1.1 的变更 | 回滚到 v1.0 的影响 | 约定 |
| --- | --- | --- |
| 新增**可选**字段（如 `sources[].note`） | v1.0 忽略未知字段 → **兼容** | v1.1 必须保持 `additionalProperties: true` 的读取容忍 |
| 新增枚举值（如 `SourceFormat` 新增 `'yaml'`） | v1.0 的 `validateSourceRef` 会拒绝该项 → 该源被丢弃（不崩溃） | v1.1 应同时保留旧值兼容；v1.0 需在 `validateSourceRef` 中对未知 `format` 降级为 `'unknown'` 而非拒绝 |
| 修改字段类型（如 `path` 改为数组） | v1.0 拒绝该源 | **必须用新键名**（`gvh.sources.v2`），并保留 `v1` 键直到 v1.1 稳定 |
| 删除字段 | v1.0 缺少该字段 → 使用默认值 | 可接受 |
| 键名变更（`gvh.sources.v1` → `v2`） | v1.0 读不到 `v1` → 源列表为空（不崩溃，提示 `GVH-E-19`） | v1.1 必须实现 `v1 → v2` 迁移并**在迁移完成后保留 `v1` 键 30 天** |

**回滚后用户数据的处理**

| 情况 | 处理 |
| --- | --- |
| 用户数据兼容 | 无需任何操作；用户无感 |
| 用户数据不兼容（源被丢弃） | 应用展示 `GVH-E-19` 提示「本地存储不可用，源列表仅在本次会话有效」；用户需重新添加源。**应在发布说明中提前告知「回滚可能导致源列表需要重新添加」** |
| 紧急清除 | 用户可在设置页点「清除本地数据」手动清空 |

### 7.4 回滚后验证

```bash
# 1. 验证入口 HTML 已回滚
curl -s https://your-domain.example/ | grep -o 'assets/index-[a-z0-9]*\.js'

# 2. 验证 CSP 头仍在
curl -sI https://your-domain.example/ | grep -i "content-security-policy"

# 3. 浏览器冒烟：打开生产 URL
#    - 页面正常渲染（非白屏）
#    - 控制台无报错
#    - 「加载内置示例源」可用且能播放
#    - 刷新页面后源列表恢复（或提示 GVH-E-19）

# 4. 检查 CDN 缓存是否已刷新
curl -sI https://your-domain.example/ | grep -i "cache-control"
# 预期 index.html 为 max-age=0, must-revalidate
```

### 7.5 回滚演练（建议发布前执行一次）

| # | 步骤 | 通过标准 | 勾选 |
| --- | --- | --- | --- |
| 1 | 部署 v1.0.0-rc1 到预发布环境 | 部署成功 | ☐ |
| 2 | 在预发布环境添加 2 个源 + 设置 UI 偏好 | 数据写入 localStorage | ☐ |
| 3 | 部署 v1.0.0 到预发布环境 | 部署成功；用户数据保留 | ☐ |
| 4 | **回滚到 v1.0.0-rc1** | 回滚成功；用户数据保留；页面正常 | ☐ |
| 5 | 记录回滚耗时 | ≤15 分钟 | ☐ |
| 6 | 确认回滚后 `index.html` 的 `Cache-Control` 为 `max-age=0` | 是 | ☐ |

---

## 8. 发布后观测

### 8.1 观测约束（PRD Q-12）

| 约束 | 说明 |
| --- | --- |
| **无任何遥测** | PRD Q-12 明确「不记录、不上报」；AC-90 要求无统计/分析/广告请求 |
| **无服务端日志** | 纯静态站点，无后端，无访问日志分析 |
| **无错误上报** | 无 Sentry / 无 `window.onerror` 上报 |
| **无用户行为分析** | 无埋点、无漏斗、无热力图 |
| **无 Cookie / 无第三方脚本** | — |

**结论**：发布后**无法主动发现问题**，只能依赖用户主动反馈。这是产品的设计选择（隐私优先），但意味着：
1. 必须提供**低摩擦的反馈入口**；
2. 必须提供**结构化的诊断信息**（用户反馈时能带上关键上下文）；
3. 必须提供**用户可自查的排查手段**（错误码可对照文档）。

### 8.2 诊断信息格式（`toDiagnosticString`）

**输出格式**（`AppError.toDiagnosticString(env)` 的返回值）

```
GitHub Video Hub 诊断信息
错误码：GVH-E-10
时间：2026-12-05T12:00:00.000Z
平台：Windows 10
浏览器：Chrome 130.0.0.0
源地址：https://github.com/owner/repo/blob/main/playlist.json
视频地址：https://raw.githubusercontent.com/owner/repo/main/a.mp4
HTTP 状态：404
```

**字段约束**（PRD §9.5）

| 字段 | 是否包含 | 说明 |
| --- | --- | --- |
| 错误码 | ✅ 必含 | `GVH-E-00`~`GVH-E-20` |
| 时间戳 | ✅ 必含 | ISO 8601 UTC |
| 平台（简化 UA） | ✅ 必含 | 如 `Windows 10` / `Android 14` |
| 浏览器与版本 | ✅ 必含 | 如 `Chrome 130.0.0.0` |
| 源 URL | ✅ 有则含 | 用户输入的源地址 |
| 视频 URL | ✅ 有则含 | 出错的视频直链 |
| HTTP 状态码 | ✅ 有则含 | — |
| **视频内容** | ❌ 绝不含 | — |
| **解析结果 / Playlist** | ❌ 绝不含 | — |
| **用户输入的其他内容** | ❌ 绝不含 | 除源 URL 外不收集 |
| **设备指纹** | ❌ 绝不含 | 不生成任何指纹 |
| **IP 地址** | ❌ 绝不含 | 应用无法获取 |
| **localStorage 内容** | ❌ 绝不含 | 除源 URL 外不上报 |
| **播放记录 / 观看历史** | ❌ 绝不含 | 应用本就不记录 |

**实现约束**（测试计划 UT-088 验证）：
- 诊断信息在**用户点击「复制诊断信息」时才生成**，且只写入剪贴板，**不上报**。
- `context` 中除 `url` / `sourceUrl` / `httpStatus` 外的字段一律不进入诊断字符串。

### 8.3 反馈入口设计建议

**入口位置**（按优先级）

| # | 位置 | 形式 | 摩擦 |
| --- | --- | --- | --- |
| 1 | **错误态 / 错误条** | 「复制诊断信息」按钮（已有，AC-63 要求） | 最低（出错时就在眼前） |
| 2 | **设置页「关于」区块** | 「复制诊断信息」+「问题反馈」链接 | 低 |
| 3 | **设置页「遇到问题？」区块** | 说明如何反馈 + 常见问题自查清单 | 低 |

**反馈流程建议**

```
1. 用户遇到问题
   ↓
2. 点击「复制诊断信息」→ 诊断信息进入剪贴板
   ↓
3. 用户在反馈渠道（GitHub Issues / 邮件 / 社区）粘贴诊断信息 + 描述现象
   ↓
4. 维护者根据错误码定位问题（错误码 → docs/02-architecture.md §6.1 错误码表）
```

**「问题反馈」链接的形式建议**（由项目所有者决定）

| 形式 | 优点 | 缺点 |
| --- | --- | --- |
| GitHub Issues 链接 | 公开可追溯；与项目同平台 | 需 GitHub 账号 |
| 邮件地址 | 无门槛 | 需人工处理；易丢失 |
| 社区/群组 | 即时 | 不易追溯 |

> **注意**：无论哪种形式，**都不能在应用内自动提交**（否则构成数据上报，违反 Q-12）。必须是用户主动复制 + 主动粘贴。

**设置页「遇到问题？」区块建议文案**

```
遇到问题？

1. 先看错误提示中的「错误码」（如 GVH-E-10），对照下方常见问题
2. 点击「复制诊断信息」，把内容粘贴到反馈渠道
3. 附上您的操作步骤与预期结果

常见问题：
• GVH-E-01 / GVH-E-02（网络/超时）→ 检查网络后点「重试」
• GVH-E-03（GitHub 访问受限）→ 等待提示中的重置时间，或改用文件直链
• GVH-E-04 / GVH-E-05（找不到/私有仓库）→ 确认仓库为公开、链接正确
• GVH-E-10 / GVH-E-11（链接失效/跨域）→ 点「复制直链」在浏览器新标签页打开确认
• GVH-E-12（格式不兼容）→ 建议改用 MP4(H.264) 或 WebM
• GVH-E-15（LFS 文件）→ 该文件通过 Git LFS 存储，无法直接播放
• GVH-E-16（无可播放视频）→ 该源中没有受支持的视频文件
• GVH-E-19（本地存储不可用）→ 可能是隐私模式，源列表仅本次会话有效
```

### 8.4 发布后观测清单（人工，非自动）

| # | 观测项 | 方式 | 频率 | 负责人 |
| --- | --- | --- | --- | --- |
| O-1 | 反馈渠道的问题数量与分类 | 人工统计 GitHub Issues / 邮件 | 每日（首周）/ 每周 | 项目所有者 |
| O-2 | 错误码分布（从用户粘贴的诊断信息中提取） | 人工汇总 | 每周 | 项目所有者 |
| O-3 | 示例源可用性 | 每周执行 §2.3 的 S-1~S-4 验证命令 | 每周 | 项目所有者 |
| O-4 | 依赖安全公告 | `npm audit --production` + GitHub Dependabot | 每月 | 工程师 |
| O-5 | 浏览器新版本兼容性 | 新版 Chrome/Safari/Firefox 发布后跑 P0 冒烟 | 每次大版本发布 | QA |
| O-6 | 上游仓库变动（示例源被删/改名） | 执行 S-1~S-4 验证 | 每月 | 项目所有者 |

### 8.5 问题响应 SLA（建议）

| 级别 | 定义 | 响应时限 | 修复目标 |
| --- | --- | --- | --- |
| P0 | 白屏 / 核心功能不可用 / 安全漏洞 | 24 小时内响应 | 48 小时内修复或回滚 |
| P1 | 主要功能受损但有绕过方式 | 3 个工作日内响应 | v1.0.1 补丁 |
| P2 | 次要功能问题 / 边界场景 | 1 周内响应 | v1.1 |
| P3 | 建议 / 优化 | 2 周内响应 | 排期评估 |

---

## 9. v1.1 展望

### 9.1 PRD §11.2 的 P1 功能

| # | 功能 | 复杂度 | 依赖 | 预期收益 |
| --- | --- | --- | --- | --- |
| 1 | **播放列表 / 合集**（多 Playlist 分组、展开折叠） | 中 | 需扩展 `Playlist` 模型（一个源多个 Playlist） | 高 |
| 2 | **收藏与观看历史**（本地） | 中 | 需新增 localStorage 键（`gvh.favorites.v1` / `gvh.history.v1`）+ 容量评估 | 高 |
| 3 | **源刷新 + 变更 diff 提示**（「新增 N / 失效 M」） | 中 | 需缓存上次解析结果（与当前「不持久化解析结果」冲突，需重新设计） | 高 |
| 4 | **排序**（标题 / 时长 / 发布时间 / 加入顺序） | 低 | 纯 UI + `filterEngine` 扩展 | 中 |
| 5 | **完整键盘快捷键 + 快捷键帮助面板** | 低 | `useKeyboardShortcuts` 扩展 + 帮助面板组件 | 中 |
| 6 | **标签筛选优化**（搜索式标签选择） | 低 | `FilterPanel` 内新增搜索框 | 中 |

### 9.2 架构师建议的 v1.1 技术项

| # | 项 | 理由 | 优先级 |
| --- | --- | --- | --- |
| 1 | **评估 `@radix-ui/*` 无样式原语** | v1.0 自研 10 个组件约 600~800 行；若 v1.1 需复杂组件（Combobox、DatePicker、Toast 队列管理），Radix 提供成熟的无障碍实现且体积小（按需 3~8KB/组件）。**只在确实需要复杂组件时引入** | 评估 |
| 2 | **`src/utils/` 目录迁移** | v1.0 为控制文件数，把通用工具按「领域内聚」归入 `domain/schema.ts` 与 `config/env.ts`。若 v1.1 工具函数显著增多（>15 个），可迁移到 `src/utils/` 并按职责拆分（`utils/url.ts`、`utils/text.ts`、`utils/format.ts`） | 低（按需） |
| 3 | **`manifest.webmanifest` 支持添加到主屏幕** | 成本低（一个 JSON + `<link rel="manifest">`）；收益中等（安卓用户可加到桌面，获得类原生体验）。需注意：声明为可安装应用后，浏览器会期望 Service Worker（v1.0 不做离线缓存），可能产生「可安装但无离线能力」的用户困惑。**建议与 v2.0 的 PWA 一起做** | 中（v2.0 更合适） |
| 4 | **补充 9 项未核验项的真实样本验证** | 提升 `GVH-E-09`/`E-11`/`E-12`/`E-14`/`E-15` 的验证可信度 | 高 |
| 5 | **覆盖率阈值从 80 提到 90** | 与架构 T02 DoD 一致 | 高（v1.0.1 即可做） |
| 6 | **补齐测试计划 §2 映射的缺失单元用例**（约 30 个） | 提升回归安全性 | 高 |
| 7 | **评估 Playwright 模拟器覆盖部分手工测试项** | 降低 MT-01/MT-07/MT-09 的回归成本 | 中 |
| 8 | **`build.target` 决策（`es2022` vs `es2020`）** | 若需支持更旧浏览器，改回 `es2020` | 低 |

### 9.3 v1.1 需重新评估的架构决策

| # | v1.0 决策 | v1.1 是否需推翻 | 说明 |
| --- | --- | --- | --- |
| 1 | 不持久化解析结果（架构 A-06） | ⚠️ **需推翻** | 「源刷新 + diff」必须缓存上次解析结果；届时需重新设计存储容量（500 条 Video × 16 字段 ≈ 200KB，远超 100KB 预算）与「不缓存」的安全/隐私含义 |
| 2 | 状态不持久化（statusMap 仅内存） | ⚠️ **需推翻** | 「失效 M 个」的 diff 需要跨会话的 status 快照 |
| 3 | 不做全量预探测（架构 D-09） | ⚠️ **需重新评估** | diff 提示需要知道哪些条目失效，可能需要批量探测（需限流策略） |
| 4 | 统一虚拟滚动无阈值（架构 D-06） | ✅ 保持 | — |
| 5 | 单一 `<PlayerHost>` 不重挂载（架构 D-07） | ✅ 保持 | — |
| 6 | 不用 MUI（架构 D-01） | ✅ 保持 | 除非 v1.1 组件需求爆炸 |
| 7 | 手写校验不引入 Zod（架构 D-03） | ✅ 保持 | — |
| 8 | 目录源不递归（PRD Q-03） | ✅ 保持（v2.0 再评估） | — |

### 9.4 v2.0 展望（PRD §11.3，需重新立项）

| # | 功能 | 前置条件 |
| --- | --- | --- |
| 1 | 字幕（WebVTT / 源配置字幕字段） | `VideoElement` 已预留插槽；需扩展 `Video` 模型 |
| 2 | 播放进度记忆与续播 | 需 localStorage 容量评估 + 跨设备同步决策 |
| 3 | 可选 GitHub Token 访问私有仓库 | **需安全评审**（凭据存储、XSS 风险、Token 泄露后果） |
| 4 | 递归目录扫描 | **需限流策略评估**（API 调用量、缓存设计） |
| 5 | 可选自建轻量代理（解决 CORS 与限流） | **需成本与合规评估**；会破坏「纯前端无后端」定位 |
| 6 | iOS 专项适配 | 需 iOS 真机测试矩阵 |
| 7 | PWA 离线安装（不含视频缓存） | 需 Service Worker + manifest + 缓存策略 |

---

## 10. 风险与缓解

### 10.1 发布层面风险

| # | 风险 | 影响 | 概率 | 缓解措施 | 责任 |
| --- | --- | --- | --- | --- | --- |
| **R-D1** | ~~E2E 基础设施缺失（无 `playwright.config.ts`、缺 `@axe-core/playwright`）~~ | ~~高~~ | — | **已关闭**（2026-12-05 复核）。A 路已补齐：`playwright.config.ts`（80 行，3 project：desktop/mobile/a11y，`webServer` 用 `npm run build && npm run preview -- --port 4173 --strictPort`）与 `@axe-core/playwright@^4.10.0`（`package.json:27` + `node_modules` 已装）。剩余仅为 Q-7 的「能实际启动」执行确认 | A 路（已完成）→ 发布负责人（Q-7 确认） |
| **R-D1b** | ~~`INVISIBLE_CHARS` 正则缺 `\u00AD` / `\u2060`，可被用于 URL 视觉伪装~~ | **中**（原判「高」已下调，见下方定性纠正） | — | ✅ **已关闭（2026-12-05 主理人实测确认）**：① `src/github/sourceInputParser.ts:36` 已改为 `/[\u200B-\u200D\uFEFF\u00AD\u2060\u0000-\u001F\u007F]/g`；② A 路新增 5 个 R-D1b 单测（`sourceInputParser.test.ts` 20 → 25），测试总数 438 → 443；③ §2.4 SEC-6b 已通过，新增 SEC-6c 覆盖真实暴露面 | A 路（**已完成**） |
| **R-D1b′** | **风险定性纠正**：正则的真实暴露面是 **path / owner / repo 段与简写形态**，**不是 hostname** | 中 | 已发生 | **A 路回退验证发现**：WHATWG URL 的 IDNA 规范化会**静默丢弃 hostname 中的 U+00AD/U+2060**（`new URL('https://raw\u00AD.githubusercontent.com/...').hostname` → `raw.githubusercontent.com`），因此「伪装 hostname 绕过白名单」在**修复前就已不成立**。<br>**真实暴露面**：path 段字符以 `%C2%AD` / `%E2%81%A0` 残留（URL 解析器不做 IDNA）；简写形态 `o\u2060/r@main` **完全不经过 URL 解析器**，字符原样进入 `ref.owner`，**正则是唯一防线**。<br>**影响**：原判「高」下调为「中」（暴露面更窄但真实存在）；SEC-6b 的检查描述与测试计划 §5.2 / §12.1 B0-1 的表述均已纠正 | 高见远（已纠正） |
| **R-D1c** | ~~`package.json` 无 `test:coverage` 脚本 + 覆盖率阈值 80 与架构 DoD 90 不一致~~ | 低 | — | **已裁决（2026-12-05 主理人）**：① `test:coverage` 脚本已由 A 路补齐；② **阈值保持 80，不改 `vite.config.ts`**，架构 §12 T02 DoD ⑬ 已补记偏差与理由（DoD 是代码编写前的目标值；覆盖率是手段而非目的，为凑数字而补写的测试可能只是「跑过代码行」，不代表验证了行为）。A 路报告实际数值 | 主理人（已裁决）→ A 路（报告实测值） |
| **R-D2** | 静态托管平台不支持自定义 HTTP 头 | 中（`frame-ancestors` 与 `report-uri` 无效；CSP 降级为 meta-only） | 中 | ① 推荐 Cloudflare Pages / Vercel（支持 headers）；② 若用 GitHub Pages，需在发布说明中声明「CSP 仅通过 meta 生效，`frame-ancestors` 依赖 `X-Frame-Options`」 | 发布负责人 |
| **R-D3** | 示例源依赖第三方仓库（`mediaelement/mediaelement-files`）长期可用性 | 中（首次体验空白） | 中 | ① 静态兜底 `STATIC_SAMPLE_PLAYLIST`；② AC-63 静态说明文案；③ §8.4 的 O-3 每月验证；④ 已知限制中登记；⑤ 备选仓库记录在架构 §15 Q-01 | 项目所有者 |
| **R-D4** | 9 项未核验项缺真实端到端验证 | 中（`GVH-E-09`/`E-11`/`E-12`/`E-14`/`E-15` 的真实行为未验证） | 高 | ① 全部用合成 fixture 覆盖逻辑；② §6.2 如实登记；③ 发布说明包含「验证覆盖说明」声明；④ §8.3 反馈渠道收集真实案例；⑤ v1.1 补充验证 | QA + 项目所有者 |
| **R-D5** | GitHub API 限流在发布初期集中触发 | 中（目录源加载失败） | 中 | ① 文件类源走 raw（零配额）；② 限流时 raw 候选回退；③ 会话内保留上次结果标 `stale`；④ 错误提示含重置时间；⑤ 已知限制中说明「每小时 60 次匿名限额」 | 架构已缓解 |
| **R-D6** | 无遥测导致问题发现滞后 | 中（用户遇到问题但项目方不知道） | 高 | ① §8.3 的低摩擦反馈入口；② §8.2 的结构化诊断信息；③ §8.3 的常见问题自查清单；④ §8.4 的人工观测清单；⑤ §8.5 的响应 SLA | 项目所有者 |
| **R-D7** | 版权与合规风险 | 高 | 低 | ① 不用 `iptv-org/iptv`（主理人裁决 5）；② 不托管/不代理/不转码/不下载；③ §5.4 的免责声明；④ §5.3 的责任边界说明；⑤ §5.5 的合规确认清单 | 项目所有者 |
| **R-D8** | `index.html` 被 CDN 强缓存导致发布后白屏 | 高 | 低 | ① §4.5 强制 `index.html` 为 `max-age=0, must-revalidate`；② §4.4 的部署后验证命令；③ §7.4 的回滚后验证 | 发布负责人 |
| **R-D9** | 回滚后 localStorage 数据不兼容 | 中（用户需重新添加源） | 低（v1.0 内部回滚兼容） | ① §7.3 的兼容性矩阵；② 损坏时安全降级为 `GVH-E-19`（不崩溃）；③ 发布说明提前告知 | 发布负责人 |
| **R-D10** | 性能 AC 依赖真实设备，CI 无法覆盖 | 中（TTI/帧率可能不达标） | 中 | ① MT-01/MT-09 手工测量；② 保留 Lighthouse 脚本供回归；③ §2.6 性能门禁 | QA |
| **R-D11** | 跨浏览器矩阵 8 组测试成本高，可能被压缩 | 中（某浏览器存在未发现的问题） | 中 | ① P0 冒烟流程标准化；② Safari/Firefox 只测 P0 冒烟；③ §6.4 登记已知平台差异 | QA |
| **R-D12** | 免责声明文案未实现或与实际行为不符 | 中（合规风险） | 低 | ① §5.4 的文案需主理人确认；② §5.5 的 C-3 确认项；③ 发布前人工核对文案与实际行为一致 | 主理人 + 工程师 |
| **R-D13** | `build.target: 'es2022'` 与架构建议的 `es2020` 不一致 | 低 | 已发生 | 对「最新两版浏览器」无影响；若需支持更旧浏览器需改回 `es2020`（§3.5 已记录） | 工程师 |
| **R-D14** | `.workbuddy` 目录未加入 `.gitignore` | 低（工具本地目录可能入库） | 低 | §4.7 建议加入 `.workbuddy/` | 工程师 |
| **R-D15** | 未做回滚演练 | 中（真实回滚时可能操作失误） | 中 | §7.5 的 6 步演练清单（建议发布前执行） | 发布负责人 |

### 10.2 发布决策建议

| 条件 | 建议 |
| --- | --- |
| **R-D1b 未解决** | **已关闭**（2026-12-05 A 路已修复 + 5 个单测）。<br>**风险定性已纠正**：真实暴露面是 **path / owner / repo 段与简写形态**（URL 解析器不管），**不是 hostname**（由 WHATWG URL 的 IDNA 规范化保护）。发布前只需确认 SEC-6b（正则已覆盖）+ SEC-6c（path/owner/repo 段无残留）两项通过 |
| **R-D1b′ 未纠正表述** | **不得发布**。若文档仍把该风险描述为「绕过主机名白名单」，会误导后人以为 hostname 安全靠这个正则，且可能导致 QA 漏测真实暴露面（path/owner/repo 段）。**本轮已纠正** |
| ~~R-D1 未解决（E2E 基础设施缺失）~~ | **已关闭**（2026-12-05）。仅需在发布前确认 `npm run test:e2e` 能实际启动（Q-7） |
| ~~R-D1c 未解决（无 `test:coverage` / 阈值口径不一）~~ | **已裁决关闭**（2026-12-05）。Q-5 直接用 `npm run test:coverage`，阈值 80；A 路报告实测数值 |
| §2.3 示例源验证 S-5 失败（安卓真机 5 个视频不能全播） | 移除不兼容条目后发布（如 `echo-hereweare.ogv`），并在 §6.5 登记 |
| §2.4 安全红线任一项不通过 | **不得发布** |
| §2.5 无障碍 A11Y-1~A11Y-9 任一项不通过 | **不得发布** |
| §2.6 性能门禁 PERF-1~PERF-6 任一项不通过 | 评估是否可接受；TTI/帧率超标需优化后发布 |
| P0 或 P1 缺陷未清零 | **不得发布** |
| §6.2 的 9 项未核验项 | **不阻塞发布**，但必须在发布说明中包含「验证覆盖说明」声明 |
| MT-05（HEVC 真机）无法执行 | **不阻塞发布**，但必须在 §6.2 与发布说明中声明「HEVC/AV1 兼容性未在 v1.0 发布前完成真机验证」 |
| **E2E 层已执行但非全绿（`35 passed / 6 failed / 1 skipped`）** | **不得发布**。**发现 1 项架构级违反（列表区双挂载）**：`App.tsx:643`/`:664` 各渲染一次 `renderListArea(...)` → DOM 存在两个 `data-testid="video-grid"`，违反 `02-architecture.md` §5.2/§5.8/T04 DoD ①，使 R-A11 缓解措施 ② 失效。**修复后必须重跑 `E2E-D-05` / `E2E-M-04` / `E2E-A-01`**。**注意：D-07 的结论是「待验证」而非「已违反」** —— 根因是列表双挂载，不是 `<PlayerHost>` 部分 |
| **QA-D-07（DOM 预算边界超标）** | **不阻塞发布**。触发条件为「24 张全部失效且均带缩略图」的边界场景，默认路径达标 264~288；且 B 路为保留失效卡的键盘可达性而强制渲染「更多操作」属**正确取舍**，不应为 DOM 预算牺牲可访问性。已登记 §6.5，v1.1 优化 |
| **QA-D-08（E2E ID 语义错位）** | **不阻塞发布**。已在 `05-test-plan.md` §2.17 补映射表；QA 执行与缺陷登记时须先查表换算。**② `E2E-M-04` 冲突已由 P3 提至 P2** —— 实际是 AC-79（D-07 验证用例）而非 AC-73，误判会漏掉旋转验证 |

---

## 11. 发布结论（2026-12-05）

> **本节为 v1.0 发布准入的总结论。发布负责人以本节为准，不得以「配置已就位」替代「已验证」。**

### 11.1 当前验证状态

| 层 | 状态 | 证据 |
| --- | --- | --- |
| 类型检查 | ✅ **已验证** | `npx tsc --noEmit` → exit 0 |
| Lint（含分层依赖禁令与安全禁令） | ✅ **已验证** | `npx eslint src tests` → exit 0 |
| **单元 / 集成测试** | ✅ **已验证** | `npx vitest run` → **25 文件 / 694 测试全通过** |
| 覆盖率 | ✅ **已验证** | statements **94.13%** / branch 86.42% / functions 94.38% / lines 94.13%（范围 `domain`/`parsers`/`search`/`filter`；阈值 80） |
| **E2E** | ⚠️ **已执行，非全绿** | 首次执行 `24 passed / 17 failed / 1 skipped`；修复进行中，最新 `35 passed / 6 failed / 1 skipped`。**含 1 项架构级违反（列表区双挂载）** |

### 11.2 总结论

> **单元/集成层已验证（694 测试全通过）；E2E 层已执行但非全绿 —— 发现 1 项架构级违反（列表区双挂载）＋ 5 项其他失败。发布前必须修复并重跑 §2.10 的 3 项。**

**不得写「可发布」** —— 当前状态**不满足** v1.0 的发布准入，理由：

1. **🔴 存在 1 项架构级违反（列表区双挂载）**。`src/App.tsx:643` 与 `:664` 各渲染了一次 `renderListArea(...)`，导致 DOM 中存在**两个** `data-testid="video-grid"`（实测 `count() → 2`）。这违反 `02-architecture.md` §5.2「列表 `<main>` 只有一个实例」、§5.8 与 T04 DoD ①，并使 R-A11 的缓解措施 ② 失效。**B 路正在改 `AppShellProps` 加 `listArea` 槽，A 路随后改回单 ref**。详见 §2.10。
2. **架构最关键决策 D-07 必须拆分表述 —— 播放器部分已有证据，列表区部分被违反**。
   | D-07 组成部分 | 验证用例 | 状态 |
   | --- | --- | --- |
   | **① 播放器 / `<video>` 全局唯一** | `E2E-M-04`（AC-79 旋转） | ✅ **已验证通过** |
   | **② 列表 `<main>` 单实例** | `E2E-D-01` / `E2E-D-05` | 🔴 **被违反，无证据** |

   **不得笼统说「D-07 无证据」** —— 播放器部分已由 `E2E-M-04` 验证通过；无证据且被违反的**只有列表区这一半**。同时，**不得因 `E2E-D-05` 当前失败就断言 D-07 设计有误** —— 根因是列表双挂载（实现偏离架构），不是 `<PlayerHost>` 部分；**设计是对的，实现没做到**。修复后必须由 `E2E-D-05` / `E2E-D-01` 验证列表区，并**回归 `E2E-M-04` 确认播放器部分未被 `AppShellProps` 结构变更破坏**。
3. **可访问性自动化覆盖仍不完整**。`E2E-A-01`（axe-core 扫描）是 §2.5 的 54 条检查表中 **12 条的唯一自动化覆盖来源**，需确认其通过状态，否则 A11Y-1 / A11Y-2 / A11Y-9 无证据支撑。
4. **E2E 非全绿**。最新 `35 passed / 6 failed / 1 skipped` —— 除架构级违反外另有 5 项失败待处理。

> **状态变化说明（2026-12-05 第二次更新）**：本节上一版写「E2E 层未验证（0 / 42 执行）」。chromium 换 `npmmirror.com` 镜像后 40 秒下载完成，**E2E 已首次真实执行**，结论由「未验证」更新为「**已执行，发现 1 项架构级违反 + 5 项其他失败**」。**「不得写可发布」的口径保持不变**，但阻塞理由已从「无法执行」变为「**执行后暴露了架构级违反**」—— 后者性质更严重，因为它说明**此前「E2E 未执行」期间该违反一直存在而未被察觉**。

### 11.3 转为「可发布」的最小条件

| # | 条件 | 阻塞 |
| --- | --- | --- |
| 1 | ~~`npx playwright install chromium` 完成~~ | ✅ **已满足**（镜像后 40 秒） |
| 2 | **🔴 列表区双挂载修复完成**（`AppShellProps` 加 `listArea` 槽 + 单 ref），DOM 中 `data-testid="video-grid"` 的 `count() === 1` | ✅ **新增** |
| 3 | **E2E-D-05**（AC-78 窗口缩放不丢状态）通过 —— 验证 **D-07 列表区部分** | ✅ |
| 4 | **E2E-D-01**（AC-72 默认态）通过 —— 同上 | ✅ **新增** |
| 5 | **E2E-M-04**（AC-79 旋转播放不中断，**不是 AC-73**）**回归通过** —— 该条当前已通过，但修复涉及 `AppShellProps` 结构变更，需确认 **D-07 播放器部分**未被破坏 | ✅ |
| 6 | **E2E-A-01**（axe-core 扫描无违规）通过 | ✅ |
| 7 | 全量 42 项 E2E 通过，且同一 commit 连跑 3 次全绿（无 flaky） | ✅ |

> **若修复后仍有失败**：不得发布。若因客观原因必须发布，须在发布说明中明确声明「**v1.0 的 E2E 层存在 N 项未通过用例**」，并把失败项列为发布后第一优先修复项 —— **这是一个需要主理人明确裁决的例外，不是默认路径**。

### 11.4 不阻塞发布但须登记的事项

| # | 事项 | 处置 |
| --- | --- | --- |
| 1 | **QA-D-07（P2）** 全失效 + 有缩略图场景 DOM 312~336 > 300 | §6.5 已登记；默认路径达标 264~288；v1.1 优化 |
| 2 | **QA-D-08（P2）** E2E ID 语义错位 | `05-test-plan.md` §2.17 已补映射表；不改测试代码。**② `E2E-M-04` 冲突已由 P3 提至 P2** —— 实际是 AC-79（D-07 验证用例）而非 AC-73，误判会漏掉旋转验证 |
| 3 | **AC-72 阈值 680px → 776px** | 已同步 `05-test-plan.md`（6 处）、`01-PRD.md`（修订注记）、**`02-architecture.md`（5 处实现依据更正 + T04 DoD ②）**；B 路实现已按 776px 落地，QA 已更新基线 |
| 4 | §6.2 的 9 项未核验项 | 不阻塞，但发布说明**必须**包含「验证覆盖说明」声明 |
| 5 | MT-05（HEVC 真机）无法执行 | 不阻塞，但须声明「HEVC/AV1 兼容性未在 v1.0 发布前完成真机验证」 |

---

## 12. 文档结束

- 本文档为 S5 阶段产出，是 v1.0 发布准入、部署、回滚与发布后观测的执行依据。
- 发布负责人须逐项勾选 §2 的 **78 项检查清单（75 项阻塞）**，并填写 §2.2 的 AC 通过率记录表与 §3.4 的产物大小表。
- **§11 是发布结论的唯一出处。当前结论：单元/集成层已验证（694 测试全通过）；E2E 层已执行但非全绿 —— 发现 1 项架构级违反（列表区双挂载）＋ 5 项其他失败；发布前必须修复并重跑 §2.10 的 3 项 —— 不得写「可发布」。**
- §6.2 的 9 项未核验项**必须如实登记**，发布说明中**必须包含「验证覆盖说明」声明**；不得声称已核验真实样本。
- 任何对本文档的修改，必须同步评估对 `docs/05-test-plan.md`（准入/准出条件）与 `docs/01-PRD.md`（版本边界）的影响。
- 评审通过后状态由「待评审」改为「已基线化」。
