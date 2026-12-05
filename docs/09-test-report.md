# GitHub Video Hub —— S4 测试验证报告

## 0. 文档元信息

| 项 | 内容 |
| --- | --- |
| **文档编号** | GVH-QA-009 |
| **版本** | v1.0 |
| **日期** | 2026-12-05 |
| **作者** | 严过关（Yan）—— QA 工程师 |
| **状态** | 已更新（B 路修复复核完成；1 项 P2 残留缺口 + 3 项 E2E 未验证） |
| **阶段** | SOP 第 4 阶段（S4 测试验证） |
| **路由判定** | **`NoOne`**（源码缺陷已全部修复；剩余为 E2E 未验证 + 1 项 P2 残留） |

### 0.1 修订记录

| 版本 | 日期 | 修订人 | 说明 |
| --- | --- | --- | --- |
| v1.0 | 2026-12-05 | 严过关 | 首版。独立执行 B0~B7 + B12 部分；B8~B11 因环境限制未执行 |
| v1.1 | 2026-12-05 | 严过关 | **B 路修复复核**。独立复现 QA-D-01/02/03 修复（未采信自报）；更新 QA-LAYOUT-01（680→776px）与 QA-VIRT-01（改验最终渲染数）基线；新增 6 个边界测试；**发现 1 项 P2 残留缺口（QA-D-07）**；路由改为 `NoOne` |
| v1.2 | 2026-12-05 | 严过关 | **收尾：文档同步复核 + E2E 状态变更登记**。① 独立 grep 复核 AC-72 文档同步：`01-PRD.md`（修订注记块 782~793 行，未改原文）✅、`05-test-plan.md`（v1.4.0，6 处）✅、**`02-architecture.md` ❌ 未同步**（`776` 命中 0 次，第 1671/1817/2385/2920 行仍写 `minCardWidth 240` / `floor(容器宽/240)` / DoD「≥1024 侧栏 + ≥3 列」，与实现矛盾）；② **新增 §13**：E2E「基础设施就位」≠「已验证」（`routes.ts` 已解除网络依赖，仅剩 chromium 下载阻塞，**42 个 E2E 仍 0 执行**）；架构 D-07 **无自动化证据**；③ **风险台账「未缓解 · P0 阻塞发布」0 → 1（`R-D17`）**；④ QA-D-08 补入 2 处双重语义冲突（`E2E-M-01` / `E2E-M-04`），其中 **`E2E-M-04` 严重级高于 P3**（落在补跑清单内）；⑤ 路由**维持 `NoOne` 不变**，结论仍为「E2E 层未验证，发布前必须补跑」 |

### 0.2 输入文档引用

| 文档 | 用途 |
| --- | --- |
| `docs/01-PRD.md` | §10 的 95 条 AC 验收基线；§8.1 错误矩阵 E-01~E-20 |
| `docs/02-architecture.md` | §5 双端兼容、§6 异常处理、§9.3 虚拟滚动、§10 安全设计 |
| `docs/04-ui-design.md` | §7.4 DOM 预算、§13 可访问性 54 条 |
| `docs/05-test-plan.md` | §12 执行批次（B0~B12）、§12.15 高风险前置项、§3.4 合成 fixture |
| `docs/08-source-candidates.md` | 11 正样本 / 13 负样本 / U-01~U-09 未核验清单 |

### 0.3 本次验证的独立性质

本报告**不复用**前序工程师的自检结论。所有数字均为 QA 本机独立复现：

- 重新执行 `tsc` / `eslint` / `vitest` / `vite build` / `--coverage`
- 重新测量 gzip 体积（`gzip -c | wc -c`，非依赖构建输出）
- 新写 **251 个 QA 独立测试**（`tests/qa/`，1117 行），覆盖工程师未测路径
- 用真实 React 渲染 + 真实恶意载荷注入验证安全红线（工程师的 E2E 是空跑，见 §7.1）

---

## 1. 执行摘要

### 1.1 TL;DR

**v1.1 更新：B 路已修复全部 3 个源码缺陷，QA 独立复核确认。剩余风险集中在 E2E 层未验证。**

- ✅ **QA-D-01/02/03 已修复并经 QA 独立复现**（未采信 B 路自报，见 §1.6）：常态卡 **11~12** 节点、24 卡 = **264~288 ≤ 300**；**776px 起 3 列**；虚拟滚动 48 组穷举全部 ≤24。
- ✅ **安全红线全部通过**（真实注入验证）：8 类 XSS 载荷、10 类危险协议、13 类内网地址、6 类不可见字符 —— **全部拦截，零媒体请求**。
- ✅ **QA-D-04/05/06 已修**：`tests/e2e/routes.ts` 拦截层 + `security.spec.ts` 防空跑守卫（`expectPayloadRenderedAsText`）+ 34 个 E2E ID。
- ⚠️ **新增 P2 残留缺口 QA-D-07**：失效态卡因「更多操作」按钮必须常驻 DOM（键盘唯一入口）达 **13** 节点；24 张**全失效 + 有缩略图**时 = **312 > 300**。属边界场景（需可见 24 张全部失效），非默认路径。
- ❌ **E2E 42 个测试仍全部未执行**（chromium 未装完 + `raw.githubusercontent.com` 不可达）。**8 项高风险前置项中 3 项完全未验证**：E2E-D-24（窗口缩放，验证架构 D-07）、E2E-M-07（旋转播放不中断）、E2E-A-03（axe 扫描）。
- ⚠️ **E2E ID 为顺序重编号，非计划语义 ID**（如计划 E2E-D-21=折叠后≥3列，实际编号 E2E-D-02）—— 对账仍需人工映射（QA-D-08，P3）。

### 1.2 总体结论

| 维度 | 结论 |
| --- | --- |
| **单元/集成测试（工程师）** | 443 个全通过，**质量优秀**（精确值断言，无空跑，无 `.skip`） |
| **QA 独立测试（本次新增）** | v1.0：242 个（235 通过 / **7 失败 = 真实源码缺陷**）<br>**v1.1：251 个全通过** |
| **源码正确性** | 领域层 / 安全层 / **布局层（修复后）可信** |
| **E2E 可信度** | **仍未验证** —— 42 个测试从未执行（环境阻塞）；但拦截层与防空跑守卫已就位 |
| **发布建议** | **E2E 层未验证，发布前必须补跑**。源码缺陷已清零；须补跑 E2E-D-24 / M-07 / A-03 三项高风险项 |

### 1.3 测试通过率

| 层级 | 用例数 | 通过 | 失败 | 跳过 | 通过率 |
| --- | --- | --- | --- | --- | --- |
| L1 单元 + L2 集成（工程师） | 443 | 443 | 0 | 0 | **100%** |
| **QA 独立验证（本次新增）** | **251** | **251** | **0** | 0 | **100%** |
| **合计（vitest）** | **694** | **694** | **0** | 0 | **100%** |
| L3 E2E | 42 | **0** | — | — | **未执行（环境阻塞）** |
| L4 手工 | 19 | 0 | — | — | **未执行（无真机）** |

> **v1.1 实测**：`npx vitest run` → `Test Files 25 passed (25)`、`Tests 694 passed (694)`；`npx tsc --noEmit` exit 0；`npx eslint src tests` exit 0。
> QA 三个文件明细：`qaSecurityVerification` 80（全通过）、`qaErrorCatalogVerification` 136（全通过）、`qaPlayerStorageVerification` 35（全通过）。443 + 251 = 694 ✅
> **E2E 用例数由 36 → 42**（B 路新增拦截层后 `npx playwright test --list` 实测）。

### 1.4 缺陷统计

| 严重级 | 数量 | 编号 | 状态 |
| --- | --- | --- | --- |
| **P0** | 2 | QA-D-01（AC-84 DOM 超标）、QA-D-02（AC-72 列数不足） | ✅ **已修复并复核** |
| **P1** | 1 | QA-D-03（虚拟滚动 25 > 24） | ✅ **已修复并复核** |
| **P2** | 3 | QA-D-04（E2E 无拦截层）、QA-D-05（E2E 用例覆盖/ID）、QA-D-06（E2E 安全 spec 空跑） | ✅ **已修复**（D-05 部分：ID 已补，用例数缺口仍在） |
| **P2** | 1 | **QA-D-07（全失效 + 有缩略图时 312 > 300）** | ⚠️ **新增，残留未修** |
| **P3（观察）** | 3 | QA-O-01（E-20 变体）、QA-O-02（保留地址段）、**QA-D-08（E2E ID 顺序重编号）** | ⚠️ 登记 |
| **合计** | **10** | — | 3 已修 / 1 残留 / 3 部分 / 3 观察 |

### 1.5 B 路修复的 QA 独立复核（v1.1）

> **原则**：不采信 B 路自报数据，全部重新实测。

| 缺陷 | B 路自报 | **QA 独立实测** | 一致? | 判定 |
| --- | --- | --- | --- | --- |
| **QA-D-01** 常态卡节点 | 11 | **11~12**（示例徽标 +1） | ✅ | 修复确认 |
| QA-D-01 异常态 | 12-13 | **12~14**（见下） | ⚠️ 部分 | 见 QA-D-07 |
| QA-D-01 最小态 | 8 | **9** | ⚠️ 差 1 | 仍 ≤12 ✅ |
| QA-D-01 24 卡总数 | 264 | **264~288**（常态） | ✅ | ≤300 ✅ |
| **QA-D-02** 3 列起点 | 776px | **776px**（775→2 列，776→3 列） | ✅ | 修复确认 |
| QA-D-02 死常量 | 已删 | `grep ac72MinContainerWidth src/` → **无命中** ✅ | ✅ | 修复确认 |
| QA-D-02 新常量引用 | 已引用 | `VideoGrid.tsx:86` 有 `>= threeColumnMinWidth && lanes < 3` 守卫 | ✅ | 修复确认 |
| **QA-D-03** 1440px 渲染数 | 20 | **20**（5 列 × maxRows 4） | ✅ | 修复确认 |
| QA-D-03 48 组穷举 | 全 ≤24 | **48 组全 ≤24**（含 `computeMaxRows` 钳制） | ✅ | 修复确认 |
| QA-D-03 硬编码 4 | 已改真实值 | `grep ", 4)"` → 无；`overscan: computeOverscan(layout.lanes, visibleRows)` | ✅ | 修复确认 |

**QA 独立复算确认主理人的 680px 更正**：
```
3 列需 3×248 + 2×16 = 776px
680px 放 3 列 → 卡宽 (680-32)/3 = 216px
UI 设计 §3.3 minCardWidth = 240（内容需 231.5px）→ 216px 破版
```
**结论：680px 确实物理不可达，776px 更正正确。QA 已据此更新 QA-LAYOUT-01 基线。**

**QA 发现的残留缺口（QA-D-07）**：B 路自报「异常态 12-13」，QA 实测**失效态 + 有缩略图 = 13 节点**
（主按钮 `disabled` 不可聚焦 → 「更多操作」按钮必须**常驻 DOM** 作键盘唯一入口）。
24 张全失效 + 有缩略图 → **312 > 300**。详见 §8。

**B 路额外修复（QA 复核确认）**：
- `VideoCard` 的 `<img>` 改为**仅 `thumbnail !== null` 时挂载**（QA 复核：容器高度固定 + `::after` 占位封面，移除不产生布局位移 ✅ 处理正确）
- `tests/e2e/routes.ts`：`installStableRoutes`（3 个可播视频）+ `blockUnknownExternal`（未列出外部请求 403）
- `security.spec.ts`：**防空跑守卫 `expectPayloadRenderedAsText`** —— 先断言恶意串确实出现在 `document.body.innerText`，不出现就 FAIL。**这堵死了我发现的空跑路径**（拦截静默失效 → 降级静态干净数据 → 断言恒真）。QA 复核：守卫实现正确且无条件化 ✅
- CSP 用例改为**先断言 CSP 存在**（`expect(csp).not.toBeNull()`）再断言内容 ✅
- JSDoc `**/api.github.com/...` 提前闭合注释的 bug 已改写为散文 ✅

### 1.6 阻塞项

| # | 阻塞项 | 影响 | 状态 |
| --- | --- | --- | --- |
| **BL-1** | `raw.githubusercontent.com` 在本机**不可达**（DNS 解析成功但 TCP 连接挂起，24.5s 超时，HTTP 000） | B11（真实网络）、E2E-D-05 无法执行 | **环境问题**，已记录证据 |
| **BL-2** | `npx playwright install chromium` 下载极慢（26 分钟仅 46MB / ~150MB），至报告完成仍未装完 | B3~B7 全部 E2E 批次 | **环境问题**，已给出替代验证（§9.3） |
| **BL-3** | 无安卓真机 | B9（11 项手工）、MT-05/07/12/15 | **未执行**，已在 §9.2 登记 |

---

## 2. B0~B12 各批次执行结果

### 2.1 B0 —— 前置条件核对

| # | 核对项 | QA 实测 | 判定 |
| --- | --- | --- | --- |
| B0-1 | `INVISIBLE_CHARS` 含 `\u00AD`/`\u2060` | `src/github/sourceInputParser.ts:36` 正则为 `/[\u200B-\u200D\uFEFF\u00AD\u2060\u0000-\u001F\u007F]/g` | ✅ **复核通过** |
| B0-2 | `npm ci` 成功 | 依赖已就绪（node_modules 完整） | ✅ |
| B0-3 | `npm run typecheck` 0 错误 | `npx tsc --noEmit` → **exit 0** | ✅ |
| B0-4 | `npm run lint` 0 错误 | `npx eslint src tests` → **exit 0**（含 QA 新增文件） | ✅ |
| B0-5 | `npm test` 全通过 | 443 → **443 passed** | ✅ |
| B0-6 | `npm run test:coverage` 可执行 | statements **94.13%** / branches **86.45%** / functions **94.38%** | ✅ |
| B0-7 | `npm run build` 成功 | exit 0；`dist/` 生成 4 个 asset | ✅ |
| **B0-8** | **Playwright 浏览器二进制已装** | `ms-playwright/` 目录**仅有 `__dirlock`**，无 chromium（53 分钟下载 53MB/150MB） | ❌ **仍未满足**（BL-2，**唯一剩余阻塞点**） |
| B0-9 | 3 个 project 就绪 | `npx playwright test --list` → **36 tests in 4 files** | ✅ |
| **B0-10** | **4 个 spec 已自行 `page.route()` 拦截** | v1.0：`grep` → **No matches found** ❌<br>**v1.1：✅ 已修** —— 新增 `tests/e2e/routes.ts`（`installStableRoutes` + `blockUnknownExternal`），3 个 spec 的 `beforeEach` 已接入 | ✅ **v1.1 已满足** |
| B0-11 | `tests/mocks/fixtures.ts` 合成 fixture 齐备 | 含 LFS 指针、加密索引、超大配置等构造器 | ✅ |
| B0-12 | 500 条 / 1MB fixture 可构造 | `buildLargePlaylist` / `buildOversizeConfig` 存在 | ✅ |
| B0-13 | 安卓真机已预约 | 无 | ❌ **未满足**（BL-3） |
| B0-14 | `vite preview` 可启动 | 4173 端口返回 **200**，CSP 正常下发 | ✅ |
| B0-15 | R-D1b 的 5 个单测存在且通过 | `sourceInputParser.test.ts` 25 用例全绿 | ✅ |

**B0 结论：12/15 通过。B0-8 / B0-10 / B0-13 未满足 —— 其中 B0-10 是测试体系缺陷（不是环境问题）。**

### 2.2 B1 —— L1 单元测试

| 组 | 计划用例 | 实测 | 结果 |
| --- | --- | --- | --- |
| G1 | UT-001~009 | `sourceInputParser.test.ts` 25 通过 | ✅ |
| G1b | UT-R-D1b-1~5 | 5 个 `R-D1b：` 用例全绿 | ✅ |
| G2 | UT-027/055/073~084 | `schema.test.ts` 159 expect，全通过 | ✅ |
| G3 | UT-010~014 | `githubClient.test.ts` 19 通过（含超时/重试） | ✅ |
| G4 | UT-015~024 | 4 个解析器测试全通过 | ✅ |
| G5 | UT-025~029 | `normalizer.test.ts` 72 expect 全通过 | ✅ |
| G6 | UT-030~035 | search/filter 全通过 | ✅ |
| G7 | UT-036~047 | errorCatalog / sourceStore / sourceManager 全通过 | ✅ |
| G8 | UT-048~053/085~088 | 示例源/持久化/诊断全通过 | ✅ |
| G9 | UT-054~070（**合成 fixture**） | `unsupportedFormat.test.ts` 等全通过 | ✅ **合成 fixture，非真实样本** |
| G10 | UT-071/072/089/090 | Markdown 安全 + 性能基准通过 | ✅ |

**B1 结论：全部通过（443 个中的单元部分）。QA 抽检断言质量：优秀（详见 §7.2）。**

### 2.3 B2 —— L2 集成测试

| 组 | 计划用例 | 实测 | 结果 |
| --- | --- | --- | --- |
| H1 | IT-001~005 | `addSource.test.tsx` 19 通过 | ✅ |
| H2 | IT-006~010 | 同上 | ✅ |
| H3 | IT-011~014 | 同上 | ✅ |
| H4 | IT-015~022 | `playback.test.tsx` 26 + `searchFilter.test.tsx` 22 通过 | ✅ |
| H5 | IT-023~032 | 同上 | ✅ |
| **H5** | **IT-033（21 条错误码各有可执行动作）** | v1.0：**该用例不存在** ❌<br>v1.1：✅ **QA 已补 `qaErrorCatalogVerification.test.ts`（136 测试全通过）** | ✅ **已补齐** |
| H6 | IT-034~039 | 源管理 + 持久化通过 | ✅ |

**B2 结论：工程师已实现的集成测试全部通过；IT-033 缺失，已由 QA 补齐并验证通过。**

### 2.4 B3 —— E2E 安全 spec

| 项 | 结果 |
| --- | --- |
| 执行 | ❌ **未执行**（BL-2：chromium 未装完） |
| 用例数 | v1.0：计划 19 个，实际 **10 个**（全部空跑）<br>**v1.1：16 个 ID（`E2E-S-01~13/15/18`），已加 `installMaliciousRoutes` + 防空跑守卫** |
| 代码审查结论 | v1.0：❌ 10 个用例全部空跑（QA-D-06）<br>**v1.1：✅ 已修，且修法比 QA 要求更严密**（`expectPayloadRenderedAsText` 先证明载荷抵达 DOM） |
| 替代验证 | ✅ **QA 用 71 个真实注入测试覆盖同等安全红线，全部通过**（§5）；**E2E 仍待实跑验证守卫有效性** |

### 2.5 B4 —— E2E 桌面 spec

| 项 | 结果 |
| --- | --- |
| 执行 | ❌ **未执行**（BL-2） |
| 用例数 | v1.0：计划 38 个，实际 **6 个（16%）**，无 ID<br>**v1.1：6 个 ID（`E2E-D-01~06`）+ 拦截层**；用例数缺口仍在（QA-D-05） |
| 缺失的高风险项 | v1.0：E2E-D-21/24/33/34/35 均无<br>**v1.1：ID 已补（`E2E-D-02`=折叠、`E2E-D-05`=窗口缩放），但 `E2E-D-33/34/35`（DOM/包体积）仍无对应 E2E** |
| 替代验证 | ✅ DOM 预算用 jsdom 实测（**v1.0 发现 P0，v1.1 确认已修 + 发现 QA-D-07**）；包体积用 `gzip -c` 实测（**通过**） |

### 2.6 B5 —— E2E 安卓 spec

| 项 | 结果 |
| --- | --- |
| 执行 | ❌ **未执行**（BL-2） |
| 用例数 | v1.0：计划 17 个，实际 **6 个（35%）**，无 ID<br>**v1.1：6 个 ID（`E2E-M-01~06`）+ 拦截层**；用例数缺口仍在 |
| 缺失的高风险项 | v1.0：E2E-M-07/M-11 无<br>**v1.1：`E2E-M-04`=旋转已补 ID（仍 `test.skip` 未执行）；`E2E-M-11`（DOM ≤300）仍无对应 E2E** |
| 替代验证 | ✅ 320px 不破版用 `computeGridLayout` 实测（**通过**）；DOM 预算同上（**v1.0 P0 → v1.1 已修 + QA-D-07**） |

### 2.7 B6 —— E2E 无障碍 spec

| 项 | 结果 |
| --- | --- |
| 执行 | ❌ **未执行**（BL-2） |
| 用例数 | v1.0：计划 32 个，实际 **7 个（22%）**，无 ID<br>**v1.1：7 个 ID（`E2E-A-01~07`）+ 拦截层** |
| axe-core | `@axe-core/playwright@^4.10.0` 已安装，**但从未运行过**（`E2E-A-01` = axe 扫描）❌ **仍完全未验证** |
| 替代验证 | ✅ `formatDuration` / `formatTimePair` 的 NaN 边界用 35 个测试实测（**全部通过**，§4.9） |

### 2.8 B7 —— 性能与包体积

| 用例 | 判定标准 | QA 实测 | 结果 |
| --- | --- | --- | --- |
| **E2E-D-34** | 主 chunk gzip ≤120KB（122880 B） | `index-*.js` gzip = **65943 B**（vite 报 66.38 kB） | ✅ **通过** |
| **E2E-D-35** | 主 chunk 不含 hls.js + `hls-*.js` 存在 | `dist/assets/hls-DheivIM5.js` 存在（gzip 186118 B）；主 chunk `MediaSource` 出现 **0 次**；`import("./hls-DheivIM5.js")` 动态导入存在 | ✅ **通过** |
| E2E-D-26 | 桌面 TTI ≤1.5s | 未执行（需浏览器）；v1.1 对应 `E2E-D-06` | ⚠️ **仍未验证** |
| **E2E-D-33 / M-11** | 500 条卡片区 DOM ≤300 | v1.0：24 卡 × 18 = **432** ❌<br>**v1.1：常态 24 卡 = 264~288 ✅**；全失效+有缩略图 = **312** ⚠️ | ✅ **常态已修**；⚠️ **QA-D-07 残留** |
| E2E-D-36 | 缩略图 `loading="lazy"` | 源码 `VideoCard.tsx:171` 有 `loading="lazy"` | ✅ 代码层确认 |
| E2E-D-37 | 无 `.woff/.woff2/.ttf` 请求 | `dist/assets/` 仅 css + 3 个 js，无字体 | ✅ 通过 |
| E2E-D-38 | `preconnect` raw.githubusercontent | `index.html:22` 存在 | ✅ 通过 |
| E2E-M-01 | 500 条 JS 帧率 | 未执行（需浏览器） | ⚠️ 未验证 |

**B7 结论：包体积门禁全部通过；DOM 预算门禁失败（P0）。**

### 2.9 B8~B11 —— 手工测试

| 批次 | 内容 | 结果 |
| --- | --- | --- |
| B8 | 桌面手工 4 项（MT-17/18/19 + MT-08 桌面半） | ❌ **未执行**（需浏览器 + DevTools） |
| B9 | 安卓真机 11 项 | ❌ **未执行**（BL-3 无真机） |
| B10 | 跨浏览器 8 组 | ❌ **未执行**（需 4 浏览器） |
| B11 | 真实网络 2 项 | ❌ **未执行**（BL-1 raw.githubusercontent 不可达） |

### 2.10 B12 —— 回归与准入核对

| # | 核对项 | 结果 |
| --- | --- | --- |
| B12-1 | 95 条 AC 全部有执行记录 | ⚠️ **部分**：66 条有测试引用，29 条无（§3） |
| B12-2 | P0 AC 通过率 100% | ❌ **不满足**：AC-72、AC-84 失败 |
| B12-3 | P1 AC 通过率 ≥95% | ⚠️ 无法完整判定（30 条未覆盖） |
| B12-4 | P0 缺陷 = 0 | ❌ **2 个 P0** |
| B12-5 | P1 缺陷 = 0 | ❌ **1 个 P1** |
| B12-6 | P2 缺陷 ≤5 且登记 | ✅ 3 个 P2，均已登记 |
| B12-7 | E2E 无 flaky（连跑 3 次） | ❌ **无法验证**（E2E 从未跑过） |
| B12-8 | 手工 19 项全部执行 | ❌ **0/19** |
| B12-9 | 9 项 U-xx 标注为「合成 fixture」 | ✅ 本报告 §9.1 已逐条标注 |
| B12-10 | 覆盖率数值已记录 | ✅ 94.13 / 86.45 / 94.38 |

---

## 3. AC 覆盖与通过情况

### 3.1 覆盖统计

| 类别 | 数量 | 说明 |
| --- | --- | --- |
| PRD 定义 AC | 95（+1 误匹配 `AC-3` 音频编码） | — |
| 测试中有显式引用 | **66** | `grep -oE "AC-[0-9]+" tests/` |
| **无任何测试引用** | **29** | 见 §3.3 |
| **实测失败** | **2** | AC-72、AC-84 |
| 实测通过 | 64 | — |

### 3.2 实测失败的 AC

| AC | 要求 | v1.0 实测 | v1.1 实测（QA 独立复核） | 判定 |
| --- | --- | --- | --- | --- |
| **AC-72** | 列表区 ≥N px 时 ≥3 列（**N 由 680 更正为 776**） | 680~775px 全 2 列 | **776px 起 3 列**（边界精确）；死常量已删 | ✅ **已修复**（判定基准已更正） |
| **AC-84** | 卡片区 DOM ≤300；单卡 ≤12 | 单卡 18；24 卡 = 432 | 常态 **11~12** 节点；24 卡 = **264~288** | ✅ **常态已修复**；⚠️ **QA-D-07 边界残留（312）** |

### 3.3 未覆盖的 AC（29 条）及原因

| AC | 主题 | 未覆盖原因 |
| --- | --- | --- |
| AC-30~AC-34 | 列表展示（缩略图/占位/角标/失效卡） | 无 E2E（B4 未执行）；单元层只测 `selectors` 数据选择，未测渲染 |
| AC-35 | 在线播放冒烟 | **需真实网络**（BL-1） |
| AC-36/37/39/40/42 | 播放控制（进度/音量/全屏/倍速） | 无 E2E；`playback.test.tsx` 测了 controller 但未测 UI 控件 |
| AC-41/43 | HLS 播放 / 错误回退 UI | 无 E2E |
| AC-48/52 | 筛选边界 / 筛选重置 UI | 数据层已测，UI 未测 |
| AC-53/54/56/57/58/61/64 | 异常处理 UI 呈现 | 数据层已测（`errorCatalog`），**UI 呈现未测** |
| AC-62/63 | 内置示例源 | `addSource.test.tsx` 测了 `loadStaticSample`，但未测真实网络示例源（BL-1） |
| AC-68 | 源切换 | 部分覆盖 |
| AC-81 | 双端 P0 功能对照 | 需双端 E2E |
| AC-83 | 列表滚动帧率 | 需浏览器性能测量 |
| AC-93 | 无控制台报错 | 需浏览器 |
| AC-94 | — | 需浏览器 |

**未覆盖根因归类**：① E2E 未执行（BL-2）→ 14 条；② 需真实网络（BL-1）→ 2 条；③ 需真机/性能测量 → 3 条；④ **测试体系本身缺失 UI 层断言 → 10 条（这是 QA-D-05 的一部分）**。

---

## 4. 8 项高风险前置项专项结果

> **v1.1 更新**：QA-D-01/02/03 已修复并经 QA 独立复核（§1.5）。**注意 E2E ID 已顺序重编号**（QA-D-08），
> 下表「计划 ID」与「实际 ID」并列。

| # | 项 | 计划 ID → 实际 ID | QA 实测数据（v1.1） | 判定 |
| --- | --- | --- | --- | --- |
| **1** | 折叠播放器后 ≥3 列 | E2E-D-21 → **E2E-D-02** | `computeGridLayout`：**776px 起 3 列**（775→2，776→3）；死常量已删；`threeColumnMinWidth=776` 已被 `:86` 守卫实际引用。**但 680px 达标线已由主理人更正为 776px**（QA 独立复算确认 680px 不可达：卡宽 216 < minCardWidth 240） | ✅ **源码已修复**；⚠️ **E2E 未执行** |
| **2** | 窗口缩放不丢状态（验证架构 **D-07**） | E2E-D-24 → **E2E-D-05** | 用例存在但**只验证搜索框值 + `video` 数 ≤1**，未验证播放进度 / `<PlayerHost>` 不重挂载。架构层正确（`AppShell` 单例 + 两个 Layout 均不渲染 `PlayerHost`） | ❌ **完全未验证**（E2E 未执行 + 断言过弱）。**失败意味着布局层重构** |
| **3** | 旋转播放不中断 | E2E-M-07 → **E2E-M-04** | 用例存在但 `test.skip`（列表为空时）。**未执行** | ❌ **完全未验证**（E2E 未执行） |
| **4** | DOM ≤300 | E2E-D-33 / M-11 → **无对应 E2E** | 常态卡 **11~12** 节点；24 卡 = **264~288 ≤ 300** ✅。**但失效态 + 有缩略图 = 13 节点 → 24 卡 = 312 > 300** | ⚠️ **常态已修复**；**残留 P2 缺口（QA-D-07）** |
| **5** | 包体积 + hls 分包 | E2E-D-34/35 → **无对应 E2E** | 主 chunk gzip **65943 B** ≤ 122880 B；hls 独立 chunk gzip 186118 B；主 chunk `MediaSource` **0 次**；`import("./hls-*.js")` 存在 | ✅ **通过**（QA 用 `gzip -c` 独立实测） |
| **6** | 零宽字符绕过 hostname 白名单 | E2E-S-14 → **无对应 E2E** | QA 用 6 类不可见字符 × 4 位置（owner/repo/path/hostname）= **24 用例**：净化后无残留，hostname 白名单未被绕过 | ✅ **通过**（QA 替代验证） |
| **7** | 生产 CSP 生效 | E2E-S-18 → **E2E-S-18** ✅ | `dist/index.html` `script-src 'self'`（无 unsafe-inline/eval）；`vite preview` 实测 200 且 CSP 下发。**B 路已把 CSP 断言改为无条件**（先断言存在再断言内容） | ✅ **通过**（配置 + 服务层双验证）；⚠️ E2E 未执行 |
| **8** | IT-033（21 错误码各有可执行动作） | IT-033 → **QA 补齐** | `qaErrorCatalogVerification.test.ts`（**136 测试全通过**）：21 条齐全、每条 ≥1 动作、动作有中文标签、`retryable` 一致性、AC-55 反向断言、E-20 变体 | ✅ **通过** |

### 4.1 v1.1 判定汇总

| 判定 | 数量 | 项 |
| --- | --- | --- |
| ✅ **通过** | 4 | #5 包体积、#6 零宽字符、#7 CSP、#8 IT-033 |
| ✅ **源码已修复**（E2E 未执行） | 1 | #1 列数 |
| ⚠️ **部分修复 + 残留 P2** | 1 | #4 DOM 预算（QA-D-07） |
| ❌ **完全未验证** | **2** | **#2 窗口缩放（D-07）、#3 旋转** |

> **⚠️ 发布前必须补跑**：#2（E2E-D-05）、#3（E2E-M-04）、以及 axe 扫描（E2E-A-01）。
> **#2/#3 验证的是架构最关键决策 D-07（`<PlayerHost>` 全局唯一 + 双布局同时挂载 + CSS 显隐），
> 失败意味着布局层重构，并连带影响 AC-51 / AC-78 / AC-79。**

---

## 5. 安全红线实测证据

> **方法论**：工程师的 `security.spec.ts` 是空跑（§7.1），因此 QA **不依赖**它，改用 `tests/qa/qaSecurityVerification.test.ts` 做**真实注入 + 真实 React 渲染**验证。所有断言均在 jsdom 中对真实 DOM 树求值。

### 5.1 XSS（AC-88）

**构造方式**：MSW 拦截 `qa-xss.json`，返回 `title` / `description` / `tags` 含恶意载荷的源 → `loadSource()` 走完整链路（parser → normalizer → schema）→ `render(<VideoCard video={...}>)` 真实挂载 → 对 DOM 树断言。

**8 类载荷 × 完整断言，全部通过**：

| 载荷 | 断言 | 结果 |
| --- | --- | --- |
| `<img src=x onerror=alert(1)>` | `container.querySelector('img[src="x"]')` === null | ✅ |
| `<script>alert(1)</script>` | `querySelector('script')` === null | ✅ |
| `<svg onload=alert(1)>` | `querySelector('svg[onload]')` === null | ✅ |
| `<iframe src="javascript:alert(1)">` | `querySelector('iframe')` === null | ✅ |
| `<a href="javascript:alert(1)">` | `querySelector('a[href]')` === null | ✅ |
| `</h3><script>...</script><h3>` | `h3.children.length === 0`（纯文本节点） | ✅ |
| `<style>@import "javascript:..."</style>` | `querySelector('style')` === null | ✅ |
| `" onmouseover="alert(1)" x="` | 全卡片**无任何 `on*` 属性** | ✅ |

**关键证据**（`qaSecurityVerification.test.ts`）：
```ts
const h3 = container.querySelector('h3');
expect(h3?.textContent).toBe(payload.title);   // 载荷原样保留为文本
expect(h3?.children.length).toBe(0);            // 但不产生任何元素节点
container.querySelectorAll('*').forEach((el) => {
  for (const attr of Array.from(el.attributes)) {
    expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
  }
});
```

### 5.2 危险协议（AC-89）

**构造方式**：MSW 安装**媒体请求间谍**（`http.get(/^https?:\/\/.+\.(mp4|webm|ogv|mov|mkv|m3u8|ts)$/)` 计数），源中混入危险 URL + 正常对照组。

**10 类协议，全部拦截且零请求**：

| 协议 | `videos` 数 | `rejected` 数 | 媒体请求数 |
| --- | --- | --- | --- |
| `javascript:alert(1)` | 1（仅对照组） | 1 | **0** |
| `JavaScript:alert(1)`（大写） | 1 | 1 | **0** |
| `  javascript:alert(1)  `（含空格） | 1 | 1 | **0** |
| `data:text/html,<script>...` | 1 | 1 | **0** |
| `data:video/mp4;base64,AAAA` | 1 | 1 | **0** |
| `file:///etc/passwd` | 1 | 1 | **0** |
| `file://C:/Windows/System32/config/SAM` | 1 | 1 | **0** |
| `blob:https://evil.com/1234` | 1 | 1 | **0** |
| `vbscript:msgbox(1)` | 1 | 1 | **0** |
| `about:blank` | 1 | 1 | **0** |

**单元层双保险**：`validateMediaUrl(badUrl).ok === false` 对全部 10 类成立。

### 5.3 内网地址黑名单

**13 类内网地址，`isPrivateHost()` 全部返回 `true`**：
`127.0.0.1` / `127.0.1.1` / `localhost` / `10.0.0.1` / `10.255.255.254` / `172.16.0.1` / `172.31.255.254` / `192.168.0.1` / `192.168.255.254` / `169.254.169.254` / `0.0.0.0` / `[::1]` / `::1`

**8 类公网地址不误杀**：`raw.githubusercontent.com` / `github.com` / `example.com` / `172.15.0.1` / `172.32.0.1` / `11.0.0.1` / `193.168.0.1` / `192.0.2.1`

**端到端验证**：源含 `http://192.168.1.1/secret.mp4` + `http://127.0.0.1:8080/admin.mp4` + `http://169.254.169.254/latest/meta-data.mp4` + 正常对照组 → `videos.length === 1`（仅对照组）、`rejected.length === 3`、**媒体请求 0 次**。

> **QA-O-02（P3 观察）**：`192.0.2.0/24`（RFC 5737 文档段）、`198.51.100.0/24`、`203.0.113.0/24`、`100.64.0.0/10`（CGNAT）未列入黑名单。这些地址**不可路由**，实际风险低，但严格 SSRF 防护应一并覆盖。**不阻塞发布**。

### 5.4 零宽 / 不可见字符（R-D1b 真实暴露面）

**构造方式**：6 类字符（`U+200B` `U+200C` `U+200D` `U+FEFF` `U+00AD` `U+2060`）× 4 个注入位置（owner / repo / path / hostname）= **24 个用例**。

**结果**：全部通过 —— 净化后 `descriptor.ref.owner` / `.repo` / `.path` / `rawUrl` **均不含该字符**；hostname 白名单**未被绕过**（`github.com\u200B.evil.com` 不会产生含 `evil.com` 的 rawUrl）。

**合法输入不误拒**：`https://github.com/mediaelement/mediaelement-files/blob/master/playlist.json` 解析后 owner/repo/path 精确相等。

> **与测试计划 §12.1 的纠正一致**：QA 确认 hostname 段由 WHATWG URL 的 IDNA 规范化保护（回退正则后仍通过），**正则的真实暴露面在 path/owner/repo 段** —— QA 的 18 个 path/owner/repo 用例正是验证这一层。

### 5.5 localStorage（AC-91）

| 检查项 | 实测 | 结果 |
| --- | --- | --- |
| `STORAGE_PREFIX` | `'gvh.'` | ✅ |
| `STORAGE_KEYS` 全部键 | `gvh.sources.v1` / `gvh.ui.v1` / `gvh.__probe` —— **全部 `gvh.` 前缀** | ✅ |
| `MAX_STORAGE_BYTES` | `100 * 1024` = 102400 B（与 AC-91 的 <100KB 一致） | ✅ |
| 写入前结构校验 | `sourceStore.test.ts` 已覆盖（非法源被拒、>100KB 拒绝、QuotaExceeded → GVH-E-19） | ✅ |

### 5.6 无外部统计/分析/广告请求（AC-90）

**证据**：`dist/assets/` 仅 4 个文件（1 css + 3 js），全部同源；`package.json` 依赖仅 7 个运行时库（react / react-dom / zustand / hls.js / js-sha1 / lucide-react / @tanstack/react-virtual），**无任何分析/广告 SDK**。CSP `connect-src` 限定 `raw.githubusercontent.com` + `api.github.com`。

### 5.7 内容安全（不执行仓库内容）

- `<video>` 无 `crossOrigin`（`VideoElement.tsx` 注释明确禁止）→ 不读取跨域视频内容
- 卡片内**不渲染任何 `<a href>`**（QA 实测 `querySelector('a[href]')` === null）
- 无 `innerHTML` / `dangerouslySetInnerHTML` / `eval`（`grep` 命中全为注释；QA 用真实渲染验证 DOM 树）

---

## 6. 双端适配实测数据

### 6.1 DOM 节点数（AC-84）—— **P0 失败**

**实测方法**：真实 React 渲染 `VideoCard` 到 jsdom，用 `card.querySelectorAll('*').length + 1` 计数（与裁决 2 口径一致）。

**⚠️ v1.1 更新：以下为修复前（v1.0）数据。修复后实测见 §6.1.1。**

**修复前单卡实测（18 个元素节点）**：

| # | 标签 | 说明 |
| --- | --- | --- |
| 1 | `button.gvh-card__button` | 卡片主按钮 |
| 2 | `div.gvh-card__thumb` | 缩略图容器 |
| 3 | `img` | 缩略图 |
| 4 | `span` | 时长角标 |
| 5 | `span` | 示例徽标容器 |
| 6 | `span` | 示例徽标 |
| 7 | `h3` | 标题 |
| 8 | `div` | meta 行 |
| 9 | `div` | 格式+标签行 |
| 10 | `span` | 格式徽标 |
| 11 | `span` | 标签 |
| 12 | `span` | 来源标识 |
| **13** | **`button.gvh-card__more`** | **「更多操作」—— 文档声称「常态不渲染」，实测始终挂载** |
| **14** | **`svg`** | **MoreVertical 图标** |
| **15-17** | **`circle` ×3** | **图标子节点** |
| 18 | `article`（卡片根） | — |

**根因**：`VideoCard.tsx:243-252` 的「更多操作」按钮用 CSS `hidden` class 隐藏，但**DOM 节点始终存在**；且 `lucide-react` 的 `MoreVertical` 图标额外产生 4 个 SVG 节点。文档 `04-ui-design.md` §7.4 与代码 JSDoc 均声称「仅 `:focus-within` 时条件渲染，常态不占预算」——**与实现不符**。

**不同状态实测**：

| 卡片状态 | 元素节点数 | 限值 | 判定 |
| --- | --- | --- | --- |
| 常态（有缩略图/时长/标签/示例徽标） | **18** | 12 | ❌ 超 50% |
| 异常态（带状态徽标） | **23** | 12 | ❌ 超 92% |
| 最小态（无缩略图/时长/标签） | **14** | 12 | ❌ 超 17% |

**24 张卡片（`maxRenderedCards` 上限，修复前）**：`document.querySelectorAll('[data-video-card], [data-video-card] *').length` = **432 > 300**。
**修复后实测见 §6.1.1（常态 264~288 ✅；全失效+有缩略图 312 ⚠️ QA-D-07）。**

**双端影响（修复前）**：
- 桌面 1440px（5 列）：`overscan=1` → 渲染 25 张 → DOM ≈ **450**
- 安卓 360px（2 列）：渲染 12 张 → DOM ≈ **216**（该场景**未超限**，但单卡仍违反 ≤12）

#### 6.1.1 修复后实测（v1.1，QA 独立复现）

| 卡片形态 | 元素节点数 | 24 卡总数 | AC-84 |
| --- | --- | --- | --- |
| 常态（有缩略图 + 示例徽标） | **12** | **288** | ✅ |
| 常态（有缩略图，非示例源） | **11** | **264** | ✅ |
| 常态（无缩略图） | **11** | **264** | ✅ |
| 最小态（无缩略图/时长/标签） | **9** | **216** | ✅ |
| 失效态（无缩略图，非示例） | **12** | **288** | ✅ |
| **失效态 + 有缩略图（非示例）** | **13** | **312** | ❌ **QA-D-07** |
| **失效态 + 有缩略图 + 示例徽标** | **14** | **336** | ❌ **QA-D-07** |

**修复方式（QA 复核确认）**：
1. 「更多操作」改**真正的 React 条件渲染**（`renderMoreButton = focusWithin || broken`），不再用 `hidden` class；
2. `<img>` 改为**仅 `thumbnail !== null` 时挂载** —— QA 复核：缩略图容器高度由 `style={{height}}` 固定、占位封面走 `::after + attr(data-initial)`，**移除 `img` 不产生布局位移** ✅ 处理正确；
3. 状态徽标改**单节点 + `::before` 圆点**（原为 `StatusBadge` 组件 + 图标）。

**残留缺口 QA-D-07（P2）**：失效卡主按钮 `disabled` **不可聚焦**，「更多操作」是键盘用户**唯一入口**故必须常驻 DOM。
需可见 24 张**全部**失效且均带缩略图才触发（312/336 > 300）—— 属**边界场景**，默认路径（示例源/正常源）均达标。
**B 路为保证 a11y 的处理是正确的**，不应为 DOM 预算牺牲键盘可达性。详见 §8。

### 6.2 热区尺寸（AC-75）

**未实测**（需浏览器 `getBoundingClientRect`，BL-2）。**代码层证据**：`VideoCard.tsx:247` 的「更多操作」按钮用 `min-h-touch min-w-touch`（Tailwind 自定义 token）。**建议**：修复 QA-D-01 时一并确认 `--gvh-touch-min` 的实际像素值（应为 44px）。

### 6.3 断点切换行为（AC-78）—— **测试过弱**

`desktop.spec.ts:129` 的 `AC-78` 用例实测逻辑：
```ts
for (const width of [1280, 1024, 900, 768, 600, 480, 360]) {
  await page.setViewportSize({ width, height: 900 });
  await expect(visibleInput).toHaveValue('测试关键词');  // 只验证搜索框
}
expect(videoCount).toBeLessThanOrEqual(1);  // 恒真（0 或 1 都通过）
```

**缺陷**：① 未验证**播放进度**不丢失；② `toBeLessThanOrEqual(1)` 在无视频时恒真；③ 未验证 `<PlayerHost>` 的 DOM 引用稳定性（架构 D-07 的核心）。

**架构层证据（代码审查）**：`AppShell.tsx:92` 渲染唯一 `<PlayerHost>`；`DesktopLayout.tsx:15` 与 `MobileLayout.tsx` 均注释「不渲染 `<PlayerHost>`」→ **结构上符合 D-07**，但**无行为验证**。

### 6.4 旋转行为（AC-79）—— **未验证**

`mobile.spec.ts:137` 存在但 `test.skip`（列表为空）。**BL-2 阻塞**。

### 6.5 AC-80 `<video>` 属性 —— **代码层确认**

`VideoElement.tsx:158-161`：
```
<video ... playsInline ... />
// 硬约束：playsInline + preload=metadata，禁止 autoPlay，禁止 crossOrigin
```
`grep autoPlay|crossOrigin` 在 `VideoElement.tsx` 中**仅出现在注释里**，无实际属性。**结论：符合 AC-80**（待浏览器实测确认）。

### 6.6 320px 最小宽度（AC-74）—— **通过**

QA 用 `computeGridLayout` 实测（`qaPlayerStorageVerification.test.ts`）：

| 宽度 | 模式 | lanes | cardWidth | 总宽 | 判定 |
| --- | --- | --- | --- | --- | --- |
| 320 | 安卓网格 | 1 | 320 | 320 ≤ 320 | ✅ |
| 320 | 横向列表 | 1 | 320 | 320 | ✅ |
| 360 | 安卓网格 | 2 | 174 | 360 | ✅ |
| 100/200/247 | 桌面 | 1 | 248 | — | ✅ 退化不崩 |

**附加**：所有宽度 × 模式组合下 `rowHeight > 0`、`cardHeight > 0`、`cardWidth ≥ 162`（安卓可读性下限）。

### 6.7 列数自适应（AC-72）—— **P0 失败**

| 容器宽 | 实测 lanes | AC-72 要求（≥680px → ≥3 列） |
| --- | --- | --- |
| 1440 | 5 | ✅ |
| 1200 | 4 | ✅ |
| 1024 | 3 | ✅ |
| 900 | 3 | ✅ |
| **775** | **2** | ❌ **违反** |
| **752** | **2** | ❌ **违反** |
| **750** | **2** | ❌ **违反** |
| **700** | **2** | ❌ **违反** |
| **680** | **2** | ❌ **违反** |
| 679 | 2 | ✅（不适用） |

**根因（修复前）**：`VideoGrid.tsx:32/34` 声明了 `ac72MinContainerWidth: 680` 与 `threeColumnMinWidth: 752`，但 **grep 全仓库确认这两个常量从未被引用**（死代码）。`computeGridLayout` 桌面分支用固定 `desktopCardWidth = 248` + `gap = 16` 计算：`lanes = floor((w + 16) / 264)`，3 列实际需要 **776px**，与 AC-72 的 680px 阈值差 96px。

**✅ v1.1 已修复 + 判定基准更正**：

| 项 | 修复前 | 修复后（QA 独立实测） |
| --- | --- | --- |
| 3 列起点 | 需 776px 但常量写 752（死代码） | **776px**（775→2 列，776→3 列，边界精确） |
| `ac72MinContainerWidth` | 声明未引用 | **已删除**（`grep` 无命中） |
| `threeColumnMinWidth` | 752，未引用 | **776，已被 `:86` 守卫实际引用** |
| AC-72 达标线 | 680px（**物理不可达**） | **776px**（主理人更正） |

**QA 独立复算确认 680px 不可达**：
```
3 列需 3×248 + 2×16 = 776px
680px 放 3 列 → 卡宽 (680-32)/3 = 216px
UI 设计 §3.3 minCardWidth = 240（内容需 231.5px）→ 216px 破版
```
**结论：主理人的 776px 更正正确。** QA 已据此更新 `QA-LAYOUT-01` 基线。
**✅ 文档同步已完成（本轮，QA 独立 grep 复核）**：
- `docs/01-PRD.md` AC-72 **已加修订注记块**（第 782~793 行），**未改 AC 原文**，注记内含完整算式（`3 列需 3×248 + 2×16 = 776px`；`680px 放 3 列 → 卡宽 216px < minCardWidth 240`）。QA 已 grep 复核确认。
- `docs/05-test-plan.md` **已同步为 ≥776px**（v1.4.0，6 处：§0.3 D-005-04、§2.13 AC-72 行、§4.1 D-1024、§4.2 第 3 项、§12.4 D-1 布局组等），并**一并修正了原「3 列至少需 752px」的算式错误**。QA 已 grep 复核确认（`grep -n "776" docs/05-test-plan.md` 命中第 27/45/276/361/705/719/1564 行）。
- ⚠️ **`docs/02-architecture.md` 未同步（QA 独立 grep 复核：本文件 `776` 命中数 = 0、`680` 命中数 = 0）**。该文档仍写 `minCardWidth = 240` / `lanes = max(1, floor(containerWidth / 240))`（第 1817、2385 行；第 1671 行同）与 DoD「AC-72（≥1024 侧栏 + ≥3 列）」（第 2920 行），**与实现侧（`desktopCardWidth 248` + `gap 16` + `threeColumnMinWidth 776` + `floor((w+gap)/(card+gap))`）矛盾**：按架构文档公式 `floor(720/240) = 3` 会给出 3 列，而实现为 2 列。**QA 无权改 01~08 文档，此项需架构师补同步**（详见 §13.4）。

---

## 7. 测试质量抽检结果

### 7.1 E2E 安全 spec 空跑（**v1.0 最重要的发现；v1.1 已修复**）

**抽检文件**：`tests/e2e/security.spec.ts`（346 行，10 个用例）

**证据链**：

1. **全仓库无任何请求拦截**：
   ```
   $ grep -rn "page\.route|context\.route|routeFromHAR" tests/
   No matches found
   ```
   → **B0-10「4 个 spec 已自行 `page.route()` 拦截外部请求」不成立**。

2. **无任何恶意数据注入**：`grep -n "xss\|alert(1)\|javascript:\|onerror\|fill(\|localStorage.setItem" tests/e2e/*.spec.ts` 仅命中 `security.spec.ts:35` 的一处**断言字符串**（`.filter((text) => text.includes('alert(1)'))`）—— 没有任何用例**构造**恶意数据。

3. **应用自动加载的是干净数据**：`App.tsx:402` 调 `loadSample()` → 网络失败时降级 `STATIC_SAMPLE_PLAYLIST`（`sampleSources.ts:61-107`），5 个视频标题全为 `Big Buck Bunny（MP4）` 等**无恶意内容**。

4. **因此以下断言恒为真**：

| 用例 | 断言 | 为何恒真 |
| --- | --- | --- |
| `security.spec.ts:21` | `injectedScripts === []` | 页面从未加载含 `alert(1)` 的数据 |
| `security.spec.ts:63` | `anchorsInCards === []` | 静态示例源不含链接 |
| `security.spec.ts:81` | `dangerousRequests === []` | 无危险 URL 输入 |
| `security.spec.ts:289` | CSP 无违规 | **且** `if (!hasCsp) { expect(...) }` —— CSP 不存在时也通过 |
| `security.spec.ts:319` | `suspicious === []` | 覆写 `innerHTML` setter 后只等 300ms，未触发任何渲染 |

**回归验证（证明空跑）**：QA 判断这些用例**即使把 `VideoCard` 改成 `dangerouslySetInnerHTML` 也依然全绿** —— 因为页面根本没有恶意输入。

**QA 处置（v1.0）**：不改这 10 个用例（它们语法正确，只是无效），而是**新写 `tests/qa/qaSecurityVerification.test.ts` 用真实注入覆盖同等红线**（§5）。

**✅ v1.1 已修复（QA 复核确认）**：
- `installMaliciousRoutes(page)` 注入 `<img onerror>`、`</script><script>`、`<iframe>`、`javascript:` 等载荷；
- **防空跑守卫 `expectPayloadRenderedAsText(page, payload)`** —— 先断言恶意串确实出现在 `document.body.innerText`，**不出现就 FAIL**；
- 断言全部**无条件化**；CSP 用例**先断言存在**（`expect(csp).not.toBeNull()`）再断言内容；
- `security.spec.ts:13-19` 的注释记录了原空跑根因。

**⭐ 守卫的设计比 QA 建议更严密**：QA 原本只建议「注入恶意数据」，B 路额外加了「**证明注入生效**」的前置断言 ——
这恰好堵死了我发现的空跑路径（拦截静默失效 → 降级静态干净数据 → 「未发现注入」断言假绿）。
**⚠️ 守卫的实际有效性仍需 chromium 就绪后实跑确认**（逻辑正确 ≠ 拦截必然生效）。

### 7.2 单元测试质量 —— **优秀**

**抽检范围**：`tests/unit/` 全部 18 个文件 + `tests/integration/` 4 个文件。

| 检查项 | 结果 |
| --- | --- |
| 弱断言（`toBeDefined()`/`toBeTruthy()`） | **仅 5 处 / 22 文件**（`errorCatalog` 2、`jsonPlaylistParser` 1、`githubClient` 1、`sourceManager` 1）—— 且均在**已断言 `ok === true` 之后**用于 TS 类型收窄，非替代断言 |
| 空跑 / mock 恒真 | **未发现** |
| `.skip` / `.only` / `.todo` | **单元/集成层 0 处**（仅 E2E 有 6 处条件 skip） |
| 早退守卫（`if (!result.ok) return`） | 22 处，**全部紧跟 `expect(result.ok).toBe(true)`** —— 标准 TS 收窄惯用法，安全 |
| 断言强度 | 普遍使用**精确值**（`toBe('https://raw.githubusercontent.com/...')`）、`toEqual([0])`、`toHaveLength(16)`、字段级 `toBe` |

**具体高质量示例**：
- `sourceInputParser.test.ts:26` — `expect(result.descriptor.rawUrl).toBe('https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/playlist.json')`（精确 URL）
- `normalizer.test.ts:33` — `expect(Object.keys(v)).toHaveLength(16)`（字段数精确）
- `m3uParser.test.ts:57` — `expect(out.encryptedIndexes).toEqual([0])`（数组精确）
- `security.test.ts:107` — `expect(mediaRequests).toBe(0)`（**能捕获回归**，见下）

### 7.3 `security.test.ts` 的 `mediaRequests === 0` 断言有效性 —— **有效**

**结论：这条断言能捕获回归**，理由：

```ts
let mediaRequests = 0;
server.use(
  http.get(/^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/.+\.(mp4|webm|ogv|mov|mkv|m3u8)$/,
    () => { mediaRequests += 1; return HttpResponse.arrayBuffer(...); }),
);
// ...
expect(mediaRequests).toBe(0);
```

- 拦截器注册在 `loadSource()` **之前**（`security.test.ts:72-82` → `:84`）
- 若 URL 校验链被绕过，危险 URL 会成为 `Video` 并可能触发探测请求 → 计数器递增 → 断言失败
- 配套断言 `expect(outcome.videos).toHaveLength(1)` + `expect(outcome.playlist.rejected).toHaveLength(2)` 构成**双重保险**

**QA 独立复现**：在 `qaSecurityVerification.test.ts` 中对 **10 类危险协议**重复了同样的间谍模式，**全部 0 请求**（§5.2）。

### 7.4 覆盖缺口清单

| # | 缺口 | 位置 | 影响 |
| --- | --- | --- | --- |
| **G-1** | **IT-033 不存在** | `tests/integration/*.test.tsx` 无遍历 21 错误码的用例 | 高风险项 #8 无覆盖 → **QA 已补 136 测试** |
| **G-2** | E2E 计划 106 用例只落地 34 ID | `tests/e2e/*.spec.ts` | v1.0 29 个无 ID → **v1.1 34 个 ID**；72 个用例仍缺，含 5 项高风险 |
| **G-3** | ~~E2E 无请求拦截层~~ | ~~全部 4 个 spec~~ | ✅ **v1.1 已修**（`routes.ts`） |
| **G-4** | ~~E2E 安全用例空跑~~ | ~~`security.spec.ts` 10 个~~ | ✅ **v1.1 已修**（防空跑守卫，比要求更严密） |
| **G-5** | UI 呈现层无断言 | AC-30~34/36~43/53~64 | 10 条 AC 未覆盖（需 E2E） |
| **G-6** | AC-78 测试过弱 | `desktop.spec.ts` 的 `E2E-D-05` | 架构 D-07 无行为验证（**仍未修**） |
| **G-7** | 无 500 条列表的 DOM/性能测试 | 无 | AC-84 靠 QA 才发现超标（**QA 已补 jsdom 替代验证**） |
| **G-8** | **E2E ID 顺序重编号** | `tests/e2e/*.spec.ts` | 与计划语义 ID 错位（QA-D-08），对账需人工映射 |

---

## 8. 缺陷清单

### QA-D-01 —— AC-84 DOM 预算超标（**P0**）—— ✅ **已修复并复核**

| 项 | 内容 |
| --- | --- |
| **位置** | `src/ui/list/VideoCard.tsx`（「更多操作」按钮 + `<img>` + 状态徽标） |
| **关联 AC** | AC-84 |
| **修复前** | 常态 **18** / 异常 **23** / 最小 **14** 节点；24 卡 = **432 > 300** |
| **修复后（QA 独立实测）** | 常态 **11~12** / 最小 **9** / 失效态 **12~14**；24 卡常态 = **264~288 ≤ 300** ✅ |
| **修复方式** | ① 「更多操作」改**真正的 React 条件渲染**（`renderMoreButton = focusWithin \|\| broken`），不再用 `hidden` class；② `<img>` 改为**仅 `thumbnail !== null` 时挂载**（容器高度固定 + `::after` 占位封面，无布局位移）；③ 状态徽标改单节点 + `::before` 圆点 |
| **QA 复核** | ✅ 独立实测确认；`<img>` 条件化的布局安全性已验证（容器高度由 `style={{height}}` 固定，占位封面走 `::after + attr(data-initial)`） |
| **残留** | ⚠️ **QA-D-07**（失效态 13 节点 → 全失效 24 卡 = 312） |

### QA-D-07 —— 全失效 + 有缩略图时 DOM 超 300（**P2，残留**）

| 项 | 内容 |
| --- | --- |
| **位置** | `src/ui/list/VideoCard.tsx:204-205`（`renderMoreButton = focusWithin \|\| broken`） |
| **关联 AC** | AC-84 |
| **复现步骤** | 500 条列表中**当前可见的 24 张全部为「失效 + 有缩略图」**（非示例源）→ 卡片区 DOM 计数 |
| **期望** | ≤300 |
| **实际** | 单卡 **13** 节点 × 24 = **312 > 300**（超 4%） |
| **根因** | 失效卡主按钮 `disabled` **不可聚焦**，「更多操作」按钮是键盘用户**唯一入口**，故必须**常驻 DOM**（`broken` 分支）。这比常态多 1 个 `button.more` 节点 |
| **设计权衡** | **B 路的处理是正确的** —— 为保证键盘可达性，失效卡必须保留该按钮。不应为了 DOM 预算牺牲 a11y |
| **触发条件** | 需可见 24 张**全部**失效**且**均带缩略图（如整源链接失效但缩略图仍可访问）。属**边界场景**，非默认路径（示例源/正常源均为常态卡 264~288） |
| **建议修法** | ① 优先：把 `maxRenderedCards` 在「全失效」场景动态降到 23（`floor(300/13)`）；**或** ② 失效卡的「更多操作」改用 `::after` + `attr(aria-label)` 伪元素（保留可聚焦性但省节点）；**或** ③ 接受为已知限制并在发布计划 §6 登记 |
| **不阻塞发布** | 默认路径达标（264~288）；建议按 ③ 登记 + ② 列入 v1.1 |

### QA-D-02 —— AC-72 列数不足（**P0**）—— ✅ **已修复并复核**

| 项 | 内容 |
| --- | --- |
| **位置** | `src/ui/list/VideoGrid.tsx:39`（`threeColumnMinWidth`）、`:86`（守卫） |
| **关联 AC** | AC-72 |
| **修复前** | 680~775px 全区间 **2 列**；两个常量是**死代码** |
| **修复后（QA 独立实测）** | **776px 起 3 列**（775→2 列，776→3 列，边界精确）；`ac72MinContainerWidth` 已删除（`grep` 无命中）；`threeColumnMinWidth: 752 → 776` 且**已被 `:86` 守卫实际引用** |
| **⚠️ 判定基准变更** | **主理人更正 AC-72 达标线：680px → 776px**。QA 独立复算确认 680px **物理不可达**：<br>`3 列需 3×248+2×16 = 776px`；`680px 放 3 列 → 卡宽 216px < minCardWidth 240`（UI 设计 §3.3，内容需 231.5px）→ **破版** |
| **QA 处置** | 已更新 `QA-LAYOUT-01` 基线：断言「776/800/900/1024px → ≥3 列」+「680/700/750/752/775px → 2 列是**正确行为**」+「776px 边界精确」+「常量值 = 776」 |
| **文档同步** | ✅ **已由架构师于本轮完成**：`01-PRD.md` AC-72 已加修订注记块（第 782~793 行，**未改原文**），`05-test-plan.md` 已同步为 ≥776px（v1.4.0，6 处，并修正原「3 列至少需 752px」的算式错误）。QA 已逐项 grep 复核确认。⚠️ **例外：`02-architecture.md` 未同步**（`776` 命中 0 次，仍写 `minCardWidth 240` / `floor(容器宽/240)` / DoD「≥1024 侧栏 + ≥3 列」，与实现矛盾）—— 需架构师补同步，详见 §13.4 |

### QA-D-03 —— 虚拟滚动突破 24 张硬约束（**P1**）—— ✅ **已修复并复核**

| 项 | 内容 |
| --- | --- |
| **位置** | `src/ui/list/VideoGrid.tsx:138-144`（`computeOverscan`）、`:155-157`（`computeMaxRows`）、`:235/244/254`（调用处） |
| **关联** | 架构 §9.3 硬约束（同时渲染 ≤24 张） |
| **修复前** | 1440px 桌面（5 列）= **25 张**；高视口达 27~35 张 |
| **修复后（QA 独立实测）** | 1440px（5 列 × maxRows 4）= **20 张**；**48 组穷举（lanes 1~6 × visibleRows 1~8）全部 ≤24** |
| **修复方式** | ① `visibleRows` 改**真实计算**（`Math.ceil(viewportHeight / layout.rowHeight)`），不再硬编码 4；② `computeOverscan` 的 `Math.max(1,…)` 改为 **`Math.max(0,…)`**（允许 0）；③ **新增 `computeMaxRows(lanes)` 兜底钳制** + `allVirtualRows.slice(0, maxRows)` |
| **关键设计认识** | **仅靠 overscan 公式无法覆盖高视口**（lanes=5 / visibleRows=8 时 raw = 40 张）。真正的硬约束是 `computeMaxRows` 的**兜底钳制**（`floor(24/lanes)` 行）。B 路的双层设计（公式 + 钳制）正确 |
| **QA 建模修正** | 初版 QA 按「两侧外扩」建模（`visibleRows + 2×overscan`），经 jsdom 实测（`overscan=4` / 可见 4 行 → **8 行**）确认为**单侧**。**v1.1 已把测试从「验 overscan 公式」改为「验最终渲染数（含钳制）」** —— 这才是硬约束的正确验证点 |
| **新增回归护栏** | `computeMaxRows × lanes ≤24`（含 lanes 7/8/12/24）；`computeOverscan(5,4) === 0`（防 `Math.max(1,…)` 回归）；非法输入（lanes 0/负数）安全 |

### QA-D-04 —— E2E 无请求拦截层（**P2**）—— ✅ **已修复并复核**

| 项 | 内容 |
| --- | --- |
| **位置** | 新增 `tests/e2e/routes.ts`（4666 B）；三个 spec 的 `beforeEach` 已接入 |
| **修复前** | `grep "page.route\|context.route\|routeFromHAR" tests/` → **No matches found**（B0-10 不成立） |
| **修复后（QA 复核）** | `routes.ts` 导出 `installStableRoutes(page)`（确定性拦截，3 个可播视频）+ `blockUnknownExternal(page)`（未列出的外部请求返回 **403**）；`a11y`/`desktop`/`mobile` 三个 spec 的 `beforeEach` 均已调用 |
| **QA 复核** | ✅ 拦截层真实存在且覆盖 `api.github.com/repos/**/contents/**`、`api.github.com/**`、`raw.githubusercontent.com/**` 三类端点 |
| **效果** | E2E 不再依赖真实网络 → CI 可复现、规避 GitHub 限流。**这同时解除了本机 `raw.githubusercontent.com` 不可达对 E2E 的阻塞**（待 chromium 装完即可跑） |

### QA-D-05 —— E2E 用例覆盖缺口（**P2**）—— ⚠️ **部分修复**

| 项 | 内容 |
| --- | --- |
| **位置** | `tests/e2e/*.spec.ts` |
| **修复前** | 29 个唯一用例（`--list` 36 含 a11y 重复）；**无任何用例标题携带 E2E ID** |
| **修复后（QA 复核）** | **34 个 E2E ID**（`--list` **42 tests**）：`E2E-D-01~06`、`E2E-M-01~06`、`E2E-A-01~07`、`E2E-S-01~13/15/18` |
| **✅ 已解决** | ID 缺失问题 —— 每个用例标题现在都带 ID |
| **⚠️ 仍存在** | ① 计划 106 个用例**只落地 34 个 ID**（32%）；② **8 项高风险前置项中 5 项仍无对应 E2E**：E2E-D-33/M-11（DOM 预算）、E2E-D-34/35（包体积）、E2E-S-14（零宽字符）—— 这 5 项靠 QA 的 jsdom/Node 替代验证覆盖 |
| **建议** | 按 `05-test-plan.md` §12.4~12.7 补齐剩余 72 个用例；优先补 5 项高风险（可用 QA 已验证的断言逻辑直接移植） |

### QA-D-08 —— E2E ID 顺序重编号，与计划语义 ID 不符（**P3，新增观察**）

| 项 | 内容 |
| --- | --- |
| **位置** | `tests/e2e/*.spec.ts` 的用例标题 |
| **现象** | E2E ID 是**顺序编号**（01~06 / 01~06 / 01~07 / 01~18），**不是** `05-test-plan.md` 的语义 ID |
| **映射错位示例** | 计划 `E2E-D-21`（折叠后 ≥3 列）→ 实际 `E2E-D-02`；计划 `E2E-D-24`（窗口缩放）→ 实际 `E2E-D-05`；计划 `E2E-M-07`（旋转）→ 实际 `E2E-M-04`；计划 `E2E-A-03`（axe 扫描）→ 实际 `E2E-A-01` |
| **⚠️ 双重语义冲突 ①** | **`E2E-M-01`**：`05-test-plan.md` §2.15 中 **AC-83（列表帧率）登记的语义 ID 是 `E2E-M-01`**；但实际 `tests/e2e/mobile.spec.ts:25` 的 **`E2E-M-01` 是 AC-73（底部导航 56px/3 项 + 顶部搜索栏）**。QA 已 grep 复核第 25 行原文：`test('E2E-M-01 AC-73 底部导航 56px/3 项可见，顶部有搜索栏', …)`。**两者不是同一条用例**；AC-83 帧率实际由 MT-01 手工覆盖。**登记 AC-83 结果时不得引用实际 `E2E-M-01`** |
| **⚠️ 双重语义冲突 ②（严重级高于 P3）** | **`E2E-M-04`**：`05-test-plan.md` §2.13 中 **AC-73 登记的语义 ID 是 `E2E-M-04`**；但实际 `tests/e2e/mobile.spec.ts:141` 的 **`E2E-M-04` 是 AC-79（旋转屏幕播放不中断、进度不丢失）**。QA 已 grep 复核第 141 行原文：`test('E2E-M-04 AC-79 旋转屏幕播放不中断、进度不丢失', …)`。<br>**为何严重级高于 P3**：AC-79 是**架构决策 D-07**（全局唯一 `<PlayerHost>` + 双布局同时挂载 + CSS 显隐）的验证用例，且 **`E2E-M-04` 位于本报告「发布前必须补跑」清单（§10.6 / §13.2）**。即「必须补跑的用例」恰好是 ID 双重语义冲突的那一条 —— 若按计划语义 ID 去跑 `E2E-M-04`（以为是 AC-73 底部导航），**会漏掉 AC-79 旋转验证**，从而让 D-07 继续无证据。**这是 P3 的 ID 编号问题中唯一会造成「漏跑高风险项」的一条** |
| **架构师已登记** | ✅ `05-test-plan.md` v1.4.0 **新增 §2.17「E2E 用例 ID 映射表（语义 ID ↔ 实际 ID）」**，第 372/375 行给出双向映射（`E2E-M-04 → E2E-M-01` 底部导航 AC-73 ⚠️ 未执行；`E2E-M-07 → E2E-M-04` 旋转 AC-79 ⚠️ 未执行），**第 405~406 行已完整记录上述两处双重语义冲突**。QA 已独立 grep 复核确认。**建议 ② 已落地** |
| **影响** | B12-1「95 条 AC 全部有执行记录」的对账**仍需人工映射**，无法用 ID 自动关联；高风险项清单（§4）须并列「计划 ID → 实际 ID」 |
| **建议** | ① 改用计划的语义 ID（需重编 34 个标题）；**或** ② 在 `05-test-plan.md` 补一张「语义 ID ↔ 实际 ID」映射表。**推荐 ②**（改动小且不改测试代码）—— ✅ **已由架构师落地（§2.17）** |
| **严重级** | 整体 **P3**（编号约定问题，不影响功能）；**但双重语义冲突 ②（`E2E-M-04`）应按 P2 看待** —— 它落在「发布前必须补跑」清单内，按语义 ID 误跑会漏掉 AC-79 / D-07 验证 |
| **不阻塞发布** | — |

### QA-D-06 —— E2E 安全 spec 空跑（**P2**）—— ✅ **已修复，修法比 QA 要求的更严密**

| 项 | 内容 |
| --- | --- |
| **位置** | `tests/e2e/security.spec.ts`（20112 B，16 个用例 ID） |
| **修复前** | 10 个用例全部空跑（见 §7.1 证据链） |
| **修复后（QA 复核）** | ① `installMaliciousRoutes(page)` 注入 `<img onerror>`、`</script><script>`、`<iframe>`、`javascript:` 等载荷；② **防空跑守卫 `expectPayloadRenderedAsText(page, payload)`**；③ 断言全部**无条件化**；④ CSP 用例**先断言存在**（`expect(csp).not.toBeNull()`）再断言内容 |
| **⭐ 防空跑守卫的设计（QA 认可）** | ```ts<br>const bodyText = await page.evaluate(() => document.body.innerText);<br>expect(bodyText.includes(payload), '防空跑守卫失败：恶意载荷未抵达 DOM，测试无意义…').toBe(true);<br>```<br>**这恰好堵死了我发现的空跑路径**：拦截静默失效 → 回退静态示例源的干净数据 → 「未发现注入」断言假绿。守卫**先证明载荷真实抵达 DOM**，不抵达就 FAIL。**这比 QA 建议的修法更严密** —— QA 原本只建议「注入恶意数据」，B 路额外加了「证明注入生效」的前置断言 |
| **QA 复核** | ✅ 守卫实现正确；`security.spec.ts:13-19` 的注释也记录了原空跑根因 |
| **仍需实跑验证** | ⚠️ 守卫的**实际有效性**需 chromium 就绪后实跑确认（守卫逻辑正确 ≠ 拦截必然生效） |

### QA-O-01 —— E-20 变体数与文档不符（**P3 观察**）

| 项 | 内容 |
| --- | --- |
| **位置** | `src/error/errorCatalog.ts:252-260` |
| **实际** | `E20Variant` 只有 **3** 个（`empty` / `not_github` / `bad_protocol`），且 `not_github` 与 `bad_protocol` **文案完全相同** |
| **文档** | `05-test-plan.md` §3.3 标题写「`GVH-E-20` 的 **5** 个上下文变体」 |
| **建议** | 确认是文档过期还是实现缺失；若为后者，补 2 个变体并让 `bad_protocol` 文案区分于 `not_github` |
| **不阻塞发布** | — |

### QA-O-02 —— 保留地址段未入黑名单（**P3 观察**）

| 项 | 内容 |
| --- | --- |
| **位置** | `src/domain/schema.ts:65-100`（`isPrivateHost`） |
| **实际** | 未覆盖 `192.0.2.0/24`、`198.51.100.0/24`、`203.0.113.0/24`（RFC 5737 文档段）、`100.64.0.0/10`（CGNAT） |
| **风险** | 低（这些地址不可路由，无法用于实际 SSRF） |
| **建议** | 严格防护可一并加入；**不阻塞发布** |

---

## 9. 未验证项与风险

### 9.1 U-01~U-09 合成 fixture 验证情况

> **⚠️ 以下全部为「合成 fixture 验证，非真实样本」。** 真实端到端行为**未核验**。

| U | 主题 | 合成 fixture | 测试位置 | 验证状态 |
| --- | --- | --- | --- | --- |
| **U-01** | Git LFS 文件 | `FIXTURE_LFS_POINTER`（`version https://git-lfs.github.com/spec/v1` + oid + size） | `githubClient.test.ts` / `playback.test.tsx` / `addSource.test.tsx`（25 处引用） | ✅ 逻辑已验证（**合成**） |
| **U-02** | 加密 HLS | `#EXT-X-KEY:METHOD=AES-128` / `METHOD=NONE` | `m3uParser.test.ts:53/68`（`encryptedIndexes` 精确断言） | ✅ 逻辑已验证（**合成**） |
| **U-03** | 超大配置 >5MB | `huge.json`（6MB 填充文本） | `githubClient.test.ts`（1 处） | ✅ 逻辑已验证（**合成**） |
| **U-04** | HEVC/H.265 | 扩展名/编码判定 | `formatSupport.test.ts` / `unsupportedFormat.test.ts`（6 处） | ✅ 逻辑已验证（**合成**）；**真机解码未验证（MT-05 需人工样本）** |
| **U-05** | WMV | `.wmv` 扩展名 | `unsupportedFormat.test.ts`（2 处） | ✅ 逻辑已验证（**合成**） |
| **U-06** | 真实 `cors_blocked` | MSW 模拟探测失败 | `playback.test.tsx`（15 处引用） | ✅ 逻辑已验证（**合成**）；**真实跨域场景未验证** |
| **U-07** | — | — | — | 见 `08-source-candidates.md` |
| **U-08** | — | — | — | 同上 |
| **U-09** | — | — | — | 同上 |

**B12-9 措辞检查**：本报告**未在任何一处**把合成 fixture 的验证结果写成「已核验真实样本」。

### 9.2 无法在本机验证的项

| 项 | 原因 | 风险 | 建议 |
| --- | --- | --- | --- |
| **真机 GPU 解码**（HEVC/AV1/Theora） | 无安卓真机（BL-3） | 中：示例源含 `echo-hereweare.ogv`（Ogg/Theora），部分设备不兼容 | 发布前执行 MT-05；按发布计划 §2.3 的 S-5 降级方案（移除该条，保留 4 个） |
| **真机旋转 / 手势 / 软键盘 / 刘海屏** | 同上 | 中 | MT-07/12/13/14/15 |
| **列表滚动帧率**（AC-83） | 需浏览器 + 性能测量 | 中 | MT-01 / E2E-M-01 |
| **TTI**（AC-82） | 需浏览器 | 中 | E2E-D-26 / MT-09 |
| **对比度手动测量**（A5/A6/A9/A12） | axe 测不出控件边框/焦点环/图标 | 中 | MT-17（DevTools Color Picker） |
| **跨浏览器矩阵**（AC-93） | 需 4 浏览器 × 2 版本 | 中：Firefox `MediaSource.isTypeSupported` 行为可能不同；Safari 原生 HLS | MT-10 |
| **真实网络示例源**（AC-35/62） | `raw.githubusercontent.com` 不可达（BL-1） | **高**：示例源是首屏默认内容 | **发布前 24h 内**必须执行 MT-06 + 发布计划 §2.3 的 S-1~S-6 |
| **无控制台报错**（AC-93） | 需浏览器 | 中 | E2E 跑通后自动覆盖 |
| **触摸热区实测**（AC-75） | 需 `getBoundingClientRect` | 中 | 修 QA-D-01 时一并确认 `--gvh-touch-min` = 44px |

### 9.3 真实网络依赖项

| 依赖 | 状态 | 证据 |
| --- | --- | --- |
| `raw.githubusercontent.com` | ❌ **本机不可达** | `curl --max-time 25` → `code=000 connect=0.001094 total=24.497823`；DNS 解析成功（`185.199.110.133` + 4 个 IPv6），TCP 连接挂起 |
| `github.com` | ⚠️ 极慢 | `curl` → `200` 但耗时 `20.0097s`（触及 max-time） |
| `api.github.com` | 未测 | — |
| `cdn.playwright.dev` | ✅ 可达 | `HTTP/1.1 200 Connection Established`（经代理 `127.0.0.1:11631`） |
| `registry.npmjs.org` | ✅ 可达 | `200` |

### 9.4 E2E 未执行的替代验证方案

因 BL-2（chromium 下载 26 分钟仅 46MB/~150MB），QA 采用**同源 jsdom + 真实 React 渲染**的补充验证：

| 原计划 E2E | 替代方案 | 覆盖度 |
| --- | --- | --- |
| E2E-S-05/06/07/10~13（XSS/协议） | `qaSecurityVerification.test.ts` 真实注入 + 真实渲染 | ✅ **更严格**（8 类 XSS × 4 层断言 + 10 类协议 × 零请求间谍） |
| E2E-S-14（零宽字符） | 6 字符 × 4 位置 = 24 用例 | ✅ 等效 |
| E2E-S-02/03（localStorage） | `STORAGE_KEYS` 常量断言 + 已有 `sourceStore.test.ts` | ✅ 等效 |
| E2E-S-18（CSP） | `dist/index.html` 解析 + `vite preview` HTTP 实测 | ✅ 等效 |
| E2E-D-33/M-11（DOM 预算） | jsdom 真实渲染 + `querySelectorAll` 计数 | ✅ **等效且发现了 P0** |
| E2E-D-34/35（包体积） | `gzip -c \| wc -c` 实测 + `MediaSource` 标记扫描 | ✅ 等效 |
| E2E-D-21（列数） | `computeGridLayout` 边界扫描 | ✅ **等效且发现了 P0** |
| E2E-D-24/M-07（缩放/旋转） | ❌ **无替代**（需真实浏览器重排） | ❌ 未覆盖 |
| E2E-A-03（axe 扫描） | ❌ **无替代**（axe 需真实渲染引擎） | ❌ 未覆盖 |
| E2E-D-26/M-01（TTI/帧率） | ❌ **无替代** | ❌ 未覆盖 |

**替代方案的局限**：jsdom 无布局引擎，`getBoundingClientRect` 恒返回 0，无法验证热区尺寸、实际列宽、断点重排、axe 对比度。这些**必须**在 chromium 就绪后补跑。

---

## 10. 智能路由判定

### 判定：**`NoOne`**（v1.1 变更）

### 10.1 理由

**源码缺陷已全部修复并经 QA 独立复核。** 原 v1.0 的 `Engineer` 路由已完成闭环。

| 缺陷 | 严重级 | v1.0 状态 | v1.1 状态 | QA 复核 |
| --- | --- | --- | --- | --- |
| QA-D-01 DOM 预算 | P0 | 432 > 300 | ✅ 常态 264~288 | 独立实测确认 |
| QA-D-02 列数 | P0 | 680px 只有 2 列 | ✅ 776px 起 3 列 + 死常量已删 | 独立实测 + 边界精确验证 |
| QA-D-03 虚拟滚动 | P1 | 25 > 24 | ✅ 20 张；48 组穷举全 ≤24 | 独立实测确认 |
| QA-D-04 E2E 拦截层 | P2 | 无 `page.route` | ✅ `routes.ts` 已接入 3 个 spec | 复核确认 |
| QA-D-05 用例 ID | P2 | 无 ID | ⚠️ 34 个 ID 已补；用例数缺口仍在 | 复核确认 |
| QA-D-06 安全空跑 | P2 | 10 用例空跑 | ✅ 防空跑守卫（比要求更严密） | 复核确认 |

**路由 `NoOne` 的依据**：
1. **3 个源码缺陷（2 P0 + 1 P1）全部修复**，QA 独立复现确认（非采信自报）；
2. 剩余 **QA-D-07（P2）** 是**设计权衡的边界残留**（失效卡「更多操作」必须常驻 DOM 以保证键盘可达性），**不应为 DOM 预算牺牲 a11y** —— 属产品/架构决策，非工程师 bug；
3. 剩余 **QA-D-08（P3）** 是 ID 编号约定问题，不影响功能；
4. QA 已自行修完自己测试代码中的 **7 处建模错误**（§10.3）+ **2 处基线过期**（§10.4）。

**⚠️ 但 `NoOne` 不等于「可发布」** —— 见 §10.6。

### 10.2 剩余风险（不路由给工程师，但需登记）

| 项 | 严重级 | 性质 | 建议 |
| --- | --- | --- | --- |
| **QA-D-07** | P2 | 边界场景（可见 24 张全失效 + 有缩略图 → 312） | 按发布计划 §6 登记为已知限制；v1.1 可用 `::after` 伪元素优化 |
| **QA-D-08** | P3 | E2E ID 顺序重编号，与计划语义 ID 错位 | 在 `05-test-plan.md` 补「语义 ID ↔ 实际 ID」映射表 |
| **QA-O-01** | P3 | E-20 只有 3 变体（文档写 5），且 2 个文案相同 | 产品确认是文档过期还是实现缺失 |
| **QA-O-02** | P3 | RFC 5737 保留段未入 `isPrivateHost` | 可选加固 |
| **AC-72 文档同步** | — | `01-PRD.md` / `05-test-plan.md` 仍写「≥680px」 | ✅ **已完成**：`01-PRD.md` 加修订注记块（782~793 行，未改原文）+ `05-test-plan.md` 同步 ≥776px（v1.4.0，6 处）。⚠️ **`02-architecture.md` 仍未同步**（需架构师处理，见 §13.4） |

### 10.3 QA 已自行修复的测试缺陷（不需工程师介入）

| # | 位置 | 原始错误 | 修正 |
| --- | --- | --- | --- |
| 1 | `qaSecurityVerification.test.ts` | 把 `192.0.2.1`（RFC 5737）当作内网地址 | 移到 `PUBLIC_HOSTS`，降级为 QA-O-02 |
| 2 | `qaSecurityVerification.test.ts` | 按「overscan 两侧外扩」建模 | jsdom 实测确认为**单侧** |
| 3 | `qaErrorCatalogVerification.test.ts` | 断言「有 retry 动作 ⟺ retryable」 | PRD 明确 E-16 retryable 但动作为「查看解析详情」→ 改为「retryable 必须有改变状态的动作」 |
| 4 | `qaErrorCatalogVerification.test.ts` | `presentation` 枚举漏 `badge`/`dialog`/`none` | 按 `ErrorPresentation` 补全 |
| 5 | `qaErrorCatalogVerification.test.ts` | import 未导出的 `E20_VARIANT_MESSAGES`；`presentError` 签名误用 | 改用 `getE20Message()` + `new AppError(code, ctx)` |
| 6 | `qaPlayerStorageVerification.test.ts` | import 错误路径的 `formatTimePair` | 改从 `@/ui/common/primitives` 导入 |
| 7 | `qaPlayerStorageVerification.test.ts` | 断言 `formatTimePair(30, null) === '--:-- / --:--'` | current 已知应显示 `00:30` → 改 `'00:30 / --:--'` |

### 10.4 v1.1 基线更新（主理人裁决变更，非 B 路回归）

| # | 测试 | 原基线 | 新基线 | 依据 |
| --- | --- | --- | --- | --- |
| 8 | `QA-LAYOUT-01` | 「680/700/750/752/775px 必须 ≥3 列」 | 「**776/800/900/1024px ≥3 列**」+「680~775px 为 2 列是**正确行为**」+「776px 边界精确」+「常量值 = 776」 | 主理人更正 AC-72 达标线（680px 物理不可达：卡宽 216 < minCardWidth 240）。**QA 独立复算确认更正正确** |
| 9 | `QA-VIRT-01` | 验 `(visibleRows + overscan) × lanes ≤24`，建模「硬编码 4」 | 验**最终渲染数（含 `computeMaxRows` 钳制）≤24**，用真实 `visibleRows` | 源码已无硬编码；**仅靠 overscan 公式无法覆盖高视口**（lanes=5/visible=8 时 raw=40），兜底钳制才是硬约束 |

### 10.5 QA 已交付的测试资产（v1.1）

| 文件 | 行数 | 测试数 | 状态 |
| --- | --- | --- | --- |
| `tests/qa/qaSecurityVerification.test.ts` | 692 | **80**（全通过） | 安全真实注入 + DOM 预算 + AC-72 + 虚拟滚动 |
| `tests/qa/qaErrorCatalogVerification.test.ts` | 243 | **136**（全通过） | 补齐 IT-033 缺口 |
| `tests/qa/qaPlayerStorageVerification.test.ts` | 182 | **35**（全通过） | NaN 边界 + 320px |
| **合计** | **1117** | **251** | — |

**v1.1 新增 9 个测试**：776px 边界精确、常量值 =776、2 列是正确行为、48 组穷举、1440px 实际渲染、高视口、`computeMaxRows` 硬保证、`computeOverscan` 允许 0、非法输入安全、非全失效场景 ≤300、常态单卡 ≤12、失效态 ≤13。

**回归命令**（当前实测全绿）：
```bash
npx vitest run tests/qa/          # 实测 251 passed ✅
npx tsc --noEmit                  # exit 0 ✅
npx eslint src tests              # exit 0 ✅
npx vitest run                    # 实测 694 passed ✅
```

### 10.6 ⚠️ `NoOne` 不等于「可发布」

**E2E 层完全未验证，发布前必须补跑。** 具体：

| 项 | 为何关键 | 状态 |
| --- | --- | --- |
| **E2E-D-05（窗口缩放不丢状态）** | 验证**架构最关键决策 D-07**（`<PlayerHost>` 全局唯一 + 双布局同时挂载 + CSS 显隐）。**失败意味着布局层重构**，并连带影响 AC-51 / AC-78 / AC-79 | ❌ **完全未验证** |
| **E2E-M-04（旋转播放不中断）** | 同上，D-07 缺陷 | ❌ **完全未验证** |
| **E2E-A-01（axe-core 扫描）** | 54 条可访问性检查表中 12 条的唯一自动化覆盖 | ❌ **完全未验证** |
| **全部 42 个 E2E** | `npx playwright test --list` = 42 tests；chromium 未装完 | ❌ **0 个执行** |

**环境阻塞证据**：
- `npx playwright install chromium`：53 分钟下载 **53MB / ~150MB**（约 1MB/min）；`$LOCALAPPDATA/ms-playwright/` **仅 `__dirlock`**
- `raw.githubusercontent.com` **本机不可达**：DNS 解析成功（185.199.110.133）但 TCP 挂起，`curl --max-time 25` → `code=000 total=24.5s`
- **注**：B 路新增的 `routes.ts` 拦截层**已解除真实网络依赖**（QA-D-04 修复），故 `raw.githubusercontent.com` 不可达**不再阻塞 E2E** —— 只剩 chromium 二进制下载这一个阻塞点

**结论**：源码层已清零且经独立复核；**发布前必须补跑 E2E（尤其 D-05 / M-04 / A-01），并执行 B8~B11 手工批次**。本报告**不给出「可发布」结论**。

---

## 11. 附录：QA 执行环境

| 项 | 值 |
| --- | --- |
| 操作系统 | Windows（Git Bash） |
| Node | v22.x |
| vitest | 2.1.9 |
| TypeScript | 5.6.3 |
| Playwright | 1.49.x（chromium **未安装完成**） |
| 代理 | `http://127.0.0.1:11631`（`NO_PROXY=127.0.0.1,localhost,::1`） |
| 测试命令 | `npx vitest run` / `npx tsc --noEmit` / `npx eslint src tests` / `npm run build` |
| 执行日期 | 2026-12-05 |

### 11.1 关键命令输出留档

```
$ npx tsc --noEmit
exit 0

$ npx eslint src tests
exit 0（0 error 0 warning，含 QA 新增 3 个文件）

$ npx vitest run                       # v1.0（修复前）
Test Files  1 failed | 24 passed (25)
     Tests  7 failed | 678 passed (685)

$ npx vitest run                       # v1.1（B 路修复后，QA 复核）
Test Files  25 passed (25)
     Tests  694 passed (694)

$ npx vitest run tests/qa/             # v1.1
Test Files  3 passed (3)
     Tests  251 passed (251)

$ npx vitest run --coverage --exclude "tests/qa/**"
File               | % Stmts | % Branch | % Funcs | % Lines
All files          |   94.13 |    86.45 |   94.38 |   94.13
 domain            |    90.8 |    84.26 |     100 |    90.8
 filter            |   95.97 |    98.83 |   69.23 |   95.97
 parsers           |   97.52 |    84.58 |      96 |   97.52
 search            |   98.07 |    92.85 |     100 |   98.07

$ npm run build
dist/index.html                         2.03 kB │ gzip:   1.16 kB
dist/assets/index-71PW1bg-.css         25.67 kB │ gzip:   6.23 kB
dist/assets/vendor-react-BQRYrcOk.js  142.38 kB │ gzip:  45.59 kB
dist/assets/index-CrszoAT7.js         212.35 kB │ gzip:  66.38 kB
dist/assets/hls-DheivIM5.js           596.63 kB │ gzip: 186.65 kB

$ gzip -c dist/assets/index-CrszoAT7.js | wc -c
65943        # ≤ 122880 ✅
$ grep -c "MediaSource" dist/assets/index-CrszoAT7.js
0            # hls.js 未进主 chunk ✅
$ grep -o 'import("[^"]*hls[^"]*")' dist/assets/index-CrszoAT7.js
import("./hls-DheivIM5.js")   # 动态导入 ✅

$ npx playwright test --list           # v1.0
Total: 36 tests in 4 files

$ npx playwright test --list           # v1.1（B 路补 ID + 拦截层后）
Total: 42 tests in 4 files

$ grep -rn "page\.route|context\.route|routeFromHAR" tests/    # v1.0
No matches found        # B0-10 不成立 ❌

$ grep -rn "installStableRoutes|blockUnknownExternal|installMaliciousRoutes" tests/e2e/   # v1.1
tests/e2e/a11y.spec.ts:22:    await installStableRoutes(page);
tests/e2e/desktop.spec.ts:20:    await installStableRoutes(page);
tests/e2e/mobile.spec.ts:20:    await installStableRoutes(page);
tests/e2e/security.spec.ts:88:async function installMaliciousRoutes(page: Page): Promise<void> {
                                          # 拦截层已就位 ✅

$ grep -ohE "E2E-[DSMA]-[0-9]+" tests/e2e/*.spec.ts | sort -u | wc -l
34                                          # 34 个 E2E ID（v1.0 为 0）✅

$ grep -rn "ac72MinContainerWidth" src/
（无命中）                                  # 死常量已删 ✅

$ grep -n "threeColumnMinWidth" src/ui/list/VideoGrid.tsx
39:  threeColumnMinWidth: 776,
86:    if (containerWidth >= GRID_SPEC.threeColumnMinWidth && lanes < 3) {
                                          # 776 且已被实际引用 ✅

$ curl --max-time 25 https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/README.md
code=000 connect=0.001094 total=24.497823    # 不可达（BL-1）

$ ls "$LOCALAPPDATA/ms-playwright/"
__dirlock              # chromium 未安装（BL-2）
```

---

## 12. 文档结束

- 本报告为 S4 阶段产出，**v1.1 路由判定为 `NoOne`** —— 3 个源码缺陷（2 P0 + 1 P1）已全部修复并经 QA 独立复核。
- **⚠️ `NoOne` 不等于「可发布」**：**E2E 42 个测试 0 个执行**（chromium 未装完），其中
  **E2E-D-05（窗口缩放，验证架构 D-07）/ E2E-M-04（旋转）/ E2E-A-01（axe 扫描）三项高风险项完全未验证**，
  **发布前必须补跑**（详见 §10.6）。手工批次 B8~B11 亦未执行。
- **剩余登记项**：QA-D-07（P2，全失效+有缩略图时 312>300 的边界残留，为保 a11y 的正确权衡）、
  QA-D-08（P3，E2E ID 顺序重编号；**其中 `E2E-M-04` 双重语义冲突严重级高于 P3，见 §8 / §13.2**）、QA-O-01/02（P3 观察）、
  **`R-D17`（P0，未缓解，阻塞发布：E2E 42 个测试 0 执行 → D-07 无自动化证据，见 §13.3）**、
  **`02-architecture.md` 未同步 776px（文档一致性前置项，见 §13.4）**。
- **AC-72 文档同步**：`01-PRD.md`（修订注记块 782~793 行，未改原文）与 `05-test-plan.md`（v1.4.0，6 处）**已由架构师完成并经 QA 独立 grep 复核**；`02-architecture.md` **未同步**（详见 §13.4）。
- **9 项未核验项（U-01~U-09）已全部标注为「合成 fixture」**，未声称核验真实样本（B12-9 合规）。
- E2E 批次（B3~B7）与手工批次（B8~B11）**未执行**，原因与替代方案见 §9.2/§9.4；**「未执行」不等于「通过」**。
- 任何对本文档的修改，须同步评估对 `docs/06-release-plan.md`（发布准入条件）与 `docs/01-PRD.md`（AC 定义）的影响。

---

## 13. v1.2 收尾：E2E 状态变更与风险台账更新

> 本节记录 **v1.1 → v1.2 的状态变更**。变更来源：架构师本轮完成 AC-72 文档同步；B 路 `routes.ts` 拦截层解除真实网络依赖。
> **本节只做状态登记，不改变 §10 的路由判定（仍为 `NoOne`），但改变了「剩余阻塞」的构成与风险台账计数。**

### 13.1 ⚠️ E2E「基础设施就位」**≠**「已验证」

这是本轮**最需要防止误读**的一点。

| 项 | 变更前（v1.1） | 变更后（v1.2） | **是否等于「已验证」** |
| --- | --- | --- | --- |
| E2E 真实网络依赖 | `raw.githubusercontent.com` 本机不可达（DNS 解析成功 185.199.110.133，TCP 挂起；`curl --max-time 25` → `code=000 total=24.497823`），**双重阻塞** | B 路新增 `tests/e2e/routes.ts`（4666 B）提供 `installStableRoutes(page)` / `blockUnknownExternal(page)`（未登记外部域返 403），已接入 3 个 spec 的 `beforeEach` → **网络依赖已解除** | ❌ **否** |
| 剩余阻塞点 | ① chromium 二进制未下完 ② 真实网络不可达 | **仅剩 chromium 二进制下载** | ❌ **否** |
| chromium 状态 | 53 分钟下载 53MB / ~150MB（约 1MB/min） | **仍未装完**：`$LOCALAPPDATA/ms-playwright/` **仅 `__dirlock`（1.0K）** | ❌ **否** |
| E2E 执行数 | 0 / 42 | **仍为 0 / 42** | ❌ **否** |

**结论（必须原样传达，不可弱化）**：

> **拦截层就位只解决「跑得起来的前置条件之一」，一条 E2E 都没有真正执行过。**
> **42 个 E2E 测试当前执行数 = 0。「基础设施就位」不等于「已验证」。**
> 本报告的**任何**结论都不覆盖 E2E 层；E2E 层的结论必须由补跑产生，不由代码审阅产生。

### 13.2 架构决策 D-07 **无自动化证据**

| 项 | 内容 |
| --- | --- |
| **D-07 内容** | 架构决策 D-07：`<PlayerHost>` / `<video>` **全局唯一**，桌面与安卓**双布局同时挂载**，用 CSS 显隐切换（`grep -c "<PlayerHost"` = 1） |
| **为何最高风险** | D-07 是**布局层地基**。它若不成立（双布局各挂一个 `<video>` 实例，或切换时卸载重建），会导致**播放状态丢失**，并连带影响 AC-51 / AC-78 / AC-79 |
| **验证用例** | `E2E-D-05`（窗口缩放不丢状态，对应 AC-78）、`E2E-M-04`（旋转屏幕播放不中断、进度不丢失，对应 AC-79） |
| **当前证据** | ❌ **零自动化证据**。QA 仅在**代码层**确认了 `grep -c "<PlayerHost"` = 1（这是**静态事实**，不是**运行时行为**）。「只渲染一次」与「缩放/旋转时播放不中断」之间**没有**自动化的因果证据 |
| **失败后果** | D-07 验证失败意味着**布局层重构**，不是局部修补 |
| **⚠️ ID 陷阱** | `E2E-M-04` 恰好是 QA-D-08 **双重语义冲突 ②** 的那一条（计划语义 ID = AC-73 底部导航；实际 = **AC-79 旋转**）。**补跑时必须按实际 spec 行（`tests/e2e/mobile.spec.ts:141`）执行，不得按计划语义 ID 执行**，否则会漏掉 AC-79 → D-07 继续无证据。详见 §8 QA-D-08 |

### 13.3 发布前必须补跑的 3 项 + 风险台账 0 → 1

**必须补跑的 3 项（与 §10.6 一致，本节给出精确执行口径）**：

| 用例 | 关联 AC | 验证目标 | 精确执行口径 |
| --- | --- | --- | --- |
| **`E2E-D-05`** | AC-78 | 窗口缩放不丢状态 → **D-07** | `tests/e2e/desktop.spec.ts`，按**实际** ID（计划语义 ID 为 `E2E-D-24`） |
| **`E2E-M-04`** | **AC-79** | 旋转屏幕播放不中断、进度不丢失 → **D-07** | `tests/e2e/mobile.spec.ts:141`，按**实际** ID（计划语义 ID 为 `E2E-M-07`；**且该 ID 存在双重语义冲突，见 §13.2 ID 陷阱**） |
| **`E2E-A-01`** | AC-86 | axe-core 无障碍扫描（54 条可访问性检查表中 **12 条的唯一自动化覆盖**） | `tests/e2e/a11y.spec.ts`，按**实际** ID（计划语义 ID 为 `E2E-A-03`） |

**风险台账变更**：

| 项 | v1.1 | **v1.2** |
| --- | --- | --- |
| 风险条目「**未缓解 · P0 阻塞发布**」计数 | 0 | **1（新增 `R-D17`）** |
| **`R-D17`** | — | **E2E 层 42 个测试 0 执行 → 架构决策 D-07 无自动化证据**。性质：P0 / 阻塞发布 / **未缓解**。<br>缓解路径唯一：chromium 装完后补跑 `E2E-D-05` / `E2E-M-04` / `E2E-A-01`（并执行 B8~B11 手工批次） |

**计数为何从 0 变 1**：v1.1 时该阻塞被归入「环境阻塞（BL-1/BL-2）」而非风险台账，理由是「网络 + chromium 双阻塞，非代码问题」。本轮 `routes.ts` **解除了网络阻塞**，使剩余阻塞**收敛为单一且明确的一项**（chromium 二进制），此时它已不是一个模糊的环境问题，而是一条**可精确定位、可验收、有明确补跑清单的发布阻塞风险** —— 故登记为 `R-D17`，计入「未缓解 · P0 阻塞发布」。

> **注：登记为风险不等于可以带着风险发布。** `R-D17` 的状态是「**未缓解**」，处置是「**发布前必须补跑**」，不是「接受并发布」。

### 13.4 AC-72 文档同步：QA 独立复核结果（含 1 项**未同步**）

| 文档 | 架构师本轮处置 | **QA 独立 grep 复核** | 结论 |
| --- | --- | --- | --- |
| `docs/01-PRD.md` | AC-72 加修订注记块（未改原文） | ✅ **确认**：第 782~793 行为注记块，原 AC 原文保留；第 786 行写「≥776px 时 ≥3 列」，第 789 行写 `3×248 + 2×16 = 776px`，第 791 行写「由 680px 更正为 776px」并说明实现侧 752→776、死代码已删、QA 已更新基线 | ✅ **已同步** |
| `docs/05-test-plan.md` | 同步为 ≥776px；新增 §2.17 映射表 | ✅ **确认**：v1.4.0；`grep -n "776"` 命中第 27 / 45 / 276 / 361 / 705 / 719 / 1564 行（6 处 + 版本记录）；§2.17 存在，第 372/375 行给出双向映射，第 405~406 行记录 2 处双重语义冲突；并修正了原「3 列至少需 752px」的算式错误 | ✅ **已同步** |
| `docs/02-architecture.md` | （主理人告知「已同步为 ≥776px」） | ❌ **未同步**：`grep -c "776"` = **0**；`grep -c "680"` = **0** | ❌ **需补同步** |

**测试基线与 ≥776px 口径的一致性确认（QA 复核测试源码，非仅看文档）**：

| 测试 | 源码位置 | 与 ≥776px 的一致性 |
| --- | --- | --- |
| **`QA-LAYOUT-01`** | `tests/qa/qaSecurityVerification.test.ts:625-668` | ✅ **一致**。describe 标题已为「AC-72 列表区容器宽 ≥776px 时 ≥3 列」；断言 ① `776/800/900/1024px → ≥3 列`；② `680/700/750/752/775px → 2 列（正确行为，非缺陷）`；③ **776px 边界精确**（`775→2`，`776→3`）；④ `GRID_SPEC.threeColumnMinWidth === 776`。JSDoc（第 628~639 行）已写明 680px 物理不可达的算式与「低于 776px 保持 2 列是正确行为」 |
| **`QA-VIRT-01`** | `tests/qa/qaSecurityVerification.test.ts:675-747` | ✅ **一致（与 776px 无冲突）**。断言对象是**最终渲染卡片数**（`min(visibleRows + overscan, computeMaxRows(lanes)) × lanes`）而非 overscan 公式；`visibleRows` 为**真实计算值**（源码已无硬编码 4）；48 组穷举（lanes 1~6 × visibleRows 1~8）全部 ≤24；含 `computeMaxRows × lanes ≤24` 硬保证（lanes 1~24）与 `computeOverscan(5,4) === 0` 回归护栏。**该测试不涉及容器宽阈值，故 680→776px 的更正不影响其基线** |

**`02-architecture.md` 的具体矛盾点（QA 无权修改 01~08 文档，仅登记）**：

| 行 | 架构文档现有内容 | 与实现/裁决的矛盾 |
| --- | --- | --- |
| 1671 | `VideoGrid` 列数由容器宽度计算（`Math.max(1, Math.floor(containerWidth / 240))`），320px 时为 1 列 | 实现为 `floor((w + gap) / (cardWidth + gap))` |
| 1817 | 列数 = `max(1, floor(容器宽 / 240))`，最小卡宽 240px，3~5 列（AC-72） | 按此公式 `floor(720/240) = 3` → **720px 给 3 列**；而实现 `desktopCardWidth 248` + `gap 16` → 3 列需 **776px**，720px 实测 **2 列** |
| 2385 | `lanes = max(1, floor(containerWidth / minCardWidth))`，`minCardWidth = 240`（桌面）/ `160` / `320` | 实现 `desktopCardWidth: 248`、`desktopGap: 16`、`threeColumnMinWidth: 776` |
| 2920 | DoD：② 断点布局通过 AC-72（**≥1024 侧栏 + ≥3 列** + 播放器同屏） | AC-72 已拆为两条：默认态（侧栏+播放器同屏）+ **折叠播放器后列表区 ≥776px 且 ≥3 列**；「≥1024 时 ≥3 列」是**物理不可满足**的旧表述（1024 − 264 侧栏 − 480 播放器 = 280px） |

**风险**：架构文档是**工程师的实现依据**。若后续有人按第 1817/2385 行的 `floor(容器宽/240)` 重新实现或评审 `VideoGrid`，会在 720px 判出 3 列，**与 776px 裁决直接冲突**，且第 2920 行 DoD 会把一个物理不可满足的条件当作完成判据。

**建议**：由架构师在 `02-architecture.md` 第 1671 / 1817 / 2385 / 2920 行同步为 776px 口径（含 `3×248 + 2×16 = 776px` 算式），并把第 2920 行 DoD 改为与 `01-PRD.md` / `05-test-plan.md` 一致的「默认态侧栏+播放器同屏；折叠播放器后列表区 ≥776px 且 ≥3 列」。**该项不改变路由判定（仍 `NoOne`，因其不属源码缺陷），但必须登记为发布前的文档一致性前置项。**

### 13.5 v1.2 状态总结

| 项 | 结论 |
| --- | --- |
| 路由判定 | **`NoOne`**（与 v1.1 一致，**未变更**）—— 3 个源码缺陷（2 P0 + 1 P1）已全部修复并经 QA 独立复核 |
| 源码层 | ✅ 已清零并经独立复核（未采信自报） |
| E2E 层 | ❌ **42 个测试 0 个执行**。「基础设施就位」≠「已验证」 |
| 架构 D-07 | ❌ **无自动化证据**，失败即布局层重构 |
| 风险台账 | 「未缓解 · P0 阻塞发布」**0 → 1（`R-D17`）** |
| 补跑清单 | `E2E-D-05`（AC-78）/ `E2E-M-04`（AC-79）/ `E2E-A-01`（AC-86）+ B8~B11 手工批次 |
| 新登记 | ① **`R-D17`**（P0，未缓解，阻塞发布）② **`02-architecture.md` 未同步 776px**（文档一致性前置项，需架构师处理）③ QA-D-08 双重语义冲突 ②（`E2E-M-04`）严重级**高于 P3**，落在补跑清单内 |
| **发布结论** | **本报告不给出「可发布」结论。E2E 层未验证，发布前必须补跑。** |
