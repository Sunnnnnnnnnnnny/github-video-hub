# GitHub Video Hub — 数据格式规范

> 代号：GitHub Video Hub　｜　文档编号：GVH-DATA-001　｜　阶段：S2 架构设计（配套）

---

## 0. 文档元信息

| 项目 | 内容 |
| --- | --- |
| 产品名称 | GitHub Video Hub（GitHub 视频源聚合播放应用） |
| 文档编号 | GVH-DATA-001 |
| 版本号 | v1.0.0 |
| 文档日期 | 2026-12-05 |
| 作者 | 高见远（Gao）／架构师 |
| 状态 | 待评审（Draft → Review） |
| 适用范围 | 代码实现（S3）、测试验证（S4）、发布计划（S5） |
| 读者 | 前端工程师、QA、发布负责人、主理人 |
| 上游文档 | `docs/01-PRD.md`（GVH-PRD-001 v1.0.0）——数据模型见 §5、源解析见 §4.2 F-03 |
| 配套文档 | `docs/02-architecture.md`（GVH-ARCH-001 v1.0.0）——模块职责见 §4、任务见 §12 |

### 0.1 修订记录

| 版本 | 日期 | 作者 | 变更摘要 | 状态 |
| --- | --- | --- | --- | --- |
| v0.1.0 | 2026-12-05 | 高见远 | 初稿：四类源配置格式规范、标准数据格式 JSON Schema、TypeScript 类型定义 | 草稿 |
| v1.0.0 | 2026-12-05 | 高见远 | 补全转换规则表、校验与拒绝策略、版本演进策略、与架构文档的一致性核对 | 待评审 |

### 0.2 阅读指引

| 你想知道 | 去看 |
| --- | --- |
| 四类源配置长什么样（真实示例） | §1 |
| 一个字段从源到标准模型怎么变 | §2（转换规则表） |
| 标准模型的 JSON Schema（Draft 2020-12） | §3 |
| `src/domain/types.ts` 的完整代码 | §4 |
| 什么进 `rejected`、什么进 `warnings`、什么整体失败 | §5 |
| `schemaVersion` 怎么演进 | §6 |
| 与架构文档 / PRD 的交叉引用与已知偏差 | §7 |

### 0.3 术语与约定

| 术语 | 含义 |
| --- | --- |
| 源配置 | 仓库中承载视频清单的物理文件（JSON / M3U / Markdown）或视频文件目录 |
| 标准数据格式 | 应用内部统一的 `Video` / `Playlist` 数据模型（PRD §5） |
| 原始条目（RawVideoItem） | 解析器从源中提取、尚未归一化的中间结构 |
| 归一化 | 把原始条目转换为标准 `Video` 的过程（`domain/normalizer.ts`） |
| 源内序号（index） | 条目在源中的**原始序号**，从 0 开始；被拒绝与被去重的条目仍占用序号 |
| `rejected` | 单条被拒绝的条目（源仍成功） |
| `warnings` | 源成功但存在需告知用户的情况 |
| 源失败 | 整个源无法产出可用播放列表 |

**全局约定**

- 所有时间字段为 ISO 8601 UTC 字符串（`YYYY-MM-DDTHH:mm:ss.sssZ`）。
- 所有 URL 存储为 `https://`；`http://` 在归一阶段升级并记 warning。
- 所有时长以**整数秒**存储；未知为 `null`。
- 所有字节数以**整数**存储；未知为 `null`。
- 所有哈希 ID 为**小写十六进制**，长度恒为 16。
- 字符串字段的「截断」按**Unicode 码点**计（不截断代理对），截断后不加省略号（省略号由 UI 层用 CSS `text-overflow` 处理）。

---

## 1. 源配置格式规范

### 1.1 格式总览

| 形态 | 识别方式 | 解析器 | 源 `kind` | 源 `format` |
| --- | --- | --- | --- | --- |
| JSON 播放列表 | 扩展名 `.json`；或 `Content-Type` 含 `json`；或首非空字符为 `{`/`[` | `jsonPlaylistParser` | `file` | `json` |
| M3U / M3U8 | 扩展名 `.m3u` / `.m3u8`；或首行含 `#EXTM3U` / `#EXTINF` | `m3uParser` | `file` | `m3u` |
| Markdown 链接集合 | 扩展名 `.md` / `.markdown`；或内容含 Markdown 链接语法 | `markdownLinkParser` | `file` | `markdown` |
| 目录视频文件 | 源 `kind === 'directory'`，且目录中存在视频扩展名文件 | `directoryVideoParser` | `directory` | `directory` |

**目录源形态优先级**（PRD F-03）：`JSON > M3U > Markdown > 目录视频`。次优形态进 `SourceEntry.alternatives`，UI 提供手动切换入口。

---

### 1.2 JSON 播放列表

#### 1.2.1 三种顶层形态

| 形态 | 结构 | `Playlist.title` 来源 |
| --- | --- | --- |
| **A：顶层数组** | `[ {...}, {...} ]` | 无 → 取仓库名 |
| **B：含 videos 数组的对象** | `{ "title": "...", "videos": [ ... ] }` | 顶层 `title` / `name` |
| **C：含 items / entries 数组的对象** | `{ "items": [ ... ] }` | 顶层 `title` / `name`（缺省取仓库名） |

**解析规则**

1. `JSON.parse(text)`；失败 → **源失败** `GVH-E-06`（附行列位置）。
2. 顶层为数组 → 形态 A。
3. 顶层为对象 → **大小写不敏感**查找 `videos` / `items` / `entries`；命中且值为数组 → 形态 B/C。
4. 顶层为对象、三个键均未命中：
   - 若对象本身含 `url` / `src` / `file` / `link` / `videourl` / `video_url` 之一 → 视为「单项播放列表」，包装为单元素数组，并记 `warnings`：`"源配置为单个视频对象，已按单项播放列表处理"`。
   - 否则 → **源失败** `GVH-E-06`，文案：`"JSON 顶层结构不受支持：需要数组，或包含 videos / items / entries 数组的对象"`。
5. 顶层 `title` / `name`（大小写不敏感）→ `detectedTitle`，作为 `Playlist.title`。
6. 数组元素非对象（string / number / boolean / null / 数组）→ 仍产出 `RawVideoItem`（`raw` 原样保留，`title`/`url` 为 `null`），交由 normalizer 拒收。

#### 1.2.2 字段别名映射表

**大小写不敏感匹配**（键名转小写后比较）。别名按表中顺序尝试，命中第一个即用。

| 标准字段 | 别名（按优先级） | 备注 |
| --- | --- | --- |
| `title` | `title` / `name` / `label` | 缺失时由 URL 末段文件名兜底 |
| `url` | `url` / `src` / `file` / `link` / `videourl` / `video_url` | **必填**；缺失 → rejected |
| `thumbnail` | `thumbnail` / `thumb` / `poster` / `cover` / `image` | 校验失败 → 置 `null` + warning（不拒绝条目） |
| `duration` | `duration` / `length` / `durationseconds` / `duration_seconds` | 归一为整数秒或 `null` |
| `tags` | `tags` / `categories` / `keywords` | 归一为 `string[]` |
| `publishedAt` | `publishedat` / `published_at` / `date` / `created_at` | 归一为 ISO 8601 UTC 或 `null` |
| `resolution` | `resolution` / `quality` | 需匹配 `^\d{2,5}x\d{2,5}$` |
| `size` | `size` / `bytes` / `filesize` | 归一为整数字节或 `null` |
| `description` | `description` / `desc` / `summary` | 截断到 500 字符 |
| `id` | `id` / `guid` / `uid` | **不采用**，仅保留在 `raw` 中（见 §7.2 A-03） |

**别名优先级冲突处理**：若同一对象同时存在 `url` 与 `src`，取优先级更高者（`url`），并记 `warnings`：`"条目 index={i} 同时存在 url 与 src，已采用 url"`（同一标准字段的多个别名同时存在时才记）。

**未识别字段**：全部保留在 `RawVideoItem.raw` 中；不进 `Video`；不产生 warning（避免噪音）。若未识别字段数 > 20，记一条汇总 warning：`"条目 index={i} 含有 {n} 个未识别字段，已忽略"`。

#### 1.2.3 完整真实示例

##### 示例 A：顶层数组（最简形态）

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
    "size": 5510872,
    "description": "Blender 基金会开源动画短片，常用于播放器兼容性测试。"
  },
  {
    "title": "Echo — Here We Are",
    "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4",
    "thumbnail": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.jpg",
    "duration": "03:47",
    "tags": ["音乐短片"],
    "publishedAt": "2011-03-15T08:00:00Z"
  },
  {
    "title": "Big Buck Bunny（WebM）",
    "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.webm",
    "duration": 596,
    "tags": ["动画", "webm", "开源测试片"],
    "resolution": "1280x720",
    "size": 5071076
  }
]
```

**预期解析结果**：3 个视频，`rejected: []`，`warnings: []`，`Playlist.title` = 仓库名（顶层无 title）。

##### 示例 B：含 videos 数组的对象（推荐形态）

```json
{
  "title": "GitHub Video Hub 示例播放列表",
  "description": "本文件是 GitHub Video Hub 的内置示例源之一，视频直链指向 mediaelement/mediaelement-files 仓库。",
  "version": "1.0",
  "videos": [
    {
      "title": "Big Buck Bunny",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4",
      "thumbnail": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.jpg",
      "duration": 596,
      "tags": ["动画", "开源测试片"],
      "publishedAt": "2008-05-20",
      "resolution": "1280x720",
      "size": 5510872,
      "description": "Blender 基金会开源动画短片。"
    },
    {
      "title": "Echo — Here We Are",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4",
      "thumbnail": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.jpg",
      "duration": 227,
      "tags": ["音乐短片"],
      "publishedAt": "2011-03-15T08:00:00Z",
      "resolution": "1280x720",
      "size": 5360323
    },
    {
      "title": "Big Buck Bunny（WebM）",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.webm",
      "duration": 596,
      "tags": ["动画", "webm"],
      "resolution": "1280x720",
      "size": 5071076
    },
    {
      "title": "Echo — Here We Are（WebM）",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm",
      "duration": 227,
      "tags": ["音乐短片", "webm"],
      "size": 3389922
    },
    {
      "title": "Echo — Here We Are（Ogg）",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.ogv",
      "duration": 227,
      "tags": ["音乐短片", "ogg"],
      "size": 5378134
    }
  ]
}
```

**预期解析结果**：5 个视频，`Playlist.title = "GitHub Video Hub 示例播放列表"`，`rejected: []`，`warnings: []`。

##### 示例 C：含 items 数组 + 别名字段 + 需拒绝条目（完整边界示例）

```json
{
  "name": "别名与边界测试",
  "items": [
    {
      "name": "使用 name 别名的标题",
      "src": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4",
      "poster": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.jpg",
      "length": "09:56",
      "categories": ["动画", "  ", "动画", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试", "测试"],
      "date": "2008-05-20",
      "quality": "1280X720",
      "bytes": 5510872,
      "summary": "展示 name/src/poster/length/categories/date/quality/bytes/summary 别名。"
    },
    {
      "title": "缺少 url 的条目",
      "thumbnail": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.jpg",
      "duration": 227
    },
    {
      "title": "url 为 javascript 协议",
      "url": "javascript:alert(1)"
    },
    {
      "title": "url 指向内网地址",
      "url": "https://192.168.1.1/video.mp4"
    },
    {
      "title": "url 为 http 协议（将升级）",
      "url": "http://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4"
    },
    {
      "title": "url 与 src 同时存在",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4",
      "src": "https://example.com/ignored.mp4"
    },
    {
      "title": "相对路径（基于源地址解析）",
      "url": "./big_buck_bunny.webm"
    },
    {
      "title": "相对路径越界（无法解析）",
      "url": "../../../../etc/passwd.mp4"
    },
    {
      "title": "duration 非法",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4",
      "duration": "abc"
    },
    {
      "title": "duration 超上限",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4",
      "duration": 90000
    },
    {
      "title": "resolution 格式错误",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm",
      "resolution": "720p"
    },
    {
      "title": "缩略图非法（不拒绝条目）",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.webm",
      "thumbnail": "ftp://example.com/a.jpg"
    },
    {
      "title": "重复 URL（与 index=0 重复）",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4"
    },
    {
      "title": "publishedAt 无法解析",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.ogv",
      "publishedAt": "not-a-date"
    },
    {
      "title": "带未识别字段",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.ogv",
      "customField1": "x",
      "customField2": 1,
      "guid": "should-be-ignored"
    },
    "这是一个字符串，不是对象",
    {
      "title": "最后一个有效条目",
      "url": "https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm"
    }
  ]
}
```

**预期解析结果**（假设源为 `owner/repo@main/data/playlist.json`，`baseUrl = https://raw.githubusercontent.com/owner/repo/main/data/`）

| index | 结果 | `order` | 说明 |
| --- | --- | --- | --- |
| 0 | ✅ 接受 | 0 | 全别名归一；`quality: "1280X720"` → `"1280x720"`；`categories` 去重 + 截断到 20 个 |
| 1 | ❌ rejected | — | `缺少必填字段 url（原始字段：title/thumbnail/duration）` |
| 2 | ❌ rejected | — | `url 协议不受支持（javascript:），仅允许 https` |
| 3 | ❌ rejected | — | `url 指向不允许的内网地址（192.168.1.1）` |
| 4 | ✅ 接受 | 4 | http → https 升级 + warning |
| 5 | ✅ 接受 | 5 | 采用 `url`，忽略 `src` + warning |
| 6 | ✅ 接受 | 6 | 相对路径基于 `baseUrl` 解析 → `https://raw.githubusercontent.com/owner/repo/main/data/big_buck_bunny.webm` |
| 7 | ❌ rejected | — | `url 为相对路径且无法基于源地址解析（原始值：../../../../etc/passwd.mp4）` |
| 8 | ✅ 接受 | 8 | `duration` 非法 → `null` + warning |
| 9 | ✅ 接受 | 9 | `duration` 90000 > 86400 → `null` + warning |
| 10 | ✅ 接受 | 10 | `resolution` 非法 → `null` + warning |
| 11 | ✅ 接受 | 11 | `thumbnail` 非法 → `null` + warning |
| 12 | ⚠️ 去重 | — | 与 index=0 的 URL 重复 → 丢弃 + warning |
| 13 | ✅ 接受 | 13 | `publishedAt` 非法 → `null` + warning |
| 14 | ✅ 接受 | 14 | 未识别字段保留在 `raw`，`guid` 不采用 |
| 15 | ❌ rejected | — | `条目不是对象（实际类型：string）` |
| 16 | ✅ 接受 | 16 | — |

`videos.length = 9`，`rejected.length = 5`，`warnings.length ≥ 9`，`Playlist.title = "别名与边界测试"`（顶层 `name`）。

---

### 1.3 M3U / M3U8 播放列表

#### 1.3.1 语法与解析规则

| 指令 | 语法 | 解析规则 |
| --- | --- | --- |
| `#EXTM3U` | 文件首行（可带 BOM） | 标记为合法 M3U。**缺失不失败**，记 warning 并进入宽松模式 |
| `#EXTINF` | `#EXTINF:<duration>,[<title>]` | `duration` 可为浮点（`-1` 表示未知/直播）；`title` 为逗号后的全部文本（可含逗号）。`duration <= 0` → `null` |
| `#EXT-X-STREAM-INF` | `#EXT-X-STREAM-INF:<attrs>` | Master Playlist 条目。属性：`BANDWIDTH`、`RESOLUTION`、`NAME`、`CODECS`、`FRAME-RATE`。下一非注释行必须是子播放列表 URL |
| `#EXT-X-KEY` | `#EXT-X-KEY:METHOD=AES-128,URI=...,IV=...` | `METHOD` 不为 `NONE` → 加密流（见下） |
| `#EXT-X-VERSION` / `#EXT-X-TARGETDURATION` / `#EXT-X-MEDIA-SEQUENCE` / `#EXT-X-ENDLIST` | — | 仅记录调试信息，不影响解析 |
| `#EXT-X-MEDIA` | `#EXT-X-MEDIA:TYPE=SUBTITLES,...` | v1.0 忽略，记 warning：`"忽略指令 #EXT-X-MEDIA（v1.0 不支持外挂字幕/多音轨）"` |
| `#EXT-X-DISCONTINUITY` / `#EXT-X-PROGRAM-DATE-TIME` | — | 忽略，不记 warning（常见且无害） |
| 其他 `#` 开头行 | — | 未知注释：忽略并记 warning：`"忽略未知指令 {name}"`（同名指令只记 1 次） |
| 非 `#` 开头的行 | 媒体 URL | 与未消费的 `#EXTINF` / `#EXT-X-STREAM-INF` 组合成一条 `RawVideoItem` |

**逐行状态机**

| 当前状态 | 输入 | 动作 |
| --- | --- | --- |
| `HEADER` | `#EXTM3U` | `hasHeader = true` → `BODY` |
| `HEADER` | 其他行 | `hasHeader = false`；记 warning `"缺少 #EXTM3U 首行，已按宽松模式解析"`；进入 `BODY` 并**重新处理该行** |
| `BODY` | 空行 / 纯空白 | 忽略 |
| `BODY` | `#EXTINF:...` | 若已有未消费的 `pendingExtInf` → 该 pending 记为失败项（`"#EXTINF 后缺少 URL 行"`）；否则解析并置 `pendingExtInf` |
| `BODY` | `#EXT-X-STREAM-INF:...` | 同上（pending 冲突处理）；解析属性并置 `pendingStreamInf` |
| `BODY` | `#EXT-X-KEY:...` | 置 `hasEncryption = true`，记录 `encryptedIndexes` |
| `BODY` | 非 `#` 行 | URL 行：与 pending 组合产出 `RawVideoItem`；pending 为空 → 裸 URL 条目（`title` 由文件名兜底）；URL 为空 → 失败项 |
| `END` | 文件结束且 pending 未消费 | pending 记为失败项 |

**属性列表解析**（`parseAttributeList`）：支持 `KEY=VALUE`、`KEY="QUOTED VALUE"`、`KEY=12345`；逗号分隔；引号内逗号不切分；键名转大写。

**`#EXTINF` 解析**（`parseExtInf`）：正则 `^#EXTINF:(-?\d+(?:\.\d+)?)\s*,?\s*(.*)$`；`title` 为空 → `null`。

#### 1.3.2 相对路径解析

| 源 URL（示例） | 条目 URL | 解析结果 |
| --- | --- | --- |
| `https://raw.githubusercontent.com/o/r/main/playlist.m3u8` | `seg1.mp4` | `https://raw.githubusercontent.com/o/r/main/seg1.mp4` |
| 同上 | `./seg1.mp4` | `https://raw.githubusercontent.com/o/r/main/seg1.mp4` |
| 同上 | `video/seg1.mp4` | `https://raw.githubusercontent.com/o/r/main/video/seg1.mp4` |
| 同上 | `../shared/seg1.mp4` | `https://raw.githubusercontent.com/o/r/shared/seg1.mp4` ✅ 允许（仍在仓库内） |
| 同上 | `../../../etc/passwd` | **rejected**：`"url 为相对路径且无法基于源地址解析（原始值：../../../etc/passwd）"`（越出仓库根） |
| 同上 | `/abs/path.mp4` | `https://raw.githubusercontent.com/o/r/main/abs/path.mp4`（以源目录为根，不跳到域名根） |
| 同上 | `https://cdn.example.com/a.mp4` | 原样使用（绝对 https） |
| 同上 | `http://cdn.example.com/a.mp4` | 升级为 `https://` + warning |
| 同上 | `//cdn.example.com/a.mp4` | `https://cdn.example.com/a.mp4`（协议相对） |

**`baseUrl` 定义**：该 M3U 文件 raw URL 去掉最后一个 `/` 及之后的部分。
例：`https://raw.githubusercontent.com/o/r/main/sub/playlist.m3u8` → `baseUrl = https://raw.githubusercontent.com/o/r/main/sub/`。

**越界判定**：解析后的绝对 URL 的 `host` 必须等于 `baseUrl` 的 `host`，且 `pathname` 必须以 `baseUrl` 的 `pathname`（去掉末尾 `/`）为前缀；否则判定越界。

#### 1.3.3 加密流处理（`GVH-E-09`）

| 场景 | 处理 |
| --- | --- |
| 文件中**所有**条目均受 `#EXT-X-KEY`（`METHOD != NONE`）影响 | **源失败** `GVH-E-09`：`"该播放列表为加密流，暂不支持播放"` |
| 文件混合加密与非加密条目 | 加密条目不进 `videos`，转为 `rejected` 项（`reason: "加密 HLS 流（#EXT-X-KEY），暂不支持"`），其余条目正常 |

**判定「受影响」的规则**：`#EXT-X-KEY` 指令的作用域为「从该指令出现起，直到下一个 `#EXT-X-KEY` 或文件结束」。落在此作用域内的 URL 行标记为加密条目。`METHOD=NONE` 视为取消加密，不标记。

#### 1.3.4 完整真实示例

##### 示例 A：标准 Media Playlist（VOD）

```m3u
#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:12
#EXT-X-MEDIA-SEQUENCE:0
#EXT-X-PLAYLIST-TYPE:VOD
#EXTINF:9.96,Big Buck Bunny 片段 1
https://raw.githubusercontent.com/o/r/main/media/seg-001.mp4
#EXTINF:9.96,Big Buck Bunny 片段 2
https://raw.githubusercontent.com/o/r/main/media/seg-002.mp4
#EXTINF:9.96,Big Buck Bunny 片段 3
media/seg-003.mp4
#EXTINF:-1,直播流（duration 未知）
https://raw.githubusercontent.com/o/r/main/live/index.m3u8
#EXT-X-ENDLIST
```

**预期结果**：4 个条目，`order` = 0/1/2/3；`duration` 分别为 `10`（`9.96` 四舍五入）、`10`、`10`、`null`；第 4 条 `containerFormat = 'hls'`、`mimeType = 'application/vnd.apple.mpegurl'`；`warnings: []`。

##### 示例 B：Master Playlist（多码率）

```m3u
#EXTM3U
#EXT-X-VERSION:4
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,NAME="360p",CODECS="avc1.42e01e,mp4a.40.2"
https://raw.githubusercontent.com/o/r/main/hls/360p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=2400000,RESOLUTION=1280x720,NAME="720p",CODECS="avc1.4d401f,mp4a.40.2"
https://raw.githubusercontent.com/o/r/main/hls/720p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=6000000,RESOLUTION=1920x1080,NAME="1080p",CODECS="avc1.640028,mp4a.40.2"
hls/1080p/index.m3u8
```

**预期结果**：3 个条目，`title` 分别为 `360p` / `720p` / `1080p`（取 `NAME`）；`resolution` 分别为 `640x360` / `1280x720` / `1920x1080`；`containerFormat = 'hls'`；`warnings: []`。

##### 示例 C：边界与错误（宽松模式 + 加密 + 缺失 URL）

```m3u
#EXTINF:10,缺少 #EXTM3U 首行但仍可解析
https://raw.githubusercontent.com/o/r/main/a.mp4
#EXT-X-KEY:METHOD=AES-128,URI="https://example.com/key.bin",IV=0x1234
#EXTINF:10,加密条目（将被拒绝）
https://raw.githubusercontent.com/o/r/main/enc.mp4
#EXT-X-KEY:METHOD=NONE
#EXTINF:10,取消加密后的条目（可接受）
https://raw.githubusercontent.com/o/r/main/b.mp4
#EXTINF:15,这一条缺少 URL 行
#EXTINF:20,正常条目
https://raw.githubusercontent.com/o/r/main/c.mp4
#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="中文字幕",URI="https://example.com/sub.vtt"
#EXT-X-UNKNOWN-DIRECTIVE:foo
https://raw.githubusercontent.com/o/r/main/d.mp4
#EXT-X-UNKNOWN-DIRECTIVE:bar
http://raw.githubusercontent.com/o/r/main/e.mp4
```

**预期结果**

| 行 | 结果 | 说明 |
| --- | --- | --- |
| 1–2 | ✅ 接受 | `order=0`；warning：`"缺少 #EXTM3U 首行，已按宽松模式解析"` |
| 3–4 | ❌ rejected | `index=1`，`reason: "加密 HLS 流（#EXT-X-KEY），暂不支持"` |
| 5–6 | ✅ 接受 | `order=2`；`METHOD=NONE` 取消加密 |
| 7 | ❌ rejected | `index=3`，`reason: "#EXTINF 后缺少 URL 行"` |
| 8–9 | ✅ 接受 | `order=4` |
| 10 | ⚠️ warning | `"忽略指令 #EXT-X-MEDIA（v1.0 不支持外挂字幕/多音轨）"` |
| 11 | ⚠️ warning | `"忽略未知指令 #EXT-X-UNKNOWN-DIRECTIVE"`（同名只记 1 次） |
| 12 | ✅ 接受 | `order=6`（裸 URL 行，`title` 由文件名兜底为 `d`） |
| 13 | — | 同名未知指令，不再重复记 warning |
| 14 | ✅ 接受 | `order=7`；http → https 升级 + warning |

`videos.length = 5`，`rejected.length = 2`，`warnings.length = 5`。

---

### 1.4 Markdown 链接集合

#### 1.4.1 提取规则（不渲染 HTML）

**安全红线**：`markdownLinkParser` **全程不产生任何 HTML 字符串**，不构造 DOM，不引入任何 Markdown 渲染库。输出只有 `{ title, url, sectionTag }` 三元组。

**逐行处理顺序**（按此顺序，命中即处理）

| # | 规则 | 正则 / 判定 | 动作 |
| --- | --- | --- | --- |
| 1 | YAML front-matter | 文件首行为 `---` | 跳过至下一个 `---` 行，内容不解析 |
| 2 | 围栏代码块 | `^\s*(```\|~~~)` | 切换 `inFence`；`inFence === true` 时**整行跳过** |
| 3 | ATX 标题 | `^(#{1,6})\s+(.+?)\s*#*$` | `currentSection = $2.trim()` |
| 4 | Setext 标题 | 下一行全为 `=` 或全为 `-`（≥1 个） | `currentSection = 上一行.trim()` |
| 5 | 图片 | `!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)` | **跳过**，`ignoredCount++` |
| 6 | 行内链接 | `\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)` | `{kind:'inline', title:$1, url:$2}` |
| 7 | 尖括号裸链接 | `<(https?:\/\/[^>\s]+)>` | `{kind:'angle', title:null, url:$1}` |
| 8 | HTML 媒体标签 | `<(video\|source)[^>]*\ssrc=["']([^"']+)["']` | `{kind:'video-tag'\|'source-tag', title:null, url:$2}`（**只读取 `src` 属性字符串**） |
| 9 | 行内裸链接 | `(https?:\/\/[^\s<>()\[\]"'` + `` ` `` + `]+)` | `{kind:'bare', title:null, url:$1}`；**需先剔除本行已匹配的 6/7/8 片段**避免重复 |
| 10 | 引用式链接 | `[text][ref]` + `[ref]: url` | v1.0 **不支持**，记 warning：`"不支持引用式链接，已忽略 {n} 处"` |
| 11 | 表格 / 脚注 / HTML 块 | — | 不解析；HTML 块中仅 `<video>/<source>` 的 `src` 被提取（规则 8） |

**视频判定**（`isLikelyVideoUrl`）：URL 的 `pathname` 扩展名（忽略 query 与 hash，大小写不敏感）∈ `{.mp4, .webm, .m4v, .mov, .ogv, .mkv, .m3u8, .m3u}` → 纳入；否则 `ignoredCount++` 并记入 `warnings`（最多记 20 条，超出只记汇总）。

**标题分组 → tag**（PRD F-03c）：`sectionTag = "section:" + currentSection`。`currentSection` 为空（首个标题之前）→ `sectionTag = null`。
`sectionTag` 在归一阶段作为 `Video.tags` 的**第一个**元素（不参与去重计数冲突：若与其他 tag 文本相同则保留一份）。

**标题兜底**

| 来源 | 兜底规则 |
| --- | --- |
| 行内链接 `[文本](url)` | 使用链接文本；为空 → URL 末段文件名去扩展名 |
| 裸链接 / 尖括号链接 / HTML 标签 | URL 末段文件名去扩展名（`_`/`-` → 空格）；无末段 → 整个 URL（截断到 200 字符） |

#### 1.4.2 完整真实示例

````markdown
---
title: GitHub Video Hub 示例（Markdown 源）
author: gvh-samples
---

# 示例视频清单

本文件用于演示 GitHub Video Hub 的 Markdown 源解析能力。
下面两个链接是图片，会被跳过：[封面图](https://example.com/cover.png) 与 ![alt 文本](./thumb.jpg)。

## 动画短片

- [Big Buck Bunny](https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4)
- [Big Buck Bunny（WebM）](https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.webm "带 title 属性的链接")

## 音乐短片

1. [Echo — Here We Are](https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4)
2. <https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm>
3. https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.ogv

## HTML 标签形式

<video src="https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4" controls width="640"></video>
<video controls>
  <source src="https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.mp4" type="video/mp4">
</video>

## 相对路径与 HLS

- [本地相对路径](./media/local-clip.mp4)
- [子目录相对路径](media/sub/clip.mp4)
- [HLS 播放列表](https://raw.githubusercontent.com/o/r/main/hls/index.m3u8)

## 非视频链接（全部忽略）

- [项目主页](https://example.com)
- [文档](docs/guide.md)
- [下载](https://example.com/archive.zip)

## 代码块中的链接不应被提取

```bash
curl -O https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4
echo "https://example.com/should-not-be-extracted.mp4"
```

~~~python
# 波浪线围栏同样跳过
url = "https://example.com/also-skipped.mp4"
~~~

## 引用式链接（v1.0 不支持）

[外部引用][ref1]

[ref1]: https://example.com/ref.mp4

Setext 标题
============

最后一个链接：[末尾条目](https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/echo-hereweare.webm)
````

**预期解析结果**（假设源为 `owner/repo@main/docs/README.md`，`baseUrl = https://raw.githubusercontent.com/owner/repo/main/docs/`）

| # | 来源行 | 标题 | URL | tags | order |
| --- | --- | --- | --- | --- | --- |
| 1 | 行内链接 | Big Buck Bunny | `.../big_buck_bunny.mp4` | `["section:动画短片"]` | 0 |
| 2 | 行内链接（带 title 属性） | Big Buck Bunny（WebM） | `.../big_buck_bunny.webm` | `["section:动画短片"]` | 1 |
| 3 | 行内链接 | Echo — Here We Are | `.../echo-hereweare.mp4` | `["section:音乐短片"]` | 2 |
| 4 | 尖括号裸链接 | echo hereweare | `.../echo-hereweare.webm` | `["section:音乐短片"]` | 3 |
| 5 | 行内裸链接 | echo hereweare | `.../echo-hereweare.ogv` | `["section:音乐短片"]` | 4 |
| 6 | `<video src>` | big buck bunny | `.../big_buck_bunny.mp4` | `["section:HTML 标签形式"]` | 5 |
| 7 | `<source src>` | echo hereweare | `.../echo-hereweare.mp4` | `["section:HTML 标签形式"]` | 6 |
| 8 | 相对路径 | local clip | `.../docs/media/local-clip.mp4` | `["section:相对路径与 HLS"]` | 7 |
| 9 | 子目录相对路径 | clip | `.../docs/media/sub/clip.mp4` | `["section:相对路径与 HLS"]` | 8 |
| 10 | HLS 播放列表 | index | `.../hls/index.m3u8` | `["section:相对路径与 HLS"]` | 9 |
| 11 | 行内链接 | 末尾条目 | `.../echo-hereweare.webm` | `["section:Setext 标题"]` | 10 |

**预期计数**

| 项 | 值 | 说明 |
| --- | --- | --- |
| `videos.length` | **11** | — |
| `rejected.length` | 0 | — |
| `ignoredCount` | **7** | 图片 2 + 非视频链接 3 + 引用式链接 1 + 代码块内链接（不计入 `ignoredCount`，因为代码块整行跳过）= 6；`[ref1]: url` 定义行不计；实际为：封面图、thumb.jpg、项目主页、文档、下载、`[外部引用][ref1]`、`[ref1]: https://...` = **7** |
| `warnings` | 至少 2 条 | ① `"不支持引用式链接，已忽略 1 处"`；② 非视频链接忽略提示（≤20 条，实际 5 条） |

> **注意**：代码块内的链接（`curl -O https://...mp4`）**不进入 `ignoredCount`**——因为代码块整行被跳过，根本不参与链接提取。这与「被识别为链接但因非视频而忽略」是两种不同语义。`ignoredCount` 只统计**规则 5/10/11 中被识别为链接/图片后忽略**的数量。QA 断言 AC-21 时按此口径。

**标题分组验证**：第 1–2 条的 tag 为 `section:动画短片`，第 3–5 条为 `section:音乐短片`，第 11 条为 `section:Setext 标题`（Setext 标题识别成功）。

---

### 1.5 目录视频文件

#### 1.5.1 扩展名白名单

| 扩展名 | `mimeType` | `containerFormat` | 备注 |
| --- | --- | --- | --- |
| `.mp4` | `video/mp4` | `mp4` | 主基线 |
| `.webm` | `video/webm` | `webm` | 次基线 |
| `.m4v` | `video/mp4` | `mp4` | 与 mp4 同容器 |
| `.mov` | `video/quicktime` | `mov` | 桌面可播；安卓部分机型不支持 |
| `.ogv` / `.ogg` | `video/ogg` | `ogg` | Ogg Theora |
| `.mkv` | `video/x-matroska` | `mkv` | 容器可播性取决于内部编码 |

**明确排除（不视为视频文件）**：`.flv`、`.wmv`、`.avi`、`.rmvb`、`.rm`、`.mpg`、`.mpeg`、`.vob`、`.ts`、`.m2ts`、`.3gp`、`.m3u8`（`.m3u8` 是播放列表，由 formatDetector 优先识别）、`.vtt`、`.srt`、`.jpg`、`.png`、`.gif`、`.webp`。

> **为什么 `.3gp` 被排除**：PRD §6.2 #11 明确列出 `.3gp` 为不支持项（安卓可播但会引入平台分歧），v1.0 不纳入白名单。

#### 1.5.2 解析规则

1. 仅处理 `entry.type === 'file'` 的条目；`dir` / `submodule` / `symlink` 跳过（`dir` 记 warning `"子目录未扫描"`）。
2. `entry.name` 扩展名（大小写不敏感）在白名单内 → 纳入；否则跳过（不记 `ignoredCount`，因为这不是「链接忽略」语义）。
3. `title` = 文件名去扩展名，`_` 与 `-` 替换为空格，`.trim()`，再压缩连续空格为单个空格。
4. `url` = `entry.downloadUrl`（contents API 提供） ?? `https://raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}`。
5. `size` = `entry.size`。
6. **LFS 疑似**：`entry.size <= 1024`（`LFS_POINTER_MAX_BYTES`）且扩展名为视频 → 进 `lfsSuspects`。
7. 条目数 > 1000：githubClient 已截断为前 1000，记 warning `"仅展示前 1000 个文件"`。

#### 1.5.3 完整真实示例

**源**：`https://github.com/mediaelement/mediaelement-files`（`owner=mediaelement`、`repo=mediaelement-files`、`ref=master`、`path=''`）

**contents API 实际返回的条目**（2026-12-05 核验）

```json
[
  { "name": "AirReview-Landmarks-02-ChasingCorporate.mp3", "type": "file", "size": 5858665 },
  { "name": "README.md",                                 "type": "file", "size": 258 },
  { "name": "big_buck_bunny.jpg",                        "type": "file", "size": 69084 },
  { "name": "big_buck_bunny.mp4",                        "type": "file", "size": 5510872 },
  { "name": "big_buck_bunny.webm",                       "type": "file", "size": 5071076 },
  { "name": "echo-hereweare.jpg",                        "type": "file", "size": 19675 },
  { "name": "echo-hereweare.mp4",                        "type": "file", "size": 5360323 },
  { "name": "echo-hereweare.ogv",                        "type": "file", "size": 5378134 },
  { "name": "echo-hereweare.webm",                       "type": "file", "size": 3389922 },
  { "name": "guqin.flv",                                 "type": "file", "size": 62127124 },
  { "name": "mediaelement.srt",                          "type": "file", "size": 1371 }
]
```

**预期解析结果**

| order | title | url | mimeType | containerFormat | size | status |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | `big buck bunny` | `.../master/big_buck_bunny.mp4` | `video/mp4` | `mp4` | 5510872 | `unknown` |
| 1 | `big buck bunny` | `.../master/big_buck_bunny.webm` | `video/webm` | `webm` | 5071076 | `unknown` |
| 2 | `echo hereweare` | `.../master/echo-hereweare.mp4` | `video/mp4` | `mp4` | 5360323 | `unknown` |
| 3 | `echo hereweare` | `.../master/echo-hereweare.ogv` | `video/ogg` | `ogg` | 5378134 | `unknown` |
| 4 | `echo hereweare` | `.../master/echo-hereweare.webm` | `video/webm` | `webm` | 3389922 | `unknown` |

- `videos.length = 5`
- `rejected = []`
- `warnings = []`
- `lfsSuspects = []`（所有视频文件 size 均 > 1024）
- `Playlist.title = "mediaelement-files"`（目录源用仓库名）
- `ignored`（不计入 `ignoredCount`）：`AirReview-...mp3`、`README.md`、2 个 `.jpg`、`guqin.flv`、`mediaelement.srt`
- `alternatives`：目录中存在 `README.md` → `formatDetector` 会把 `markdown` 列为备选形态（`primary` 仍为 `directory`，因为目录形态优先级最低但 README 中无视频链接；**实际行为**：`detectDirectoryFormat` 发现 `README.md` 存在 → `primary = 'markdown'`，`alternatives = [{format:'directory', ...}]`。若 README 中确有视频链接，则按 Markdown 解析。这是 PRD F-03「JSON > M3U > Markdown > 目录视频」优先级的直接结果。）

> **架构提示**：上例中 `primary` 实为 `markdown`（README.md 存在）。若产品希望「目录中同时有 README 与视频文件时优先展示视频文件」，需在 §2.2 的优先级上调整；**本方案严格按 PRD F-03 执行**（Markdown 优先于目录视频）。

**LFS 示例**（补充）：若目录中存在条目 `{ "name": "movie.mp4", "type": "file", "size": 132 }`，则：
1. 进 `lfsSuspects`。
2. `sourceLoader` 调 `fetchHeadBytes(url, 200)`。
3. 返回内容以 `version https://git-lfs.github.com/spec/v1` 开头 → `status = 'lfs_unavailable'`，`statusReason = "该文件通过 Git LFS 存储，无法直接播放"`。
4. 超出 20 个 suspect 的部分不逐一确认，记 warning `"存在 {n} 个疑似 LFS 文件未逐一确认"`。

---

## 2. 转换规则表

### 2.1 源字段 → 标准字段映射

| 源形态 | 源字段 / 来源 | 标准字段 | 必填 | 归一规则（详见 §2.2） |
| --- | --- | --- | --- | --- |
| JSON | `title` / `name` / `label` | `Video.title` | ❌ | `normalizeTitle`；缺失时 URL 末段文件名兜底 |
| JSON | `url` / `src` / `file` / `link` / `videourl` / `video_url` | `Video.url` | ✅ | `validateMediaUrl`（§2.2.1） |
| JSON | `thumbnail` / `thumb` / `poster` / `cover` / `image` | `Video.thumbnail` | ❌ | `validateMediaUrl`；失败置 `null` + warning |
| JSON | `duration` / `length` / `durationseconds` / `duration_seconds` | `Video.duration` | ❌ | `parseDuration`（§2.2.3） |
| JSON | `tags` / `categories` / `keywords` | `Video.tags` | ❌ | `normalizeTags`（§2.2.4） |
| JSON | `publishedat` / `published_at` / `date` / `created_at` | `Video.publishedAt` | ❌ | `parsePublishedAt`（§2.2.5） |
| JSON | `resolution` / `quality` | `Video.resolution` | ❌ | `parseResolution`（§2.2.6） |
| JSON | `size` / `bytes` / `filesize` | `Video.size` | ❌ | `parseSize`（§2.2.7） |
| JSON | `description` / `desc` / `summary` | `Video.description` | ❌ | `normalizeDescription`（§2.2.8） |
| JSON | `id` / `guid` / `uid` | **不映射** | — | 仅保留在 `RejectedItem.raw` / 诊断信息中 |
| M3U | `#EXTINF` 的 title 部分 | `Video.title` | ❌ | `normalizeTitle` |
| M3U | `#EXTINF` 的 duration | `Video.duration` | ❌ | `parseDuration`（`-1` → `null`） |
| M3U | `#EXT-X-STREAM-INF` 的 `NAME` | `Video.title` | ❌ | 缺省 → URL 末段文件名 |
| M3U | `#EXT-X-STREAM-INF` 的 `RESOLUTION` | `Video.resolution` | ❌ | 形如 `1920x1080` |
| M3U | 媒体 URL 行 | `Video.url` | ✅ | `validateMediaUrl`（含相对路径解析） |
| Markdown | 链接文本 | `Video.title` | ❌ | 裸链接 → URL 末段文件名 |
| Markdown | 链接目标 | `Video.url` | ✅ | `validateMediaUrl`（含相对路径解析） |
| Markdown | 最近标题 | `Video.tags[0]` | ❌ | `section:<标题文本>` |
| 目录 | 文件名（去扩展名） | `Video.title` | ✅ | `_`/`-` → 空格，压缩连续空格 |
| 目录 | `entry.downloadUrl` 或拼接 raw URL | `Video.url` | ✅ | — |
| 目录 | `entry.size` | `Video.size` | ✅ | — |
| 全部 | 源 `SourceRef` | `Video.source` | ✅ | 直接引用（同一对象引用，序列化时完整） |
| 全部 | 源内序号 | `Video.order` | ✅ | 原始 index（不重排） |
| 全部 | 扩展名推断 | `Video.mimeType` / `containerFormat` | ✅ | §2.2.9 |
| 全部 | `sha1(sourceId + "::" + url)` | `Video.id` | ✅ | §2.2.10 |
| 全部 | 初始值 | `Video.status` / `statusReason` | ✅ | `'unknown'` / `null` |

### 2.2 归一化规则详解

#### 2.2.1 URL 规整（`validateMediaUrl`）

**校验链（按顺序，命中即返回）**

| 步骤 | 判定 | 结果 |
| --- | --- | --- |
| 1 | 非 `string` / 空串 / 纯空白 | `reject('empty')` |
| 2 | 长度 > 2048 字符 | `reject('too_long')` |
| 3 | 以 `./`、`../`、`/` 开头，或不含 `://` 且不以 `//` 开头（相对路径） | 有 `baseUrl` → `resolveAgainstBase`；无 `baseUrl` 或越界 → `reject('relative_unresolvable')` |
| 4 | `new URL()` 抛错 | `reject('unparsable')` |
| 5 | 协议 `http:` | 升级为 `https:`，`upgraded = true`，继续 |
| 6 | 协议 `https:` | 继续 |
| 7 | 协议为 `javascript:` / `data:` / `file:` / `blob:` / `vbscript:` / `ftp:` / `magnet:` / `rtmp:` / `rtsp:` / `about:` / `chrome:` 等 | `reject('bad_protocol')` |
| 8 | 主机命中内网黑名单（§2.2.2） | `reject('private_address')` |
| 9 | 通过 | `{ ok:true, url: 规整后的绝对 https URL, upgraded }` |

**规整动作**（通过校验后）
- 移除 URL fragment（`#...`）？**保留**（部分 CDN 用 fragment 做参数），仅记录。
- 移除默认端口 `:443`。
- 规范化百分号编码（`new URL().href` 已处理）。
- **不做**任何其他改写（不删 query、不改大小写、不重排参数）。

#### 2.2.2 内网地址黑名单

| 类型 | 规则 |
| --- | --- |
| IPv4 回环 | `127.0.0.0/8` |
| IPv4 私有 | `10.0.0.0/8`、`172.16.0.0/12`（`172.16.`–`172.31.`）、`192.168.0.0/16` |
| IPv4 链路本地 | `169.254.0.0/16` |
| IPv4 本网络 | `0.0.0.0/8`（**PRD 未列，本方案加强**） |
| IPv6 回环 | `::1`、`::` |
| IPv6 唯一本地 | `fc00::/7`（`fc`/`fd` 开头） |
| IPv6 链路本地 | `fe80::/10`（`fe8`/`fe9`/`fea`/`feb` 开头） |
| IPv4-mapped IPv6 | `::ffff:192.168.1.1` → 按 IPv4 规则递归判定 |
| 主机名 | `localhost`、`*.localhost`、`*.local`、`*.internal`、`metadata.google.internal` |

**完整实现**见 `docs/02-architecture.md` §10.2。

#### 2.2.3 标题兜底（`normalizeTitle`）

```
1. input 为 string → trim → 剔除控制字符（\u0000-\u001F、\u007F）→ 压缩连续空白为单空格
2. input 非 string 或步骤 1 后为空 → fallback：
   a. 从 URL pathname 取末段，去扩展名，decodeURIComponent（失败则不 decode）
   b. `_` 与 `-` → 空格，压缩连续空格，trim
   c. 仍为空 → 取整个 URL
3. 长度 > 200 → 截断到 200（按 Unicode 码点）
4. 返回
```

**示例**

| input | URL | 输出 |
| --- | --- | --- |
| `"  Big Buck Bunny  "` | — | `"Big Buck Bunny"` |
| `undefined` | `https://x/a/big_buck_bunny.mp4` | `"big buck bunny"` |
| `""` | `https://x/a/my-video_01.webm` | `"my video 01"` |
| `null` | `https://x/` | `"https://x/"` |
| `"A\u0000B\u0007C"` | — | `"ABC"` |
| `"很长的标题".repeat(100)` | — | 截断到 200 字符 |
| `12345`（非字符串） | `https://x/a.mp4` | `"a"` |

#### 2.2.4 duration 解析（`parseDuration`）

| 输入 | 输出（秒） | 说明 |
| --- | --- | --- |
| `596` | `596` | 整数直接用 |
| `596.7` | `597` | `Math.round` |
| `-1` | `null` | 未知/直播（M3U 约定） |
| `0` | `0` | 保留（0 秒视频是合法但异常的情况） |
| `86400` | `86400` | 边界值，**保留** |
| `86401` | `null` | > 上限 → `null` + warning |
| `90000` | `null` | 同上 |
| `"01:02:03"` | `3723` | `hh:mm:ss` |
| `"14:35"` | `875` | `mm:ss` |
| `"00:00"` | `0` | — |
| `"9.5"` | `10` | 纯数字字符串 |
| `"abc"` | `null` | + warning |
| `""` | `null` | — |
| `true` / `null` / `undefined` / `{}` / `[]` | `null` | 非数字类型 |
| `NaN` / `Infinity` | `null` | — |
| `"-5"` | `null` | 负数 |

**规则**：`number` → 整数化 → `< 0` → `null`；`> 86400` → `null` + warning。`string` → 匹配 `^(\d+):([0-5]?\d):([0-5]?\d)$` 或 `^([0-5]?\d):([0-5]?\d)$` 或 `^\d+(\.\d+)?$`；不匹配 → `null` + warning。

#### 2.2.5 tags 规整（`normalizeTags`）

```
1. input 非数组 → 包装为单元素数组（string → [string]；其他非数组类型 → []）
2. 逐项：非 string → String(v)；trim；剔除控制字符；空 → 丢弃
3. 每项长度 > 40 → 截断到 40
4. 去重（保留首次出现顺序，大小写敏感）
5. 数量 > 20 → 截断到前 20，truncated = true
6. Markdown 的 sectionTag（若有）作为第 0 个元素插入；若与已有项完全相同则不重复插入
```

**示例**

| 输入 | 输出 | truncated |
| --- | --- | --- |
| `["动画", "  ", "动画"]` | `["动画"]` | false |
| `"单标签"` | `["单标签"]` | false |
| `["a", "a", "A"]` | `["a", "A"]` | false（大小写敏感） |
| `["标签".repeat(20)]` | `["标签"×40字符]` | false |
| `Array(25).fill("x")` → 实际 25 个不同值 | 前 20 个 | **true** |
| `null` / `123` / `{}` | `[]` | false |
| `["sec:动画"]` + sectionTag=`"section:动画"` | `["section:动画", "sec:动画"]` | false |

#### 2.2.6 publishedAt 解析（`parsePublishedAt`）

| 输入 | 输出 | 说明 |
| --- | --- | --- |
| `"2026-12-05"` | `"2026-12-05T00:00:00.000Z"` | 日期型（按 UTC 零点） |
| `"2026-12-05T12:00:00Z"` | `"2026-12-05T12:00:00.000Z"` | — |
| `"2026-12-05T12:00:00+08:00"` | `"2026-12-05T04:00:00.000Z"` | 时区转换 |
| `"2026-12-05 12:00:00"` | `"2026-12-05T12:00:00.000Z"` | 无时区 → 按 UTC |
| `"2026-12-05T12:00:00.123Z"` | `"2026-12-05T12:00:00.123Z"` | 毫秒保留 |
| `"not-a-date"` | `null` | + warning |
| `1733400000000`（时间戳数字） | `null` | v1.0 不支持时间戳 |
| `""` / `null` / `undefined` | `null` | — |
| `"2026-13-45"` | `null` | 非法日期 |

**规则**：`typeof input === 'string'` 且 `Date.parse(input)` 非 `NaN` → `new Date(ms).toISOString()`；否则 `null`。数值型时间戳 v1.0 **不支持**（避免秒/毫秒歧义）。

#### 2.2.7 resolution 解析（`parseResolution`）

| 输入 | 输出 |
| --- | --- |
| `"1280x720"` | `"1280x720"` |
| `"1280X720"` | `"1280x720"`（统一小写 x） |
| `"1920x1080"` | `"1920x1080"` |
| `"720p"` | `null` + warning |
| `"1280*720"` | `null` + warning |
| `"1280 x 720"` | `null` + warning（含空格不匹配） |
| `1280`（数字） | `null` |
| `null` / `undefined` | `null` |

正则：`^\d{2,5}x\d{2,5}$`（先 `toLowerCase()`）。

#### 2.2.8 size 解析（`parseSize`）

| 输入 | 输出 |
| --- | --- |
| `5510872` | `5510872` |
| `5510872.9` | `5510872`（向下取整） |
| `"5510872"` | `5510872` |
| `0` | `0` |
| `-1` | `null` |
| `1e12` | `null`（> 1e11 上限） |
| `"5.5MB"` | `null`（不支持带单位字符串） |
| `null` / `undefined` / `{}` | `null` |

**规则**：整数、`>= 0`、`<= 1e11`；否则 `null`。

#### 2.2.9 description 规整（`normalizeDescription`）

- 非 `string` → `null`
- 剔除控制字符（保留 `\n`，`\n` 序列规整为单个 `\n`）
- `trim()`
- 长度 > 500 → 截断到 500
- **不**做 HTML 转义（React 文本节点自动转义，见架构 §10.3）

#### 2.2.10 mimeType / containerFormat 推断表

**推断依据优先级**：① URL `pathname` 扩展名（大小写不敏感）；② 源中显式提供的 `mimeType` 字段（v1.0 无此字段，仅预留）；③ 兜底 `application/octet-stream` / `unknown`。

| 扩展名 | `mimeType` | `containerFormat` | 桌面可播 | 安卓可播 |
| --- | --- | --- | --- | --- |
| `.mp4` | `video/mp4` | `mp4` | ✅ | ✅ |
| `.m4v` | `video/mp4` | `mp4` | ✅ | ✅ |
| `.webm` | `video/webm` | `webm` | ✅ | ✅ |
| `.ogv` | `video/ogg` | `ogg` | ✅ | ⚠️ 部分 |
| `.ogg` | `video/ogg` | `ogg` | ✅ | ⚠️ 部分 |
| `.mov` | `video/quicktime` | `mov` | ✅ | ⚠️ 部分 |
| `.mkv` | `video/x-matroska` | `mkv` | ⚠️ 取决于编码 | ⚠️ 取决于编码 |
| `.m3u8` | `application/vnd.apple.mpegurl` | `hls` | ✅（hls.js） | ✅（hls.js） |
| `.m3u` | `application/vnd.apple.mpegurl` | `hls` | ✅（hls.js） | ✅（hls.js） |
| 无扩展名 | `application/octet-stream` | `unknown` | ❓ 尝试播放 | ❓ 尝试播放 |
| 其他 | `application/octet-stream` | `unknown` | ❓ | ❓ |

> **注意**：`containerFormat` 与 `mimeType` 是**容器层面**的推断，不代表编码可播性。编码可播性由 `player/formatSupport.ts` + `<video>` 实际 `error` 事件判定（架构 §4.11、§4.12）。
> **`unknown` 不预判禁用**：播放尝试会发起，失败后按 §5.2 判定为 `format_incompatible`。

**扩展名提取规则**：取 `new URL(url).pathname`，取最后一个 `.` 之后的部分（不含 `.`），转小写。若 pathname 无 `.` 或 `.` 在末尾 → 无扩展名。

#### 2.2.11 id 生成算法

```
sourceId  = sha1( owner + "/" + repo + "@" + ref + ":" + path ).slice(0, 16).toLowerCase()
videoId   = sha1( sourceId + "::" + url ).slice(0, 16).toLowerCase()
playlistId = sha1( "playlist::" + sourceId ).slice(0, 16).toLowerCase()
```

| 项 | 规格 |
| --- | --- |
| 哈希算法 | SHA-1（`js-sha1`，UTF-8 编码，输出小写十六进制） |
| 截取 | 前 16 位（64 bit），足够避免 500 条规模碰撞 |
| 大小写 | 恒为小写 |
| 确定性 | 同一输入恒产生同一输出（可跨会话、跨设备稳定） |
| `sourceId` 输入拼接 | `{owner}/{repo}@{ref}:{path}`；`path` 为规范化后的路径（无前导/尾部 `/`，无 `..`） |
| `videoId` 输入拼接 | `{sourceId}::{url}`；`url` 为**归一后**的绝对 https URL |
| `playlistId` 输入拼接 | `playlist::{sourceId}`（与 §14.4 示例一致，区别于 `sourceId`） |

**示例**（SHA-1 已知向量验证：`sha1("abc") = a9993e364706816aba3e25717850c26c9cd0d89d`）

| 输入 | 计算 | 输出 |
| --- | --- | --- |
| `sourceId`: `mediaelement/mediaelement-files@master:` | `sha1("mediaelement/mediaelement-files@master:")` | 取前 16 位 |
| `videoId`: `sourceId` + `::` + `https://raw.githubusercontent.com/mediaelement/mediaelement-files/master/big_buck_bunny.mp4` | `sha1("{sourceId}::https://raw.../big_buck_bunny.mp4")` | 取前 16 位 |

> **去重语义**：同一源内两条 URL 相同 → `videoId` 相同 → 保留首次出现（`order` 较小的），后续记 warning 并丢弃。**不同源的相同 URL** → `sourceId` 不同 → `videoId` 不同 → 视为两个独立视频（符合预期）。

#### 2.2.12 归一化完整流程（伪代码）

```
function normalizeItem(item, ctx):
  warnings = []

  // 1. url（必填）
  urlCheck = validateMediaUrl(item.url, item.baseUrl ?? ctx.baseUrl)
  if !urlCheck.ok:
    return { ok: false, reason: urlReasonToChinese(urlCheck.reason, item.raw), warnings }
  url = urlCheck.url
  if urlCheck.upgraded:
    warnings.push("条目 index={i} 的 url 使用 http 协议，已自动升级为 https")

  // 2. title（兜底）
  title = normalizeTitle(item.title, url)

  // 3. 可选字段
  duration = parseDuration(item.duration)          // 非法 → null + warning
  tags = normalizeTags(item.tags)                  // truncated → warning
  publishedAt = parsePublishedAt(item.publishedAt) // 非法 → null + warning
  resolution = parseResolution(item.resolution)    // 非法 → null + warning
  size = parseSize(item.size)                      // 非法 → null + warning
  description = normalizeDescription(item.description)

  // 4. thumbnail（失败不拒绝）
  thumbCheck = validateMediaUrl(item.thumbnail, ctx.baseUrl)
  thumbnail = thumbCheck.ok ? thumbCheck.url : null
  if item.thumbnail != null && !thumbCheck.ok:
    warnings.push("条目 index={i} 的 thumbnail 无效（{reason}），已忽略")

  // 5. 推断
  mimeType = inferMimeType(url)
  containerFormat = inferContainerFormat(url, mimeType)

  // 6. sectionTag（Markdown）
  if item.sectionTag:
    tags = [item.sectionTag, ...tags.filter(t => t !== item.sectionTag)]

  // 7. id
  id = createVideoId(ctx.source.sourceId, url)

  // 8. 组装
  video = {
    id, title, url, thumbnail, duration,
    source: ctx.source,
    mimeType, resolution, size, tags, publishedAt,
    status: 'unknown', statusReason: null,
    description, containerFormat,
    order: item.index,
  }

  // 9. 二次兜底校验
  v = validateVideo(video)
  if !v.ok:
    return { ok: false, reason: v.reason, warnings }
  return { ok: true, video, warnings }
```

---

## 3. 标准数据格式 JSON Schema

> JSON Schema **Draft 2020-12**（`https://json-schema.org/draft/2020-12/schema`）。
> 与 PRD §5 完全一致；`Video` 为 **16 个字段**（PRD §5.1 表格实际数量，见 §7.2）。

### 3.1 `Video`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://github-video-hub.example/schemas/video.json",
  "title": "Video",
  "description": "标准视频数据模型。16 个字段，字段顺序与 PRD §5.1 表格一致。",
  "type": "object",
  "required": [
    "id", "title", "url", "thumbnail", "duration", "source",
    "mimeType", "resolution", "size", "tags", "publishedAt",
    "status", "statusReason", "description", "containerFormat", "order"
  ],
  "additionalProperties": false,
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^[0-9a-f]{16}$",
      "description": "sha1(sourceId + \"::\" + url) 前 16 位小写十六进制。"
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200,
      "description": "视频标题。缺失时由 URL 末段文件名兜底；已剔除控制字符。"
    },
    "url": {
      "type": "string",
      "format": "uri",
      "pattern": "^https://",
      "maxLength": 2048,
      "description": "视频直链。必须为 https，且不指向内网/回环地址。"
    },
    "thumbnail": {
      "type": ["string", "null"],
      "format": "uri",
      "pattern": "^https://",
      "maxLength": 2048,
      "description": "缩略图地址。无效或缺失时为 null。"
    },
    "duration": {
      "type": ["integer", "null"],
      "minimum": 0,
      "maximum": 86400,
      "description": "时长（秒，整数）。未知、非法或超过 86400 时为 null。"
    },
    "source": {
      "$ref": "https://github-video-hub.example/schemas/source-ref.json",
      "description": "所属源的描述信息。"
    },
    "mimeType": {
      "type": "string",
      "enum": [
        "video/mp4",
        "video/webm",
        "video/ogg",
        "video/quicktime",
        "video/x-matroska",
        "application/vnd.apple.mpegurl",
        "application/x-mpegurl",
        "application/octet-stream"
      ],
      "description": "MIME 类型。由 URL 扩展名推断；未知为 application/octet-stream。"
    },
    "resolution": {
      "type": ["string", "null"],
      "pattern": "^\\d{2,5}x\\d{2,5}$",
      "description": "分辨率，形如 1920x1080（小写 x）。未知为 null。"
    },
    "size": {
      "type": ["integer", "null"],
      "minimum": 0,
      "maximum": 100000000000,
      "description": "文件字节数。未知为 null。"
    },
    "tags": {
      "type": "array",
      "maxItems": 20,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 40
      },
      "description": "标签。已去重、已截断到 20 项、每项截断到 40 字符。Markdown 源的标题分组以 \"section:<标题>\" 形式作为首项。"
    },
    "publishedAt": {
      "type": ["string", "null"],
      "format": "date-time",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{3})?Z$",
      "description": "发布时间，ISO 8601 UTC。无法解析时为 null。"
    },
    "status": {
      "type": "string",
      "enum": [
        "unknown",
        "playable",
        "link_broken",
        "format_incompatible",
        "cors_blocked",
        "lfs_unavailable"
      ],
      "description": "播放状态。初始为 unknown；由播放尝试或探测更新。"
    },
    "statusReason": {
      "type": ["string", "null"],
      "maxLength": 200,
      "description": "状态的中文可读原因。status 为 unknown 或 playable 时为 null。"
    },
    "description": {
      "type": ["string", "null"],
      "maxLength": 500,
      "description": "视频简介。已剔除控制字符并截断到 500 字符。"
    },
    "containerFormat": {
      "type": "string",
      "enum": ["mp4", "webm", "ogg", "mov", "mkv", "hls", "unknown"],
      "description": "容器格式。由 URL 扩展名推断。"
    },
    "order": {
      "type": "integer",
      "minimum": 0,
      "description": "源内原始序号（从 0 开始）。被拒绝与被去重的条目仍占用序号，故 order 可能不连续。"
    }
  }
}
```

### 3.2 `Playlist`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://github-video-hub.example/schemas/playlist.json",
  "title": "Playlist",
  "description": "标准播放列表数据模型。8 个字段，与 PRD §5.2 一致。",
  "type": "object",
  "required": [
    "id", "title", "source", "videos", "videoCount",
    "fetchedAt", "rejected", "warnings", "schemaVersion"
  ],
  "additionalProperties": false,
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^[0-9a-f]{16}$",
      "description": "sha1(\"playlist::\" + sourceId) 前 16 位小写十六进制。"
    },
    "title": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200,
      "description": "播放列表标题。优先级：源内顶层 title/name > 仓库名 > \"未命名播放列表\"。"
    },
    "source": {
      "$ref": "https://github-video-hub.example/schemas/source-ref.json"
    },
    "videos": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "$ref": "https://github-video-hub.example/schemas/video.json"
      },
      "description": "按 order 升序排列。已去重。"
    },
    "videoCount": {
      "type": "integer",
      "minimum": 0,
      "maximum": 1000,
      "description": "videos.length 的冗余字段，便于快速展示。"
    },
    "fetchedAt": {
      "type": "string",
      "format": "date-time",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{3})?Z$",
      "description": "源内容拉取时间，ISO 8601 UTC。"
    },
    "rejected": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "$ref": "https://github-video-hub.example/schemas/rejected-item.json"
      },
      "description": "被拒绝的条目明细。"
    },
    "warnings": {
      "type": "array",
      "maxItems": 50,
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      },
      "description": "需告知用户的警告。已截断到 50 条，每条 ≤200 字符。"
    },
    "schemaVersion": {
      "type": "string",
      "const": "1.0",
      "description": "数据格式版本号。v1.0 固定为 \"1.0\"。演进策略见 §6。"
    }
  }
}
```

### 3.3 `SourceRef`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://github-video-hub.example/schemas/source-ref.json",
  "title": "SourceRef",
  "description": "源描述信息。11 个字段，与 PRD §5.3 一致。",
  "type": "object",
  "required": [
    "sourceId", "owner", "repo", "ref", "path",
    "kind", "format", "rawUrl", "input", "addedAt", "isSample"
  ],
  "additionalProperties": false,
  "properties": {
    "sourceId": {
      "type": "string",
      "pattern": "^[0-9a-f]{16}$",
      "description": "sha1(\"{owner}/{repo}@{ref}:{path}\") 前 16 位小写十六进制。同一 GitHub 位置恒定。"
    },
    "owner": {
      "type": "string",
      "pattern": "^[A-Za-z0-9._-]{1,100}$",
      "description": "仓库所有者（用户或组织）。"
    },
    "repo": {
      "type": "string",
      "pattern": "^[A-Za-z0-9._-]{1,100}$",
      "description": "仓库名。"
    },
    "ref": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200,
      "pattern": "^[^\\s]+$",
      "description": "分支 / 标签 / 提交 SHA。缺省为 \"HEAD\"。可含斜杠（如 feature/x）。"
    },
    "path": {
      "type": "string",
      "maxLength": 1024,
      "pattern": "^(?!/)(?!.*(?:^|/)\\.\\.(?:/|$)).*$",
      "description": "仓库内路径。已去前导/尾部斜杠，不含 .. 段。目录源可为空字符串。"
    },
    "kind": {
      "type": "string",
      "enum": ["file", "directory"],
      "description": "源类型：单个文件 / 目录。"
    },
    "format": {
      "type": "string",
      "enum": ["json", "m3u", "markdown", "directory", "unknown"],
      "description": "源配置形态。unknown 表示形态未识别（此时源通常已失败）。"
    },
    "rawUrl": {
      "type": ["string", "null"],
      "format": "uri",
      "pattern": "^https://raw\\.githubusercontent\\.com/",
      "maxLength": 2048,
      "description": "raw 直链。kind 为 directory 时为 null。"
    },
    "input": {
      "type": "string",
      "maxLength": 2048,
      "description": "用户原始输入（已 trim），用于回显与诊断。"
    },
    "addedAt": {
      "type": "string",
      "format": "date-time",
      "pattern": "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{3})?Z$",
      "description": "加入源列表的时间，ISO 8601 UTC。"
    },
    "isSample": {
      "type": "boolean",
      "description": "是否为内置示例源。示例源不占用 20 个源的配额。"
    }
  }
}
```

### 3.4 `RejectedItem`

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://github-video-hub.example/schemas/rejected-item.json",
  "title": "RejectedItem",
  "description": "被拒绝的单个条目。3 个字段，与 PRD §5.4 一致。",
  "type": "object",
  "required": ["index", "reason", "raw"],
  "additionalProperties": false,
  "properties": {
    "index": {
      "type": "integer",
      "minimum": 0,
      "description": "该条目在源中的原始序号（从 0 开始）。"
    },
    "reason": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300,
      "description": "用户可读的中文拒绝原因。需指明原始字段名（如「缺少必填字段 url（原始字段：title/thumbnail/duration）」）。"
    },
    "raw": {
      "description": "该条目的原始内容，类型不限（对象 / 字符串 / 数字 / null / 数组）。用于「查看详情」与诊断。",
      "type": ["object", "array", "string", "number", "boolean", "null"]
    }
  }
}
```

### 3.5 枚举值汇总

| 枚举 | 值 | 数量 |
| --- | --- | --- |
| `VideoStatus` | `unknown` / `playable` / `link_broken` / `format_incompatible` / `cors_blocked` / `lfs_unavailable` | 6 |
| `ContainerFormat` | `mp4` / `webm` / `ogg` / `mov` / `mkv` / `hls` / `unknown` | 7 |
| `MimeType` | `video/mp4` / `video/webm` / `video/ogg` / `video/quicktime` / `video/x-matroska` / `application/vnd.apple.mpegurl` / `application/x-mpegurl` / `application/octet-stream` | 8 |
| `SourceKind` | `file` / `directory` | 2 |
| `SourceFormat` | `json` / `m3u` / `markdown` / `directory` / `unknown` | 5 |

### 3.6 状态机（`status`）

```
                    ┌──────────────────────────────────────────┐
                    │                                          │
   播放尝试          ▼                                          │ 用户「重试」
  ─────────▶  unknown ──loadedmetadata/playing──▶ playable      │
                    │                                          │
                    ├─ 探测 404/403/410 ──────▶ link_broken ────┤
                    ├─ 探测 CORS 阻断 ────────▶ cors_blocked ──┤
                    ├─ SRC_NOT_SUPPORTED ────▶ format_incompatible ─┤
                    ├─ LFS 指针文件 ─────────▶ lfs_unavailable ─────┤
                    │                                          │
                    └──────────────────────────────────────────┘
   源重新加载成功 → 该源所有视频 status 重置为 unknown
```

**转换合法性约束**

| 从 | 到 | 允许 | 触发 |
| --- | --- | --- | --- |
| `unknown` | 任意 | ✅ | 播放尝试 / 探测 |
| 任意失败态 | `unknown` | ✅ | 用户「重试」/ 源重新加载 |
| `playable` | 任意失败态 | ✅ | 播放中出错（网络中断、CDN 失效） |
| `playable` | `playable` | ✅ | 再次播放 |
| 失败态 → 失败态（不同类型） | ✅ | 重新探测后判定变化 |
| 失败态 → `playable` | ✅ | 用户「重试」成功 |
| `unknown` → `unknown` | ✅ | 无变化（静默） |

**约束**：v1.0 不持久化 `status`（刷新页面后全部回到 `unknown`），因此不存在「跨会话状态一致」问题。

---

## 4. TypeScript 类型定义（`src/domain/types.ts` 完整草案）

```ts
/**
 * GitHub Video Hub — 领域类型定义
 *
 * 本文件是全应用唯一的业务类型定义处（架构 §13.3）。
 * 与 docs/03-data-format.md §3 的 JSON Schema 严格一一对应。
 *
 * 约定：
 * - 不使用 enum，一律用字符串字面量联合类型（便于 tree-shake 与 JSON 序列化）
 * - 可空字段一律用 `| null`（不使用 `?:` 可选属性），保证序列化结构稳定
 * - 所有时间字段为 ISO 8601 UTC 字符串
 * - 所有 ID 为 16 位小写十六进制字符串
 */

// ════════════════════════════════════════════════════════════════
// 1. 枚举（字符串字面量联合）
// ════════════════════════════════════════════════════════════════

/** 播放状态（6 值）。状态机见 docs/03-data-format.md §3.6 */
export type VideoStatus =
  | 'unknown'
  | 'playable'
  | 'link_broken'
  | 'format_incompatible'
  | 'cors_blocked'
  | 'lfs_unavailable';

/** 容器格式（7 值） */
export type ContainerFormat = 'mp4' | 'webm' | 'ogg' | 'mov' | 'mkv' | 'hls' | 'unknown';

/** MIME 类型（8 值） */
export type MimeType =
  | 'video/mp4'
  | 'video/webm'
  | 'video/ogg'
  | 'video/quicktime'
  | 'video/x-matroska'
  | 'application/vnd.apple.mpegurl'
  | 'application/x-mpegurl'
  | 'application/octet-stream';

/** 源类型（2 值） */
export type SourceKind = 'file' | 'directory';

/** 源配置形态（5 值） */
export type SourceFormat = 'json' | 'm3u' | 'markdown' | 'directory' | 'unknown';

/** 播放倍速档位 */
export type PlaybackRate = 0.5 | 0.75 | 1 | 1.25 | 1.5 | 2;

/** 时长筛选区间键 */
export type DurationRangeKey = 'all' | 'lt1m' | '1to5m' | '5to20m' | 'gt20m';

/** 状态筛选键 */
export type StatusFilterKey = 'all' | 'playable_only' | 'broken_only';

/** 格式筛选键 */
export type FormatFilterKey = 'mp4' | 'webm' | 'hls' | 'other';

/** 应用视图 */
export type AppView = 'list' | 'sources' | 'me' | 'player';

/** 源加载状态 */
export type SourceLoadStatus = 'idle' | 'loading' | 'success' | 'error';

/** 列表呈现模式（安卓端可切换） */
export type ListMode = 'grid' | 'list';

/** 输入形态（仅用于 F-01 解析与日志） */
export type InputShape = 'shorthand' | 'raw' | 'blob' | 'tree' | 'repo-home' | 'invalid';

/** 播放策略 */
export type PlaybackStrategy = 'native' | 'hlsjs' | 'none';

/** 探测结果 */
export type ProbeOutcome =
  | 'reachable'
  | 'not_found'
  | 'forbidden'
  | 'cors_blocked'
  | 'offline'
  | 'timeout'
  | 'lfs_pointer';

/** URL 拒绝原因 */
export type UrlRejectReason =
  | 'empty'
  | 'too_long'
  | 'unparsable'
  | 'bad_protocol'
  | 'private_address'
  | 'not_allowed_host'
  | 'relative_unresolvable';

/** Markdown 链接候选类型 */
export type MarkdownLinkKind = 'inline' | 'bare' | 'angle' | 'video-tag' | 'source-tag';

/** 错误码（21 个：E-00 兜底 + E-01~E-20） */
export type ErrorCode =
  | 'GVH-E-00'
  | 'GVH-E-01'
  | 'GVH-E-02'
  | 'GVH-E-03'
  | 'GVH-E-04'
  | 'GVH-E-05'
  | 'GVH-E-06'
  | 'GVH-E-07'
  | 'GVH-E-08'
  | 'GVH-E-09'
  | 'GVH-E-10'
  | 'GVH-E-11'
  | 'GVH-E-12'
  | 'GVH-E-13'
  | 'GVH-E-14'
  | 'GVH-E-15'
  | 'GVH-E-16'
  | 'GVH-E-17'
  | 'GVH-E-18'
  | 'GVH-E-19'
  | 'GVH-E-20';

/** 错误可执行动作 */
export type ErrorAction =
  | 'retry'
  | 'copy_url'
  | 'copy_source_url'
  | 'delete_source'
  | 'view_detail'
  | 'view_rejected'
  | 'load_sample'
  | 'manage_sources'
  | 'copy_diagnostic'
  | 'dismiss'
  | 'check_link'
  | 'view_supported_formats';

/** 错误严重级别 */
export type ErrorSeverity = 'info' | 'warning' | 'error';

/** 错误呈现方式 */
export type ErrorPresentation = 'toast' | 'inline' | 'badge' | 'dialog' | 'none';

// ════════════════════════════════════════════════════════════════
// 2. 标准数据模型（PRD §5）
// ════════════════════════════════════════════════════════════════

/**
 * 源描述信息（11 个字段）。
 * `sourceId` 为 `{owner}/{repo}@{ref}:{path}` 的 16 位稳定哈希。
 */
export interface SourceRef {
  /** sha1("{owner}/{repo}@{ref}:{path}") 前 16 位小写十六进制 */
  sourceId: string;
  /** 仓库所有者，匹配 ^[A-Za-z0-9._-]{1,100}$ */
  owner: string;
  /** 仓库名，匹配 ^[A-Za-z0-9._-]{1,100}$ */
  repo: string;
  /** 分支 / 标签 / SHA；缺省 "HEAD"；可含斜杠 */
  ref: string;
  /** 仓库内路径；已规范化；目录源可为空字符串 */
  path: string;
  /** 源类型 */
  kind: SourceKind;
  /** 源配置形态 */
  format: SourceFormat;
  /** raw 直链；kind === 'directory' 时为 null */
  rawUrl: string | null;
  /** 用户原始输入（已 trim） */
  input: string;
  /** 加入时间，ISO 8601 UTC */
  addedAt: string;
  /** 是否为内置示例源（不占 20 配额） */
  isSample: boolean;
}

/**
 * 标准视频数据模型（16 个字段）。
 * 字段顺序与 PRD §5.1 表格一致。
 */
export interface Video {
  /** sha1(sourceId + "::" + url) 前 16 位小写十六进制 */
  id: string;
  /** 标题；1~200 字符；已剔除控制字符 */
  title: string;
  /** 视频直链；https；≤2048 字符 */
  url: string;
  /** 缩略图地址；无效或缺失为 null */
  thumbnail: string | null;
  /** 时长（秒，整数）；0~86400；未知为 null */
  duration: number | null;
  /** 所属源 */
  source: SourceRef;
  /** MIME 类型（由扩展名推断） */
  mimeType: MimeType;
  /** 分辨率，形如 "1920x1080"；未知为 null */
  resolution: string | null;
  /** 文件字节数；未知为 null */
  size: number | null;
  /** 标签；已去重；≤20 项；每项 ≤40 字符 */
  tags: string[];
  /** 发布时间，ISO 8601 UTC；无法解析为 null */
  publishedAt: string | null;
  /** 播放状态；初始 unknown */
  status: VideoStatus;
  /** 状态的中文原因；unknown / playable 时为 null */
  statusReason: string | null;
  /** 简介；≤500 字符 */
  description: string | null;
  /** 容器格式（由扩展名推断） */
  containerFormat: ContainerFormat;
  /** 源内原始序号（从 0 开始；被拒绝/去重的条目仍占用序号） */
  order: number;
}

/** 被拒绝的单个条目（3 个字段） */
export interface RejectedItem {
  /** 源内原始序号 */
  index: number;
  /** 用户可读的中文原因；≤300 字符 */
  reason: string;
  /** 原始内容（类型不限） */
  raw: unknown;
}

/** 标准播放列表数据模型（9 个字段） */
export interface Playlist {
  /** sha1("playlist::" + sourceId) 前 16 位小写十六进制 */
  id: string;
  /** 播放列表标题 */
  title: string;
  /** 所属源 */
  source: SourceRef;
  /** 视频列表；按 order 升序；已去重；≤1000 项 */
  videos: Video[];
  /** videos.length 的冗余字段 */
  videoCount: number;
  /** 拉取时间，ISO 8601 UTC */
  fetchedAt: string;
  /** 被拒绝的条目明细 */
  rejected: RejectedItem[];
  /** 警告；≤50 条；每条 ≤200 字符 */
  warnings: string[];
  /** 数据格式版本；v1.0 固定为 "1.0" */
  schemaVersion: '1.0';
}

// ════════════════════════════════════════════════════════════════
// 3. 解析中间结构（parsers → normalizer）
// ════════════════════════════════════════════════════════════════

/** 解析上下文：提供源信息与相对路径解析基地址 */
export interface ParseContext {
  source: SourceRef;
  /** 相对路径解析基地址（源文件 raw URL 去掉末段） */
  baseUrl: string;
}

/** 原始条目：解析器从源中提取、尚未归一化的中间结构 */
export interface RawVideoItem {
  /** 源内原始序号（从 0 开始） */
  index: number;
  /** 原始内容（原样保留，用于 rejected.raw 与诊断） */
  raw: unknown;
  /** 归一前的字段（均可能为 null / 非法值） */
  title: string | null;
  url: string | null;
  thumbnail: string | null;
  duration: unknown;
  tags: unknown;
  publishedAt: unknown;
  resolution: unknown;
  size: unknown;
  description: unknown;
  /** Markdown 标题分组，形如 "section:动画短片"；无标题时为 null */
  sectionTag: string | null;
  /** 覆盖 ctx.baseUrl（用于逐条不同基地址的场景，v1.0 恒等于 ctx.baseUrl） */
  baseUrl: string | null;
}

/** 解析器输出 */
export interface RawParseOutput {
  items: RawVideoItem[];
  /** 解析期产生的警告（与 normalizer 的 warning 合并） */
  warnings: string[];
  /** 被识别为链接但因非视频/图片/引用式而被忽略的数量 */
  ignoredCount: number;
  /** 源内顶层 title / name */
  detectedTitle: string | null;
  /** 整体失败信息（部分失败不设此字段） */
  failure: RawParseFailure | null;
  /** 疑似 Git LFS 指针文件的条目 URL（仅目录源） */
  lfsSuspects: string[];
  /** 被 #EXT-X-KEY 标记为加密的条目 index（M3U） */
  encryptedIndexes: number[];
}

/** 解析期整体失败 */
export interface RawParseFailure {
  code: ErrorCode;
  /** 中文可读原因 */
  detail: string;
}

/** normalizer 输出 */
export interface ParseResult {
  playlist: Playlist;
  videos: Video[];
  rejected: RejectedItem[];
  warnings: string[];
  /** 被忽略的非视频链接数量（不进 Playlist，避免持久化膨胀） */
  ignoredCount: number;
}

// ════════════════════════════════════════════════════════════════
// 4. 基础设施结构
// ════════════════════════════════════════════════════════════════

/** 目录条目（contents API 返回项的精简） */
export interface DirectoryEntry {
  name: string;
  path: string;
  /** 字节数 */
  size: number;
  /** contents API 的 type 字段 */
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  /** contents API 的 download_url；缺失时为 null */
  downloadUrl: string | null;
}

/** 源内容读取结果 */
export interface RawSourceContent {
  sourceId: string;
  /** 响应 Content-Type */
  contentType: string;
  /** 文本内容（仅文本类响应） */
  text: string | null;
  /** 目录条目（仅目录 API 响应） */
  entries: DirectoryEntry[] | null;
  /** 拉取时间，ISO 8601 UTC */
  fetchedAt: string;
  /** 响应体字节数 */
  byteSize: number;
  /** 相对路径解析基地址 */
  baseUrl: string;
}

/** GitHub API 限流信息 */
export interface RateLimitInfo {
  limited: boolean;
  remaining: number | null;
  /** 重置时间，ISO 8601 UTC */
  resetAt: string | null;
}

/** 目录源的可切换形态 */
export interface AlternativeFormat {
  format: SourceFormat;
  /** 触发该形态的条目名（目录源）或路径（文件源） */
  entryName: string;
  rawUrl: string | null;
}

/** 形态识别结果 */
export interface FormatDetection {
  primary: SourceFormat;
  alternatives: AlternativeFormat[];
  /** 用户可读说明 */
  notice: string | null;
}

/** 源输入解析结果（F-01） */
export type ParseInputResult =
  | { ok: true; descriptor: SourceDescriptor }
  | { ok: false; error: AppError };

/** 源描述符：SourceRef + 读取所需的派生信息 */
export interface SourceDescriptor {
  ref: SourceRef;
  /** 规范化后的输入 */
  normalizedInput: string;
  /** raw 直链（文件源） */
  rawUrl: string | null;
  /** contents API 地址（目录源） */
  apiUrl: string | null;
  /** 目录源限流回退时尝试的候选配置文件名 */
  candidateConfigNames: string[];
}

// ════════════════════════════════════════════════════════════════
// 5. 校验结果类型
// ════════════════════════════════════════════════════════════════

/** 通用校验结果（判别联合，替代抛异常） */
export type ValidationResult<T> = { ok: true; value: T } | { ok: false; reason: string };

/** URL 校验结果 */
export interface UrlCheckResult {
  ok: boolean;
  /** 规整后的绝对 https URL；失败为 null */
  url: string | null;
  reason: UrlRejectReason | null;
  /** http → https 升级时为 true */
  upgraded: boolean;
}

// ════════════════════════════════════════════════════════════════
// 6. 搜索与筛选
// ════════════════════════════════════════════════════════════════

/** 搜索结果 */
export interface SearchResult {
  videos: Video[];
  /** 命中数 */
  hitCount: number;
  /** 总数 */
  totalCount: number;
  /** 归一后的查询词（小写、已去空） */
  tokens: string[];
}

/** 搜索索引（预计算，避免重复 toLowerCase） */
export interface SearchIndex {
  /** 与 videos 等长；每项为 `${title}\n${tags.join(' ')}` 的小写形式 */
  haystacks: string[];
}

/** 高亮片段（UI 用 <mark> 渲染，禁止 innerHTML） */
export interface HighlightSegment {
  text: string;
  hit: boolean;
}

/** 筛选状态（五维） */
export interface FilterState {
  /** 源 ID 多选；空数组 = 不限 */
  sourceIds: string[];
  /** 标签多选（同一维度内 OR）；空数组 = 不限 */
  tags: string[];
  /** 格式多选；空数组 = 不限 */
  formats: FormatFilterKey[];
  /** 状态；默认 'all' */
  status: StatusFilterKey;
  /** 时长区间；默认 'all' */
  duration: DurationRangeKey;
}

/** 标签选项 */
export interface TagOption {
  tag: string;
  count: number;
}

/** 筛选 chip（可单个移除） */
export interface FilterChip {
  key: string;
  label: string;
  /** 返回移除该条件后的 FilterState */
  onRemove: () => FilterState;
}

// ════════════════════════════════════════════════════════════════
// 7. 播放与格式支持
// ════════════════════════════════════════════════════════════════

/** 格式支持判定结果 */
export interface FormatSupportResult {
  container: ContainerFormat;
  /** 容器层面是否可播（canPlayType !== ''） */
  containerSupported: boolean;
  strategy: PlaybackStrategy;
  /** 已知必然不支持的容器（flv/wmv/avi/rmvb/mpg/ts 等） */
  knownUnsupported: boolean;
  /** E-12 文案中的容器/编码提示片段 */
  codecHint: string;
  /** 建议格式文案 */
  suggestion: string;
}

/** 编码级能力（仅用于生成文案，不用于预判禁用） */
export interface CodecCapability {
  h264: boolean;
  hevc: boolean;
  av1: boolean;
  vp8: boolean;
  vp9: boolean;
  aac: boolean;
  ac3: boolean;
  opus: boolean;
}

/** 探测诊断结果 */
export interface ProbeDiagnosis {
  outcome: ProbeOutcome;
  httpStatus: number | null;
  isLfsPointer: boolean;
  /** 推导出的 status */
  suggestedStatus: VideoStatus;
  /** 推导出的错误码 */
  errorCode: ErrorCode;
  /** 用户可读细节 */
  detail: string;
}

/** 播放器回调 */
export interface PlayerCallbacks {
  onStatusChange: (videoId: string, status: VideoStatus, reason: string | null) => void;
  onError: (videoId: string, error: AppError, resumeTime: number | null) => void;
  onPlaying: (videoId: string) => void;
  onTimeUpdate?: (currentTime: number, duration: number | null) => void;
  onRateChange?: (rate: number) => void;
  onVolumeChange?: (volume: number, muted: boolean) => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
}

/** 播放器控制器 */
export interface PlayerController {
  readonly element: HTMLVideoElement;
  load(video: Video): Promise<void>;
  togglePlay(): void;
  play(): Promise<void>;
  pause(): void;
  seek(seconds: number): void;
  seekBy(deltaSeconds: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  toggleMute(): void;
  setRate(rate: PlaybackRate): void;
  toggleFullscreen(): Promise<void>;
  retry(): Promise<void>;
  getResumeTime(): number | null;
  destroy(): void;
}

/** HLS 句柄 */
export interface HlsHandle {
  destroy(): void;
  lastError: string | null;
}

// ════════════════════════════════════════════════════════════════
// 8. 错误
// ════════════════════════════════════════════════════════════════

/**
 * 应用错误（定义见 src/error/errors.ts，此处仅声明形状以便类型引用）。
 * 实现类为 class AppError extends Error。
 */
export interface AppError {
  readonly code: ErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly httpStatus: number | null;
  readonly context: Readonly<Record<string, unknown>>;
  readonly cause?: unknown;
  toDiagnosticString(env: EnvInfo): string;
}

/** 错误目录条目 */
export interface ErrorSpec {
  code: ErrorCode;
  /** 短标题 */
  title: string;
  /** 文案模板，占位符：{resetTime} {status} {size} {reason} {detail} {count} {total} {container} */
  messageTemplate: string;
  actions: readonly ErrorAction[];
  retryable: boolean;
  /** 是否允许网络层自动重试（仅 GVH-E-01 / GVH-E-02） */
  autoRetry: boolean;
  severity: ErrorSeverity;
  presentation: ErrorPresentation;
}

/** 呈现给用户的错误（已填充占位符） */
export interface PresentedError {
  code: ErrorCode;
  title: string;
  message: string;
  actions: ErrorAction[];
  retryable: boolean;
  severity: ErrorSeverity;
  presentation: ErrorPresentation;
}

// ════════════════════════════════════════════════════════════════
// 9. 状态层
// ════════════════════════════════════════════════════════════════

/** 源条目（store 中的运行时结构） */
export interface SourceEntry {
  source: SourceRef;
  loadStatus: SourceLoadStatus;
  error: AppError | null;
  playlist: Playlist | null;
  videos: Video[];
  /** 限流降级后沿用旧数据时为 true */
  stale: boolean;
  /** 上次成功时间，ISO 8601 UTC */
  lastSuccessAt: string | null;
  /** 目录源检测到的可切换形态 */
  alternatives: AlternativeFormat[];
  /** 用户可读提示（如「已回退为文件直链读取」） */
  notice: string | null;
}

/** status 覆盖（播放/探测结果；不写回 Video 对象） */
export interface StatusOverride {
  status: VideoStatus;
  statusReason: string | null;
  /** 更新时间，ISO 8601 UTC */
  updatedAt: string;
}

/** Toast 条目 */
export interface Toast {
  id: string;
  presented: PresentedError;
  /** 关联的视频 id（用于播放器错误条的「重试」） */
  videoId?: string;
  createdAt: number;
}

/** 播放器偏好（仅会话内，不持久化） */
export interface PlayerPrefs {
  /** 0~1，默认 1 */
  volume: number;
  /** 默认 false */
  muted: boolean;
  /** 默认 1 */
  rate: PlaybackRate;
}

/** 持久化的 UI 偏好 */
export interface UiPrefs {
  activeSourceId: string | 'ALL' | null;
  listMode: ListMode;
  sidebarCollapsed: boolean;
}

/** 持久化状态读取结果 */
export interface PersistedState {
  sources: SourceRef[];
  ui: UiPrefs;
  storageAvailable: boolean;
  corrupted: boolean;
}

/** 存储操作结果 */
export interface StorageResult {
  ok: boolean;
  error: AppError | null;
}

/** 派生：可见视频（搜索 + 筛选 + status 合并后） */
export interface VisibleVideos {
  videos: Video[];
  hitCount: number;
  totalCount: number;
  allCount: number;
  tokens: string[];
  isEmpty: boolean;
  isFiltered: boolean;
}

/** 派生：计数 */
export interface Counts {
  userSourceCount: number;
  brokenCount: number;
}

// ════════════════════════════════════════════════════════════════
// 10. 环境
// ════════════════════════════════════════════════════════════════

/** 运行环境信息（src/config/env.ts 产出） */
export interface EnvInfo {
  /** 简化 UA，如 "Chrome 130 / Android 14" */
  platform: string;
  /** 浏览器名与版本 */
  browser: string;
  /** 是否安卓 */
  isAndroid: boolean;
  /** 是否 iOS */
  isIOS: boolean;
  /** 是否触摸设备（可为混合设备） */
  isTouch: boolean;
  /** navigator.onLine */
  online: boolean;
  /** 用户是否开启「减少动态效果」 */
  reducedMotion: boolean;
  /** 是否支持 100dvh */
  supportsDvh: boolean;
}

/** 断点信息（src/hooks/useBreakpoint.ts 产出） */
export interface BreakpointInfo {
  /** 当前断点名；< 360px 时为 'base' */
  name: 'base' | 'xs' | 'sm' | 'md' | 'lg';
  /** 视口宽度（px） */
  width: number;
  /** 视口高度（px） */
  height: number;
  /** width >= 900 */
  isDesktop: boolean;
  /** width < 900 */
  isMobile: boolean;
  /** height < 480（安卓横屏） */
  isShortViewport: boolean;
  /** 是否横屏 */
  isLandscape: boolean;
}

// ════════════════════════════════════════════════════════════════
// 11. 常量值列表（as const，供运行时遍历与单测断言）
// ════════════════════════════════════════════════════════════════

export const VIDEO_STATUSES = [
  'unknown',
  'playable',
  'link_broken',
  'format_incompatible',
  'cors_blocked',
  'lfs_unavailable',
] as const satisfies readonly VideoStatus[];

export const CONTAINER_FORMATS = [
  'mp4',
  'webm',
  'ogg',
  'mov',
  'mkv',
  'hls',
  'unknown',
] as const satisfies readonly ContainerFormat[];

export const MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/quicktime',
  'video/x-matroska',
  'application/vnd.apple.mpegurl',
  'application/x-mpegurl',
  'application/octet-stream',
] as const satisfies readonly MimeType[];

export const SOURCE_KINDS = ['file', 'directory'] as const satisfies readonly SourceKind[];

export const SOURCE_FORMATS = [
  'json',
  'm3u',
  'markdown',
  'directory',
  'unknown',
] as const satisfies readonly SourceFormat[];

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2] as const satisfies readonly PlaybackRate[];

/** 失败态集合（筛选「仅失效」与计数用） */
export const BROKEN_STATUSES = [
  'link_broken',
  'format_incompatible',
  'cors_blocked',
  'lfs_unavailable',
] as const satisfies readonly VideoStatus[];

/** 可播态集合（筛选「仅可播放」用；含 unknown） */
export const PLAYABLE_STATUSES = ['playable', 'unknown'] as const satisfies readonly VideoStatus[];

/** 视频文件扩展名白名单（目录源） */
export const VIDEO_EXTENSIONS = [
  '.mp4',
  '.webm',
  '.m4v',
  '.mov',
  '.ogv',
  '.mkv',
] as const;

/** 播放列表扩展名（formatDetector 与 isLikelyVideoUrl 用） */
export const PLAYLIST_EXTENSIONS = ['.m3u', '.m3u8'] as const;

/** 配置文件扩展名（formatDetector 用） */
export const CONFIG_EXTENSIONS = ['.json', '.m3u', '.m3u8', '.md', '.markdown'] as const;

/** 目录源限流回退时尝试的候选配置文件名（按优先级） */
export const CANDIDATE_CONFIG_NAMES = [
  'playlist.json',
  'index.json',
  'videos.json',
  'playlist.m3u',
  'playlist.m3u8',
  'index.m3u8',
  'README.md',
  'readme.md',
] as const;

/** LFS 指针文件的字节数上限 */
export const LFS_POINTER_MAX_BYTES = 1024;

/** LFS 指针文件的识别前缀 */
export const LFS_POINTER_PREFIX = 'version https://git-lfs.github.com/spec/v1';
```

---

## 5. 校验规则与拒绝策略

### 5.1 三级处置原则

| 级别 | 处置 | 结果 | 判定条件 |
| --- | --- | --- | --- |
| **L1 条目拒绝** | 进 `rejected[]` | 源仍成功 | 条目本身无法成为合法 `Video`（缺 url、url 非法、条目非对象等） |
| **L2 警告** | 进 `warnings[]` | 源仍成功，条目可能仍被接受 | 条目可接受但需告知用户（http 升级、字段非法被置 null、重复被丢弃、忽略指令等） |
| **L3 源失败** | 整个源失败，抛 `AppError` | 无播放列表 | 源文件不可读、不可解析、形态未知、全部条目被拒、加密流 |

**核心原则（PRD §8.2.1）**：局部问题不升级为整体失败。**单项失败绝不抛异常**，一律进 `rejected`。

### 5.2 `rejected[]` 判定清单（条目级拒绝）

| # | 场景 | `reason` 文案（中文，含原始字段提示） | 适用形态 |
| --- | --- | --- | --- |
| R-01 | 条目不是对象（string / number / boolean / null / array） | `条目不是对象（实际类型：{type}）` | JSON |
| R-02 | 缺少 `url`（所有别名均未命中） | `缺少必填字段 url（原始字段：{前 5 个原始键名，用 / 连接}）` | JSON / Markdown |
| R-03 | `url` 为空串 / 纯空白 / 非字符串 | `缺少必填字段 url（原始字段：{...}）` | 全部 |
| R-04 | `url` 长度 > 2048 | `url 过长（{n} 字符，上限 2048）` | 全部 |
| R-05 | `url` 不可解析 | `url 不是合法的地址（原始值：{截断到 80 字符}）` | 全部 |
| R-06 | `url` 协议非法 | `url 协议不受支持（{protocol}），仅允许 https` | 全部 |
| R-07 | `url` 指向内网/回环地址 | `url 指向不允许的内网地址（{host}）` | 全部 |
| R-08 | `url` 为相对路径且无法解析（无 baseUrl） | `url 为相对路径且无法基于源地址解析（原始值：{截断到 80 字符}）` | M3U / Markdown / JSON |
| R-09 | `url` 相对路径越出仓库根 | `url 为相对路径且无法基于源地址解析（原始值：{...}）` | M3U / Markdown / JSON |
| R-10 | M3U：`#EXTINF` 后缺少 URL 行 | `#EXTINF 后缺少 URL 行` | M3U |
| R-11 | M3U：URL 行为空 | `#EXTINF 后的 URL 行为空` | M3U |
| R-12 | M3U：条目被 `#EXT-X-KEY` 标记为加密 | `加密 HLS 流（#EXT-X-KEY），暂不支持` | M3U |
| R-13 | 二次兜底校验失败（`validateVideo`） | `字段校验失败：{reason}` | 全部 |

**`raw` 字段的保留规则**：完整保留原始条目（JSON 为解析后的对象/值；M3U 为 `{ extinf?: string, url?: string }` 合成对象；Markdown 为 `{ kind, title, url, line }`；目录为 `{ name, path, size }`）。`raw` 的序列化大小上限 4KB，超出则截断为字符串 `"{原始内容过大，已截断}"`（防止 localStorage 或诊断信息膨胀）。

**`rejected` 数量上限**：1000 条（与源条目上限一致）。超出时只保留前 1000 条，并记 warning `"被拒绝的条目过多，仅保留前 1000 条明细"`。

### 5.3 `warnings[]` 判定清单（源仍成功）

| # | 场景 | warning 文案 | 适用形态 |
| --- | --- | --- | --- |
| W-01 | `url` 从 http 升级为 https | `条目 index={i} 的 url 使用 http 协议，已自动升级为 https` | 全部 |
| W-02 | `duration` 非法（非数字/格式错误） | `条目 index={i} 的 duration 无法解析（原始值：{截断}），已置为未知` | 全部 |
| W-03 | `duration` > 86400 | `条目 index={i} 的 duration 超过 24 小时（{n} 秒），已置为未知` | 全部 |
| W-04 | `duration` < 0（JSON 源，非 -1 的负数） | `条目 index={i} 的 duration 为负数，已置为未知` | JSON |
| W-05 | `tags` 被截断（> 20 项） | `条目 index={i} 的 tags 超过 20 个，已截断` | 全部 |
| W-06 | `tags` 单项被截断（> 40 字符） | `条目 index={i} 存在超过 40 字符的标签，已截断` | 全部 |
| W-07 | `publishedAt` 无法解析 | `条目 index={i} 的 publishedAt 无法解析（原始值：{截断}），已忽略` | 全部 |
| W-08 | `resolution` 格式不匹配 | `条目 index={i} 的 resolution 格式不正确（原始值：{截断}），已忽略` | 全部 |
| W-09 | `size` 非法 | `条目 index={i} 的 size 无效（原始值：{截断}），已忽略` | 全部 |
| W-10 | `thumbnail` 校验失败 | `条目 index={i} 的 thumbnail 无效（{reason}），已忽略` | 全部 |
| W-11 | 同一标准字段的多个别名同时存在 | `条目 index={i} 同时存在 url 与 src，已采用 url` | JSON |
| W-12 | URL 重复被去重 | `条目 index={i} 与 index={j} 的 URL 重复，已去重` | 全部 |
| W-13 | 未识别字段数 > 20 | `条目 index={i} 含有 {n} 个未识别字段，已忽略` | JSON |
| W-14 | 源配置为单个视频对象（非数组） | `源配置为单个视频对象，已按单项播放列表处理` | JSON |
| W-15 | M3U 缺少 `#EXTM3U` 首行 | `缺少 #EXTM3U 首行，已按宽松模式解析` | M3U |
| W-16 | M3U 含未知指令 | `忽略未知指令 {name}`（同名只记 1 次） | M3U |
| W-17 | M3U 含 `#EXT-X-MEDIA` | `忽略指令 #EXT-X-MEDIA（v1.0 不支持外挂字幕/多音轨）` | M3U |
| W-18 | M3U 含 `#EXT-X-KEY`（混合场景） | `播放列表包含加密流，已跳过 {n} 个加密条目` | M3U |
| W-19 | Markdown 含引用式链接 | `不支持引用式链接，已忽略 {n} 处` | Markdown |
| W-20 | Markdown 忽略非视频链接 | `忽略非视频链接：{url 截断到 80}`（最多 20 条） | Markdown |
| W-21 | 目录条目数被截断 | `仅展示前 1000 个文件` | 目录 |
| W-22 | 目录含子目录 | `子目录未扫描` | 目录 |
| W-23 | LFS 疑似文件超过 20 个未逐一确认 | `存在 {n} 个疑似 LFS 文件未逐一确认` | 目录 |
| W-24 | 限流回退为 raw 读取 | `GitHub 访问受限，已回退为文件直链读取` | 目录 |
| W-25 | 沿用上次成功结果 | `数据可能已过期` | 目录 |
| W-26 | 检测到多种源形态 | `检测到多种源形态，已按优先级选择 {primary}，可手动切换` | 目录 |
| W-27 | `rejected` 明细被截断 | `被拒绝的条目过多，仅保留前 1000 条明细` | 全部 |
| W-28 | `warnings` 被截断 | `警告过多，仅保留前 50 条` | 全部 |

**`warnings` 约束**：最多 50 条；每条 ≤200 字符（超出截断）；超出 50 条时追加 W-28。

### 5.4 源失败（整体失败）判定清单

| # | 场景 | 错误码 | 用户文案（模板） | 回退行为 |
| --- | --- | --- | --- | --- |
| F-01 | 输入为空 / 非 GitHub 域名 / 非法协议 | `GVH-E-20` | 见 §5.5 变体 | 不发起请求；输入框错误态 |
| F-02 | 网络不可用 | `GVH-E-01` | `网络不可用，请检查网络连接后重试` | 自动重试 1 次；仍失败 → 错误态 + 「重试」 |
| F-03 | 加载超时（10s） | `GVH-E-02` | `加载超时，请稍后重试` | 自动重试 1 次 |
| F-04 | GitHub API 限流（403 + remaining=0） | `GVH-E-03` | `GitHub 访问次数已达上限（每小时 60 次），请在 {resetTime} 后重试，或改用文件直链` | raw 候选文件回退 → 沿用上次结果（`stale`）→ 错误态 |
| F-05 | 404 仓库/路径不存在 | `GVH-E-04` | `找不到该仓库或路径，请确认链接是否正确、仓库是否为公开` | 不降级；错误态 + 「重试 / 删除源 / 检查链接」 |
| F-06 | 401 私有仓库 | `GVH-E-05` | `该仓库为私有或需要登录，本应用仅支持公开仓库` | 不降级；**不提供重试**；仅「删除源」 |
| F-07 | JSON 解析失败 | `GVH-E-06` | `配置文件不是合法的 JSON：{detail}`（含行列） | 目录源 → 回退尝试 alternatives；文件源 → 错误态 |
| F-08 | JSON 顶层结构不支持 | `GVH-E-06` | `JSON 顶层结构不受支持：需要数组，或包含 videos / items / entries 数组的对象` | 同上 |
| F-09 | M3U 语法错误导致提取 0 条 | `GVH-E-08` | `播放列表格式有误：{detail}` | 目录源 → 回退其他形态 |
| F-10 | 全部条目为加密流 | `GVH-E-09` | `该播放列表为加密流，暂不支持播放` | 不降级 |
| F-11 | 配置文件 > 5MB | `GVH-E-14` | `配置文件过大（{size}MB），上限为 5MB` | 不降级；仅「删除源」 |
| F-12 | 目录中无任何可解析形态 | `GVH-E-16` | `未找到可播放的视频` | 错误态 + 「加载内置示例源」 |
| F-13 | 全部条目被拒绝（`videos.length === 0` 且 `items.length > 0`） | `GVH-E-16` | `未找到可播放的视频`（详情列出前 5 条 rejected 原因） | 错误态 + 「查看被跳过的条目」+「加载内置示例源」 |
| F-14 | 文件不是受支持的配置格式（文本判定失败） | `GVH-E-20` | `该文件不是受支持的配置格式` | 不降级 |
| F-15 | 源数量已达 20 上限 | `GVH-E-17` | `最多保存 20 个源，请先删除不需要的源` | 不新增；提示 + 「管理源」 |
| F-16 | 源已存在（`sourceId` 相同） | `GVH-E-18` | `该源已添加` | 不新增；**自动切换到已有源** |
| F-17 | localStorage 不可用/损坏/配额满 | `GVH-E-19` | `本地存储不可用，源列表仅在本次会话有效` | 降级为内存态；不阻断使用 |

### 5.5 `GVH-E-20` 的三个上下文变体

| `context.variant` | 触发条件 | 文案 |
| --- | --- | --- |
| `empty` | 输入为空 / 纯空白 | `请输入 GitHub 仓库地址或文件链接` |
| `bad_host` | 主机不在白名单 | `仅支持 GitHub（github.com / raw.githubusercontent.com）上的公开视频源配置` |
| `bad_protocol` | 协议非 https | `仅支持 https 链接`（输入框错误态，**不发起请求**） |
| `unsupported_file` | 文件不是受支持的配置格式 | `该文件不是受支持的配置格式` |
| `bad_path` | `owner`/`repo` 命名不合法，或 `path` 含 `..` | `链接格式不正确，请检查仓库名与路径` |

### 5.6 判定优先级（同一源内）

```
1. 输入校验（F-01）           → 失败即返回，不发起请求
2. 读取（F-02~F-06、F-11）    → 失败按 §5.4 回退；回退成功则继续
3. 形态识别（F-12、F-14）      → 失败即返回
4. 解析（F-07~F-10）          → 失败按 §5.4 回退；回退成功则继续
5. 归一（逐条目）
   ├─ L1 条目拒绝 → rejected[]
   ├─ L2 警告     → warnings[]
   └─ 接受        → videos[]
6. 汇总判定
   ├─ videos.length === 0 && items.length > 0  → F-13（GVH-E-16）
   ├─ videos.length === 0 && items.length === 0 → F-12（GVH-E-16）
   └─ videos.length > 0                        → 源成功
7. rejected.length > 0 → 追加 GVH-E-07 提示（Toast，不置失败）
```

### 5.7 源成功时的错误提示（`GVH-E-07`）

源成功但 `rejected.length > 0` 时，store 在成功回调中额外推一个 Toast：

```
title:   部分条目被跳过
message: 共 {total} 个视频，其中 {count} 个因配置不完整被跳过
actions: view_rejected
```

其中 `{total} = videos.length + rejected.length`，`{count} = rejected.length`。动作 `view_rejected` 打开「被跳过的条目」详情列表（展示 `index` + `reason` + `raw` 的截断 JSON）。

---

## 6. `schemaVersion` 版本演进策略

### 6.1 版本号语义

`schemaVersion` 采用 `<major>.<minor>` 两段式字符串，当前为 `"1.0"`。

| 变更类型 | 版本变化 | 兼容策略 |
| --- | --- | --- |
| 新增**可选**字段 | minor +1（`1.0` → `1.1`） | **向后兼容**：旧数据缺少该字段时使用默认值 |
| 新增枚举值（`status`/`containerFormat`/`mimeType`/`SourceFormat`） | minor +1 | **向后兼容**：旧数据仍有效；新值只出现在新版本产生的数据中 |
| 放宽字段约束（如 `maxLength` 增大） | minor +1 | **向后兼容** |
| 删除字段 | major +1（`1.x` → `2.0`） | **不兼容**：需迁移函数 |
| 修改字段类型 | major +1 | **不兼容**：需迁移函数 |
| 修改字段语义（如 `order` 含义变化） | major +1 | **不兼容**：需迁移函数 |
| 收紧字段约束（如 `maxLength` 减小） | major +1 | **不兼容**：需迁移函数 |
| 新增必填字段 | major +1 | **不兼容**：需迁移函数 |
| 移除枚举值 | major +1 | **不兼容**：需迁移函数 |

### 6.2 读取时的版本处理

```ts
function readPlaylist(json: unknown): Playlist {
  const v = readSchemaVersion(json);           // 缺失 → 视为 "1.0"
  if (v === '1.0') return validatePlaylistV1_0(json);
  if (v === '1.1') return migrateV1_1ToV1_0(validatePlaylistV1_1(json));
  throw new AppError('GVH-E-00', { reason: 'unsupported schemaVersion', version: v });
}
```

| 情况 | 处置 |
| --- | --- |
| `schemaVersion` 缺失 | 视为 `"1.0"`（v1.0 产出的数据始终带该字段，缺失说明数据来源不明） |
| `schemaVersion === "1.0"` | 直接按 v1.0 校验 |
| `schemaVersion` 的 major 与当前一致、minor 更高（如当前 `1.0`，读到 `1.1`） | **忽略未知字段**，按当前版本校验（`additionalProperties` 放宽为 `true`）；记 warning `"数据格式版本 {v} 高于当前应用支持的 {cur}，已忽略未知字段"` |
| `schemaVersion` 的 major 更高（如读到 `2.0`） | 源失败 `GVH-E-00`（文案：「该源使用了更新的数据格式（{v}），请升级应用后重试」） |
| `schemaVersion` 非字符串 / 格式不匹配 `^\d+\.\d+$` | 视为 `"1.0"` + warning |

### 6.3 写入时的版本策略

- **v1.0 始终写入 `schemaVersion: "1.0"`**，不做动态协商。
- 迁移函数命名：`migrateV<from>ToV<to>`（如 `migrateV1_0ToV2_0`），集中放在 `src/domain/migrations.ts`（v1.0 暂不创建此文件）。
- 迁移函数必须是**纯函数**且**幂等**（`migrate(migrate(x)) === migrate(x)`）。

### 6.4 与 localStorage 持久化的关系

| 键 | 是否带 `schemaVersion` | 演进策略 |
| --- | --- | --- |
| `gvh.sources.v1` | ✅（外层对象 `{ version: 1, sources: [...] }`） | 键名已含 `.v1`；结构破坏性变更时改键名为 `gvh.sources.v2`，并在读取时把 `v1` 迁移到 `v2` 后删除旧键 |
| `gvh.ui.v1` | ✅（同上） | 同上 |

**持久化结构**

```json
{
  "version": 1,
  "sources": [ /* SourceRef[] */ ]
}
```

```json
{
  "version": 1,
  "ui": { "activeSourceId": "3b7e1d2c9a4f6058", "listMode": "grid", "sidebarCollapsed": false }
}
```

**读取校验链**

```
1. JSON.parse 失败 → corrupted = true → 重置为空
2. 顶层非对象 / version !== 1 → corrupted = true → 重置为空
3. sources 非数组 → corrupted = true → sources = []
4. 逐项 validateSourceRef → 不合法项丢弃（不进内存，不记 corrupted）
5. ui 字段逐项类型校验 → 不合法项用默认值
```

### 6.5 与 PRD 的关系

- PRD §5.2 规定 `schemaVersion: "1.0"` 为必填字段，§6.3（本节）为其补充演进策略。
- **v1.0 不需要任何迁移代码**（只有 `1.0` 一个版本）。
- 本节的作用是：① 明确 v1.1+ 的兼容边界；② 为 QA 提供「读到未知版本」的测试用例依据；③ 避免工程师在 v1.0 引入不必要的版本协商逻辑。

---

## 7. 一致性核对与已知偏差

### 7.1 与 `docs/02-architecture.md` 的一致性

| 架构文档位置 | 引用本文档 | 一致性 |
| --- | --- | --- |
| §4.8 `domain/schema.ts` | 本文档 §2.2（归一规则） | ✅ 全部函数签名与规则一致 |
| §4.9 `domain/idGenerator.ts` | 本文档 §2.2.11 | ✅ 算法完全一致 |
| §4.10 `domain/normalizer.ts` | 本文档 §2.2.12、§5 | ✅ 流程与判定清单一致 |
| §4.4 `jsonPlaylistParser` | 本文档 §1.2（别名表） | ✅ 别名表逐项一致 |
| §4.5 `m3uParser` | 本文档 §1.3 | ✅ 指令与状态机一致 |
| §4.6 `markdownLinkParser` | 本文档 §1.4 | ✅ 规则顺序与 `ignoredCount` 口径一致 |
| §4.7 `directoryVideoParser` | 本文档 §1.5 | ✅ 白名单与 LFS 规则一致 |
| §4.14 `probeService` | 本文档 §3.6（状态机） | ✅ 状态转换一致 |
| §4.18 `sourceStore` | 本文档 §6.4 | ✅ 持久化结构与校验链一致 |
| §5 Q-01 示例源 | 本文档 §1.2.3 示例 B、§1.5.3 | ✅ 5 个视频与 raw URL 一致 |

### 7.2 与 `docs/01-PRD.md` 的偏差登记

> 以下偏差已在架构文档 §16 登记为 PRD 反馈，**未修改 PRD 文件**。本文档按架构文档的默认决策实现。

| # | PRD 位置 | PRD 内容 | 本文档实现 | 理由 |
| --- | --- | --- | --- | --- |
| A-01 | §5.1 | 主理人交接说明称「18 个字段」 | **16 个字段** | PRD §5.1 表格实际列出 16 个，§14.4 示例也是 16 个 |
| A-02 | §5.2 / F-03c / AC-21 | `ignored[]` 未在 `Playlist` 中定义 | `ParseResult.ignoredCount`（不进 `Playlist`） | 避免 Playlist 持久化膨胀；QA 可断言 AC-21 |
| A-03 | F-03a 别名表 | `id` / `guid` / `uid` 用途未说明 | **不采用**，仅保留在 `raw` | §5.1 明确 `id` 由算法生成 |
| A-04 | §5.2 | `Playlist.id`「`sourceId` 或其稳定哈希」 | `sha1("playlist::" + sourceId)` 前 16 位 | 与 §14.4 示例（playlist.id ≠ sourceId）一致 |
| A-05 | §5.1 | `order`「源内原始顺序」 | 原始 index，被拒绝/去重条目仍占序号 | 与 §14.4 示例一致（0/1/2/3 + index=4 被拒） |
| A-06 | §14.4 示例 | warnings 混用「#N」与「index=N」 | 统一 `条目 index={i}：...` | 消除歧义 |
| A-07 | §5.1 | `duration ≤ 86400` | `> 86400` → `null` + warning | 与 PRD 上限一致 |
| A-08 | §8.1 E-11 | CORS 触发条件 | 明确为 hls.js 分片 / 探测请求被拦截；`<video>` 默认不设 `crossOrigin` | 浏览器对跨域媒体播放不要求 CORS |
| A-09 | AC-84 | DOM ≤ 300 口径 | 卡片区 DOM 节点总数（含后代）≤ 300 | 采用最严口径 |
| A-10 | AC-90 | 「无任何其他域名请求」 | 除视频与缩略图直链外无其他请求 | 与 Q-02（允许任意 https 主机）调和 |
| A-11 | §9.4 黑名单 | 6 类内网地址 | 上述 6 类 + `0.0.0.0/8`、`::`、`*.local`、`*.internal`、`metadata.google.internal`、IPv4-mapped IPv6 | 加强而非放宽 |
| A-12 | F-05 | 「> 200 条 → 分页/虚拟滚动」 | 统一虚拟滚动，无阈值 | 与 AC-84 的 500 条要求一致 |

### 7.3 JSON Schema 与 TypeScript 的对应关系

| JSON Schema 构造 | TypeScript 对应 |
| --- | --- |
| `"type": "string"` | `string` |
| `"type": ["string", "null"]` | `string \| null` |
| `"type": "integer"` | `number`（运行时校验为整数） |
| `"enum": [...]` | 字符串字面量联合类型 |
| `"const": "1.0"` | 字面量类型 `'1.0'` |
| `"additionalProperties": false` | TS `interface`（无索引签名）+ 运行时严格校验 |
| `"required": [...]`（全部字段） | 无 `?:` 可选属性 |
| `"$ref": "..."` | `SourceRef` / `Video` / `RejectedItem` 接口引用 |
| `"pattern": "^[0-9a-f]{16}$"` | `string` + 运行时 `isValidId()` 校验 |
| `"maxItems": 20` / `"uniqueItems": true` | `string[]` + 运行时 `normalizeTags` 保证 |

**注意**：JSON Schema 是**文档与外部校验**用途（如未来支持导入/导出、第三方校验）；应用内运行时校验由 `src/domain/schema.ts` 的手写校验器实现（架构 §2.2 D-03 决定不引入 Zod）。两者必须保持一致——**若修改任一方，必须同步修改另一方**，并在 PR 中说明。

### 7.4 完整性自检清单

- [x] 四类源配置格式各有完整真实示例（JSON 3 个 / M3U 3 个 / Markdown 1 个 / 目录 1 个）
- [x] JSON 三种顶层形态均覆盖
- [x] 字段别名映射表完整（10 个标准字段）
- [x] M3U 四个关键指令（`#EXTM3U`/`#EXTINF`/`#EXT-X-STREAM-INF`/`#EXT-X-KEY`）均有语法与解析规则
- [x] 相对路径解析规则含 9 个具体案例
- [x] Markdown 提取规则 11 条，含跳过图片与代码块
- [x] 目录视频文件扩展名白名单 6 项 + 明确排除清单
- [x] `Video` / `Playlist` / `SourceRef` / `RejectedItem` 四个 JSON Schema（Draft 2020-12）
- [x] `Video` 为 16 个字段（按 PRD §5.1 表格实际数量）
- [x] `src/domain/types.ts` 完整草案（11 个分节）
- [x] 源字段 → 标准字段映射表（覆盖 4 类形态）
- [x] 归一化规则 12 项（URL/内网/标题/duration/tags/publishedAt/resolution/size/description/mime+container/id/流程）
- [x] 校验规则与拒绝策略（rejected 13 条 / warnings 28 条 / 源失败 17 条）
- [x] `schemaVersion` 版本演进策略（版本语义、读取处理、写入策略、与 localStorage 的关系）
- [x] 与架构文档的一致性核对
- [x] 与 PRD 的偏差登记（12 条）

---

## 8. 文档结束

- 本文档为 S2 阶段产出，是 S3 代码实现与 S4 测试验证的数据契约基线。
- 工程师实现 `src/domain/types.ts` 时应**直接复制** §4 的类型定义；实现 `src/domain/schema.ts` 时应**逐条对照** §2.2 的归一规则与 §5 的判定清单。
- QA 编写用例时应**逐条覆盖** §5.2（13 条 rejected）、§5.3（28 条 warnings）、§5.4（17 条源失败）。
- 任何对本文档的修改，必须同步评估对 `docs/02-architecture.md` §4（模块职责）与 `docs/01-PRD.md` §5（数据模型）的影响，并走变更流程（新增修订记录行 + 版本号递增）。
- 评审通过后状态由「待评审」改为「已基线化」。
