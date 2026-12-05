> **归档说明**：本文档与 Assemble-tools 工具箱无直接关系，是 2026-12-05 在 DSH `0.2.2-rc.5` 环境产出的插件研究草稿。因暂无独立的 DSH 研究仓库，暂存于本仓库 `docs/research/` 以便版本管理；后续可整体迁出，迁出时删除本段即可。

# DSH 上下文压缩 / 记忆自研方案（设计文档）

- 状态：草案（未实现、未安装任何自研包）
- 日期：2026-12-05
- 适用环境：DSH `0.2.2-rc.5`，profile `web`，Windows 11，Volta node `24.21.0` / pnpm `12.4.1`
- 已装第三方：`dsh-context@0.90.1`（只读观测，作为验收工具）
- 相关官方包：`@deepseek-ai/dsh-compaction`、`dsh-compaction-basic`、`dsh-compaction-tool-result-pruner`、`dsh-command-compact`、`dsh-token-meter`

---

## 1. 结论先行

1. **压缩只能写 Host 插件**。Skill 只是给模型的指令文件，MCP 只是工具提供方，两者都无法改写上下文或监听会话事件。
2. **压缩插件有两条互斥路线**：
   - **A. 压缩后端**：接管 `ctx.compaction`，实现官方三个操作，替换/共存 `compaction-basic`。能力完整，复杂度最高。
   - **B. 工具结果剪枝**：不碰压缩 seam，只在 `agent/pre-step` 重写旧 tool result，零 LLM、可逆、风险最低。
3. **记忆可以 MCP + Skill 组合**（C 路线），自动捕获才需要插件。
4. 当前 profile 的 `compaction-basic` 是**关闭**的，等于没有自动压缩；1M 窗口下主要成本是每轮重放的**工具结果**，因此 **B 的投入产出比高于 A**。
5. 建议顺序：**B（0.5–1 天）→ 用 dsh-context 验收 → 再决定是否上 A（1–2 天）**；C 与两者正交，可随时并行。

---

## 2. 环境与现状

| 项 | 值 | 影响 |
|---|---|---|
| DSH | `0.2.2-rc.5`（rc 线，API 仍在变） | 自研包必须声明 `engines.dsh` 并做可选服务探测 |
| Profile | `web`，`~/.dsh/profiles/web` | 只影响本 profile；`desktop` 独立 |
| 模型窗口 | `1,048,576`（SoleAPI `deepseek-flash`） | 压缩触发点很远，长会话先撞工具输出而非窗口 |
| `compaction-basic` | **disabled** | 目前无自动压缩；自研后端可直接占位 |
| `tool-result-pruner` | disabled | 官方剪枝能力未启用 |
| `image-offload` | enabled | 图片已由宿主处理 |
| `dsh-context` | 已装、fiber active | 验收工具：Context Timeline / Delta / cache 命中 |
| Node / pnpm | 24.21.0 / 12.4.1（Volta 管理） | 安装命令建议 `volta run` 包一层 |

---

## 3. 扩展点选型

| 能力 | Host 插件 | Skill | MCP |
|---|---|---|---|
| 改写上下文（messages） | ✅ `agent/pre-step` 的 decision | ❌ | ❌ |
| 在请求级改 messages | ❌ 官方明确不允许（`agent/request`） | ❌ | ❌ |
| 接管压缩 | ✅ `ctx.compaction` | ❌ | ❌ |
| 监听事件（`turn/end`、`tool/result`） | ✅ | ❌ | ❌ |
| 注入提示词/上下文 | ✅ `systemPrompt.section()` / `agent.inject()` | ❌ | ❌ |
| 提供检索工具 | ✅ `ctx.tools.register()` | 配脚本勉强 | ✅ 本职 |
| 自动捕获历史 | ✅ | ❌ | ❌ |

**结论**：
- 压缩 → A 或 B，插件。
- 记忆 → C：MCP 提供 `memory_search` / `memory_remember`，Skill 教模型何时调用；自动捕获再加一个小插件。
- 纯 Skill 做记忆只能让模型 grep 会话日志，慢、无索引、占上下文，仅作兜底。

---

## 4. 方案 A：压缩后端

### 4.1 目标 / 非目标

**目标**
- 在 token 压力或上下文超窗时，把最旧的一段历史折叠成一条摘要消息，保留近期完整历史。
- 折叠零 LLM（确定性），任何被折叠的原文都能通过 `(seq N)` 指针从 append-only 日志逐字取回。
- 与 `compaction-basic` 互斥，绝不双后端并存。

**非目标**
- 不做语义归纳（不是 LLM 摘要器）；需要语义摘要时可回退官方后端。
- 不改系统提示词、工具定义、会话前缀（这些不由压缩后端控制）。

### 4.2 契约与生命周期（实现前需用 `cordis_inspect` 复核签名）

- 继承 `@deepseek-ai/dsh-compaction` 提供的基类，实现三个操作：
  - `compactIfNeeded`：自动触发（`pressure` / `context-overflow`）
  - `compactNow`：手动 `/compact`
  - `compactRegion`：调用方指定区间
- 摘要以**一条 `user/message` 替换**写回 surface。
- 事务：`compaction/start` 在摘要产出前落盘，`compaction/end` 释放；任何失败只做一次关闭尝试。
- 摘要消息必须带**稳定 marker**（`dsh-compaction` 导出），保证持久化、克隆、replay 后仍能被识别。
- 预算计算复用 `ctx.tokenMeter`，不要自己估 token 作为决策依据。

### 4.3 零 LLM 摘要算法（确定性）

输入：待折叠区间内的 `user` / `assistant` / `tool` 事件序列。

输出（单条摘要消息，建议 400–1200 token，按预算截断）：
1. **任务与约束**：区间内用户原话逐字截取（不超过 N 条 / M token），这是最不能丢的。
2. **文件与路径**：从工具调用参数中抽取的路径集合，去重，标注读/写/搜索。
3. **命令与错误**：执行的命令 + 非零退出码 / 错误首行，保留原文。
4. **决策与结论**：assistant 文本中抽取的结论行（可用启发式：含“结论/因此/决定/注意”等标记），不做改写。
5. **省略清单**：每处省略写 `(seq N)` 指针，并附一句 recall 指引。

**确定性要求**：同一输入必须产出同一输出（无时间戳、无随机、无模型调用），便于 replay 与测试。

### 4.4 触发与预算

- 自动触发：`windowLimit - outputBudget - safetyMargin`（建议安全边际 2–5%）。
- 折叠目标：至少释放 20% 输入空间（参考 weave 的默认规划），避免压缩后立刻再次触发。
- 保留尾巴：最近 1–2 轮完整保留，工具调用与结果必须**成对**保留或整体折叠（tool-pair 边界）。
- 超窗兜底：收到 provider 确认的 `CONTEXT_WINDOW_EXCEEDED` 后压缩一次并重试，重试次数上限 1。

### 4.5 可逆性与 recall

- 原文永远在 `session.v4.jsonl`，压缩只改 surface。
- 提供 `recall(seq | seqRange)` 工具 + `/recall` 命令；设置单次预算（默认 16k token）并在超预算时明确告知剩余量。
- 被压缩的旧检查点不能静默消失：留一行 `[checkpoint N]`，可按序恢复。

### 4.6 失败与并发

- 压缩过程中 abort：必须走 `compaction/end` 关闭，避免悬挂 start 把会话锁死。
- 并发触发：用 start/end 括号作为锁；检测到未关闭的 start 时拒绝再次压缩。
- 不改变未折叠区间的内容；不重写工具调用 id。

### 4.7 兼容与打包

- `package.json`：`dsh.bundle.patch` 指向本包 patch；`engines.dsh` 钉 `>=0.2.2-rc.1 <0.3.0`；声明 peer（cordis / dsh-compaction / dsh-session / dsh-llm / dsh-token-meter）。
- patch 内容：`disabled: true` 覆盖 `compaction-basic` 行 + 插入本插件行（同 id 覆盖，幂等）。
- 安装：工作区目录 → `plugin_manager install_bundle`（或用户在 Plugins → Add plugin 选目录）；不手改 profile 的 `package.json` / `cordis.patch.yml`。
- 卸载：移除 bundle 行并重启，原文与日志不受影响。

### 4.8 验收

1. `/compact` 后 dsh-context 的 Context Timeline 出现下降，Delta 为负。
2. `recall(seq)` 能逐字取回被折叠内容。
3. 重启后 replay 得到相同 surface（摘要 marker 一致）。
4. 连续 20 轮工具密集会话无窗口越界、无悬挂 `compaction/start`。
5. 压缩后首个请求 cache miss 属预期；第二个请求 cache 命中应恢复。

---

## 5. 方案 B：工具结果剪枝（推荐先做）

### 5.1 为什么先做

- 零 LLM、无事务、无压缩 seam，失败最坏只是“结果被截短”，日志仍完整。
- 直击当前主要成本：每轮重放的 tool result。
- 代码量与维护面远小于 A，适合作为插件链路的第一次验证。

### 5.2 Hook 选型

| 方案 | 可行性 | 说明 |
|---|---|---|
| `agent/pre-step` 重写 `decision.messages` | ✅ 推荐 | 官方允许，需 `{ ...decision, messages }` 保留 `startsRequestSeries` 等字段 |
| `agent/request` 改 messages | ❌ | 官方明确不允许 |
| `tools/post-execute` 转换结果 | ✅ | 但只影响新产生的结果，不处理历史存量 |
| 官方 `tool-result-pruner` | ✅ | 已存在但 disabled；自研的价值在于规则可定制 |

### 5.3 规则设计

- **触发**：仅当估算占用超过阈值（如窗口 60%）时启用，避免常态改动。
- **目标选择**：只处理“旧”结果（例如最近 2 轮之外的 `read` / `grep` / `bash` 输出）。
- **保留策略**：
  - 错误输出 / 非零退出：保留首尾各 N 行，不整段删除；
  - 代码文件：保留前 40 行 + 后 20 行 + 中间 `… (N lines omitted, seq M) …`；
  - 搜索结果：保留命中文件列表与计数，截断单条上下文。
- **预算**：单条结果上限（如 8k 字符），单轮总上限。
- **可逆**：只改 surface，不改日志；模型可 `read` 原文件或用 recall 取回。
- **幂等**：同一事件只处理一次，避免每轮重新截断导致漂移（会破坏前缀缓存）。

### 5.4 风险

- 改写历史会**改变前缀**，压缩后首个请求 cache miss；因此必须“一次截断、之后稳定”，不能每轮重新计算。
- 截断可能丢掉关键错误行 → 必须保留头尾与错误标记。
- 与官方 pruner / 第三方压缩插件叠加时可能双重截断 → 只启用一个。

### 5.5 验收

- 同一会话连续两轮，第二轮 cache 命中恢复；
- 被截断结果仍能通过 `read` 还原；
- dsh-context 的 Tool Calls 分类 token 明显下降，回答质量无明显退化（准备 10 条回归任务）。

---

## 6. 方案 C：跨会话记忆（MCP + Skill）

### 6.1 工具契约（MCP Server）

| 工具 | 输入 | 输出 |
|---|---|---|
| `memory_search` | `query`, `limit`, `scope`（project/session/global） | 命中片段 + 来源（session id / 时间 / seq） |
| `memory_remember` | `content`, `tags`, `scope` | 写入确认 + id |
| `memory_list` | `scope`, `since` | 条目摘要列表 |

### 6.2 存储与索引

- SQLite 单文件（放在插件数据目录，不放仓库）：`entries(id, ts, scope, project, session_id, seq, text, tags)`。
- 检索：FTS5 + BM25 起步；需要语义时再加本地 embedding（ONNX），**默认不引入外部 API**。
- 去重：内容 hash + 来源 (session_id, seq) 唯一约束。
- 保留策略：按天数 / 条数上限；提供 `memory_forget`。

### 6.3 Skill 的作用

Skill 不是装饰，它决定“会不会用”：
- 何时 recall：用户提到“上次/之前/那个项目”、需要历史决策时；
- 何时 remember：结论、约定、踩坑、命令配方；
- 召回后如何使用：必须引用来源，不得把记忆当事实覆盖当前代码；
- 禁止：把密钥、个人信息写入记忆。

### 6.4 自动捕获（可选插件）

- 监听 `turn/end`：写入“用户问题 + 最终回答”的压缩条目；
- 增量索引，失败重试，不阻塞主流程；
- 与手动 MCP 写入共用同一张表。

### 6.5 隐私

- 全本地；不联网；
- 记忆文件是明文，需明确告知用户并支持一键清空；
- 捕获内容做长度上限与敏感信息过滤。

---

## 7. 里程碑

| 阶段 | 内容 | 预估 | 退出标准 |
|---|---|---|---|
| 0 | 方案评审、确认接口签名（`cordis_inspect`） | 0.5 天 | 三处 API 签名确认 |
| 1 | B：工具结果剪枝 | 0.5–1 天 | dsh-context 上 token 下降、cache 恢复、10 条回归通过 |
| 2 | A：零 LLM 压缩后端 | 1–2 天 | `/compact` 生效、recall 可逆、replay 一致 |
| 3 | C：MCP + Skill | 1 天 | 跨会话检索命中、来源可追溯 |
| 4 | （可选）自动捕获插件 | 1 天 | 每轮自动入库、可关闭 |

**决策点**：阶段 1 结束后，如果工具输出 token 已下降 30%+ 且质量无退化，A 可以不做，直接跳到 C。

---

## 8. 风险登记

| 风险 | 概率 | 影响 | 缓解 |
|---|---|---|---|
| DSH rc API 漂移 | 高 | 插件失效 | 钉 `engines.dsh`；只用稳定 seam；feature-detect 可选服务 |
| 双压缩/双剪枝 | 中 | 上下文异常、费用翻倍 | 单一后端原则；安装时检查 `compaction-basic` 行 |
| 前缀缓存被打断 | 高（首次） | 单轮成本上升 | 一次截断后保持稳定；验收看第二个请求 |
| tool-pair 被拆散 | 中 | 模型无法配对调用与结果 | 折叠区间按配对边界切分 |
| 摘要信息丢失 | 中 | 长任务跑偏 | 保留用户原话 + 错误原文 + seq 指针 |
| Windows 文件锁 | 低 | 写入失败 | 数据目录避开 OneDrive；EPERM 重试 |
| 隐私 | 中 | 对话明文落盘 | 明确告知、可清空、敏感过滤 |

---

## 9. 打包与发布约定

```
<workspace>/dsh-<name>/
  package.json          # name, version, engines.dsh, dsh.bundle.patch, peers
  cordis.patch.yml      # 插入插件行；必要时覆盖 compaction-basic
  index.js              # Host 入口（apply）
  README.md             # 中文说明 + 配置项
  icon.svg              # 可选（有 UI 时）
```

- 版本：`0.1.0` 起步，`engines.dsh` 与实测版本一致；
- 安装：`plugin_manager install_bundle` → 重启/新会话；
- 升级：同目录改版本重装；profile 依赖会写精确版本（pnpm 12 默认）；
- 卸载：移除 bundle 行；数据目录保留，提供显式清理。

---

## 10. 开放问题（待决策）

1. 是否需要 UI（设置页 / 状态卡片）？有 UI 则需 client 端与 slot，工作量 +1 天。
2. 压缩摘要要不要保留 assistant 的推理内容？保留更省心但更占 token。
3. 记忆的 scope 粒度：按工作区 / 按 profile / 全局？
4. embedding 是否接受本地 ONNX（首次下载模型、占磁盘 ~100MB）？
5. 是否需要 `/recall` 命令，还是只给模型 `recall` 工具？

---

## 附录 A：关键 API 清单（实现前复核）

- `ctx.compaction`：`compactIfNeeded` / `compactNow` / `compactRegion`，摘要 marker 从包根导入。
- `ctx.tokenMeter`：容量与压力判定。
- `agent/pre-step`（waterfall）：可改 `decision.messages`，必须 spread decision。
- `tools/post-execute`（waterfall）：可转换结果。
- `ctx.tools.register()`：注册 recall / memory 工具。
- `ctx.systemPrompt.section()`：提示词段。
- `agent.inject()`：注入上下文（写入日志，下一 step 生效）。
- `ctx.sessionProjections`：派生状态，避免自行订阅全量事件。
- `dsh.bundle.patch` + `engines.dsh`：打包与门禁。

## 附录 B：现成方案对照（决定自研前的基线）

| 方案 | 机制 | 与自研的关系 |
|---|---|---|
| `dsh-compaction-basic` | LLM 摘要 | 官方基线；自研 A 的替代对象 |
| `dsh-compaction-tool-result-pruner` | 头/中/尾截断，零 LLM | 自研 B 的官方参照 |
| `@aiwayds/dsh-dcp` | 零 LLM 抽取 | 若只需要“能用”，优先装它 |
| `dsh-compaction-vcc` | 原文搬运 + seq 指针 | 自研 A 的设计参照 |
| `dsh-compaction-weave` | 分层 + 归档 + 回查 | 功能上限参照，复杂度不建议自研复刻 |
| `@zilliz/memsearch-dsh` | 捕获 + Milvus 检索 | 自研 C 的对照 |

> 自研的理由应当是“现成方案不贴合你的场景”（1M 窗口、中文、特定工具集、零外部依赖），而不是“重新实现一遍”。若对照表里有直接可用的，优先用现成的。
