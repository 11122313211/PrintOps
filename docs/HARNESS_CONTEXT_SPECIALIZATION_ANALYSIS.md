# PrintOps 模型 Harness、上下文工程与特化程度深度分析

> **基线版本**：`PrintOps v1.6.0-reference`（纯 Python 标准库运行时，分析基准日 2026-11-30）
> **分析方法**：AST 静态耦合扫描 + 本地零网络请求载荷实测（`Memory(mode="memory")` + 原生/Fallback 真实线协议拦截）+ 18 品类 Schema 差集核对 + 4 组无效记忆出清剧本实测。
> **文档性质**：只读架构诊断与演进设计参考；不修改任何生产代码，不宣称真实供应商或远程模型生产验收结论。

---

## 1. 执行摘要与特化程度总评

### 一句话架构定性

> **PrintOps 是一套“传输与预算底座高度通用、编排控制极度保守（Rule-First）、结构化状态出清严密但模型出站上下文存在静态盲区与僵尸残留”的垂直领域交易型 Agent Harness。**

它刻意选择了与通用对话 Agent（如 Claude Code / ReAct 自主规划流）截然相反的技术路线：**模型不被允许成为权威决策者，只作为确定性状态机之上的受限语义补丁提出者与自然语言润色层**。这一设计在“弱/中小模型兜底、离线零依赖运行、低容错防幻觉”场景下工程完成度极高；但在面对**强推理模型能力释放、长尾口语假设/改口、以及跨行业底座复用**时，也暴露出“规则过特化”与“上下文静态化（特化不足）”并存的结构性张力。

### 五维特化程度评分卡（1 = 高度通用，5 = 极度特化）

| 评估维度 | 特化等级 | 通用复用度 | 对中小模型收益 | 对前沿强模型影响 | 核心代码实证依据 |
| --- | :---: | :---: | :---: | :---: | --- |
| **1. 领域耦合度**（底座 vs 编排） | **4.2 / 5**（分层撕裂） | 底层 `llm/runtime/storage` **~80%**；编排 `agent/mcp` **<15%** | 高（零外部依赖开箱即用） | 中性（但阻碍跨行业复用） | `llm/` 中 6/8 模块纯通用（1,641 行），但 `plan_validator.py` 直接 import `domain`，`agent/` 全 9 模块 4,766 行强绑定印刷模型 |
| **2. 控制与护栏特化度**（Rule-First） | **4.8 / 5**（极强约束） | 低（规则意图与状态机强绑定） | **极高**（防乱填、防跳过工具、防伪造报价） | **显著受限**（前置正则误伤假设句与改口，模型默认 0.68 置信度被 0.75 门禁拦死） | 每轮先跑 561 行正则 `nlu.perceive()`；多产品门禁先于模型；6 类意图 5 次强补；实测“如果加到2000张”在模型介入前即篡改实单 |
| **3. 上下文结构与记忆特化度** | **3.5 / 5**（静态偏重、双轨分裂） | 中（6 级裁剪引擎通用，Payload 契约印刷专用） | 中（固定格式易收敛，但多品类字段易猜错） | **特化不足 + 噪声偏高**（18 品类 Schema 仅静态提及 36.4%；旧对话与 `stale` 回执未出清） | 首轮原生请求 60.1% 字节为工具 Schema 双份重复；单品类动态注入仅需 222B 却未做；`role: tool` 重放 `stale=True` 回执且剥离了 `stale` 标记 |
| **4. 模型与协议适配特化度** | **1.8 / 5**（高度通用） | **极高**（零 SDK、全 OpenAI 兼容生态） | 高（原生/JSON 双协议自动降级） | 中高（但要求 native `tool_calls` 与 `content` JSON 同轮共存带来分布摩擦） | 兼容 Chat Completions / legacy `function_call` / Responses API；三跳单往返探测；路由级 110s/120s 慢推理模型预算 |
| **5. 语种与业务场景特化度** | **5.0 / 5**（全中文单机印刷） | 极低 | 高（贴合中文印刷口语与国标尺寸） | 仅限中文商业印刷前置交接单场景 | 71 处 `nlu.py` 中文正则 + 6 套中文意图正则 + `sd2000.com` 18 品类目录 + `oneOrderPerSession` 单机隔离 |

### 核心实测指标速览

- **首轮冷启动上下文浪费**：S1 原生首轮请求共 **8,896 B**（约 2,906 tokens），其中静态模板（System Prompt 2,314 B + `protocol.tools` 3,038 B + 冗余 `user.tools` 2,309 B）合计占 **86.1%**，用户真正输入仅 57 B（0.6%）。
- **富状态订单摘要倒挂**：S3（单页完整 + 3 方案 + 预检 + 询价）的 `_planner_order_digest()` 为 **4,905 B**，其中核心订单生产字段仅约 **163 B（3.3%）**，而 `availableOptions`（2,425 B）+ `preflight`（1,357 B）+ `supplierCapability`（690 B）三项派生缓存占 **91.2%**。
- **多轮总结轮膨胀**：S5 走到第 4 次 `tools-disabled` 最终总结轮时，单包飙升至 **37,077 B**（约 11,847 tokens，占 96KB 总预算 **37.72%**），根因是 `toolResults`（21,205 B）+ 兼容单数 `toolResult`（4,264 B）+ `order.availableOptions`（2,425 B）多重重复，叠加嵌套 `json.dumps` 转义带来约 **18%** 膨胀。
- **静态 Prompt 知识盲区**：18 品类共 **44 个**独立 `productSpecs` 参数键，静态 System Prompt 实际仅覆盖 **16 个（36.4%）**（其中 `productSpecs` 示例括号内仅显式列出 **12 个 / 27.3%**）；**名片、PVC 卡、信封封套、数码印刷** 4 个品类覆盖率为 **0%**。反观按当前品类动态注入完整参数与选项，平均仅需 **222 B**（最大 329 B）——仅为删除首轮冗余 `user.tools`（2,309 B）所省空间的 **1/10**。
- **无效记忆出清实测漏洞**：4 组剧本全部触发真实上下文污染——包括 UI `edit_fields(clear/reject)` 后旧值残留在对话历史中零墓碑提示（**僵尸复活风险**）、原生 `role: "tool"` 通道重放 `stale=True` 报价回执且丢失 `stale` 标记（**静默引用过期价格**）、品类从名片切换为包装盒后 `planMeta` 仍挂着“名片是否需要圆角？”且 `fieldCandidates` 残留 5 条名片旧候选。

---

## 2. 模型 Harness 三切面架构拆解

PrintOps 并非单一路径的模型封装，而是在代码库中演化出了**三条职责迥异的 Harness 切面**，全部收敛到同一个确定性订单内核（`Agent` + `OrderStore`）：

```mermaid
flowchart TD
    U["用户输入 / Web UI"] --> NLU["前置规则感知 nlu.perceive()<br/>(561 行 / 71 处正则)"]
    NLU --> MEM["写入订单记忆 + 候选 provenance<br/>(patch_engine / provenance)"]
    MEM --> GATE1{"多产品无显式意图 / pre_planner"}
    GATE1 -->|"命中拦截"| RULE_OUT["规则直出 (模型不可见)"]
    GATE1 -->|"放行"| LOOP["内置 Planner 有界循环 (最多 3 轮)"]

    subgraph BUILTIN_CTX["切面一：内置 Planner 上下文与预算引擎"]
        SP["静态印刷 System Prompt (2,284B)<br/>PLANNER_PROMPT_VERSION=1"]
        HIST["最近 8 条纯文本历史<br/>(每条 <= 2,000 字符)"]
        DIG["订单摘要 _planner_order_digest()<br/>(<= 12KB, 含派生缓存)"]
        LEDGER["有界工具账本 (<= 8 条 / 32KB)<br/>SHA-256 指纹标脏"]
        TOOLS_CAT["7 工具 Schema (首轮 protocol.tools +<br/>user.tools 双份发送)"]
        FIT["6 级渐进裁剪 _fit_request_budget()<br/>(整包硬顶 96KB)"]
        SP & HIST & DIG & LEDGER & TOOLS_CAT --> FIT
    end

    LOOP --> BUILTIN_CTX --> LLM["OpenAI-Compatible LLM<br/>(原生 tool_calls / JSON fallback)"]
    LLM --> VAL["白名单 Plan 校验<br/>(plan_validator: 17 顶层字段 + productSpecs)"]
    VAL -->|"默认 confidence=0.68 (<0.75门禁)"| APPLY["受限补丁合并 + tool_gateway<br/>(readiness / confirmation gate)"]
    APPLY -->|"达 3 轮上限"| SYN["独立 tools-disabled 总结轮"]
    SYN --> COMP["6 类正则意图强补<br/>(MAX_PLANNER_REQUIRED_CALLS=5)"]
    LOOP -->|"无工具调用"| COMP
    COMP --> UI_H["切面三：前端 HITL Harness 工作台<br/>(web/js/harness.js 胶囊/Delta/门禁)"]

    subgraph EXT_HARNESS["切面二：外部 MCP + dsh Skill 旁路轨"]
        SKILLS["5 个微 Skill (.dsh/skills/*.md, 5.6KB)<br/>按阶段渐进加载"]
        SNAP["只读投影 context_snapshot()<br/>(context_projector.py)"]
        MCP["stdio MCP Server (L0 6只读 / L1 4受控写)<br/>CAS apply_order_patch"]
        SKILLS --> MCP
        SNAP --> MCP
    end
```

### 切面一：内置 Planner 混合轨（生产主路径）

核心代码分布在 [facade.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/facade.py)、[planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py)、[tool_gateway.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/tool_gateway.py) 与 `printops/llm/*`：

1. **前置确定性感知与门禁**：`Agent.chat()`（[facade.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/facade.py#L206-L377)）每轮必定先执行 `nlu.perceive()` 并直接写入 `state["order"]`，再处理否定清理、多产品拦截（无显式动作意图时直接返回，模型完全不可见）和 `pre_planner` 意图路由（多品合单生成）。
2. **有界工具规划循环**：放行后进入 `_planner_chat_turn()`（[planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L436-L725)）：
   - 硬上限 `MAX_PLANNER_TOOL_ROUNDS = 3`（[memory.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/memory.py#L24)），批调用按单个调用扣减预算并串行执行，确保状态依赖可见；
   - 基于 `工具名 + 订单状态 SHA-256 指纹 + 参数` 生成签名（[planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L123-L130)），完全重复调用立即以 `duplicate_blocked` 阻断；
   - 达 3 轮上限后触发独立的 `allow_tools=False, synthesis=True` 总结轮，且**显式忽略总结轮输出的 `patch`**（`patch_ignored`，L588-L593），避免末轮制造过期观察。
3. **独立的确定性强补预算**：模型循环结束后，`_planner_required_tools()`（[planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L296-L350)）依据 6 套中文正则（`quote / price / capability / validation / recommendation / handoff`）检查模型是否漏调必要工具，最多补调 `MAX_PLANNER_REQUIRED_CALLS = 5` 次，随后再触发一次 `tools-disabled` 总结。
4. **工具面收缩与网关权威**：`planner_tools()`（[tool_gateway.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/tool_gateway.py#L494-L519)）从 8 个内部工具中剔除 `preflight_file`（仅向聊天模型暴露 7 个工具），并从所有入参 Schema 中剥离 `order` 对象和 `output` schema，防止模型通过工具参数覆盖本地权威状态。所有执行统一经过 `Agent.call_tool()` 的参数白名单、就绪/低置信度前置门禁（`READINESS_TOOLS` / `CONFIRMATION_TOOLS`）和全终态耗时遥测。
5. **运行时预算与安全护栏**：
   - 声明式路由预算：`planner_chat_budget_seconds()`（[server.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/web/server.py#L353-L368)）按 `10s 余量 + (3 + 2) × PRINTOPS_LLM_TIMEOUT` 计算（默认 110s，硬顶 `ROUTE_DEADLINE_CAP_SECONDS = 120s`），单调时钟贯穿 HTTP 读取、会话锁、SQLite `busy_timeout` / `progress_handler`、LLM 调用与重试退避；
   - 三跳单往返探测：[probe.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/probe.py#L69-L138) 采用 2.5s header-only GET 预探测 + 三跳并发（chat / JSON / native tools），15s 失败缓存，并发上限 2 槽；
   - 传输安全：[transport.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/transport.py#L24-L91) 默认拒绝私网/环回/`.local` 地址（SSRF 守卫）并全程禁止 3xx 重定向跟随（`_NoRedirect`）。

### 切面二：外部 MCP + `.dsh/skills/` 渐进披露旁路轨

核心代码位于 [mcp/server.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/mcp/server.py)、[context_projector.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/context_projector.py) 及 `.dsh/skills/print-*/SKILL.md`：

- **能力分级硬边界**：stdio JSON-RPC MCP server（协议 `2024-11-05` / `2025-03-26`）按进程启动参数强制划分 **L0（6 个只读工具，含 `get_order_context`）** 与 **L1（追加 4 个本地写工具，含受控 `apply_order_patch`）**，明确不实现 L2 外部副作用；单进程强绑定单一 `sessionId`（正则 `^[A-Za-z0-9_-]{1,64}$`），由受信 `dsh_mcp_launcher.py` 直接 `execve` 启动。
- **阶段化渐进 Skill**：将内置轨单块 Prompt 拆解为 5 个轻量化微 Skill（`print-intake` 1,338B、`print-specs` 1,350B、`print-process` 1,044B、`print-preflight` 945B、`print-quote-handoff` 980B，总计仅 **5.66 KB**），强调“Skill 文本不是安全边界，MCP capability 与内核 CAS 才是真边界”。
- **现状局限**：目前仅完成契约测试与零依赖 `printops_local_host.py` 冒烟，真实 `dsh` 进程与远程模型 on/off parity 尚未闭环（[dsh-print-agent.md](file:///c:/Users/30127/Desktop/PrintOps-main/docs/plan/dsh-print-agent.md#L3-L21)）。

### 切面三：前端 Human-in-the-Loop Harness 工作台

[web/js/harness.js](file:///c:/Users/30127/Desktop/PrintOps-main/web/js/harness.js) 将后端的 `runId`、`runTrace`、`revision`、`decision` 与 `review.fields` 转化为用户可审计的交互层：对话行内折叠运行胶囊（步骤流、耗时、版本号）、字段变更 Delta 药丸、低置信度候选项行内确认/拒绝门禁按钮，形成完整的 **“Agent 执行可观测 + 高风险字段人工签核”** 闭环。

---

## 3. 上下文记忆分层与无效记忆出清专项剖析

### 3.1 二维记忆分层映射（生命周期 × 性质/权威度）

在低容错交易型 Agent 中，必须将**生命周期（Working / Short-Term / Long-Term）**与**信息性质及权威门禁（Verified Facts / Tentative Hypotheses / Soft Preferences / Domain Semantic / Procedural / Episodic）**正交拆分。将 `PrintOps-main` 逐项映射如下：

| 记忆层与类别 | PrintOps 存储/代码载体 | 权威度与门禁策略 | 是否注入模型上下文 | 现状诊断 |
| --- | --- | --- | :---: | --- |
| **工作记忆（Working）**：单轮工具账本与状态指纹 | `_planner_tool_receipts`（限 8 条 / Agent 48KB / LLM 32KB）、SHA-256 指纹 | 单轮瞬时观察；字段变更即标 `stale` | **是**（native `role: tool` 或 fallback `toolResults`） | 工程化强，但存在 **`stale` 回执仍重放且在 native 通道丢标记** 的缺陷（见 3.3 漏洞 2） |
| **短期-硬性事实（Verified Facts）** | `orders.order_json`（`quantityValue`、`dimensions`、`paper`、`pages`、`productSpecs` 等）、`fieldMeta`（`user` 或 `>=0.75`） | **真理源（SSOT）**；变更触发 CAS `revision+1` 及派生状态级联失效 | **是**（`_planner_order_digest()` 与 `context_snapshot()`） | 状态机极严密，但在 `order` 顶层与软偏好混装，未向模型显式标出每项字段的 `confirmed / inferred / pending` 权威等级 |
| **短期-待证假设（Tentative Hypotheses）** | `fieldMeta`（`<0.75` 或 `pending_confirmation`）、`fieldCandidates`（限 128）、`conflicts`（限 20）、`rejectedFields`（限 128） | **阻断估价与交接**；须人工确认升级 | **否（完全隐身！）** | **严重上下文盲区**：前端工作台看得到待确认候选与冲突，但模型上下文完全看不到，导致模型不知哪些字段未获信任、也不知上一轮为何被拒 |
| **短期-软性偏好（Soft Preferences）** | `order.purpose`、`order.budget`、`order.platform` | [provenance.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/provenance.py#L357-L363) 明确排除出 `PRODUCTION_FIELD_KEYS`，永不阻断生成 | **是**（混在 `order` 顶层字段中） | 门禁已正确区分事实与偏好，但上下文侧未分离展示 |
| **短期-情景对话（Dialogue History）** | SQLite `messages` 表（全量落库、加载限 80 条、送模型滑窗最近 **8 条**，单条 2,000 字符） | 只读回忆素材；预算吃紧时最先按 FIFO 淘汰 | **是**（纯文本 `user`/`assistant` 列表） | **不含 UI 表单直接编辑（`edit_fields`）或方案切换事件**，成为“僵尸复活”最大污染源 |
| **长期-领域语义（Domain Semantic）** | [knowledge.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/domain/knowledge.py)（18 品类、`KNOWLEDGE_MANIFEST` 90 天复核期）、`rate_cards/cn-local-reference.json` | 只读版本化知识（带 `knowledgeVersion` 溯源与到期提示风险） | **基本否**（仅通过工具执行间接返回） | 内置轨未按当前 `productType` 动态注入品类 Schema 与合法枚举，全靠静态 Prompt 猜测 |
| **长期-程序性记忆（Procedural）** | 内置轨：[planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L168-L189) 固定 System Prompt；外部轨：`.dsh/skills/print-*/SKILL.md` | 文本仅引导，真边界在 `plan_validator` / `tool_gateway` / MCP | **是**（内置全量常驻；外部按需加载） | 内置轨静态僵化；外部轨范式先进但未合流到主路径 |
| **长期-用户事实 / 偏好 / 情景记忆** | **无**（`SQLiteOrderStore` 声明 `oneOrderPerSession: True`，跨订单零自动注入） | 强会话隔离防串单 | **否** | 交易安全导向下的刻意留白；支持历史列表与归档只读试算，但无用户级偏好画像或受控返单记忆 |

### 3.2 无效记忆出清全景审计：已做到的结构化级联出清（工程亮点）

`PrintOps-main` 在**确定性状态层**已经建立了一套高于绝大多数开源 Agent 项目的级联失效（Cascade Invalidation）与有界淘汰机制：

1. **单轮工作记忆重置与指纹标脏**：每次新聊天回合强制置空 `_planner_tool_receipts = []`（[planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L448)），杜绝跨轮工具观察泄露；同轮内任意字段补丁落地后，立即运行 `_mark_planner_receipts_stale()`（L132-L142），用 SHA-256 订单指纹比对把受影响的依赖工具回执标为 `stale: True`，且 `stale` 回执不计入 `_planner_tool_satisfied()`、不恢复 UI 产物、不进入确定性 fallback 总结；末轮 `synthesis` 禁止写入 `patch`（L592-L593）。
2. **短期派生缓存四重级联失效**：当核心订单字段（`RECOMMENDATION_FIELDS`）或否定语句变更订单时，[patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L528-L535) / L583-L599 联动 [delivery_lifecycle.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/delivery_lifecycle.py#L26-L152) 原子触发四重失效：
   - 清空 `selectedOption` 与 `processOptions`（`_clear_process_options`）；
   - 标脏 `preflightResults`（`_mark_preflight_stale`，`stale=True, status="stale"`）；
   - 标脏活动 `quoteRequests`（`_mark_quote_requests_stale`，`status="stale"`），且 `_quote_request()` 只取 `QUOTE_ACTIVE_STATUSES`，**实测 M4 确认过期询价不会泄漏进 `_planner_order_digest()`**；
   - 失效已生成交接草稿与人工确认（`_invalidate_delivery_state`，`confirmation.status="stale"`），防止旧版本确认被误用于导出。
3. **跨品类切换的参数隔离清理**：当 `productType` 发生改变时，[patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L387-L439) 主动重置旧品类的 `productSpecs`、`dimensions` 与 `fieldMeta["productSpecs.*"]`，避免旧品类参数串入新品类。
4. **有界环形淘汰与不可变审计分离**：所有运行态噪声数组均有硬容量上限（`messages` 80/8、`fieldCandidates` 128、`rejectedFields` 128、`conflicts` 20、`runHistory` 20、`tool_call_log` 磁盘环形裁剪），而业务审计表 `audit_log` 与 `order_events` 显式承诺永不裁剪（[sqlite.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/storage/sqlite.py#L90-L101)）。

### 3.3 实测坐实的 5 类“无效记忆未出清”上下文漏洞

尽管状态机出清严谨，但**“状态层清掉了”不等于“模型上下文层清掉了”**。本地 4 组变更/撤销剧本（`M1`–`M4`）实测结果暴露出 5 个高价值的上下文污染漏洞：

| 漏洞编号与严重度 | 实测剧本与关键数据 | 源码定位 | 对模型行为的实际危害 |
| --- | --- | --- | --- |
| **V1（P0 高危）**<br>UI 清空/拒绝与改口后的**历史“僵尸复活”** | **M2**：首轮输入名片后，通过 `edit_fields("clear", ["paper","size"])` 与 `edit_fields("reject", ["quantity"])` 删除/拒绝字段。下轮进模型时：`order` 中三字段为空且 `missingFields=["数量","成品尺寸","纸张/材料"]`，但 `history` 仍原样携带 `"300g铜版纸"`、`"90×54"`、`"500"`，且 `history_mentions_clear_or_reject_event=false`、`digest_has_tombstone_or_rejected_fields=false`。<br>**M1**：对话改口“不要300g铜版纸，改成157g哑粉纸”后，下轮 `history` 仍含旧 300g，`conflicts`（2 条）未投影进上下文，旧 300g 候选仍留在 `fieldCandidates`。 | [patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L40-L174)（`edit_fields` 不写对话/事件锚点）、[planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L727-L805) | 模型看到历史里用户明确说过“300g铜版纸 / 90×54mm / 500张”，而 `order` 里却是空的且标为缺失，会误判为系统漏抽，**主动把用户刚删除/拒绝的旧值重新写进 `patch` 导致僵尸复活**。 |
| **V2（P0 极隐蔽）**<br>原生 `role: tool` 重放 `stale=True` 回执且**静默剥离 `stale` 标记** | **M4**：单轮规划中，Round 1 调 `estimate_price`（800 张）；Round 2 模型补丁改数量为 `2000 张` 并调 `validate_order`。Agent 正确将 Round 1 回执标为 `stale=True`。但 Round 3 实测：`round3_replayed_stale_c1 = true`，且 **`round3_c1_tool_msg_mentions_stale = false`**！（Fallback 通道虽保留 `stale: true` 字段，但仍把整段旧结果传出。） | [budget.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/budget.py#L361-L372)（`_native_ledger_messages` 仅把 `entry["result"]` 放进 `role: tool` 内容，丢弃 `stale` 元数据且不过滤过期项） | 在原生 `tool_calls` 模式下，模型收到一份**毫无过期提示的 800 张旧价格估算**，极大概率直接把它当成 2000 张的报价回复给用户，引发严重价格误导。 |
| **V3（P1 中危）**<br>跨品类切换残留 `fieldCandidates` / `rejectedFields` / `planMeta` | **M3b**：从“名片”切换为“包装盒”后，`productSpecs` 和 `dimensions` 已正确清空重置，但实测残留：**`stale_card_in_fieldCandidates = 5/15`**、**`rejectedFields = ["productSpecs.unknownCardParam"]`**、**`planMeta = {"questions": ["名片是否需要圆角？"], "risks": ["名片合版轻微色差"]}`**，且 `history` 仍充满名片对话。 | [patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L425-L439)（仅清理了 `productSpecs`、`dimensions` 和 `fieldMeta["productSpecs.*"]`） | 前端审核面板或后续若向模型投影 `planMeta` / `fieldCandidates`，会出现“包装盒订单挂着名片圆角问题和名片色差风险”的跨品类串味。 |
| **V4（P1 轻中危）**<br>过期 `preflight` 缓存继续占用摘要预算 | **M4**：修改数量使 PDF 预检失效后，实测 `digest_includes_stale_preflight = true`（`stale: true`），完整 1.3KB+ 的过期 `checks` 细节依然被打包进 `_planner_order_digest()`。 | [planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L778-L781) | 相比 `quoteStatus`（已干净剔除 `stale`），过期预检的旧页面/出血检查项既白占 12KB 订单预算，又容易误导模型继续引用失效预检结论。 |
| **V5（架构前瞻）**<br>未来引入长期偏好/情景记忆的**出清阀缺失** | 当前虽因 `oneOrderPerSession` 规避了跨单污染，但一旦扩展用户级长期记忆（常用材质、预算偏好、返单模板），若无出清设计，一次性急单的“优先交期”或半年前旧盒型会永久污染后续订单。 | [sqlite.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/storage/sqlite.py#L32-L34) | 若未来引入长期记忆，必须配套 **4 道硬出清阀**：① 偏好 TTL/使用半衰期衰减；② 显式否定即焚（Tombstone 降权/清除）；③ 强按 `productType` 分桶隔离（名片偏好绝不注入包装盒）；④ 长期记忆带入订单字段时强制 `source="memory_suggestion", confidence=0.60 (<0.75)`，永不绕过人工确认门禁。 |

---

## 4. 上下文工程（Context Engineering）载荷解剖与裁剪瓶颈

### 4.1 五大典型场景真实载荷解剖（实测 UTF-8 字节与估算 Token）

通过拦截 `OpenAICompatiblePlanner.plan()` 实际构造的 HTTP 请求体（零网络 I/O，真实走完 `_fit_request_budget()`），测得 5 类典型场景的精确构成如下（估算 Token 口径：`中文字符 × 1.3 + 其他字符 × 0.28`）：

| 场景 | 协议形态 | 总字节 (占 96KB) | 估算 Token | System Prompt | 历史 `history` (条数) | 当前 `order` 摘要 | 协议 `tools` | `user.tools` (冗余) | 工具账本 (`ledger_msgs` / `user.toolResults`) | 同状态 MCP `context_snapshot` |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **S1 冷启动首轮** | Native R1 | **8,896 B** (9.05%) | ~2,906 | 2,314 B (26.0%) | 0 B (0) | 527 B (5.9%) | **3,038 B (34.1%)** | **2,309 B (26.0%)** | 0 B | 845 B |
| **S1 冷启动首轮** | JSON Fallback R1 | **5,828 B** (5.93%) | ~1,926 | 2,314 B (39.7%) | 0 B (0) | 527 B (9.0%) | 0 B | 2,309 B (39.6%) | 0 B | 845 B |
| **S2 缺参澄清（第 3 轮）** | Native R1 | **9,721 B** (9.89%) | ~3,184 | 2,314 B (23.8%) | 567 B (4) | 778 B (8.0%) | 3,038 B (31.3%) | 2,309 B (23.8%) | 0 B | 1,096 B |
| **S3 富状态续问（第 6 轮）** | Native R1 | **15,567 B** (15.84%) | ~5,212 | 2,314 B (14.9%) | 1,615 B (8) | **4,905 B (31.5%)** | 3,038 B (19.5%) | 2,309 B (14.8%) | 0 B | 5,185 B |
| **S4 三品项多产品单** | Native R1 | **13,971 B** (14.21%) | ~4,647 | 2,314 B (16.6%) | 1,226 B (8) | 3,938 B (28.2%) | 3,038 B (21.7%) | 2,309 B (16.5%) | 0 B | 3,793 B |
| **S5 多轮循环 Call #1** | Native (无账本) | **12,708 B** (12.93%) | ~4,241 | 2,314 B | 506 B (2) | 3,485 B | 3,038 B | 2,309 B | 0 B | — |
| **S5 多轮循环 Call #2** | Native (1 回执) | **11,849 B** (12.05%) | ~3,930 | 2,314 B | 506 B (2) | 3,485 B | 3,038 B | 212 B *(缩为名表)* | 1,552 B (2 msg) | — |
| **S5 多轮循环 Call #3** | Native (2 回执) | **24,659 B** (25.08%) | ~8,024 | 2,314 B | 506 B (2) | 3,485 B | 3,038 B | 212 B | **14,360 B** (4 msg) | — |
| **S5 最终总结 Call #4** | `allow_tools=False` | **37,077 B** (37.72%) | **~11,847** | 2,314 B (6.2%) | 506 B (1.4%) | 3,481 B (9.4%) | 0 B | 2 B | **21,205 B + 4,264 B 冗余单数** | — |

从实测数据中可以直接提炼出 **4 个高价值上下文工程瓶颈**：

1. **首轮工具 Schema 双重传输（立省 26% 冷启动带宽）**：[planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L240-L260) 在原生 `tools` 模式下，首轮同时把完整 OpenAI function schema 放入顶层 `payload["tools"]`（3,038 B）**又**把紧凑目录塞入 `native_user["tools"]`（2,309 B）。注释解释这是为了兼容“忽略顶层 `tools` 仅读 user 信封的老旧网关”，但因为已经具备自动 HTTP 4xx / 解析失败降级到 Variant 1（JSON Fallback）的机制，**首轮 Native 请求完全无需重复塞入 2,309 B 的 `user.tools`**。
2. **订单摘要被派生缓存“喧宾夺主”**：在 S3 中，`_planner_order_digest()` 体积为 4,905 B，但真正代表订单核心规格的 15 个字段合计仅 **163 B（3.3%）**，而 `availableOptions`（2,425 B，49.4%）、`preflight`（1,357 B，27.7%）、`supplierCapability`（690 B，14.1%）三大只读派生对象占了 **91.2%**！在多产品或大检查项场景下，极易率先撞破 `MAX_CONTEXT_ORDER_BYTES = 12,000 B`，一旦触发 `_bounded_context_object()` 的字符串摘要截断（[budget.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/budget.py#L162-L172)），反倒会把最关键的 163 B 核心规格和派生噪声一起截成残缺字符串。
3. **总结轮的三重数据重复 + 嵌套 JSON 转义膨胀**：观察 S5 Call #4（37,077 B）：
   - `user.toolResults`（21,205 B）包含完整 3 条回执（`validate_order` + `recommend_processes` + `estimate_price`）；
   - `user.toolResult`（4,264 B）又把最后一条 `estimate_price` 完整复制了一遍（[planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L232-L237)）；
   - `user.order.availableOptions`（2,425 B）与 `toolResults` 中的 `recommend_processes` 结果完全重叠；
   - 更隐蔽的是：由于整个 `native_user` 先被 `json.dumps` 编码成字符串塞进 `messages[-1]["content"]`，再随外层 HTTP payload 二次 `json.dumps`，大量 `\"` 反斜杠转义使 Call #4 的 `current_user_bytes` 从内部对象之和 ~29.0 KB 膨胀到 **34.2 KB（+18% 纯转义税）**！
4. **6 级预算裁剪引擎（工程强项与改进空间）**：[budget.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/budget.py#L376-L513) 的 `_fit_request_budget()` 实现了非常扎实的 6 级降级（96KB 整包预算 → FIFO 删最老历史 → 压 `order`/`toolResult` 至 2KB + 用户文本至 1KB → 压 native `tool` 消息至 2KB 并按完整 `assistant+tool` 组剔除最老轮次 → 精简 `tools` 为仅函数名骨架 → 极端预算下裁剪 System Prompt）。唯一短板在于：**第 2 级压缩 `order` 到 2KB 时没有区分“核心硬事实 vs 可丢弃的派生缓存”**，应优先剥离 `availableOptions` / `preflight` / `supplierCapability` 而不是把整份 `order` 压扁为截断字符串。

### 4.2 静态 Prompt 对 18 品类 Schema 的覆盖盲区实测

将 [planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L168-L189) 的单块 System Prompt（1,374 字符 / 2,284 B / 约 786 tokens）与 [knowledge.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/domain/knowledge.py) 中全部 18 个品类的 `known_product_spec_keys()` 做集合差集（已剔除 JSON 类型词 `string` 对吊牌 `string` 的误匹配）：

- **总体覆盖率**：44 个独立 `productSpecs` 键中，System Prompt 全文仅提及 **16 个（36.4%）**，其中在 `productSpecs 对象中（例如…）` 显式作为品类键列举的仅 **12 个（27.3%）**，**28 个键（63.6%）对模型完全隐身**。
- **典型高危盲区品类**：

| 品类 | 必填 `productSpecs` 键 | 选填 `productSpecs` 键 | Prompt 提及数 / 总数 | 盲区键（模型极易猜错进 `rejectedFields`） | 动态注入该品类紧凑 Profile 体积 |
| --- | --- | --- | :---: | --- | :---: |
| **名片** | — | `cardStock`, `cardCorners` | **0 / 2 (0%)** | `cardStock`, `cardCorners` | **181 B** |
| **PVC 卡** | **`cardType`, `cardThickness`** | `chip` | **0 / 3 (0%)** | **`cardType`, `cardThickness`**, `chip` | **255 B** |
| **信封封套** | **`envelopeSize`, `opening`** | — | **0 / 2 (0%)** | **`envelopeSize`, `opening`** | **193 B** |
| **数码印刷** | — | `variableData`, `proofing` | **0 / 2 (0%)** | `variableData`, `proofing` | **193 B** |
| **纸杯** | `cupVolume`, **`cupMaterial`, `innerCoating`** | — | **1 / 3 (33%)** | **`cupMaterial`, `innerCoating`** | **251 B** |
| **吊牌** | **`hangHole`** | `string` | **0 / 2 (0%)** | **`hangHole`**, `string` | **175 B** |
| **手提袋** | `bagSize`, **`bagMaterial`**, `handle` | — | **2 / 3 (67%)** | **`bagMaterial`** | **255 B** |
| **标签** | `labelMaterial`, `labelShape` | `adhesive`, `labelFormat` | **2 / 4 (50%)** | `adhesive`, `labelFormat` | **329 B** |
| **包装盒** | `boxSize`, `boxStructure` | `dieCut` | **2 / 3 (67%)** | `dieCut`（及内/外尺寸别名 `boxSizeInner`/`boxSizeOuter`） | **257 B** |
| **全 18 品类合计** | — | — | **16 / 44 (36.4%)** | **28 个未声明键** | 单品类均 **222 B**（全 18 品类也仅 3,998 B） |

> **关键结论**：PrintOps 的校验层（`plan_validator.py` + `patch_engine.py`）对 `productSpecs` 执行极其严格的按品类白名单校验，但上下文层却**没有把当前已识别品类的 222 B 参数定义喂给模型**——这是一处典型的 **“校验高度特化，但上下文特化供给脱节”** 的失衡点。

### 4.3 内置轨与 MCP 轨双套上下文投影器漂移

系统中同时维护着两套只读上下文投影器：内置轨的 `PlannerOrchestratorMixin._planner_order_digest()`（[planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L727-L792)）和 MCP 轨的 `ContextProjectorMixin.context_snapshot()`（[context_projector.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/context_projector.py#L264-L320)）。对比差异如下：

| 对比项 | 内置 `_planner_order_digest()` | MCP `context_snapshot()` | 漂移影响 |
| --- | --- | --- | --- |
| 结构形态 | 扁平混排（订单字段与 `workflowStage` / `availableOptions` / `preflight` 同级） | 清晰分层（`sessionId` / `revision` / `order` / `validation` / `handoff` / `quote` / `knowledgeVersion` 分区） | 同一模型在内置轨与外部 dsh 轨看到截然不同的 JSON 结构 |
| `knowledgeVersion` | **缺失**（但 System Prompt 却要求模型输出 `knowledgeVersion` 必须来自上下文！） | 显式携带 | 内置轨模型根本看不到当前 `knowledgeVersion`，只能凭空猜或留空 |
| 校验详情 | 仅扁平 `missingFields` 字符串列表（丢失 `warnings` / `risks` / `readiness` / `itemValidations`） | 完整 `_context_validation_summary()` | 内置轨模型看不到风险警告与各品项完成度 |
| 询价与交接字段名 | `quoteStatus`（无 `handoff` 摘要） | `quote` + `handoff` | 命名不统一，维护两套序列化与裁剪逻辑 |
| 待确认候选 / 冲突 / 拒绝字段 | **均缺失** | **均缺失** | 两条轨道都对低置信候选和拒绝历史“失明” |

---

## 5. “特化程度”五维深度评估

### 5.1 维度一：领域耦合度（通用底座 vs 印刷硬编码）

通过 Python `ast` 扫描 `printops/` 核心运行层全部 28 个模块，揭示出极其清晰的**“底层高度纯净、中上层深度黏连”**分布：

| 分层 | 模块 | 行数 | `domain/pricing/supplier` 导入数 | `tools` 导入数 | 印刷领域词命中 | 印刷字段名命中 | 正则调用数 | 耦合评级 |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **`runtime/`** | `deadline.py` / `paths.py` / `stdio_utf8.py` | 190 | **0** | **0** | 0 | 0 | 0 | **纯通用（100% 可复用）** |
| **`storage/`** | `sqlite.py` / `memory.py` / `contract.py` / `backup.py` / `policy.py` | 1,095 | **0** | **0** | 0 | 2 | 1 | **纯/近通用**（仅 `factory.py` 36L 引用 `order_model` 注入默认 normalizer） |
| **`llm/`（纯底座）** | `transport.py` / `probe.py` / `protocol.py` / `config_store.py` / `adapter.py` / `budget.py` | **1,641** | **0** | **0** | 0 | 1 | 0 | **纯/近通用（可直接抽离为通用 LLM Adapter）** |
| **`llm/`（耦合口）** | `planner.py` | 361 | 0 | 0 | 2 | **23** | 0 | **轻中度硬编码**（硬编码 17 个 `PATCH_FIELDS` + 中文印刷 System Prompt） |
| **`llm/`（耦合口）** | `plan_validator.py` | 321 | **2** | 0 | 0 | 11 | 1 | **重度领域耦合**（直接 import `DIMENSION_DEFAULTS` 与 `known_product_spec_keys`） |
| **`agent/`** | 全部 9 个模块（`facade` / `planner_orchestrator` / `patch_engine` / `tool_gateway` / `context_projector` / `provenance` / `delivery_lifecycle` / `memory` / `core`） | **4,766** | **1–7** | **0–1** | 56 | **321** | 9 | **重度印刷特化**（编排、补丁、溯源、网关、投影与印刷订单状态机紧耦合） |
| **`mcp/`** | `server.py` | 1,113 | **3** | **1** | 5 | 18 | 2 | **重度特化**（JSON-RPC 协议帧与 L0/L1 框架通用，但 10 个工具 schema 与参数校验逐一硬编码） |
| **`tools/`** | `registry.py` | 1,030 | **10** | 0 | 154 | 86 | 3 | **领域工具层**（理应特化） |

**架构解耦评估**：
- **好消息**：PrintOps 已经自然沉淀出约 **2,926 行零第三方依赖、生产级强度的通用基础设施**（`runtime/` + `storage/` 5 模块 + `llm/` 6 模块，覆盖单调截止时间传播、WAL+CAS+损坏隔离、SSRF+禁重定向、三跳单往返探测、双协议 Tool Calling 解析、96KB 6 级上下文裁剪引擎）。
- **解耦瓶颈**：`printops/llm/` 原本只需再往前走一步就能彻底领域无关，但 `plan_validator.py` 直接向上引用了 `printops.domain`，且 [arch_guard.py](file:///c:/Users/30127/Desktop/PrintOps-main/scripts/arch_guard.py#L24-L33) 的 `FORBIDDEN_EDGES` 尚未禁止 `printops.llm -> printops.domain`。而在 `printops/agent/` 中，**通用状态机循环**（有界工具轮次、指纹去重、账本管理、CAS、遥测）与**印刷业务逻辑**（6 套中文正则、8 个印刷工具分支、`paper`↔`cardStock` 镜像、`dimensions` 别名）编织在同一个类层级（6 个 Mixin 混入 `Agent`）中，若要抽离通用底座需引入 `DomainAdapter` 协议分层。

### 5.2 维度二：控制与护栏特化度（Rule-First vs Model-First 的“苦涩教训”张力）

PrintOps 采用的是极致的 **Rule-First / Ultra-Constrained Harness**。本轮实测的 5 组控制权用例（`A1`–`A5` 与 `M3a`）清晰展现了其**收益面**与**过特化天花板**：

1. **安全垫收益（为何对中小/不稳定模型极其有效）**：
   - **A2（低置信门禁实测）**：模型从口语“大概两盒、厚一点的纸”推断出 `quantity=200张, size=90×54mm, paper=300g铜版纸` 后，由于未提供高置信用户源，`_apply_plan()` 默认赋予 `confidence=0.68`（[patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L945)），低于 `0.75` 人工门禁，调用 `estimate_price` 直接返回 `status="blocked", reason="low_confidence"`，彻底杜绝模型自作主张乱报价。
   - **A4（意图强补实测）**：当模型对“大概多少钱？”仅返回纯文本拍脑袋回答“大约几十块钱吧”而漏调 `estimate_price` 时，Harness 立即触发 `fallback_tool` 强行执行确定性估价并用本地真实估算覆盖拍脑袋回复，保证零价格幻觉。
2. **过度特化/反向束缚（为何会压制前沿强模型并制造交互故障）**：
   - **实测 A5（假设性 What-If 提问直接篡改实单！）**：用户已经确认 500 张单页、选定 `balanced` 方案、完成 PDF 预检与询价草稿，此时仅问一句假设性试探：**“如果我把数量加到 2000 张，大概会便宜多少？”**。因为 `nlu.perceive()` 永远先于 LLM 执行且无法理解“如果……大概……”的虚拟语气，**实测显示在模型看到这句话之前，`order["quantity"]` 已被硬改成 `"2000 张"`、`selectedOption` 被清空为 `None`、`preflight` 被标脏、`quoteRequest` 被打为 `stale`！** 强模型原本一眼就能看出这是只读试算咨询，却被前置规则剥夺了判断权。
   - **实测 M3a（自然否定改口触发虚假多产品截断模型！）**：用户对已有“名片”订单说 **“算了不做名片了，改成做包装盒，尺寸100×80×50mm”**。由于 `nlu.py` 的否定正则未覆盖“不**做**名片”中间夹动词“做”的句式，规则误将订单拆成 `["名片", "包装盒"]` 两个产品项，紧接着下轮追问“包装盒还要补哪些参数？”直接撞上 `multi_products and not explicit_action` 拦截门，**`llm_called_on_followup = false`，强模型连介入纠偏的机会都没有！**
   - **双轨零分歧硬约束的天花板**：[compare_modes.py](file:///c:/Users/30127/Desktop/PrintOps-main/scripts/compare_modes.py#L64) 追求 LLM 轨与规则轨在 19 个等价面字段上 `KNOWN_DIVERGENCES = 0`。这在回归安全上很有价值，但也意味着架构默认将**规则轨的能力边界当作上限**，长尾表达（如“按常规竖版名片做，要摸起来有点磨砂感但别反光”）即便强模型能精准理解并给出高质量澄清，也受限于 `0.68` 默认置信度与单块静态 Prompt 难以发挥差异化价值。

### 5.3 维度三：上下文结构特化度（单块静态 Prompt vs 5 阶段 Skill 渐进披露）

同一仓库内部恰好存在两种代际的上下文组织范式对比：
- **内置轨（v1.0 静态单块范式）**：无论处于 `collect`、`clarify`、`recommend`、`preflight`、`quote`、`confirm` 哪一阶段，每次都原样发送同一段 2,284 B 的静态大段 System Prompt，把 17 个字段名、4 个尺寸语义、12 个不全的 `productSpecs` 示例、JSON 契约和全部工具规则混作一团；既没有按阶段裁剪无关指令，也没有按品类注入真实参数表。
- **外部 `.dsh/skills/` 轨（现代渐进披露范式）**：将程序性记忆拆为 5 个 1KB 级微 Skill（`intake / specs / process / preflight / quote-handoff`），按会话阶段按需加载，并明确指向 `get_order_context` 获取分层只读快照。**当前最大遗憾在于：内置主路径尚未吸收 `.dsh/skills/` 的阶段化拆分思想。**

### 5.4 维度四：模型与协议特化度（底层高度兼容，输出契约存在隐性摩擦）

- **底层适配极具工程韧性**：纯 `urllib` 零 SDK 依赖；`_native_calls()`（[protocol.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/protocol.py#L103-L169)）同时兼容 Chat Completions `tool_calls`、legacy `function_call`、Responses API `output[].function_call`、甚至代理塞进 `choices[0].delta` 的异形响应；`probe.py` 与 `server.py` 针对慢推理模型（DeepSeek-R1 等思考耗时与 `max_tokens` 无关的模型）专门取消了第 4 跳续接探测并放宽路由预算到 110s/120s。
- **输出契约的隐性摩擦**：[planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L171-L174) 与 [protocol.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/protocol.py#L248-L276) 要求模型“如果发原生 `tool_calls`，同时把 `patch / confidence / evidence` 以 PrintOps JSON Envelope 放进同一条消息的 `content` 里”。然而绝大多数主流模型（OpenAI GPT 系列、Claude、Gemini、Qwen/DeepSeek Function Calling 微调版）在触发原生 `tool_calls` 时习惯返回 `content: null` 或自然语言过渡句，极少同时在 `content` 里输出严格 JSON Envelope。结果是：**模型在工具轮几乎无法顺带提交 `patch`，被迫多耗一轮或在无规则命中时丢失字段提取。**

### 5.5 维度五：语言与业务场景特化度

全栈深度绑定**简体中文商业纸品印刷**（`nlu.py` 71 处中文数词/量词/否定/材料正则、`planner_orchestrator.py` 6 套中文意图正则、`knowledge.py` 255 次中文印刷术语命中、`sd2000.com` 18 品类体系）以及**单机本地前置交接单**形态（零真实供应商网络写操作、零多租户账号体系）。这也是其能做到“零模型也可 100% 跑通 123 条合成评测”的根本前提，但决定了其业务层不具备开箱即用的跨语种/跨行业迁移性。

---

## 6. 与行业主流 Agent Harness 范式横向对比

| 能力维度 | PrintOps（v1.6.0-reference） | LangGraph / PydanticAI | Anthropic Skills / Claude Code 范式 | Mem0 / CoALA 记忆架构 | PrintOps 相对定位 |
| --- | --- | --- | --- | --- | --- |
| **状态权威与并发安全** | SQLite WAL + CAS `revision` + 幂等回执 + 不可变 `audit_log` | Checkpointer（需自建业务字段级 CAS 与失效级联） | 偏向文件系统/会话级快照 | 独立向量/图记忆存储，弱事务一致性 | **显著领先**（高合规交易型标杆） |
| **工具边界与权限隔离** | 网关白名单 + 剥离 `order` + 就绪/低置信门禁 + MCP L0/L1 分级 | Typed Schema + 依赖注入 Guardrails | 权限分级审批（Allow/Ask/Deny）+ 沙箱 | 不直接管业务执行 | **显著领先**（安全与防呆极其克制） |
| **上下文渐进披露** | 内置轨静态单块 Prompt（36.4% Schema 覆盖）；外部 `.dsh/skills` 未合流 | 节点级动态 Prompt 组装 | **核心强项**：元数据常驻 + Skill/Tool 按需加载 | 按 query 检索相关记忆片段注入 | **明显落后**（内置轨急需引入阶段+品类动态投影） |
| **无效记忆出清** | 结构化级联失效极强；但对话历史无墓碑、`stale` 工具回执在 native 通道丢标记 | `RemoveMessage` / 状态 reducer + 显式摘要节点 | Compaction 摘要压缩 + 清除旧工具大输出 | 冲突检测 + ADD/UPDATE/DELETE 记忆整合 | **强于状态层、弱于上下文出站层** |
| **规则 vs 模型权责** | 强 Rule-First（前置正则直接改库、模型受限兜底） | 灵活可编排（通常 Model-First + Structured Output） | 强 Model-First（极简护栏，信任强模型推理） | LLM 自主决策记忆写入与检索 | **刻意差异化**：适合低错容忍与弱模型，但需为强模型松绑假设/否定误伤 |
| **人类在回路可观测性** | 前端行内胶囊 + Delta 药丸 + 候选项行内确认 + 本地工具遥测 | LangSmith / Studio（偏开发者视角） | 终端 Diff / 工具审批卡片 | 记忆管理后台 | **产品化突出**（直接面向非专业终端用户） |

---

## 7. 分情景演进路线图（P0 / P1 / P2 最小可落地改造蓝图）

以下建议按“投入产出比与架构侵入度”分三档，可按团队下阶段目标是**“深耕印刷垂直体验”**还是**“沉淀通用 Harness 底座”**按需组合取用（本文档仅提供设计蓝图，不直接改动源码）：

### P0：零架构破坏、最高回报——补齐无效记忆出清与上下文提纯

1. **修复原生通道 `stale` 工具回执泄漏（直击漏洞 V2）**
   - **目标位置**：[budget.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/budget.py#L320-L373)（`_native_ledger_messages`）与 `_ledger_context()`。
   - **改动方式**：出站重放前，对 `stale=True` 的工具回执不再重放原始大数据 payload，改为轻量占位 `{"status": "stale", "reason": "order_changed_since_call", "note": "订单参数已变更，此旧结果已作废，切勿引用"}`（或直接过滤非必要旧组），同时保留 `role: assistant/tool` ID 配对合法性。
2. **建立“变更墓碑（Tombstone）”防历史僵尸复活（直击漏洞 V1）**
   - **目标位置**：[patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L128-L165)（`edit_fields`）与 [planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L727-L792)（`_planner_order_digest`）。
   - **改动方式**：记录会话级紧凑 `fieldTombstones`（最近用户通过 `clear/reject`/否定语句显式移除的字段及值，直至该字段被重新填回后自动销毁），并在送给模型的上下文中显式投影 `clearedOrRejectedFields`、`pendingConfirmationFields`（来自 `fieldMeta` 中 `<0.75` 的项）及未解 `conflicts`。在 System Prompt 中追加一句硬约束：“`clearedOrRejectedFields` 中的字段已由用户手动删除或拒绝，严禁仅凭旧对话历史重新写回 `patch`”。
3. **补全跨品类切换与过期预检的同步出清（直击漏洞 V3 & V4）**
   - **目标位置**：[patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L425-L439) 与 [planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L778-L781)。
   - **改动方式**：`productType` 变更时同步过滤/归档旧品类的 `fieldCandidates`、清空旧 `rejectedFields` 与 `planMeta`；`_planner_order_digest()` 对 `preflight.stale == True` 仅保留 1 行 `{"stale": true, "staleReason": ...}` 而非完整 1.3KB `checks`。
4. **砍掉上下文三重冗余 + 动态注入单品类 Schema（立省 ~2.3KB，盲区覆盖率 36% → 100%）**
   - **目标位置**：[planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L228-L261) 与 [planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L727-L792)。
   - **改动方式**：
     - 首轮 Native 请求移除冗余 `native_user["tools"]`（省 **2,309 B**）；
     - 总结轮已有 `toolResults` 时不再重复发送单数 `toolResult`（省 **4.2 KB**）；
     - `_planner_order_digest()` 中 `availableOptions` 仅保留紧凑摘要（`id / title / printMode / refPrice / paper / finishing`，去掉冗长 `estimate` 逐项拆分），并在 6 级裁剪时优先剥离派生缓存保核心订单字段；
     - 当 `productType` 已确定时，动态注入 `activeProductSchema`（当前品类必填/选填 `productSpecs` 键名、中文标签与枚举选项，仅 **~222 B**）及当前 `knowledgeVersion`，同时将内置轨投影器与 `context_projector.py:context_snapshot()` 合并为单一事实源。

### P1：释放强模型潜力 + 引入带出清阀的受控长期记忆

1. **缓解“规则前置过特化”对强模型的误伤（直击 A5 & M3a）**
   - 在 `facade.py:chat()` 中增加轻量级**假设/试算语态守卫**（检测 `如果|假如|要是|换成.*大概|试算|对比一下` 等非承诺语态时，禁止规则 NLU 直接改写实单，而是交由模型或只读 `pricing/simulator.py` 试算回答）；
   - 补强 `nlu.py` 否定窗口以覆盖“不做/不印/取消做 + 品类”，或在启用高能力模型且句中含否定转折词（`算了|不要|改成|换成`）时，允许模型提出显式 `productType` 替换决策而非被多产品门禁截死。
2. **消除原生 `tool_calls` 与 `content` JSON Envelope 的分布摩擦**
   - 新增一个纯本地受控工具 `propose_order_patch`（复用 MCP L1 `apply_order_patch` 同一套 Schema，仍由内核校验与 `0.68` 置信度门禁把关），让擅长原生 Function Calling 的强模型可以通过标准多工具调用（如同时调用 `propose_order_patch` + `estimate_price`）完成“提取 + 工具调用”，不再依赖非主流的“边发 `tool_calls` 边在 `content` 写 JSON”。
3. **内置轨吸收 `.dsh/skills/` 的阶段化渐进 Prompt**
   - 按 `workflowStage`（`collect/clarify` vs `recommend` vs `preflight` vs `quote/confirm`）将静态大 Prompt 拆为“极简公共核（~600 B）+ 当前阶段指令片段（~400 B）”，显著提升强模型指令遵循度。
4. **若需拓展跨会话长期记忆（偏好与返单情景）——严格按 4 道出清阀设计**
   - 新增独立 `user_memory` 表，拆分为 **偏好记忆**（预算倾向、常选工艺、常用平台、解释详略）与 **情景模板**（用户显式收藏的“历史成功订单模板”）；
   - 强制 4 道出清阀：① 偏好绑定 `productType` 作用域与 90 天 TTL 半衰期；② 单次急单词汇（“今天/明天/加急”）不写入长期预算/交期偏好；③ 用户一旦显式否定某偏好即触发 Tombstone 降权/清除；④ 长期记忆带入新订单时仅作为 `source="memory_suggestion", confidence=0.60 (<0.75)` 预填建议，**绝不自动升级为已确认生产事实**。

### P2：若需抽离为跨行业通用领域 Agent Harness 底座

1. **剥离 `printops/llm/` 对 `printops.domain` 的反向依赖**
   - 将 [planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py) 中的 `PATCH_FIELDS`、System Prompt 模板与 [plan_validator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/plan_validator.py) 中的 `DIMENSION_DEFAULTS` / `known_product_spec_keys` 抽象为注入式 `PlanContract`（由上层业务传入白名单、校验钩子与提示词构建器）；
   - 在 [arch_guard.py](file:///c:/Users/30127/Desktop/PrintOps-main/scripts/arch_guard.py#L24-L33) 的 `FORBIDDEN_EDGES` 中新增 `("printops.llm", ("printops.domain", "printops.pricing", "printops.supplier", "printops.tools"))`，永久锁定通用 LLM 层 0 领域耦合。
2. **在 `printops/agent/` 中拆分 `HarnessKernel` 与 `DomainAdapter`**
   - 将有界工具循环、指纹去重、账本裁剪、CAS 状态提交、全终态遥测、HITL `runTrace` 信封抽离为领域无关的 `HarnessKernel`；
   - 将 NLU 感知、意图兜底表、字段镜像、级联失效规则、工具注册表封装为可插拔的 `PrintDomainAdapter`，使整套“高合规交易型 Agent Harness”可平滑复用到定制加工、采购询价、报关单证等相邻垂直行业。

---

## 8. 附录：核心源码索引

| 关注主题 | 核心源码文件与行号 |
| --- | --- |
| 入口编排、前置规则感知、多产品拦截 | [facade.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/facade.py#L206-L405) |
| 有界 3 轮规划循环、SHA-256 指纹标脏、6 类意图强补、订单摘要 | [planner_orchestrator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L38-L143)、[L296-L350](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L296-L350)、[L436-L792](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/planner_orchestrator.py#L436-L792) |
| 静态 System Prompt、`PATCH_FIELDS`、双协议 Payload 组装 | [planner.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L51-L97)、[L168-L276](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/planner.py#L168-L276) |
| 6 级字节预算裁剪、原生工具账本重放（含 `stale` 剥离点） | [budget.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/budget.py#L140-L172)、[L320-L513](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/budget.py#L320-L513) |
| 双协议解析（Chat Completions / legacy / Responses API） | [protocol.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/protocol.py#L103-L169)、[L248-L332](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/protocol.py#L248-L332) |
| Plan 白名单校验与 `domain` 跨层耦合点 | [plan_validator.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/plan_validator.py#L9-L10)、[L66-L222](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/plan_validator.py#L66-L222) |
| `edit_fields`、跨品类清理、`_apply_plan` 默认 `0.68` 置信度 | [patch_engine.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L40-L174)、[L387-L439](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L387-L439)、[L931-L957](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/patch_engine.py#L931-L957) |
| 生产字段 vs 偏好划分、`0.75` 确认门禁、冲突记录 | [provenance.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/provenance.py#L19-L21)、[L199-L233](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/provenance.py#L199-L233)、[L357-L392](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/provenance.py#L357-L392) |
| 派生状态级联失效（方案 / 预检 / 询价 / 交接确认） | [delivery_lifecycle.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/delivery_lifecycle.py#L26-L152) |
| 统一工具网关、就绪门禁、`planner_tools()` 7 工具裁剪 | [tool_gateway.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/tool_gateway.py#L29-L197)、[L494-L519](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/tool_gateway.py#L494-L519) |
| MCP 只读上下文投影器与 L0/L1 能力边界 | [context_projector.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/agent/context_projector.py#L264-L320)、[mcp/server.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/mcp/server.py#L109-L119) |
| 路由级声明预算、三跳探测与 SSRF / 禁重定向 | [web/server.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/web/server.py#L125-L148)、[L353-L368](file:///c:/Users/30127/Desktop/PrintOps-main/printops/web/server.py#L353-L368)、[probe.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/probe.py#L69-L138)、[transport.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/llm/transport.py#L24-L91) |
| SQLite 单会话单订单存储与环形裁剪 vs 不可变审计 | [sqlite.py](file:///c:/Users/30127/Desktop/PrintOps-main/printops/storage/sqlite.py#L32-L101) |
| 架构层守卫与双轨等价口径 | [arch_guard.py](file:///c:/Users/30127/Desktop/PrintOps-main/scripts/arch_guard.py#L24-L33)、[compare_modes.py](file:///c:/Users/30127/Desktop/PrintOps-main/scripts/compare_modes.py#L50-L64) |
| 前端 HITL Harness 工作台 | [web/js/harness.js](file:///c:/Users/30127/Desktop/PrintOps-main/web/js/harness.js#L1-L250) |
