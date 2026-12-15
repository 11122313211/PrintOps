<div align="center">

# PrintOps 印刷订单智能体

**把模糊的印刷需求，整理成规格可核对、依据可追溯的本地交接单**

[简体中文](README.md) · [English](README.en.md)

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
![Version](https://img.shields.io/badge/version-1.6.0--reference-blue)
![Python](https://img.shields.io/badge/python-3.9%2B-blue)

**Python 标准库运行时 · 本地优先 · 可选模型 · 人工核对与确认**

![PrintOps 工作台](docs/screenshots/workbench.png)

</div>

## 给谁解决什么

PrintOps 面向市场、设计、采购等非印刷专业用户。先描述用途和大致需求，再按提示补充品类、数量、尺寸、材料、颜色与交期；比较工艺方案、核对依据，生成本地交接单供供应商复核。

**北极星目标**：首次用户在 10 分钟内独立完成一份规格正确、关键参数已核对、依据可追溯的交接单。计时从首条有效需求开始，包含澄清、等待、修改、确认和导出；实际打开导出文件，确认内容与当前已确认订单版本一致，才算完成。“字段填满”或“可以生成”只是中间状态。

首轮验收采用 8 名未参与开发的非专业用户，每人一个指定任务：3 个名片、3 个单页、2 个标准宣传册。目标是至少 7 个任务在 10 分钟内独立合格完成，关键尺寸/数量错误、产品串项和过期确认沿用为 0；所有参与者理解估算不等于报价、订单尚未发送。**尚未完成真人验证**；固定任务卡、判定规则与空白评分表见 [真人走查包](docs/USER_WALKTHROUGH.md)。

## 当前能力与边界

- `VERSION` 为 **1.6.0 参考版**（2026-11-27 发布：`printops/` 分层模块化与原生 ESM 前端 + Agent Harness 工作台 + 交互式印前规格蓝图与工单小卡联动 + 浏览器原生 `FlateDecode` PDF 对象流深度预检与跨字段硬校验 + 量价拐点模拟器与工艺 What-If 只读试算 + Host/重定向/健壮性安全加固），实现与验证范围见 [CHANGELOG](CHANGELOG.md) 与 [发布门槛与验收清单](docs/RELEASE_CHECKLIST.md)。代码更新不等于稳定发布。
- 它是订单前置整理工具。当前没有真实供应商授权、HTTP transport 或 live 工具入口；确认、导出和打印都不代表供应商已接收。
- 参考估算来自版本化的 **illustrative 人工示例参数**，不是市场价、供应商报价或交期承诺。PDF 检查只提供基础线索，不能证明文件可直接生产。
- 真实脱敏语料目前为 **0**，严格发布门槛保持阻断。开发评测、演示输入、可用性任务和示例报价不能替代真实订单。
- 当前领域规则与演示输入使用中文；英文 README 是说明文档，不代表英文对话已通过验收。

## 快速开始

### 方式一：Windows 桌面版（免安装 Python，推荐非技术用户）

前往仓库 [GitHub Releases](https://github.com/11122313211/PrintOps/releases) 下载对应版本的 Windows 产物：
- **标准安装版**（`PrintOps-v*-win64-setup.exe`）：向导式安装与桌面快捷方式，订单库与配置保存在 `%LOCALAPPDATA%\PrintOps\data\`（升级/卸载不丢历史订单）。
- **绿色便携版**（`PrintOps-v*-win64-portable.zip`）：解压后双击 `PrintOps.exe` 即可运行（含 `PrintOps-MCP.exe`），数据随程序保存在同级 `data\` 目录。
- 双击启动后程序以系统托盘常驻、自动拉起默认浏览器（再次双击直接唤醒已有页面，右键托盘可打开数据目录、查看日志或安全退出）。本机自行打包命令：`pip install -r packaging/requirements-build.txt && python scripts/build_windows.py --mode all --smoke`。
- **代码签名与隐私**：官方 Windows 产物签名政策与零遥测声明见 [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md)（计划通过 [SignPath.io](https://signpath.io/) / [SignPath Foundation](https://signpath.org/) 提供免费开源 Authenticode 代码签名；正式签名启用前首次双击如遇 Windows SmartScreen 提示，核对 `SHA256SUMS.txt` 后点击「更多信息 → 仍要运行」）。

### 方式二：从源码直接运行（开发者 / macOS / Linux）

产品运行只需 **Python 3.9+** 和浏览器，不需要 npm、Playwright 或第三方 Python 包。

```bash
git clone https://github.com/11122313211/PrintOps.git
cd PrintOps
python3 server.py --check
python3 server.py
```

Windows 可在项目目录直接双击 [start.bat](start.bat)（CMD、PowerShell 均通用）：自动按 `PRINTOPS_PYTHON` → `.venv`/`venv` → 系统 Python 3.9+ 探测环境，并将全部参数（如 `--port`、`--data-dir`、`--no-browser`、`--no-tray`、`--foreground`、`--check`、`--version`）透传给 [统一启动器](printops/desktop/launcher.py)，实现无黑框转交 `pythonw.exe` 系统托盘常驻、端口冲突自动顺延、自动拉起默认浏览器与单实例唤醒（支持 `PRINTOPS_NO_TRAY=1` / `PRINTOPS_NO_BROWSER=1`）。macOS/Linux 直接运行 `python3 -m printops.desktop.launcher`（或手动运行 `python3 server.py` 后打开 [http://localhost:4174/](http://localhost:4174/)）；健康检查为 [http://localhost:4174/api/health](http://localhost:4174/api/health)。**不要双击 `index.html` 或使用 `file://`**，页面需要本地 API。首次使用无需配置模型，可直接走规则模式。

终端会显示本地访问令牌，服务页面会自动携带。curl 调试需要 `X-PrintOps-Token` 请求头，健康检查除外。默认使用 `PRINTOPS_STORE=sqlite` 和 `PRINTOPS_MEMORY_PATH=data/agent.sqlite3`；`memory` 模式只适合临时演示或测试，进程退出即丢失。历史、归档和完整备份见 [存储契约](docs/STORAGE_CONTRACT.md)。

| 启动问题 | 下一步 |
| --- | --- |
| 地址以 `file://` 开头 | 启动服务，改用上面的 HTTP 地址。 |
| 无法连接 / 健康检查失败 | 查看启动终端，确认进程仍在运行，再运行 `python3 server.py --check`。 |
| 服务重启后出现鉴权失败 | 重新打开服务页面以获取当前进程令牌；不要复制旧令牌。 |
| 4174 已被占用 | 先确认监听进程：macOS/Linux 用 `lsof -nP -iTCP:4174 -sTCP:LISTEN`；PowerShell 用 `Get-NetTCPConnection -LocalPort 4174 -State Listen`。 |

## 完整用途案例

以下为**人工编写的演示数据**。2026-10-15 使用内存存储、无模型的 Agent 验证了两轮输入、选择方案、生成及本地确认；这不是真人用时或新界面验收结果。界面入口可能随开发调整，以当前页面为准。

1. 输入：`门店开业要发给路人，约500张，下周要用。`
   系统先追问：“你想做哪一种印刷品？”用途不能代替生产规格，约数需要核实。
2. 示例中的用户确定采用单页后补充：`做单页，数量确定500张，成品210×297mm，157g铜版纸，双面四色，下周内，无特殊工艺。`
   系统规范为 `500 张`、`210 × 297 mm`（A4）、`157 g/m² 铜版纸`，生成三档方案。不知道材料时先要求解释或推荐，再核对所选参数；不要把示例答案当作所有用途的默认规格。
3. 查看差异与计价依据，在本例选择“经济方案”；核对仍为 500 张、上述成品尺寸及材料、双面四色、无特殊工艺、无需装订。选择其他方案可能改变材料或后道，需要重新核对。
4. 生成交接草稿，检查字段和供应商待核实事项。本例尚无文件，明确记录“文件待交付，价格与交期待供应商复核”，再作本地人工确认。
5. 导出并打开文件，核对内容、确认状态和版本。变更数量、尺寸、材料或方案后，重新生成与确认。右侧“查看交接资料”提供当前权威版本的交接预览、JSON/CSV/Markdown、工单小卡PNG和A4打印；历史中的完整备份另用于恢复/审计，详见 [存储契约](docs/STORAGE_CONTRACT.md)。

### 交接单内容样例

以下为上述规则运行生成的**本地交接草稿节选**，只展示规格与边界，不冒充已发送订单；实际订单号、版本、确认时间以运行记录为准。

```text
目标平台：通用印刷平台
供应商状态：仅本地草稿，生产能力、价格和交期需确认
印刷品：单页
数量：500 张
成品尺寸：210×297 mm
纸张/材料：157 g/m² 铜版纸
印刷颜色：双面四色
表面工艺：无特殊工艺
装订/后道：无需装订
交期：下周
```

本地确认备注：`仅核对本地交接内容；文件待交付，价格与交期待供应商复核。` 备注不会变成供应商承诺。待确认字段候选仍不能作为已确定生产规格生成交接单。

## 能力矩阵

| 能力 | 当前可用 | 限制与证据 |
| --- | --- | --- |
| 识别品类与补全参数 | 18 个目录品类、品类追问、修改/否定、多产品独立项 | 目录数量不等于全品类可估价；真实话术准确性仍待真实语料验证。 |
| 尺寸与依据 | mm 归一；cm/in、ISO 216 别名输入；成品/展开/刀模/包装未定语义/内尺寸/外尺寸分开保存 | 原文与候选保留；低置信度生产参数需确认。见 [订单契约](docs/ORDER_CONTRACT.md)。 |
| 有条件示例计价 | 18 个目录品类全部具备条件计价：名片、单页、数码印刷、邀请函、吊牌、PVC卡、信封封套、手提袋、PVC展板、联单、纸杯；宣传册/画册、折页、包装盒、标签、海报/喷画有各自条件 | 示例参数按 rate card `2026.12.01`（schema 3.0）人工标定；数量单位、材料、面数和计价尺寸必须明确；折页需展开尺寸，书刊需页数/装订，纸杯按已标定容量档（250/350/500ml，不自动换算），联单按联数（二/三/四联）与拼版大纸展开，PVC 展板按板厚档与数量阶梯。见 [计价覆盖](docs/PRICING.md#当前覆盖范围)。 |
| 未标定品类 | 目录内无——18 类全部可条件计价；目录外品类仍明确说明超出范围，已登记未标定品类返回 blocked 并透传成本表原因（`reasonDetail`） | 不能套用通用品类价格；未知工艺只返回已知明细与未计入项，不返回完整区间。 |
| 可解释估算 | Decimal 拆分材料、准备、运行、表面工艺、装订后道、模切、包装和最低收费补差 | `ready` 完整示例区间、`partial` 已知小计、`blocked` 补充原因；不含税、出厂口径，来源/版本/未包含项可查。 |
| 量价拐点与 What-If 试算 | `GET/POST /api/pricing/simulate` 只读模拟 5–6 档邻近印量总价与折合单价、自动识别单价降幅“性价比拐点”；支持切换纸张/印刷方式/表面工艺/品类专属驱动实时看差额，满意后显式写入订单 | 纯只读模拟（切换对比视图仅发 GET、不写库不增 revision、归档单可试算）；基于本地参考价卡估算，不含税运，不构成供应商正式报价。 |
| 交互式印前蓝图与工单小卡 | 零依赖原生 SVG 实时绘制平面裁切/3mm 出血/安全边/圆角、折页折痕分幅、画册参考书脊厚度与骑马钉厚页预警、包装盒等轴测 3D 线框图及 PDF 实测尺寸叠层偏差；工单小卡 PNG 同步嵌入缩略规格蓝图 | 图层开关为纯前端交互；书脊厚度按通用松厚度系数估算、图纸仅作前置规格核对参考，正式排版与打样以印厂实纸为准。 |
| 文件深度预检 | 浏览器原生 `DecompressionStream("deflate")` 本地解压 `FlateDecode` 压缩对象流（原稿不上传），逐页校验尺寸与横竖混排、实测单边出血 mm、比对 PDF 页数与订单页数及低清图片线索；多产品按 `itemId` 保留本地预览 | 提供本地印前元数据线索，仍不替代专业印前验收；没有文件必须标为待交付。 |
| Harness 工作台交互 | 对话行内可折叠运行胶囊（步骤链路/耗时/版本号）、字段变更 Delta 药丸、行内待确认候选门禁、诚实读秒等待条、`/` 斜杠工具命令、`Ctrl/Cmd+K` 全局命令面板与结构化 Diff/撤销横幅 | 所有写操作与确认状态仍由服务端 OrderStore 与 CAS 版本号权威把关。 |
| 记忆与恢复 | 后端 OrderStore 权威状态；SQLite/memory/custom、CAS、完整历史、归档与备份 | 内置默认 SQLite；memory 不持久；企业数据库需可信注册实现。 |
| 供应商连接 | 通用本地导出、未配置供应商、本地 mock；连接器协议与契约测试 | 没有真实供应商连接；mock/sandbox 结果不是实际生产能力。 |
| 交接与确认 | 权威交接草稿、本地人工确认、JSON/CSV/Markdown导出、工单小卡PNG、A4打印及独立完整备份 | 确认不是企业身份签章；导出不是发送。导出前复核当前版本，参数变化令旧确认失效。 |
| 工具调用统计 | 每次工具调用在网关计时落库（ok/failed/blocked/rejected 全终态），本地 `tool_call_log` 持久化；`GET /api/tools/stats?window=30d`（7/30/90 天）与设置工具箱统计视图 | 数据仅来自本机数据库（scope: local-only），不上传不共享；令牌守卫与其他接口一致；统计写入失败不影响对话主流程。 |
| 知识复核机制 | manifest 声明 90 天复核周期与下次复核日，`knowledge_review_status()` 返回 ok/due/overdue 与 rate card 余量；`scripts/knowledge_review.py` 离线检查（dev_check 非 `--quick` 路径挂载） | 复核到期在订单响应注入提示级 `knowledge_review_due` 风险；到期仅警告不阻断，结构性不一致才以退出码 1 失败。 |
| 草稿编辑与界面健壮性 | 草稿字段重绘按稳定 `data-field-key` 恢复焦点与选区，展开状态跨重绘保留；绑定前一次性元素 ID 存在性断言；错误文案单一来源（`PrintOpsJourney.ERROR_TEXTS`） | 响应在输入途中到达不再打断编辑；缺元素以汇总横幅报出并只跳过缺失项，不再借第一个 TypeError 让整页绑定失联。 |

## 界面预览

以下为 **2026-10-25、1.3.0 候选基线未发布工作区**的 Chromium 截图（`scripts/capture_journey_demo.mjs` 生成的合成订单），订单为人工合成展示数据；当前 UI 位置微调以实际页面和浏览器专项结果为准。390px 图片只验证桌面窄视口，不证明真实手机/触控适配。三阶段为“补充需求 → 比较方案 → 核对与交接”。

| 方案对比 | 390px 窄视口预览 |
| --- | --- |
| ![方案对比](docs/screenshots/plan-comparison.png) | <img src="docs/screenshots/mobile-390.png" width="260" alt="390px 窄视口预览"> |

## 开发与验收

CI（GitHub Actions）与本机执行同一条门禁 `scripts/dev_check.py`，发布检查以本机为准。漏洞报告方式见 [SECURITY.md](SECURITY.md)，开发约束见 [CONTRIBUTING.md](CONTRIBUTING.md)。

Python 运行时和单元/契约检查使用标准库。**浏览器开发测试另需 Node.js 18+、npm、固定版本 Playwright 和 Chromium**；它们不是启动产品的依赖。

```bash
python3 scripts/dev_check.py                           # 本机一键门禁：编译+单测+评测+知识复核+MCP冒烟+架构/安全守护（--quick 只跑编译与守护）
python3 -m unittest discover -s tests -p "test_*.py"
PYTHONPATH=. python3 tests/evaluate_agent.py           # 开发报告
PYTHONPATH=. python3 tests/evaluate_agent.py --release-gate --json
python3 scripts/knowledge_review.py                    # 知识复核门禁：dev_check 非 --quick 已自动挂载
python3 scripts/arch_guard.py                          # 架构与事实源守卫（0循环/0跨层/版本一致/JS语法）
python3 scripts/secret_scan.py
python3 scripts/repo_guard.py
python3 scripts/dsh_mcp_smoke.py
npm ci
npm run test:browser:install
npm run test:browser:all
```

严格发布门槛：合成字段准确率 ≥90%、可完成用例完整率 ≥80%；真实脱敏订单至少 20 例且字段准确率 ≥95%。真实语料缺失、为空、格式错误、不足或低准确率均以退出码 1 阻断。当前真实库为空；不加 `--release-gate` 的开发命令成功不能证明发布通过。

发布层级两档（2026-11-21 起）：稳定版门槛之外新增**参考版**（`--release-gate --tier reference`）——合成门禁全绿 + 活动 rate card 携带"公开挂牌参考价"来源 + 固定边界声明输出；真实语料不阻断但如实标注，语料格式无效仍阻断。参考版不是稳定发布：对外表述必须带"参考版"层级名，不得省略。判定细则见 [发布门槛与验收清单](docs/RELEASE_CHECKLIST.md) 的"发布层级"节。

2026-11-27（1.6.0 参考版）本轮 Python 单测 **669 项通过**（4 项按环境条件跳过），`dev_check.py` 八步全绿（compileall / unit tests / evaluation / knowledge review / dsh mcp smoke / arch guard / secret scan / repo guard）；Chromium 浏览器六套件共 **93 项通过**（journey **39**、UI 位置 **16**、UI 焦点 **17**、基础冒烟 **13**、Harness 工作台 **5**、印刷智能 E2E **3**）。123 条合成用例字段准确率 100%，不代表真人交接成功率。参考版门禁 `--release-gate --tier reference` 通过；严格稳定版发布检查因真实语料 0 例而按预期失败（组织性阻断）。完整证据见 [CHANGELOG](CHANGELOG.md)、[浏览器记录](docs/BROWSER_JOURNEY.md) 与 [发布清单](docs/RELEASE_CHECKLIST.md)；真实手机、真人走查与真实 dsh/模型仍待独立验证。

## 进阶：模型、MCP 与运行边界

### 可选模型

未配置模型时，规则 Agent、默认 SQLite 和 PDF 基础检查留在本机。启用 OpenAI-compatible 模型后，当前消息、有限历史、精简订单和工具结果发送到配置的 endpoint；确认该服务的日志与留存策略。模型不可用时保留规则回退。

设置页的"测试连接"会给出具体根因（Key 被拒、DNS 超时、端点不可达、TLS 失败等）并在首个网络性失败时立即返回；探测进行中关闭设置弹窗即取消请求。慢推理模型可通过 `PRINTOPS_LLM_TIMEOUT`（默认 20 秒，5–120 封顶）放宽单次规划预算，需同步调高 `PRINTOPS_REQUEST_TIMEOUT`（见 [请求预算](docs/RUNTIME_BUDGET.md)）。探测采用连通预探测与三跳并发，在单次往返内完成并附带每跳耗时；不可达结论 15 秒内复用，第二次点击自动强制重测。

模型请求使用最近 8 条历史（每条最多 2,000 字符）、订单摘要/工具结果各最多 12KB，并限制嵌套和集合规模。模型最多进行 3 轮有界工具规划，工具统一经过 `Agent.call_tool()`；参数不能携带任意完整订单取代本地状态。原生 `tools[].function` 不可用时回退 JSON envelope；模型未发工具调用时，规则按意图补齐必要校验、估价、术语解释或推荐。

公司模型在受信内网时，显式开启地址例外后启动：

```bash
PRINTOPS_ALLOW_PRIVATE_LLM_HOSTS=1 python3 server.py
```

在设置中填入公司提供的 base URL，例如 `https://llm.internal.example/v1`，程序请求 `/chat/completions`。这是示例地址；开关不会修复 DNS，须先接入公司网络/VPN。默认拒绝私有、环回等地址，开启例外后也保留其他 URL 检查；本地服务不应暴露公网。

### 无 npm/pnpm 的本地 host

```bash
python3 scripts/printops_local_host.py \
  --session-id local-demo \
  --message "做500张名片，成品90×54mm，300g铜版纸，双面四色，下周内"
```

该标准库 host 发现 `.dsh/skills` 下五个 skill，通过 stdio launcher 验证 MCP 边界，再使用规则 Agent；不调用 DeepSeek 模型，不等于真实 dsh headless 验收。`--interactive` 开启逐行交互，`--memory-path data/agent.sqlite3` 保留会话。只检查边界可运行 `python3 scripts/dsh_mcp_smoke.py`。

### 安全与数据

除健康检查外 API 要求进程内本地令牌；带 Origin 的跨来源请求被拒绝。静态文件采用白名单，源码、运行数据与 `.git` 不对外提供。模型 Key 不进入对话、运行 trace 或交接导出；本机 `data/llm_config.json` 使用权限 600，环境变量可避免写入该文件。SQLite 启用 WAL 与 busy_timeout，损坏会话隔离保存；更多边界见架构、存储契约及路线图。

## 文档与路线图

| 文档 | 内容 |
| --- | --- |
| [组件状态](docs/UI_STATES.md) / [浏览器流程验收](docs/BROWSER_JOURNEY.md) / [浏览器冒烟](docs/BROWSER_SMOKE.md) | 界面状态契约、自动化浏览器验证与边界。 |
| [真人走查包](docs/USER_WALKTHROUGH.md) / [度量口径](docs/plan/appendix-metrics.md) | 固定任务卡、8 人分配、独立复核、空白记录与事件设计。 |
| [持续目标](docs/ROADMAP.md) / [发布清单](docs/RELEASE_CHECKLIST.md) | 当前优先级、已实现与未闭合门槛。 |
| [架构](docs/ARCHITECTURE.md) / [订单契约](docs/ORDER_CONTRACT.md) | 模块、字段证据、尺寸语义和权威状态。 |
| [存储](docs/STORAGE_CONTRACT.md) / [计价](docs/PRICING.md) / [供应商连接器](docs/SUPPLIER_CONNECTORS.md) | 可替换契约、示例成本与未来接入条件。 |
| [存储操作](docs/STORAGE_OPERATIONS.md) / [成本算例](docs/PRICING_WORKED_EXAMPLES.md) / [连接器扩展示例](docs/SUPPLIER_EXTENSION_GUIDE.md) / [请求预算](docs/RUNTIME_BUDGET.md) | 备份恢复、人工复核计算、第三方本地接入和运行时边界。 |
| [文件管理](docs/FILE_MANAGEMENT.md) / [dsh 集成](docs/plan/dsh-print-agent.md) | 提交边界与可选集成。 |
| [开源选型](docs/OPEN_SOURCE_OPTIONS.md) | 零依赖约束下的可选外部生态参考。 |

v1.6.0 延续**参考版**层级发布（2026-11-27）：在 v1.5.0 全 18 类条件计价与 123 例合成评测的基础上，完成 `printops/` 分层包与原生 ESM 前端模块化重构、Agent Harness 工作台升级、安全加固批（TD-26/27/28）及 TD-25 双轨零分歧对齐，并交付三大印刷智能能力（交互式规格蓝图 + 工单小卡缩略图、浏览器原生 `FlateDecode` PDF 流解析与跨字段硬校验、量价拐点模拟器与工艺 What-If 只读试算）。稳定版发布门槛（真实语料 ≥20 例、8 人真人走查）保持组织性阻断、不声明稳定发布——参考版 = 合成门禁全绿 + rate card 公开挂牌参考价标定（7 品类 + 2 变体，sd2000.com 实测记录见 `docs/plan/sd2000-price-probe-2026-11-21.md`，采集面已封版转季度复核）+ 固定边界声明（见 `docs/RELEASE_CHECKLIST.md` “发布层级”节）。参考版报价口径为公开挂牌参考价，非供应商授权报价。真实供应商接入仍待另行授权、官方协议、身份认证、服务器确认和 sandbox 验证；不会因存在连接器接口而自动开启。

## 贡献与许可证

欢迎 Issue 与 PR；提交前运行相关 Python/浏览器回归、开发评测与敏感扫描，发布时额外运行严格门槛并保存证据（操作手册见 [RELEASING](docs/RELEASING.md)，门槛判定见 [发布门槛与验收清单](docs/RELEASE_CHECKLIST.md)）。本项目采用 [GNU AGPL-3.0](LICENSE)（`AGPL-3.0-or-later`）开源协议 © PrintOps contributors：分发衍生版本或将修改后的版本作为网络服务对外提供时，均须按相同协议开放对应源代码。

品类目录参考盛大印刷公开产品导航（[sd2000.com](https://www.sd2000.com/)）等公开信息，仅用于参数整理，不代表供应商实时价格、产能或交期。
