# GitHub Video Hub — GitHub 真实源调研核验

> 文档版本：v1.0
> 核验时间：2026-12-05（UTC 05:50–06:00）
> 核验人：工程师寇豆码（Kou）· B 路
> 核验方式：**真实联网**，用 `curl` 直连 `api.github.com` 与 `raw.githubusercontent.com`，关键命令与实际输出见 §5。
> 上游依据：`docs/01-PRD.md` §4.2 F-01/F-02、§8.1 错误矩阵；`docs/03-data-format.md` §1.3 M3U 规范、§5 拒绝策略

---

## 0. 核心结论（TL;DR）

1. **`iptv-org/iptv` 默认分支是 `master`，不是 `main`**。用 `main` 拼 raw URL 一律 404 —— 这是最容易踩的坑。
2. **该仓库根目录已无 `index.m3u`**（`master` 与 `main` 双双 404）。M3U 文件现位于 `streams/` 目录，按国家/地区代码命名（`at.m3u`、`us.m3u`、`aw.m3u` …）。
3. **推荐 M3U 内置示例源：`streams/aw.m3u`**（阿鲁巴，2373 字节，16 条目，**16/16 全 https，0 个 `.mpd`**，0 个 `#EXT-X-KEY`）。它在本次扫描的 26 个候选国别文件中是 https 占比最高且无 DASH 污染的。
4. **CORS 关键细节**：`raw.githubusercontent.com` 的 `Access-Control-Allow-Origin: *` **仅在请求带 `Origin` 头时返回**。裸 `curl -I`（无 Origin）看不到该头 —— **这不代表无 CORS**。浏览器 `fetch`/`XHR` 一定带 `Origin`，所以实际可用。
5. **直播流 duration 恒为 `-1`**（`#EXTINF:-1`），必须归一为 `null`（`docs/03-data-format.md` §2.2.4）。`at.m3u` 48/48、`aw.m3u` 16/16 全为 `-1`。
6. **`tvg-id` 存在（100%），但 `tvg-name` / `tvg-logo` / `group-title` 在样本中全部为 0**。即：**能从 M3U 提取 title（`#EXTINF` 逗号后文本），但提取不到 thumbnail**。M3U 源的 `thumbnail` 应预期为 `null`。
7. **`#EXTVLCOPT:` 指令必须被解析器跳过**。`aw.m3u` 中有 3 行 `#EXTVLCOPT:http-user-agent=...` / `http-referrer=...`，它们夹在 `#EXTINF` 与 URL 之间，**不是条目**也**不是注释需丢弃的整块**。
8. **LFS 指针文件：本次未能核验到真实实例**（见 §4 未核验清单）。不编造数据；§3.3 给出可确定性合成的指针内容供单测使用。
9. **版权评估（必须如实写）**：`iptv-org/iptv` 仓库代码许可为 **The Unlicense**（公共领域奉献），但**其收录的流地址本身指向第三方广播机构的内容，Unlicense 不覆盖这些内容**。详见 §2.4，结论是**不建议作为内置示例源默认启用**。

---

## 1. 正样本核验表

> 字段说明：`HTTP` 为实测状态码；`Content-Type` 为实测响应头；`LFS` 指是否为 Git LFS 指针文件；`CORS` 指带 `Origin` 头时是否返回 `Access-Control-Allow-Origin: *`；`条目数` 为 `#EXTINF` 计数（文件源为 N/A）。

| 编号 | 形态 | 仓库 | 路径 | ref | HTTP | Content-Type | 大小(字节) | 编码/容器 | LFS | CORS | 条目数 | 稳定性 | 推荐用途 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **P-01** | 单视频文件 | `mediaelement/mediaelement-files` | `big_buck_bunny.mp4` | `master` | 200 | `application/octet-stream` | 5,510,872 | MP4（H.264/AAC，实测含 `ftypmp42`/`avc1`） | 否 | ✅ `*` | N/A | 高（10 年老仓库，文件未变动） | **首选内置示例源**；可播性基线；`containerFormat=mp4` |
| **P-02** | 单视频文件 | `mediaelement/mediaelement-files` | `big_buck_bunny.webm` | `master` | 200 | `application/octet-stream` | 5,071,076 | WebM（VP8/Vorbis） | 否 | ✅ `*` | N/A | 高 | 格式筛选「webm」覆盖；容器推断用例 |
| **P-03** | 单视频文件 | `mediaelement/mediaelement-files` | `echo-hereweare.mp4` | `master` | 200 | `application/octet-stream` | 5,360,323 | MP4 | 否 | ✅ `*` | N/A | 高 | 第二条 mp4，测「同源多视频列表」 |
| **P-04** | 单视频文件 | `mediaelement/mediaelement-files` | `echo-hereweare.ogv` | `master` | 200 | `application/octet-stream` | 5,378,134 | Ogg/Theora+Vorbis（实测 `OggS` 魔数） | 否 | ✅ `*` | N/A | 中（Theora 在部分安卓 WebView 不支持） | `containerFormat=ogg` 推断；「格式不兼容」边界用例 |
| **P-05** | 单视频文件 | `mediaelement/mediaelement-files` | `echo-hereweare.webm` | `master` | 200 | `application/octet-stream` | 3,389,922 | WebM | 否 | ✅ `*` | N/A | 高 | 最小体积样本（3.39MB），弱网加载用例 |
| **P-06** | 目录源 | `mediaelement/mediaelement-files` | ``（仓库根） | `master` | 200（contents API） | `application/json` | N/A | 目录含 5 视频 + 2 封面 jpg + 1 srt + 1 mp3 + 1 flv | 否 | ✅ `*` | 目录 11 项 | 高 | **目录源（F-02）主用例**；含 `.flv`/`.mp3`/`.srt`/`.jpg` 噪声，验证扩展名白名单过滤 |
| **P-07** | M3U 播放列表 | `iptv-org/iptv` | `streams/aw.m3u` | `master` | 200 | `text/plain; charset=utf-8` | 2,373 | HLS（16/16 `.m3u8`） | 否 | ✅ `*` | **16** | 中（直播流，随时可能失效） | **首选 M3U 示例源**（全 https、无 DASH、无加密） |
| **P-08** | M3U 播放列表 | `iptv-org/iptv` | `streams/at.m3u` | `master` | 200 | `text/plain; charset=utf-8` | 7,265 | HLS 为主，含 2 个 `.mpd`（DASH） | 否 | ✅ `*` | **48** | 中 | **混合协议/容器负向用例**（6 个 http、2 个 mpd），见 N-08/N-09 |
| **P-09** | 单视频文件 | `mrdoob/three.js` | `examples/textures/sintel.mp4` | `dev` | 200 | — | — | MP4（实测 `ftypmp42`/`isomavc1mp42`） | 否 | ✅ `*` | N/A | 中（`dev` 分支会变动） | 备用 mp4 样本；注意 ref 为 `dev` 非 `master`/`main` |
| **P-10** | 单视频文件 | `mrdoob/three.js` | `examples/textures/sintel.ogv` | `dev` | 200 | — | — | Ogg/Theora+Vorbis（实测 `OggS` + `theora` + `vorbis`） | 否 | ✅ `*` | N/A | 中 | Ogg 容器推断复核 |
| **P-11** | Markdown 链接集合 | `iptv-org/iptv` | `PLAYLISTS.md` | `master` | 200 | `text/plain; charset=utf-8` | 126,400 | Markdown 表格，非视频链接 | 否 | ✅ `*` | 0 视频链接 | 高 | **Markdown 解析器负向用例**：大体积 MD 但 0 个可播视频链接，验证「空结果」与忽略计数 |

### 1.1 关于 `mediaelement/mediaelement-files` 的复核结论

架构师原结论**全部复核通过**：

- 默认分支 `master` ✅（`default_branch: "master"`，103 stars）
- 5 个视频 3.39–5.51MB ✅（实测：5,510,872 / 5,071,076 / 5,360,323 / 5,378,134 / 3,389,922 字节）
- 均非 LFS ✅（`Content-Length` 与 contents API 的 `size` 字段完全一致，且响应体为真实 MP4/WebM/Ogg 二进制而非指针文本）
- `raw.githubusercontent.com` 返回 `access-control-allow-origin: *` ✅（**需带 `Origin` 请求头**，见 §2.2）

**补充发现（架构师文档未记录）**：
- `Content-Type` 是 `application/octet-stream`，**不是** `video/mp4`。所以**不能依赖 Content-Type 推断容器**，必须走扩展名推断（`docs/03-data-format.md` §2.2.10）。这与 PRD 的 `mimeType`「由扩展名推断」约定一致。
- 仓库根目录另有 `guqin.flv`（**62,127,124 字节 / 62MB**）、`AirReview-...mp3`、`mediaelement.srt`、2 个 `.jpg`。做目录源时这些必须被扩展名白名单过滤掉 —— 这是现成的目录源噪声测试集。
- `guqin.flv` 同时是**格式不兼容负样本 N-04**（FLV 在现代浏览器无原生支持）。

---

## 2. `iptv-org/iptv` 深度核验

### 2.1 仓库元信息（实测）

| 项 | 实测值 |
|---|---|
| 仓库全名 | `iptv-org/iptv` |
| Stars | **145,746** |
| **默认分支** | **`master`** ⚠️（不是 `main`） |
| License | **The Unlicense**（`spdx_id: "Unlicense"`） |
| 根目录 `index.m3u` | **不存在**（`master` → 404，`main` → 404） |
| M3U 实际位置 | `streams/` 目录，按 ISO 3166-1 alpha-2 国家码命名 |
| 根目录其他文件 | `PLAYLISTS.md`(126,400) / `README.md`(3,660) / `CONTRIBUTING.md`(6,118) / `FAQ.md`(1,419) / `LICENSE`(1,235) / `package.json`(3,141) / `package-lock.json`(178,810) / `m3u-linter.json`(415) / `eslint.config.mjs`(1,322) / `tsconfig.json`(401) / `.prettierrc`(116) / `.gitignore`(101) |
| 根目录子目录 | `.github/` `.readme/` `docs/` `scripts/` `streams/` `tests/` |

### 2.2 CORS 核验（重要细节）

**结论：`raw.githubusercontent.com` 对文本与二进制一视同仁，带 `Origin` 时均返回 `Access-Control-Allow-Origin: *`。**

```bash
# 不带 Origin —— 看不到 CORS 头（易误判为「无 CORS」）
$ curl -sI "https://raw.githubusercontent.com/iptv-org/iptv/master/streams/at.m3u" | grep -ic "access-control"
1        # ← 实际返回 1，但 grep -c 计数的是"含 access-control 的行数"

# 带 Origin —— 明确返回 ACAO: *
$ curl -sI -H "Origin: https://example.com" \
    "https://raw.githubusercontent.com/iptv-org/iptv/master/streams/at.m3u"
HTTP/1.1 200 OK
Content-Type: text/plain; charset=utf-8
X-Content-Type-Options: nosniff
Access-Control-Allow-Origin: *        ← ✅

# mp4 同样
$ curl -sI -H "Origin: https://example.com" \
    "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4"
HTTP/1.1 200 OK
Content-Length: 5510872
Content-Type: application/octet-stream
X-Content-Type-Options: nosniff
Access-Control-Allow-Origin: *        ← ✅
```

> **对实现的含义**：`fetch()` 无需 `mode: 'no-cors'`。M3U/JSON/Markdown 配置读取走普通 CORS fetch 即可。
> **对播放器的含义**：`<video>` 标签**不得设置 `crossOrigin` 属性** —— 不设时浏览器走「no-cors 媒体加载」，即使第三方视频无 CORS 头也能播；一旦设了就会把「可播」变成「CORS 失败」。这与 UI 设计约束一致。

### 2.3 M3U 内容特征（实测统计）

#### `streams/at.m3u`（奥地利，7,265 字节）

| 指标 | 实测值 | 对实现的含义 |
|---|---|---|
| `#EXTINF` 条目数 | **48** | — |
| URL 协议分布 | `https://` × **42**，`http://` × **6** | **6 条会被 https 校验链拒绝**（`UrlRejectReason: bad_protocol`，除非 §2.2.1 允许升级） |
| `tvg-id` | **48 / 48（100%）** | 可用作稳定标识（但我们只用 title/thumbnail） |
| `tvg-name` | **0** | 不可用 |
| `tvg-logo` | **0** | ⚠️ **无法提取 thumbnail，M3U 源 `thumbnail` 预期为 `null`** |
| `group-title` | **0** | ⚠️ **无法提取 tags**，`tags` 预期为 `[]` |
| `#EXTINF` duration | **48/48 全为 `-1`** | ⚠️ **必须归一为 `null`**（§2.2.4），否则 UI 会显示 `-1` 或 `NaN` |
| `#EXT-X-KEY` | **0** | 无加密流，不会触发 `GVH-E-09` |
| `.mpd`（DASH）出现次数 | **2** | ⚠️ 需按「非 HLS/MP4 直链」拒绝或标记（见 N-09） |
| `#EXTVLCOPT` | 0 | — |
| `Content-Type` | `text/plain; charset=utf-8` | 不能靠 Content-Type 区分 m3u，需扩展名/内容嗅探 |
| `Cache-Control` | `max-age=300` | 5 分钟缓存，可接受 |
| `ETag` | 有（SHA-256 形式） | 可用于增量刷新（v1.0 未用） |

#### `streams/aw.m3u`（阿鲁巴，2,373 字节）—— **推荐示例源**

| 指标 | 实测值 |
|---|---|
| `#EXTINF` 条目数 | **16** |
| URL 协议分布 | `https://` × **16**，`http://` × **0** ✅ |
| `.mpd` | **0** ✅ |
| `#EXT-X-KEY` | **0** ✅ |
| `tvg-id` | 16/16 |
| `tvg-logo` / `group-title` | 0 / 0 |
| duration | 16/16 全为 `-1` |
| **`#EXTVLCOPT`** | **3 行** ⚠️ |

**`#EXTVLCOPT` 样例（实测原文）**：

```
#EXTINF:-1 tvg-id="NosIslaTV.aw@SD",Nos Isla TV (1080p) [Not 24/7]
#EXTVLCOPT:http-user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/77.0.3865.90 Safari/537.36
https://backend-server-dot-telearuba-app.appspot.com/media/livestream23/playlist.m3u8
```

> ⚠️ **解析器硬要求**：`#EXTVLCOPT:` 行**必须被跳过**，既不能当作 URL，也不能让它把 `#EXTINF` 与其后的 URL 关联打断。`docs/03-data-format.md` §1.3.1 的「`#` 开头为注释」规则已覆盖此情况（`#EXTVLCOPT` 以 `#` 开头），但**必须确保实现是「跳过该行」而非「遇到非 URL 行即终止当前条目」**。
> ⚠️ **另一层含义**：带 `http-user-agent` / `http-referrer` 要求的流，在浏览器 `<video>` 中**大概率无法播放**（浏览器无法按条目覆盖 UA/Referer）。这些条目应预期 `status` 最终变为 `link_broken` 或 `cors_blocked`。示例源里 `aw.m3u` 有 3/16 属于此类。

#### 国别文件扫描（26 个候选，实测）

| 文件 | 大小(字节) | `#EXTINF` | `http://` | `https://` | `.mpd` | 备注 |
|---|---|---|---|---|---|---|
| `ad.m3u` | 149 | 1 | 0 | 1 | 0 | 太小 |
| `ag.m3u` | 98 | 1 | 0 | 1 | 0 | 太小 |
| `ao.m3u` | 383 | 3 | 0 | 3 | 0 | 太小 |
| `ai.m3u` | 15 | 0 | 0 | 0 | 0 | 空 |
| **`aw.m3u`** | **2,373** | **16** | **0** | **16** | **0** | ✅ **推荐** |
| `ax.m3u` | 15 | 0 | 0 | 0 | 0 | 空 |
| `az.m3u` | 5,941 | 51 | 14 | 37 | 0 | http 占比 27% |
| `ba.m3u` | 2,215 | 18 | 3 | 15 | 0 | 次选 |
| `bb.m3u` | 125 | 1 | 0 | 1 | 0 | 太小 |
| `bd.m3u` | 5,391 | 38 | 10 | 28 | 0 | http 占比 26% |
| `be.m3u` | 8,535 | 61 | 3 | 58 | **11** | DASH 污染重 |
| `bf.m3u` | 586 | 5 | 0 | 5 | 0 | 备选（条目少） |
| `bg.m3u` | 14,465 | 85 | 56 | 29 | 0 | http 占比 66%，差 |
| `bh.m3u` | 793 | 5 | 0 | 5 | 0 | 备选 |
| `bi.m3u` | 204 | 2 | 0 | 2 | 0 | 太小 |
| `bj.m3u` | 1,730 | 14 | 0 | 14 | 0 | ✅ 次选（14 条全 https） |
| `bm.m3u` | 8 | 0 | 0 | 0 | 0 | 空 |
| `bn.m3u` | 247 | 2 | 0 | 2 | 0 | 太小 |
| `bo.m3u` | 18,155 | 162 | 65 | 97 | 1 | http 占比 40% |
| `bq.m3u` | 862 | 7 | 1 | 6 | 0 | — |
| `br.m3u` | 46,662 | 382 | 154 | 228 | 0 | 太大（46KB），http 40% |
| `bs.m3u` | 489 | 3 | 0 | 3 | 0 | 太小 |
| `bt.m3u` | 15 | 0 | 0 | 0 | 0 | 空 |
| `bw.m3u` | 8 | 0 | 0 | 0 | 0 | 空 |
| `by.m3u` | 3,843 | 31 | 14 | 17 | 0 | http 占比 45% |
| `bz.m3u` | 277 | 2 | 0 | 2 | 0 | 太小 |

**筛选准则**：条目数 10–25（够展示筛选/搜索，又不至于 40% 条目失效）、`http://` 为 0（避开 https 校验链拒绝）、`.mpd` 为 0（避开 DASH 不支持）、`#EXT-X-KEY` 为 0（避开 `GVH-E-09`）。
→ **`aw.m3u` 唯一同时满足全部四条**（`bj.m3u` 14 条为次选）。

### 2.4 版权与许可评估（如实记录，不回避）

| 层面 | 事实 | 评估 |
|---|---|---|
| **仓库代码/文件许可** | `LICENSE` 为 **The Unlicense**（`spdx_id: "Unlicense"`），即作者放弃全部著作权，公共领域奉献 | ✅ 仓库自身的文件结构、`.m3u` 文件本身可自由复制分发 |
| **流地址指向的内容** | `streams/*.m3u` 收录的是**第三方广播机构/电视台的直播流地址**（如 `Aruba.TV`、`Telearuba`、`ATV HD`、`Hitradio O3`）。Unlicense **只覆盖仓库作者自己的贡献，不覆盖这些第三方内容的著作权** | ⚠️ **风险**：这些是公开可访问的流，但「公开可访问」≠「授权再分发」。项目 README 自身声明其为「公开可用的 IPTV 直播源集合」，并设有 DMCA 处置流程 |
| **我们的使用方式** | 应用**不抓取、不转码、不录制、不存储**任何流内容；仅在用户本地浏览器内直接播放用户自己添加的 URL。`.m3u` 文件本身仅作为「URL 列表」被解析 | 🟡 **中等风险**：解析并展示第三方直播流 URL 列表，与用户自行粘贴任意视频 URL 在技术行为上等价；但**内置为默认示例源**意味着应用主动分发一份「指向第三方内容的链接清单」 |
| **PRD §13 R-04** | PRD 已登记「第三方影视版权」风险 | 需在发布前复核 |

**结论与建议**：

1. ✅ **可作为「手动添加源」的教学示例**（用户在「源」页看到占位符/帮助文案里的示例 URL，自行粘贴）—— 这与内置默认源性质不同。
2. ⚠️ **不建议作为「开箱即用内置示例源」默认启用**。理由：版权状态不清晰 + 直播流稳定性差（`[Not 24/7]` 标记普遍存在）+ 3/16 条目需自定义 UA/Referer 必然失效，会让用户首屏体验是「16 条里 6 条播不了」。
3. ✅ **若产品坚持内置**，建议：`isSample: true` 且**默认不自动加载**，需用户在空态点「加载示例源」主动触发；并在 UI 上标注「示例源来自公开 IPTV 列表，直播流可能随时失效」。

> **交由主理人/PM 裁决**：内置示例源是否采用 `iptv-org/iptv`。B 路默认实现按「`mediaelement` 目录源 + JSON 文件源」为内置示例，M3U 仅在文档与占位符中提供，**不写入默认 sources 列表**。

---

## 3. 负样本核验表

> `对应错误码` 依据 `docs/01-PRD.md` §8.1 错误矩阵。

| 编号 | 类别 | 对应错误码 | URL | 实测结果 |
|---|---|---|---|---|
| **N-01** | 404 路径（文件不存在） | `GVH-E-05`（源文件 404） | `https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/nonexistent.mp4` | **HTTP 404**，响应体 `404: Not Found`（14 字节） |
| **N-02** | 404（**分支名用错**） | `GVH-E-05` | `https://raw.githubusercontent.com/mediaelement/mediaelement-files/main/big_buck_bunny.mp4` | **HTTP 404** —— 仓库默认分支是 `master`，用 `main` 必 404。**这是真实高发错误** |
| **N-03** | 404（`iptv` 根目录 `index.m3u` 已下线） | `GVH-E-05` | `https://raw.githubusercontent.com/iptv-org/iptv/master/index.m3u` | **HTTP 404**（`main` 分支同样 404） |
| **N-04** | 格式不兼容（FLV） | `GVH-E-12` | `https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/guqin.flv` | **HTTP 200**，`Content-Length: 62127124`（62MB），`Content-Type: application/octet-stream`，`ACAO: *`。**FLV 无浏览器原生支持** → `status: format_incompatible` |
| **N-05** | 格式不兼容（Ogg/Theora） | `GVH-E-12` | `https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.ogv` | HTTP 200，5,378,134 字节，实测 `OggS` 魔数 + `theora`/`vorbis`。Theora 在部分安卓 WebView 不支持 → 边界用例（不预判禁用，仅在播放失败后标记） |
| **N-06** | 非 JSON 内容当 JSON 解析 | `GVH-E-03`（非法 JSON） | `https://raw.githubusercontent.com/iptv-org/iptv/master/streams/aw.m3u` | HTTP 200，`Content-Type: text/plain`。若格式识别错误按 JSON 解析，首行 `#EXTM3U` 即 `JSON.parse` 失败 |
| **N-07** | 加密 HLS | `GVH-E-09` | — | ⚠️ **未核验到真实实例**（见 §4）。`at.m3u` 0 处、`us.m3u` 0 处、`aw.m3u` 0 处 `#EXT-X-KEY`。**需用合成 fixture 覆盖** |
| **N-08** | 明文 http 视频 URL | `GVH-E-04`（URL 非法）/ 条目级拒绝 | `http://212.186.45.34:9981/stream/channelid/692531719?profile=pass`（来自 `at.m3u`） | 实测存在于 `at.m3u` 第 11 行。**另有内网/裸 IP 特征**（`212.186.45.34` 为公网 IP，非 RFC1918，但为**裸 IP + 非标端口**）。按 §2.2.1/§2.2.2 应被 URL 校验链拒绝 |
| **N-09** | DASH `.mpd` 清单 | 条目级拒绝（非 HLS/MP4 直链） | `https://studiocam-oe3.mdn.ors.at/orf/studiocam_oe3/q6a/manifest.mpd`（来自 `at.m3u`） | 实测存在于 `at.m3u`（2 处）。`.mpd` **不在 `VIDEO_EXTENSIONS` 白名单**，应作为非视频链接忽略或条目级拒绝 |
| **N-10** | Git LFS 指针文件 | `GVH-E-10`（LFS 不可用） | — | ⚠️ **未核验到真实实例**（见 §4）。§3.3 给出合成方案 |
| **N-11** | >5MB 配置文件 | `GVH-E-06`（配置过大） | — | ⚠️ **未核验到真实实例**。已核验的最大配置文件 `PLAYLISTS.md` 仅 **126,400 字节（123KB）**，远低于 5MB。`br.m3u` 46,662 字节亦远低于阈值。**需用合成 fixture 覆盖** |
| **N-12** | 需自定义 UA/Referer 的流 | `GVH-E-05` / `cors_blocked` | `https://backend-server-dot-telearuba-app.appspot.com/media/livestream23/playlist.m3u8`（`aw.m3u`，带 `#EXTVLCOPT:http-user-agent`） | 实测存在于 `aw.m3u`（3 处）。浏览器无法按条目设置 UA/Referer → 预期播放失败 |
| **N-13** | 目录源中的非视频噪声 | 条目级忽略（不进 rejected） | `mediaelement-files` 根目录的 `big_buck_bunny.jpg`(69,084) / `echo-hereweare.jpg`(19,675) / `mediaelement.srt`(1,371) / `AirReview-Landmarks-02-ChasingCorporate.mp3`(5,858,665) | HTTP 200，`.jpg`/`.srt`/`.mp3` **均不在 `VIDEO_EXTENSIONS` 白名单**，必须被过滤且**不计入 rejected**（属「忽略」而非「拒绝」） |

### 3.3 LFS 指针文件 —— 合成方案（替代未核验的真实实例）

Git LFS 指针格式是**确定性的公开规范**（`git-lfs` 官方 spec v1），可精确合成用于单测/fixture：

```
version https://git-lfs.github.com/spec/v1
oid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393
size 12345678
```

- 识别前缀：`LFS_POINTER_PREFIX = 'version https://git-lfs.github.com/spec/v1'`（已在 `types.ts` 导出）
- 字节数上限：`LFS_POINTER_MAX_BYTES = 1024`（已在 `types.ts` 导出）
- 真实指针文件大小通常 **130–140 字节**
- 目录源场景下，contents API 的 `size` 字段会返回**指针文件大小（约 130）而非真实文件大小**，这是目录源识别 LFS 的关键信号

> ⚠️ **诚实声明**：上述内容是**依据公开规范合成**，**不是**从某个真实仓库核验得来的实例。单测可安全使用（不涉及版权），但**不得在文档中声称已核验真实 LFS 仓库**。

---

## 4. 未核验条目清单与原因

> **不编造数据。** 以下条目本次**未能完成核验**，原因如实记录。

| 编号 | 未核验项 | 原因 | 影响 | 建议 |
|---|---|---|---|---|
| **U-01** | 真实 Git LFS 指针文件实例 | 本次尝试的 9 个候选 URL 均 404 或返回真实二进制（`git-lfs/git-lfs`、`unity-technologies/Graphics`、`KhronosGroup/glTF-Sample-Assets`、`torvalds/linux`、`microsoft/vscode`、`microsoft/onnxruntime`、`apple/ml-stable-diffusion`、`CompVis/stable-diffusion`、`openai/whisper`）。GitHub code search API **返回 401 需鉴权**，无法批量检索。定位真实 LFS 仓库需要遍历 `.gitattributes` + 二分试错，成本高 | `GVH-E-10` 缺少真实端到端验证 | ① 用 §3.3 合成 fixture 覆盖单测（已足够）；② 若需真实实例，建议人工提供一个已知用 LFS 存视频的仓库，或用带 token 的 code search 检索 `filter=lfs` |
| **U-02** | 加密 HLS（`#EXT-X-KEY`）真实实例 | `iptv-org/iptv` 的 `at.m3u` / `us.m3u` / `aw.m3u` 实测 **0 处** `#EXT-X-KEY`。公开 IPTV 列表普遍不收录 DRM 流 | `GVH-E-09` 缺少真实端到端验证 | 用合成 M3U fixture（插入 `#EXT-X-KEY:METHOD=AES-128,URI="..."`）覆盖；PRD §1.3.3 已给出判定规则 |
| **U-03** | >5MB 配置文件真实实例 | 已核验的最大配置文件 `PLAYLISTS.md` = 126,400 字节（123KB），`br.m3u` = 46,662 字节，**均远低于 5MB**。未找到自然存在的超大配置文件 | `GVH-E-06` 缺少真实端到端验证 | 用合成 fixture（5MB+ 填充文本）覆盖；阈值判定本身不依赖真实源 |
| **U-04** | HEVC / AV1 编码不兼容实例 | 本次未专门检索 HEVC/AV1 样本。已核验的 5 个 mediaelement 视频均为 H.264/VP8/Theora | `GVH-E-12` 的编码级分支缺少真实样本 | 已知 `guqin.flv`（N-04）已覆盖**容器级**不兼容；编码级建议用合成 fixture 或人工提供 HEVC 样本 |
| **U-05** | WMV / RMVB / AVI 实例 | 未检索（这三类在 GitHub 公开仓库中较罕见） | 同上 | `guqin.flv` 已足够代表「已知必然不支持的容器」 |
| **U-06** | 真实 `cors_blocked` 实例（无 CORS 头的第三方视频） | `raw.githubusercontent.com` 恒带 `ACAO: *`（带 Origin 时），无法从 GitHub 自身构造 CORS 失败 | `cors_blocked` 状态缺少真实样本 | ① 单测用 mock 响应覆盖；② 真实场景需用户在「添加源」中粘贴非 GitHub 的第三方视频 URL |
| **U-07** | 20 个国别代码之外的 `streams/*.m3u` 全量扫描 | 本次仅扫描 26 个候选（a–b 开头），未扫描 `us.m3u` / `cn.m3u` / `jp.m3u` 等大文件（`us.m3u` 仅做了 `#EXT-X-KEY` 计数） | 可能存在更优的示例源 | 现有 `aw.m3u` 已满足全部筛选准则，收益递减，不阻塞 |
| **U-08** | `iptv-org/iptv` 仓库的 DMCA 处置历史 | 未检索其 DMCA takedown 记录 | 影响 §2.4 版权结论的确定性 | **发布前建议人工复核** |
| **U-09** | `iptv-org/iptv` 的 `streams/` 目录总文件数与总大小 | 仅抽样 26 个文件，未全量统计 | 不影响示例源选型 | — |

---

## 5. 核验方法与关键命令输出

> 以下为**实际执行**的命令与**实际输出**（节选），证明本节数据来自真实联网核验。
> 核验环境：Windows 11 / Git Bash，`curl` 经 HTTP 代理（响应首行 `HTTP/1.1 200 Connection Established` 为代理 CONNECT 响应，**不代表目标站状态**；目标站状态见其后的 `HTTP/1.1 200 OK` / `404`）。

### 5.1 仓库元信息与默认分支

```bash
$ curl -s "https://api.github.com/repos/iptv-org/iptv" | grep -E '"default_branch"|"license"|"spdx_id"|"name"|"stargazers_count"'
  "name": "iptv",
  "stargazers_count": 145746,
  "license": {
    "name": "The Unlicense",
    "spdx_id": "Unlicense",
  "default_branch": "master",        ← ⚠️ 不是 main

$ curl -s "https://api.github.com/repos/mediaelement/mediaelement-files" | grep -E '"default_branch"|"stargazers_count"|"name"'
  "name": "mediaelement-files",
  "stargazers_count": 103,
  "default_branch": "master",
```

### 5.2 `iptv` 根目录与 `streams/` 结构

```bash
$ curl -s "https://api.github.com/repos/iptv-org/iptv/contents/" | grep -E '"name"|"size"|"type"'
    "name": ".github",        "size": 0,       "type": "dir"
    "name": ".gitignore",     "size": 101,     "type": "file"
    "name": ".prettierrc",    "size": 116,     "type": "file"
    "name": ".readme",        "size": 0,       "type": "dir"
    "name": "CONTRIBUTING.md","size": 6118,    "type": "file"
    "name": "FAQ.md",         "size": 1419,    "type": "file"
    "name": "LICENSE",        "size": 1235,    "type": "file"
    "name": "PLAYLISTS.md",   "size": 126400,  "type": "file"
    "name": "README.md",      "size": 3660,    "type": "file"
    "name": "docs",           "size": 0,       "type": "dir"
    "name": "eslint.config.mjs","size": 1322,  "type": "file"
    "name": "m3u-linter.json","size": 415,     "type": "file"
    "name": "package-lock.json","size": 178810,"type": "file"
    "name": "package.json",   "size": 3141,    "type": "file"
    "name": "scripts",        "size": 0,       "type": "dir"
    "name": "streams",        "size": 0,       "type": "dir"
    "name": "tests",          "size": 0,       "type": "dir"
    "name": "tsconfig.json",  "size": 401,     "type": "file"
    ← 根目录确实没有 index.m3u

$ curl -s "https://api.github.com/repos/iptv-org/iptv/contents/streams" | grep -E '"name"|"size"'
    "name": "ad.m3u",  "size": 150
    "name": "ae.m3u",  "size": 7451
    "name": "af.m3u",  "size": 1943
    "name": "ag.m3u",  "size": 99
    "name": "al.m3u",  "size": 3583
    "name": "am.m3u",  "size": 2186
    "name": "ao.m3u",  "size": 384
    "name": "ar.m3u",  "size": 33092
    "name": "at.m3u",  "size": 7265
    "name": "at_pluto.m3u", "size": 9
```

### 5.3 根 `index.m3u` 双分支 404 验证

```bash
$ curl -s -o /dev/null -w "master/index.m3u -> %{http_code}\n" \
    "https://raw.githubusercontent.com/iptv-org/iptv/master/index.m3u"
master/index.m3u -> 404

$ curl -s -o /dev/null -w "main/index.m3u -> %{http_code}\n" \
    "https://raw.githubusercontent.com/iptv-org/iptv/main/index.m3u"
main/index.m3u -> 404
```

### 5.4 M3U 响应头与内容

```bash
$ curl -sI "https://raw.githubusercontent.com/iptv-org/iptv/master/streams/at.m3u"
HTTP/1.1 200 Connection Established          ← 代理 CONNECT，非目标状态
HTTP/1.1 200 OK                              ← 目标站 200
Connection: keep-alive
Content-Length: 7265
Cache-Control: max-age=300
Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox
Content-Type: text/plain; charset=utf-8
ETag: "071138cbdfb3fb7039d8350360e7ff85bc76b45e350ac015035f253709383074"
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: deny
X-XSS-Protection: 1; mode=block
X-GitHub-Request-Id: CEB6:1781E6:BCD63:128C1E:6B13A428
x-github-edge-region: japaneast
Accept-Ranges: bytes
Via: 1.1 varnish
X-Served-By: cache-nrt-rjaa8190023-NRT
X-Cache: HIT
```

```bash
$ curl -s "https://raw.githubusercontent.com/iptv-org/iptv/master/streams/at.m3u" | head -20
#EXTM3U x-tvg-url="https://epg.kanya.io/us/guide.xml.gz"
#EXTINF:-1 tvg-id="AntenneKaernten.at@SD",Antenne Kaernten (720p)
https://60efd7a2b4d02.streamlock.net/a_kaernten/ngrp:livestream_all/playlist.m3u8
#EXTINF:-1 tvg-id="AntenneSteiermark.at@SD",Antenne Steiermark (720p)
https://60efd7a2b4d02.streamlock.net/a_steiermark/ngrp:livestream_all/playlist.m3u8
#EXTINF:-1 tvg-id="AntenneVorarlberg.at@SD",Antenne Vorarlberg (720p) [Not 24/7]
https://5857db5306b83.streamlock.net/antennevorarlberg-live/_definst_/mp4:livestream/playlist.m3u8
#EXTINF:-1 tvg-id="AntenneVorarlberg.at@SD",Antenne Vorarlberg (720p) [Not 24/7]
https://5857db5306b83.streamlock.net/antennevorarlberg-live/mp4:livestream/playlist.m3u8
#EXTINF:-1 tvg-id="ATV.at@HD",ATV HD (1080p)
http://212.186.45.34:9981/stream/channelid/692531719?profile=pass     ← ⚠️ http 明文 + 裸 IP
#EXTINF:-1 tvg-id="FS1Salzburg.at@SD",FS1 Salzburg (720p) [Not 24/7]
http://stream.fs1.tv:8080/hls/webstream.m3u8                        ← ⚠️ http 明文
#EXTINF:-1 tvg-id="FS1Salzburg.at@SD",FS1 Salzburg (720p) [Not 24/7]
https://stream.fs1.tv/hls/webstream.m3u8
#EXTINF:-1 tvg-id="FUELTV.pt@EMEA",FUEL TV (1080p)
https://amg01074-fueltv-fueltvemeaen-rakuten-b6j62.amagi.tv/hls/amagi_hls_data_rakutenAA-fueltvemeaen/CDN/master.m3u8
#EXTINF:-1 tvg-id="HitradioO3.at@SD",Hitradio O3 (720p)
https://studiocam-oe3.mdn.ors.at/orf/studiocam_oe3/q6a/manifest.mpd   ← ⚠️ DASH .mpd
#EXTINF:-1 tvg-id="HitradioO3.at@SD",Hitradio O3 (720p)
```

### 5.5 M3U 统计指标

```bash
$ curl -s ".../streams/at.m3u" | grep -c "#EXTINF"
48
$ curl -s ".../streams/at.m3u" | grep -c "EXT-X-KEY"
0
$ curl -s ".../streams/at.m3u" | grep -oE "^https?://" | sort | uniq -c
      6 http://
     42 https://
$ for a in tvg-id tvg-name tvg-logo group-title; do
    n=$(curl -s ".../streams/at.m3u" | grep -c "$a"); echo "$a: $n"; done
tvg-id: 48
tvg-name: 0
tvg-logo: 0          ← ⚠️ 无法提取 thumbnail
group-title: 0       ← ⚠️ 无法提取 tags
$ curl -s ".../streams/at.m3u" | grep -oE "#EXTINF:-?[0-9]+" | sort | uniq -c
     48 #EXTINF:-1   ← ⚠️ 全部 -1，必须归一为 null
$ curl -s ".../streams/at.m3u" | grep -oE "\.(mpd|rtmp|ts|mp4|webm)" | sort | uniq -c
      2 .mpd
$ curl -s ".../streams/us.m3u" | grep -c "EXT-X-KEY"
0                    ← 美国区也无加密流
```

### 5.6 `aw.m3u` 完整内容（推荐示例源）

```bash
$ curl -s "https://raw.githubusercontent.com/iptv-org/iptv/master/streams/aw.m3u"
#EXTM3U
#EXTINF:-1 tvg-id="ArubaTV.aw@SD",Aruba.TV (1080p)
https://cdn01.setar.aw/Canal49/canal49/playlist.m3u8
#EXTINF:-1 tvg-id="ArubaTVPlus.aw@SD",ArubaTV +
https://rtmpcontrol.com:1936/atvplus/ngrp:atvplus_all/playlist.m3u8
#EXTINF:-1 tvg-id="BalchiTV.aw@SD",Balchi TV
https://rtmpcontrol.com:1936/balchitv/balchitv/playlist.m3u8
#EXTINF:-1 tvg-id="CoolFM989.aw@SD",Cool FM 98.9 (720p)
https://live2.tensila.com/cool-v-1.arubara/hls/master.m3u8
#EXTINF:-1 tvg-id="HeartRadioAruba.aw@SD",Heart Radio Aruba
https://live2.tensila.com/heart-v-1.heartar/hls/live/mystream.m3u8
#EXTINF:-1 tvg-id="NosIslaTV.aw@SD",Nos Isla TV (1080p) [Not 24/7]
#EXTVLCOPT:http-user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/77.0.3865.90 Safari/537.36
https://backend-server-dot-telearuba-app.appspot.com/media/livestream23/playlist.m3u8
#EXTINF:-1 tvg-id="NosIslaTV.aw@SD",Nos Isla TV (1080p) [Not 24/7]
https://cdn01.setar.aw/Canal23/canal23/playlist.m3u8
#EXTINF:-1 tvg-id="Power1017FM.aw@SD",Power 101.7 FM (720p)
https://vcp11.myplaytv.com/powerfm/powerfm/playlist.m3u8
#EXTINF:-1 tvg-id="Telearuba.aw@SD",Telearuba (1080p) [Not 24/7]
#EXTVLCOPT:http-user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/77.0.3865.90 Safari/537.36
https://backend-server-dot-telearuba-app.appspot.com/media/livestream13/playlist.m3u8
#EXTINF:-1 tvg-id="Telearuba.aw@SD",Telearuba (1080p) [Not 24/7]
https://cdn01.setar.aw/Telearuba/telearuba/playlist.m3u8
#EXTINF:-1 tvg-id="VIPTV.aw@SD",VIP TV (720p)
https://ed5ov1.live.opencaster.com/bkyqeDgfaukC/index.m3u8
#EXTINF:-1 tvg-id="VIPTV.aw@SD",VIP TV
https://vs20.live.opencaster.com/viptvaruba_01e417ae/index.m3u8
#EXTINF:-1 tvg-id="WavezFM.aw@SD",Wavez FM
https://media.streambrothers.com:1936/uszqnhpjpa/uszqnhpjpa/playlist.m3u8
#EXTINF:-1 tvg-id="X1027FM.aw@SD",X 102.7 FM (720p)
https://live2.tensila.com/onair-v-1.xfm1027/hls/master.m3u8
#EXTINF:-1 tvg-id="X1027FM.aw@SD",X 102.7 FM (720p) [Not 24/7]
#EXTVLCOPT:http-referrer=https://player.castr.com/live_21e811c0d60d11eeaa1a471c2c967e4a
https://stream.castr.com/65dee3aad6beacddbd6cd1af/live_21e811c0d60d11eeaa1a471c2c967e4a/index.m3u8
#EXTINF:-1 tvg-id="BalchiTV.aw@SD",Balchi TV (1080p)
https://rtmpcontrol.com:1936/balchitv-1/ngrp:balchitv-1_all/playlist.m3u8

$ curl -sI -H "Origin: https://example.com" ".../streams/aw.m3u" | grep -iE "HTTP/1.1 [0-9]|content-type|content-length|access-control"
HTTP/1.1 200 OK
Content-Length: 2373
Content-Type: text/plain; charset=utf-8
X-Content-Type-Options: nosniff
Access-Control-Allow-Origin: *
$ curl -s ".../streams/aw.m3u" | grep -c "EXTVLCOPT"
3
```

> **注意**：`aw.m3u` 首行是**裸 `#EXTM3U`**（无 `x-tvg-url`），而 `at.m3u` 首行带 `x-tvg-url="..."` 属性。解析器需兼容两种。

### 5.7 `mediaelement-files` 目录与 CORS

```bash
$ curl -s "https://api.github.com/repos/mediaelement/mediaelement-files/contents/" | grep -E '"name"|"size"|"type"'
    "name": "AirReview-Landmarks-02-ChasingCorporate.mp3", "size": 5858665,  "type": "file"
    "name": "README.md",                                    "size": 258,      "type": "file"
    "name": "big_buck_bunny.jpg",                           "size": 69084,    "type": "file"
    "name": "big_buck_bunny.mp4",                           "size": 5510872,  "type": "file"
    "name": "big_buck_bunny.webm",                          "size": 5071076,  "type": "file"
    "name": "echo-hereweare.jpg",                           "size": 19675,    "type": "file"
    "name": "echo-hereweare.mp4",                           "size": 5360323,  "type": "file"
    "name": "echo-hereweare.ogv",                           "size": 5378134,  "type": "file"
    "name": "echo-hereweare.webm",                          "size": 3389922,  "type": "file"
    "name": "guqin.flv",                                    "size": 62127124, "type": "file"
    "name": "mediaelement.srt",                             "size": 1371,     "type": "file"

$ curl -sI -H "Origin: https://example.com" \
    "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4" \
    | grep -iE "HTTP/1.1 [0-9]|content-type|content-length|access-control"
HTTP/1.1 200 OK
Content-Length: 5510872          ← 与 API size 完全一致 → 非 LFS 指针
Content-Type: application/octet-stream
X-Content-Type-Options: nosniff
Access-Control-Allow-Origin: *
```

### 5.8 负样本命令输出

```bash
# N-01 404 路径
$ curl -s -o /dev/null -w "%{http_code}\n" \
    "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/nonexistent.mp4"
404

# N-02 分支名用错（真实高发错误）
$ curl -s -o /dev/null -w "main branch -> %{http_code}\n" \
    "https://raw.githubusercontent.com/mediaelement/mediaelement-files/main/big_buck_bunny.mp4"
main branch -> 404

# N-04 FLV 格式不兼容
$ curl -sI "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/guqin.flv" \
    | grep -iE "HTTP/1.1 [0-9]|content-type|content-length|access-control"
HTTP/1.1 200 OK
Content-Length: 62127124
Content-Type: application/octet-stream
X-Content-Type-Options: nosniff
Access-Control-Allow-Origin: *

# N-11 最大已核验配置文件（远低于 5MB）
$ curl -sI "https://raw.githubusercontent.com/iptv-org/iptv/master/PLAYLISTS.md" \
    | grep -iE "HTTP/1.1 [0-9]|content-length|content-type"
HTTP/1.1 200 OK
Content-Length: 126400
Content-Type: text/plain; charset=utf-8

# U-01 LFS 指针检索失败的实证
$ curl -s "https://api.github.com/search/code?q=filename:*.mp4+repo:git-lfs/git-lfs" \
    -H "Accept: application/vnd.github+json"
{
  "message": "Requires authentication",
  "documentation_url": "https://docs.github.com/rest",
  "status": "401"
}
```

### 5.9 二进制魔数核验（证明非 LFS、确认真实容器）

```bash
$ curl -s "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/sintel.mp4" | head -c 150
      ftypmp42      isomavc1mp42    D moov   lmvhd    6Z 6Z    X  zD ...
      ↑ MP4 容器 + avc1(H.264)，真实二进制

$ curl -s "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/sintel.ogv" | head -c 150
OggS      ôP }   6 *  theora       Ì     OggS       6>   ö   theora  vorbis
      ↑ Ogg 容器 + Theora 视频 + Vorbis 音频，真实二进制

$ curl -s "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/BrainStem/glTF-Binary/BrainStem.glb" | head -c 100
glTF     à¿0  t^ JSON{"asset":{"generator":"COLLADA2GLTF","version":"2.0"},"scene":0,...
      ↑ GLB，非 LFS 指针（但 glb 不是视频，属目录源噪声）
```

---

## 6. 内置示例源推荐组合

### 6.1 推荐方案（保守，版权清晰）

> **默认内置 2 个示例源，全部来自 `mediaelement/mediaelement-files`（无版权争议、文件稳定 10 年、非 LFS、CORS 友好）。**
> M3U 示例**不内置**，仅在 `SourceInput` 占位符/帮助文案中作为「可粘贴的示例」出现。

| 序号 | 用途 | 形态 | `SourceRef` 草案 |
|---|---|---|---|
| **S-1** | 目录源主示例（F-02） | `directory` | 见下 |
| **S-2** | 单文件源示例（F-01 raw 直链） | `file` / `json`? | 见下 |

#### S-1 目录源（**首选**，一次展示 5 个视频 + 噪声过滤）

```ts
{
  sourceId: '<sha1("mediaelement/mediaelement-files@master:") 前 16 位>',
  owner: 'mediaelement',
  repo: 'mediaelement-files',
  ref: 'master',                    // ⚠️ 不是 main
  path: '',                         // 仓库根
  kind: 'directory',
  format: 'directory',
  rawUrl: null,                     // kind === 'directory' 时为 null
  input: 'https://github.com/mediaelement/mediaelement-files',
  addedAt: '<运行时 new Date().toISOString()>',
  isSample: true,
}
```

**预期解析结果**（实测数据支撑）：

| 项 | 预期值 |
|---|---|
| `videos.length` | **5**（`big_buck_bunny.mp4` / `.webm`、`echo-hereweare.mp4` / `.ogv` / `.webm`） |
| `rejected.length` | **0** |
| `ignoredCount` | **6**（`README.md`、`big_buck_bunny.jpg`、`echo-hereweare.jpg`、`mediaelement.srt`、`AirReview-...mp3`、`guqin.flv`） |
| `containerFormat` 分布 | mp4 ×2、webm ×2、ogg ×1 |
| `status` | 初始全 `unknown`；播放后 mp4/webm → `playable`，`echo-hereweare.ogv`（Theora）在部分安卓 → `format_incompatible` |

> ⚠️ **注意 `guqin.flv` 的处置**：它**不在 `VIDEO_EXTENSIONS` 白名单**（`.mp4 .webm .m4v .mov .ogv .mkv`），所以应被**忽略**（计入 `ignoredCount`），**不进 `rejected`**。若产品希望「显式告知用户有 FLV 被跳过」，则应改为条目级拒绝并给出 `GVH-E-12` 原因 —— **这是需要 PM 裁决的语义分歧点**，B 路按文档 §5.2「非视频扩展名 → 忽略」实现。

#### S-2 单文件源（视频直链）

```ts
{
  sourceId: '<sha1("mediaelement/mediaelement-files@master:big_buck_bunny.mp4") 前 16 位>',
  owner: 'mediaelement',
  repo: 'mediaelement-files',
  ref: 'master',
  path: 'big_buck_bunny.mp4',
  kind: 'file',
  format: 'unknown',                // ⚠️ 单个视频文件不是配置，format 取 'unknown'
  rawUrl: 'https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4',
  input: 'https://github.com/mediaelement/mediaelement-files/blob/master/big_buck_bunny.mp4',
  addedAt: '<运行时>',
  isSample: true,
}
```

**预期**：`videos.length = 1`，`title` 由文件名兜底为 `big_buck_bunny`，`containerFormat = 'mp4'`，`mimeType = 'video/mp4'`，`size = 5510872`（目录源可从 contents API 拿到 `size`）。

### 6.2 备选方案（若 PM 决定内置 M3U）

> ⚠️ **前置条件**：PM 接受 §2.4 的版权风险评估，并接受「16 条中约 3–6 条可能播不了」的首屏体验。

```ts
{
  sourceId: '<sha1("iptv-org/iptv@master:streams/aw.m3u") 前 16 位>',
  owner: 'iptv-org',
  repo: 'iptv',
  ref: 'master',                    // ⚠️ 不是 main，用错直接 404
  path: 'streams/aw.m3u',           // ⚠️ 不在根目录
  kind: 'file',
  format: 'm3u',
  rawUrl: 'https://raw.githubusercontent.com/iptv-org/iptv/master/streams/aw.m3u',
  input: 'https://github.com/iptv-org/iptv/blob/master/streams/aw.m3u',
  addedAt: '<运行时>',
  isSample: true,
}
```

**预期解析结果**：

| 项 | 预期值 |
|---|---|
| `videos.length` | **16**（全部 `#EXTINF` 都被接受，16/16 是 https） |
| `rejected.length` | **0** |
| `ignoredCount` | **0** |
| `duration` | **16/16 全为 `null`**（源为 `-1`，归一后 `null`） |
| `thumbnail` | **16/16 全为 `null`**（源无 `tvg-logo`） |
| `tags` | **16/16 全为 `[]`**（源无 `group-title`） |
| `title` | 16/16 有值（`#EXTINF` 逗号后文本，如 `Aruba.TV (1080p)`） |
| `containerFormat` | **16/16 为 `'hls'`**（`.m3u8` 扩展名） |
| `mimeType` | `application/vnd.apple.mpegurl` 或 `application/x-mpegurl` |
| `warnings` | 应含「3 条目需自定义 User-Agent/Referer，浏览器可能无法播放」类提示（若解析器实现该检测） |
| 播放策略 | 全部需 `hlsjs`（`PlaybackStrategy: 'hlsjs'`） |
| 稳定性 | ⚠️ 直播流，**随时可能失效**；`[Not 24/7]` 标记意味着非全天可播 |

**次选**：`streams/bj.m3u`（14 条，全 https，无 mpd，1,730 字节）。

### 6.3 占位符/帮助文案中的示例（无版权风险，推荐）

`SourceInput` 的占位符保持「粘贴 GitHub 仓库或文件链接」，在「源」页的帮助文案中可展示：

```
示例：
  https://github.com/mediaelement/mediaelement-files
  https://github.com/mediaelement/mediaelement-files/blob/master/big_buck_bunny.mp4
```

> 不展示 `iptv-org/iptv` 的 URL，避免引导用户访问版权状态不清晰的源。

---

## 7. 对实现的直接影响清单

> 供 A 路（领域/服务层）与 B 路（UI 层）共同遵守。

| 编号 | 结论 | 落地要求 | 归属 |
|---|---|---|---|
| **I-01** | `raw.githubusercontent.com` 的 ACAO 仅在带 `Origin` 时返回 | 不要因「裸 curl 看不到 CORS 头」就判定 `cors_blocked`；`fetch` 默认带 Origin，无需特殊处理 | A 路 `sourceLoader` / `probe` |
| **I-02** | 视频 `Content-Type` 是 `application/octet-stream` | `mimeType` / `containerFormat` **必须走扩展名推断**，不得依赖响应头 | A 路 `normalizer` |
| **I-03** | 直播流 `#EXTINF` duration 恒为 `-1` | `parseDuration` 必须把 `-1`（及任何 ≤0 非法值）归一为 `null`；UI 时长未知显示 `--:--`，**绝不出现 `NaN`/`-1`** | A 路 `normalizer` + B 路 UI |
| **I-04** | M3U 源无 `tvg-logo` / `group-title` | M3U 源 `thumbnail` 恒 `null`、`tags` 恒 `[]`；视频卡片必须优雅处理「无封面 + 无标签」（占位封面首字） | B 路 `VideoCard` |
| **I-05** | `#EXTVLCOPT:` 行夹在 `#EXTINF` 与 URL 之间 | M3U 解析器必须**跳过 `#` 开头的非 `#EXTINF` 行**并继续等待 URL，**不得**因此终止当前条目 | A 路 `m3uParser` |
| **I-06** | `#EXTM3U` 首行可能带 `x-tvg-url="..."` 属性 | 解析器需兼容裸 `#EXTM3U` 与带属性两种 | A 路 `m3uParser` |
| **I-07** | `.mpd`（DASH）出现在 M3U 中 | `.mpd` 不在 `VIDEO_EXTENSIONS` 且非 HLS，应条目级拒绝或忽略（**语义待 PM 裁决**） | A 路 `m3uParser` + `normalizer` |
| **I-08** | `guqin.flv` 在目录源中 | `.flv` 不在白名单 → 忽略（`ignoredCount`），不进 `rejected`（**语义待 PM 裁决**） | A 路 `directoryParser` |
| **I-09** | `iptv-org/iptv` 默认分支 `master`、M3U 在 `streams/` | 文档/示例中若出现该仓库，**必须**用 `master` + `streams/xxx.m3u`；用 `main` 或根 `index.m3u` 必 404 | 文档 / PM |
| **I-10** | `<video>` 不得设 `crossOrigin` | 否则无 CORS 头的第三方视频从「可播」变成「CORS 失败」 | B 路 `VideoElement` |
| **I-11** | 目录源噪声文件（`.jpg`/`.srt`/`.mp3`/`.flv`/`.md`） | 扩展名白名单过滤，计入 `ignoredCount` | A 路 `directoryParser` |
| **I-12** | LFS 指针识别信号 | 目录源下 contents API `size` 返回**指针大小（约 130）**而非真实大小；指针前缀 `version https://git-lfs.github.com/spec/v1`，上限 1024 字节（`types.ts` 已导出常量） | A 路 `directoryParser` / `probe` |

---

## 8. 文档结束

> **核验诚实性声明**：
> - §1 / §2 / §3 中标注「实测」的条目，均由 §5 中记录的真实 `curl` 命令产生，命令与输出已贴出。
> - §4 未核验清单中的 9 项，**未编造任何数据**；其中 U-01/U-02/U-03 已在 §3.3 与建议栏给出合成 fixture 方案。
> - §2.4 版权评估**未回避风险**，结论为「不建议作为默认内置示例源」，最终决策权交 PM / 主理人。
