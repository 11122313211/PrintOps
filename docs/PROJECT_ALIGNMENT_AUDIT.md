# PrintOps 项目维护进度与主流 AI 开发项目对齐审计报告

> **审计基线**：`PrintOps v1.6.0-reference`（2026-11-27 发版，审计基准日 2026-11-30）
> **对标参照系**：2025–2026 主流生产级 AI Agent 工程标杆（Eval-Driven Development、Outer Harness Engineering、Agent-Native Repo `AGENTS.md`、Production-to-Eval Flywheel、OTel/OpenInference 可观测性与 `uvx`/`pipx`/MCP 分发标准）。
> **实证来源**：123 条全历史 Git 提交归因 + 50 篇 `docs/*.md`（650 KB）活文档漂移扫描 + CI/打包/测试/评测资产清查。

---

## 1. 执行摘要：一种罕见的“偏科型高成熟度”

对照业界通行的 **AI Agent 生产维护成熟度四级模型**（L1 Demo 调优 → L2 基础监控 → L3 评测门禁驱动 → L4 真实反馈闭环优化），`PrintOps` 呈现出极具反差性的分布：

- **工程地基、确定性护栏与安全卫生：L3.5（显著领先 90% 同类 AI 开源项目）**
  大多数 AI 应用停留在“靠肉眼觉得模型变聪明了（vibes-based testing）”阶段，而 PrintOps 在零第三方运行时依赖的前提下，已经建成了 **669 项 Python 单测、93 项 Playwright 浏览器 E2E、双 OS × 双 Python 版本 CI、AST 架构守卫、SSRF/禁 3xx/Host 白名单、SQLite WAL+CAS+损坏隔离、90 天知识复核门禁与规范的技术债/风险台账**。
- **真实流量、真人验证与模型轨迹评测闭环：L1（严重滞后，已成核心卡点）**
  从 `v0.2.0` 到 `v1.6.0`（2026-09-03 至 2026-11-27，历时 85 天、123 次提交、8 个版本标签），项目持续投入大量工程精力打磨内部模块化、UI 交互与合成规则评测，但 **真实脱敏订单语料仍为 `0` 例**、**8 人 10 分钟真人走查仍为 `0/8`**、**真实远程 LLM 轨迹评测仍为 `0` 例**——风险台账中的全局风险 `G-03`（“连续两版本真实语料为空”）已连续超期 6 个版本。

> **核心诊断**：PrintOps 的头号改进机会**不再是“继续堆砌内部功能或更严的合成测试”**，而是**跳出“离岸内循环（Synthetic-Only Engineering Spiral）”**：一边用极低成本补齐现代 AI 工程基础设施（`AGENTS.md`、文档防漂移、一键打包与本地会话转真实用例飞轮），一边把下一阶段工程带宽果断转向 **真实语料收集、真人走查破零、真模型轨迹评测与上下文/流式体验升级**。

---

## 2. 研发投入结构复盘（123 次 Git 提交实证）

统计 `PrintOps-main` 全部 123 次提交（2026-09-03 ～ 2026-11-27），按工程聚焦桶归类如下：

| 投入方向 | 提交数 | 占比 | 代表工作 | 对齐观察 |
| --- | :---: | :---: | --- | --- |
| **内部基础设施 / 重构 / 单测** | 32 | **26.0%** | `printops/` 分层重构、并发/超时加固、单测扩充、TD 债务偿还 | 工程纪律极佳，但边际用户价值开始递减 |
| **前端 UI / 交互 / 视觉打磨** | 31 | **25.2%** | 三栏布局微调、焦点保持、Harness 工作台、SVG 蓝图、工单小卡 | 合计前两项已占总投入 **51.2%** |
| **文档 / 发版仪式 / 规划** | 22 | **17.9%** | 50 篇 `docs/*.md`（650 KB）、CHANGELOG、安全重扫日志、发版收口 | 文档体量过大反导致跨文件维护漂移（见第 4 节） |
| **领域规则 / 计价 / NLU** | 15 | **12.2%** | 18 品类条件计价、rate card 3.0、`sd2000` 公开挂牌价标定 | 垂直壁垒扎实，已达“够用先验证”水位 |
| **安全加固与静态审计** | 12 | **9.8%** | TD-26/27/28、Host 白名单、禁 3xx、Mimosa 16 次重扫 | 远超单机本地工具平均安全水位 |
| **LLM Harness / MCP / dsh** | 11 | **8.9%** | 双协议解析、三跳探测、MCP L0/L1、`compare_modes`（`llm` scope 仅 4 次） | 底座建好后长期停在离线桩，未进入真模型迭代 |
| **真实用户走查 / 真实语料闭环** | **0** | **0.0%** | `tests/eval_cases_real.json` 持续为空，8 人走查记录表留白 | **最大结构性失衡点** |

按月份提交密度看：2026-09（27 次）→ 2026-10（55 次）→ 2026-11（41 次），研发节奏高度活跃，证明**并非缺乏维护投入，而是投入分配过度倾斜于“离线可控项”**。

---

## 3. 八维横向对齐矩阵（PrintOps vs 2025–2026 主流 AI 项目）

| 对齐维度 | 主流 AI 项目标杆实践 | PrintOps v1.6.0 现状 | 差距评级 | 核心差距与改进方向 |
| --- | --- | --- | :---: | --- |
| **1. 确定性门禁与安全护栏** | 多数项目重 Prompt 轻工程，安全边界与并发控制偏弱 | 669 单测 + 93 E2E + 双 OS CI + `arch_guard` + SSRF/禁重定向/WAL+CAS/Deadline | **大幅领先** | **保持优势**，切勿因追求敏捷而放松现有安全与人工确认红线 |
| **2. 真实用户与生产→评测飞轮** | 薄 v1 尽早投放真实用户，线上失败轨迹自动回流成黄金回归集 | 6 个大版本后仍 **0 真实语料、0 真人走查、0 真模型实测** | **严重滞后** | 急需降低“试用→脱敏导出→入库评测”的摩擦，并把破零设为 v1.7 唯一头号目标 |
| **3. 评测体系（EDD 轨迹评测）** | 离线快测 + 真模型轨迹评测（工具选择/幻觉/记忆抗干扰/成本） | `evaluate_agent.py` 仅跑无模型规则轨；`compare_modes.py` 仅跑 `ScriptedPlanner` 假桩 | **中度落后** | 增加可选 VCR 录制/回放的真模型轨迹评测轨，覆盖假设句、改口、多轮工具链 |
| **4. Agent-Native 仓库规范** | 根目录 `AGENTS.md` 作为所有 Coding Agent 统一入口；工作区洁净 | **缺 `AGENTS.md` / `CLAUDE.md`**；本地散落 `.mimosa`(12.5MB)、`.dsh-ops`(8.7MB)、`.zcode`(9 份 plan)、空 `.claude`/`.agents` | **明显落后** | 建立权威 `AGENTS.md`（**本轮 P0 已落地**），统一约束人类与各类 AI 编程工具 |
| **5. 文档卫生与 SSOT 自动化** | 少量活文档 + CI 自动检测失效路径、死链与版本口径漂移 | 50 篇文档（650 KB），扫出 **41 处失效 `tools/` 路径、1 处死链、1 处过期 `1.4.0` 口径、TD-25 状态冲突、CI 文案漂移** | **中度落后** | 清理活文档漂移并将命令/路径防漂移纳入 `arch_guard.py`（**本轮 P0 已落地**），历史验收文档明确归档标记 |
| **6. 上下文工程与流式交互** | 渐进披露 Skill + 无效记忆墓碑出清 + 阶段/Token SSE 流式反馈 | 静态 Prompt 仅覆盖 36.4% 品类键；原生 `role: tool` 丢 `stale` 标记；UI 清空缺墓碑；**无 SSE 流式输出** | **中度落后** | 按 [HARNESS_CONTEXT_SPECIALIZATION_ANALYSIS.md](HARNESS_CONTEXT_SPECIALIZATION_ANALYSIS.md) 推进上下文 P0 出清，再评估阶段级 SSE 流式反馈 |
| **7. 可观测性与 FinOps** | OpenTelemetry / OpenInference 轨迹 + Token/成本/截断率/降级率 | 有本地 `tool_call_log` p95 与 `runTrace`，但缺 Token 用量、上下文截断计数、协议降级率与人工改写率 | **轻中度落后** | 在 `runTrace` 与本地统计表补齐轻量 Token/协议模式/截断标志字段，支持脱敏 JSONL 导出 |
| **8. 分发打包与自动化发版** | `uvx`/`pipx` 一键启动 + GitHub Actions Tag 自动构建与 Release | `pyproject.toml` 缺 `[build-system]`；`RELEASING.md` 全程手工 `git archive` + `sha256sum`；无 `release.yml` | **明显落后** | 补齐 PEP 621 `[build-system]`（**本轮 P0 已落地**），下一步补 `.github/workflows/release.yml` 自动化发版 |

---

## 4. 全仓文档漂移与仓库卫生清查实证

2026-11-30 只读扫描器对 19 份高频活文档及 CI 配置执行全量检查，发现典型漂移集中在 v1.6.0 将 `tools/` 迁移到 `scripts/` 后的文档滞后：

| 漂移类别 | 扫出总数 | 代表位置 | 本轮 P0 处理策略 |
| --- | :---: | --- | --- |
| **失效 `tools/*.py` / `.mjs` 路径** | **41 处** | `README.md:L110`、`README.en.md:L110`、`ARCHITECTURE.md`（5 处）、`RELEASE_CHECKLIST.md`（17 处）、`STORAGE_OPERATIONS.md`（5 处）、`PRICING.md`（2 处）、`NEXT_STAGE_ACCEPTANCE.md`（4 处）、`IMPLEMENTATION_ACCEPTANCE.md`（4 处）、`ROADMAP.md:L45`、`appendix-tech-debt.md:L40` | 活入口文档（`README*`、`ARCHITECTURE`、`RELEASE_CHECKLIST`、`ROADMAP`、`STORAGE_OPERATIONS`、`PRICING`、`annotate_case.py`）在本轮直接修正为 `scripts/`，并由 `arch_guard.py` 永久防回退；历史快照（`NEXT_STAGE_ACCEPTANCE` / `IMPLEMENTATION_ACCEPTANCE`）保留历史记录口径 |
| **失效 Markdown 相对链接** | **1 处** | `docs/ROADMAP.md:L126 -> DEVELOPMENT_PLAN.md`（已迁入 `docs/archive/DEVELOPMENT_PLAN.md`） | **本轮 P0 直接修复** |
| **过期“当前版本/债务”声明** | **2 处** | `docs/RELEASE_CHECKLIST.md:L170` 仍写“当前发布口径为 **1.4.0 参考版**”；`docs/ROADMAP.md:L159` 仍写“待裁定：TD-25” | **本轮 P0 直接修复** |
| **CI 注释/步骤名漂移** | **1 处** | `.github/workflows/ci.yml:L58` 仍写 `Run all four Playwright browser suites`（实际已 6 套件） | **本轮 P0 直接修复** |
| **本地散落 AI 工具目录** | **6 个未入库目录** | `.mimosa`（563 文件 / 12.5MB）、`.dsh-ops`（18 文件 / 8.7MB）、`.zcode`（9 份 plan / 47KB）、`.video_agent`（84B）、空 `.claude/`、空 `.agents/` | 均未被 Git 跟踪（`repo_guard` 通过）；在 `AGENTS.md` 明确规范：新协作上下文统一收敛至 `AGENTS.md` + `docs/`，不把临时工具目录入库 |

---

## 5. “去内卷、破闭环”的 30 / 60 / 90 天改进路线图

### 阶段一：第 1 周——补齐 AI 工程卫生基线（本轮 P0 已同步落地）

1. **建立仓库级 [AGENTS.md](../AGENTS.md)**：对齐 2025–2026 Agent-Native Repo 规范，让任意 Coding Agent 首轮即可掌握红线边界（零第三方运行时依赖、人工确认不可绕过、不伪造真实连接/语料）、`printops/` 分层规则、一键门禁命令与文档 SSOT 清单。
2. **活文档漂移清零 + 自动化守卫**：修复本轮扫出的核心活文档与 CI 漂移，在 [scripts/arch_guard.py](../scripts/arch_guard.py) 中新增 `check_doc_script_references()`，杜绝未来重构后文档命令再失效。
3. **补齐标准打包元数据**：在 [pyproject.toml](../pyproject.toml) 补充标准 `[build-system]` 与包发现配置，为 `pip install -e .` / `pipx` / `uvx` 一键分发扫清障碍（同时严格维持 `dependencies = []` 零运行时依赖）。
4. **打通“本地会话 → 真实脱敏语料”最小飞轮**：扩展 [scripts/annotate_case.py](../scripts/annotate_case.py) 支持 `--from-sqlite <db> --session-id <id>`（纯只读加载会话用户轮次 + 自动扫描手机号/邮箱/疑似联系信息并提示脱敏），将收集并标注 1 条真实案例的时间从 10 分钟压到 1 分钟内。

### 阶段二：第 2–4 周——打破“零真实闭环”（v1.7 核心战役）

> **战略建议**：在 `tests/eval_cases_real.json` 达到 **≥ 20 例**、真人走查完成 **≥ 8 人** 之前，主动冻结新的纯视觉/纯重构大功能，避免继续陷入合成内循环。

1. **真实语料破零（20 例目标）**：
   - 将 PrintOps 分享给 3–5 位实际有印刷需求的市场/设计/运营/印厂朋友，或使用脱敏历史咨询记录，通过 `python scripts/annotate_case.py --from-sqlite data/agent.sqlite3 --session-id <id> --name "真实-001"` 逐条核对入库；
   - 只要首轮收集到 5–10 例，立即重跑 `tests/evaluate_agent.py` 暴露规则 NLU 与真实口语的真实失配点（这是合成用例永远测不出来的最高价值反馈）。
2. **落地 Harness 与上下文 P0 修复（见 [HARNESS_CONTEXT_SPECIALIZATION_ANALYSIS.md](HARNESS_CONTEXT_SPECIALIZATION_ANALYSIS.md) 第 7 节）**：
   - 修复原生 `role: "tool"` 通道重放 `stale=True` 回执且丢弃 `stale` 标记的静默错误；
   - 为 `edit_fields(clear/reject)` 引入紧凑墓碑字段，杜绝旧对话历史引发的字段“僵尸复活”；
   - 品类切换同步出清旧 `fieldCandidates` / `rejectedFields` / `planMeta`；
   - 删除首轮冗余 `user.tools`（省 2.3KB），改为按当前 `productType` 动态注入紧凑 Schema（仅 ~222B），将 18 品类覆盖率从 36.4% 提至 100%；
   - 为假设性 What-If 提问（“如果加到 2000 张大概多少钱”）加前置语态守卫，阻止正则误篡改实单。
3. **建立可选真模型 VCR 录制/回放评测轨**：
   - 新增手动触发的 `scripts/eval_live_llm.py`（支持 `--record` 录制真实模型响应用于脱敏回放，`--replay` 离线回归），覆盖 DeepSeek / OpenAI / Claude 等至少 2 家真实端点在 15 条对抗/多轮用例上的轨迹通过率、工具调用准确率与延迟基线。

### 阶段三：第 2–3 月——对齐现代 AI 产品体验与分发标杆（v2.0 方向）

1. **轻量级 SSE 阶段/进度流式反馈（打破黑盒等待）**：
   - 无需引入外部框架，使用标准库 HTTP chunked / SSE 新增 `/api/chat/stream`（保留 `/api/chat` 兼容），先推送确定性阶段事件（`perceive → plan:round1 → tool:estimate_price → synthesis`）与模型流式文本分片，彻底改善慢推理模型（20–90 秒）的交互体验。
2. **FinOps 与 OpenInference 风格本地可观测增强**：
   - 在 `OpenAICompatiblePlanner` 捕获上游响应的 `usage`（`prompt_tokens` / `completion_tokens`）、上下文是否发生裁剪（`_contextTruncated`）与最终协议模式（`native_tools` vs `json_fallback`），写入 `runTrace` 与本地统计视图，让维护者看得见“上下文预算和降级率”。
3. **自动化发布流水线与低门槛分发**：
   - 新增 `.github/workflows/release.yml`：推送 `v*` tag 后自动跑完 `dev_check.py` + `build` 生成 wheel / sdist / source-zip + `SHA256SUMS.txt` 并创建 GitHub Release，将 `RELEASING.md` 从 5 步手工操作收口为 1 条 `git tag && git push`。
4. **文档瘦身与分层归档**：
   - 将 50 篇文档明确划分为 **6 篇核心活文档**（`README.md`、`AGENTS.md`、`docs/ARCHITECTURE.md`、`docs/ROADMAP.md`、`docs/RELEASE_CHECKLIST.md`、`docs/RELEASING.md`）与 **专题/归档文档**，停止在非活文档中重复声明当前版本号与测试总数，彻底根除文档维护税。
