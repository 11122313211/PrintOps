# Changelog

## Unreleased - 2026-11-30（维护治理基线、架构防漂移守卫与只读脱敏标注）

1. **维护治理与文档防漂移基线**：新增仓库权威规范 `AGENTS.md`（原两份阶段性诊断/对齐报告已随后续演进落地并清理）；清零 11 份核心活文档与 CI 中旧 `tools/` 路径残留及 Markdown 死链。
2. **架构守卫与打包元数据升级**：`scripts/arch_guard.py` 新增 `check_doc_script_references()` 活文档引用校验与 `pyproject.toml` 版本号一致性校验；`pyproject.toml` 补齐标准 `[build-system]`（`setuptools>=64`）且保持 `dependencies = []` 零运行时依赖。
3. **本地会话 → 真实评测语料只读导出**：`scripts/annotate_case.py` 新增 `--from-sqlite` + `--session-id` 只读（`?mode=ro`）提取与 `detect_pii_clues()` 脱敏提醒；新增 `--list-sessions` 列出本地 SQLite 会话概要；补齐 `tests/test_arch_guard.py` 与 `tests/test_annotate_case.py` 回归单测。
4. **设置弹窗本地 401 令牌自动续期**：抽取 `web/js/api.js` 同源 `fetchLocalAccessToken()`，当本地服务重启导致设置弹窗内「测试连接 / 保存 / 清空」遭遇本地 `401 UNAUTHORIZED` 时自动刷新同源令牌并静默重试一次（失败时明确提示本地服务可能已重启、并非远端模型故障），避免弹窗 top-layer 遮挡底层恢复卡片导致误判；新增 `tests/browser_smoke.spec.mjs` 回归用例。
5. **上下文清零与 18 品类 Schema 动态注入**：新增有限 `fieldTombstones`（≤32 条）与 `V1–V4` 污染防线（清零/拒绝/否定字段墓碑不重填、过时 `tool_result` 替换为摘要占位符、切换品类清理跨品类残留候选与 `planMeta`、精简过时预检回传）；通过 `activeProductSchema` 动态按当前品类注入专属 `productSpecs` schema，`PLANNER_PROMPT_VERSION` 升级至 `"2"`，并合并清理重复的 `toolResult` / 冷启动工具描述冗余（`tests/test_harness_context_clearing.py`）。
6. **强模型防阻断与领域技术债清偿**：新增 `A5` 只读假设 What-If 试算守卫（直接路由 `simulate_what_if` 而不写库/不改 `revision`）、`M3a` 否定语境忽略品名切换、`propose_order_patch` 规划器内置补丁桥（保持 `/api/tools` 公开 8 工具不变）与分阶段 `stage_guidance`；偿还 **TD-09**（新增折页压痕裂纹、深色实底爆裂与专色/烫金陷印规则，含 `INDUSTRY_RISK_RULES`）与 **TD-24**（NFKC 全角标点映射边界，修复子句窗口依据截断精度）；优化 `#starter-panel` 首次用户三步清晰上手与边界说明。
7. **FinOps 观测、VCR 评测与 stdlib SSE 流式对话**：新增 `scripts/eval_live_llm.py` 与 12 例离线 VCR 契约套件（`tests/fixtures/live_llm_vcr_cases.json`）；后端与存储层新增 `llm_call_log` 有界环、usage token 统计、截断/回退观测、`/api/tools/stats` `llmSummary` 聚合与前端 Run Capsule 耗时/Token/字节展示（`tests/test_finops_and_vcr.py`）；新增纯标准库 `POST /api/chat/stream` SSE 端点（先做 CAS/归档前校验再开启 `text/event-stream`，规则模式保持兼容 `/api/chat`，LLM 模式流式透传阶段事件与正文 delta 且屏蔽裸 JSON 括号，支持上游非流式 JSON 回退；`tests/test_chat_stream.py`）。
8. **LLM 层反向解耦与自动化发布流水线**：通过 `register_plan_contract` + 可选契约注入移除 `printops/llm/plan_validator.py` 对 `printops.domain` 的导入，在 `scripts/arch_guard.py` `FORBIDDEN_EDGES` 中锁死 `printops.llm` 禁止依赖 `domain/pricing/supplier/tools`；新增 `.github/workflows/release.yml` 标签触发流水线（串联 `scripts/dev_check.py`、`--release-gate --tier reference`、`python -m build` / `git archive` / `SHA256SUMS.txt` 与 Release 草稿创建）。
9. **Windows 桌面版 `.exe` 打包体系与 GitHub Releases 自动化分发**：在 `printops/runtime/paths.py` 落地“只读 `BUNDLE_ROOT` + 自适应可写 `DATA_DIR`（开发/便携/安装/环境变量四态）”双根分离模型并兼容无控制台流与滚动文件日志；新增纯标准库 `ctypes` Win32 桌面壳 `printops/desktop/`（系统托盘菜单、按数据目录隔离的单实例互斥锁、端口冲突自动顺延、自动拉起默认浏览器与关机优雅停机，0 第三方运行时依赖）；新增 `packaging/`（PyInstaller 共享目录多入口 `printops.spec` 同时产出 `PrintOps.exe` + `PrintOps-MCP.exe`、Inno Setup 6 安装脚本 `printops.iss`、多尺寸应用图标）与 `scripts/build_windows.py`（支持分阶段 `binaries/package/smoke-only` 与 4 项无源码隔离端到端冒烟）；扩展 `.github/workflows/release.yml` 与 `ci.yml` 实现门禁后自动构建、SignPath Foundation 双阶段 Authenticode 自动签名钩子、冒烟并同步上传便携 ZIP 与安装版至 GitHub Releases，并新增双语 `CODE_SIGNING_POLICY.md`（新增 `tests/test_runtime_paths_and_desktop.py`）。
10. **项目目录收口与文档瘦身**：移除遗留旧前端入口 `web/app.js` / `web/styles.css`（同步精简 `printops/web/server.py` 静态白名单与 `tests/test_http_handler.py`）、3 个无引用根目录垫片（`domain_vocab.py` / `measurement_model.py` / `perception_candidates.py`）及已完结的阶段过程/归档/诊断文档；修正 `printops/agent/context_projector.py`、`data/README.md` 与活文档中残留的旧 `tools/` 路径及失效链接。
11. **启动脚本统一与胶囊按钮修复**：统一 `start_windows.bat`、`start_windows.ps1`、`start_mac.sh` 经 `python -B -m printops.desktop.launcher` 启动（自动检测 Python 3.9+、端口顺延、自动打开默认浏览器，Windows 双击默认无黑框系统托盘与单实例唤醒）；修复 `web/css/harness.css` 在 `≤1050px` 下 `#trace-jump`（“轨迹”）被 `min-height: 44px` 拉成圆球的问题，保持横向椭圆胶囊外观并以不可见伪元素保留 44px 触控热区。
12. **启动脚本收口为单一 `start.bat` 与统一启动器深度优化**：将根目录原有的三个平台脚本收口为单一 [start.bat](start.bat)（同时兼容 Windows 资源管理器双击、CMD 与 PowerShell，移除冗余的 `start_windows.bat` / `start_windows.ps1` / `start_mac.sh`，macOS/Linux 直接经 `python3 -m printops.desktop.launcher` 启动）；`start.bat` 精简为纯薄入口（按 `PRINTOPS_PYTHON` 显式校验快速失败 → `.venv`/`venv` → 系统 Python 3.9+ 顺序探测，兼容含空格路径与 `.bat`/`.cmd` shim，非交互场景自动跳过 `pause`）；将 Windows `pythonw.exe` 无黑框后台转交收口进 `printops/desktop/launcher.py`（新增 `--detach` / `--foreground` 与 `PRINTOPS_NO_TRAY` / `PRINTOPS_NO_BROWSER` 环境变量支持，修复原 `.bat` `for /f` 含空格 Python 路径失效、带参丢失托盘转交、快速连击双实例竞态及托盘初始化失败误返回退出码 0 等问题；`printops/web/server.py` 浏览器延时打开改用 daemon Timer 并在停机时取消；`pyproject.toml` 新增 `printops` 统一 CLI 入口），并在 `tests/test_runtime_paths_and_desktop.py` 补齐回归测试。
13. **前端现代化重构（Vite 6 + React 19 + TypeScript + Tailwind v4）与全量交互/视觉打磨**：新增 `frontend/` 构建期源码并编译输出纯静态运行产物至 `web/`（运行期与打包 100% 零 Node.js 与外部 CDN 依赖）；修复 SVG 印前蓝图样式映射与标注重叠、侧栏历史溢出与窄屏矮屏输入可见性、高对比度用户气泡 WCAG AAA（≥7:1）配色、方案卡片价格截断与核对清单字段去重/待处理数对齐、设置弹窗目录/工具统计/历史预拉取与 401 令牌续期；修复 `Agent.upload` 多产品项聚焦持久化、跨订单写操作隔离、停止等待软分离与鉴权失败草稿保留、移动端抽屉焦点循环与内嵌关闭按钮；NLU 与计价引擎补齐「双铜版纸/双铜」至「铜版纸」映射。验收：`npm run check:frontend`（17 项 Vitest 单测）与 6 套 Playwright E2E 共 **94 / 94** 全绿，`python -B scripts/dev_check.py` 8 步全绿。
14. **开源协议变更（MIT → GNU AGPL-3.0）**：将仓库开源许可证由 MIT 变更为 OSI 认证的 [GNU Affero General Public License v3.0 (`AGPL-3.0-or-later`)](LICENSE)，要求所有分发衍生版本或将修改后版本作为网络服务对外提供的后续开发同样按 AGPL-3.0 开放对应源代码；同步更新 `LICENSE`、`pyproject.toml`、`package.json`、`scripts/build_windows.py`（`LegalCopyright`）、`README.md`、`README.en.md` 与 `CODE_SIGNING_POLICY.md`。

## v1.6.0 - 2026-11-27（参考版：分层重构、Harness 工作台与三大印刷智能升级）

本版本延续**参考版**层级发布（`--release-gate --tier reference` 退出码 0，稳定版门槛仍因真实语料 0 例与 8 人真人走查待验按预期阻断）。合并收口 v1.5.0 之后的全部安全加固、模块化分层、Harness 工作台与三大印刷智能能力：

1. **交互式规格与印前示意图引擎 + 工单小卡 Canvas 联动**：新建 `web/js/blueprint.js` 与 `web/css/blueprint.css`（纯原生 SVG/DOM，零依赖、零不安全 `innerHTML`，支持高对比主题与 390px 窄屏无横向溢出）。覆盖平面物料（裁切/3mm 出血/安全边/圆角/圆形/挂孔）、折页（折痕分幅与包心折内页 1~2mm 避让提示）、画册/宣传册（按页数/克重/纸种松厚度系数计算参考书脊厚度 mm + 放大剖面 + 骑马钉厚页预警）、包装盒等轴测 3D 线框图（分色标注 L/W/H 与开盖方向）及纸杯容量示意；支持纯前端图层开关与 PDF 实测尺寸叠层偏差对比；`web/workcard.js` 同步为有明确尺寸的产品项在导出 PNG 工单小卡内量高绘制精简印前尺寸缩略示意图条。新增 `tests/test_blueprint_logic.py`（7 项）。
2. **浏览器原生 PDF 对象流深度解析 + 服务端跨字段硬校验**：新建 `web/js/pdf_parser.js` 并升级 `web/js/pdf.js`，使用浏览器标准 `DecompressionStream("deflate")` / `deflate-raw` 原生本地解压 `FlateDecode` 压缩对象流（`/Type /ObjStm`、`/Type /XRef`，内置防压缩炸弹预算上限），逐页校验 `MediaBox / TrimBox / BleedBox / Rotate` 尺寸与方向一致性、计算实测单边出血 mm、提取图片像素低清线索（上报 JSON 严格 `< 8KB`），并将本地预览升级为按 `sessionId::itemId` 索引的多产品持久缓存（切换产品项零丢失）。服务端 `printops/tools/registry.py`（`preflight_file`）结合 `tool_gateway.py` / `delivery_lifecycle.py` 透传权威订单的 `pages` 与 `productType`（不改 `TOOL_SCHEMAS["preflight_file"]` 公开白名单），新增 PDF 页数 × 订单页数跨字段一致校验、画册奇数页预警、实测出血阈值判断、多页混排与低清图预警。新增 `tests/test_pdf_preflight_deep.py`（12 项）。
3. **量价拐点模拟器 & 工艺 What-If 只读试算器**：新建 `printops/pricing/simulator.py`（纯标准库 `Decimal` 精确运算、白名单覆盖校验、原单不可变）并在 `printops/web/server.py` 挂载只读接口 `GET /api/pricing/simulate` 与 `POST /api/pricing/simulate`（不写库、不递增 revision、归档单可读、受本地令牌与同源守卫保护）；前端新建 `web/js/pricing_simulator.js` 与 `web/css/pricing-simulator.css`，进入对比视图严格只走 GET 加载 5–6 档邻近印量与折合单价、自动识别“性价比拐点”，支持纸张/印刷方式/表面工艺/品类专属驱动的实时 What-If 差价试算与显式点击写入订单（走标准 `/api/fields` + CAS）。新增 `tests/test_pricing_simulator.py`（32 项）与 `tests/test_v16_features_api.py`（5 项）。
4. **分层包模块化与 Agent Harness 工作台（`cd35565`）**：核心后端拆分为 `printops/` 分层包（`domain / pricing / storage / supplier / tools / llm / agent / mcp / web / runtime`，根目录保留薄兼容垫片零破坏），前端拆分为 16 个原生 ESM 模块 + 6 个模块化 CSS + `store.js` 单一状态源，新增 `scripts/arch_guard.py` 架构与事实源守卫；工作台升级为 Harness UI（行内可折叠运行胶囊、字段 Delta 药丸、行内待确认候选门禁、诚实读秒等待条、`/` 斜杠工具命令、`Ctrl/Cmd+K` 全局命令面板与结构化 Diff/撤销横幅）；偿还 **TD-25**（估价意图两轨 `workflowStage` 对齐，`KNOWN_DIVERGENCES` 清零）。
5. **安全加固批（TD-26 / TD-27 / TD-28）**：
   - **浏览器侧 DNS rebinding 链路闭合（TD-26）**：`server.py` 新增 Host 头白名单 `LOCAL_HOSTNAMES`（仅 `127.0.0.1`/`localhost`/`::1`），`_guard()` 与 `serve_static()` 前置 `_host_allowed()`，非环回 Host 一律 403 `FORBIDDEN_HOST`。
   - **模型请求禁用 3xx 跟随（TD-27）**：`llm` 层进程级安装 `_NoRedirect` opener，任何 3xx 以 HTTPError 硬失败，防止 `Authorization: Bearer` 跨主机外泄与绕过私网校验。
   - **健壮性低危批（TD-28）**：深嵌套 JSON `RecursionError` 归 400、`/api/orders` 分页 clamp（1~500）、会话锁有界驱逐（in-use 保护）、日志控制字符转义、rate card 数值绝对上界、`markdown.js` 剥 NUL、`secret_scan` 扩充六类凭据形态、NLU 合并别名正则单趟扫描（O(n²)→O(n)）。
6. **验收**：`python scripts/dev_check.py` 八步全绿（**669 项 Python 单测通过**，4 项环境跳过；123 例合成评测字段准确率 100%；`--release-gate --tier reference` 退出码 0；严格稳定版 `--release-gate` 按预期因真实语料 0 例退出码 1）；Chromium 浏览器 **6 套件共 93 项通过**（journey 39 / ui_positions 16 / ui_focus 17 / browser_smoke 13 / ui_harness 5 / 新增 ui_print_intelligence 3）。

## v1.5.0 - 2026-11-22（参考版：双轨差分断言与长尾评测收口）

v1.5 薄背包按《v1.5 薄背包执行计划》（已完结并清理）执行，两卡当日落地；发布口径复用**参考版**层级（活动 rate card market-listed 来源不变，`--release-gate --tier reference` 退出码 0，稳定档保持组织性阻断）。

1. **TD-08 双轨行为差分断言（V5-01）**：`tests/test_dual_track_equivalence.py` 10 组——同一句话规则轨与 LLM 轨（ScriptedPlanner 剧本）各跑一次 `chat()`，**等价面**（订单字段值/missingFields/workflowStage）必须一致，**白名单差异面**（fieldMeta 翻牌 model/0.68、消息文案不同源、toolReceipts 形态、planner 意图抢跑、size 派生字段不跟随翻转的不对称）逐项钉住；变异自证两轮红→恢复→绿。提示词契约绊线：`llm_adapter.py` 增 `PLANNER_PROMPT_VERSION = "1"` 变更锚（唯一产品代码改动，提示词字节零变化）+ `PlannerPromptContractTest` 5 例——JSON 输出形态/patch 白名单/工具规则/置信语义任一从 system prompt 丢失即红，"换提示词的影响"从静默漂移变为可见测试红。`tools/compare_modes.py` 差异报告 CLI（`--json`/`--baseline` 支持跨提示词版本对比；KNOWN_DIVERGENCES 台账只许缩不许涨；`--replay` 按计划有意收窄不实现）。
2. **TD-10 长尾品类评测用例（V5-02）**：`_longtail_cases()` 12 例（tag=长尾）——纸杯容量档/内淋膜、喷画灯布平米/写真布视距、PVC卡 0.38mm 冲切/磁条、联单三联打号/四联、手提袋牛皮纸扁绳/白卡纸承重、异形标签枚计/万枚改张多轮；合成语料 111→**123 例全绿**（390/390 键，字段准确率 100%，完整率分母未动）；expected 只钉原话明确提到的字段，取值按品类 hint 口径 + 引擎探针实测；6 条话术口径勘误随 TD-09 评估（含"PVC异形冲切卡"品类边界缺口、手提袋"白卡"hint/提取器不一致），产品代码零改动。
3. **登记册**：新债 TD-25（估价意图两轨 workflowStage 分歧：规则轨不置态 vs call_tool 置 "quote" 粘性，V5-01 发现，待裁定）；TD-08/TD-10 迁 B.5 趋势表（偿还版本 1.5.0）。
4. **验收**：dev_check 六步全绿（611 项单测/123 例评测）；PYTHONHASHSEED=1/2/3 全量三次全绿；CI 四组合（windows/ubuntu × Python 3.9/3.14）在 V5-02（491054c）与 V5-01（bd8062c）提交上全绿；Mimosa deep 重扫十次均 114 项、无新 hypotheses、依赖零命中（末次 scan-2026-11-22T08-12-54.636Z，seal sha256:1037bac1…，覆盖 bd8062c，随本版收口提交记入 TD-22）。

## Unreleased - 2026-11-03（右栏卡片堆叠）

- **订单草稿栏由通栏列表重塑为卡片堆叠**：右栏自身改为纵向 flex（块间距统一由 gap 驱动），上传区、三张填写组（概览/规格/工艺）、待处理清单、供应商接口、询价全部成为独立卡片——纸底 + 1px --rule 描边 + --radius-md 圆角 + --shadow-hard 印刷偏移阴影；hairline 通栏分隔线（`.draft-groups` border-top、`.draft-group` border-bottom）删除。填写组走表面阶梯：闭卡 --paper-light → 悬停弹簧上浮 1px（--ease-spring-fine）→ 展开 --paper-raise + --shadow-soft + 边加深（"open = lift, not color"）；summary 按压微缩放（scale .99）。待处理清单/询价保留金/黄铜语义左竖线并并入同一卡签名；`estimate-panel`（中栏）样式拆分不受影响。
- **非线性动效（纯 CSS，零 JS）**：面板每次从折叠态展开时卡片按「排字落位」次序入场（`card-deal` keyframes，emphasized 曲线 + 50/110/170/230ms 递增延迟，fill-mode backwards 保证动画结束后 hover 弹簧不被锁死）；文档链接与上传区仅做淡入——ui_positions 会在动画窗口内读取它们的 boundingBox，这两块不允许 transform 位移。填写组新增**编辑聚焦高亮**：卡内任一控件获得焦点（含点击 summary）时整卡描边转品牌红，展开卡叠加强度光环（`:focus-within`，纯 CSS）。卡片不加 `overflow: hidden`，字段 tooltip 仍可溢出卡缘；动态重渲染节点（field rows / 多产品条目）不参与动画；全部新动画被既有 `prefers-reduced-motion` 熔断覆盖。明确不做 `::details-content` 高度展开动画（需 overflow 裁切，会裁掉 tooltip）。`app.js` 逐字未动；styles.css 版本号 bump 为 `20261103-card-stack-1`。
- **验收**：Chromium journey 39 / browser_smoke 13 / ui_positions 16 / ui_focus 17 全部通过；dev_check 六步全绿；1440px 实景截图人工核验卡片堆叠、focus-within 红描边、闭卡悬停、待处理清单/供应商并栈观感；390px 移动端抽屉核验堆叠正常（顶部白块为既有 sticky 返回钮，非回归）。

## Unreleased - 2026-11-02（输入框高度手柄与返回导航统一）

- **输入框高度可手调**：composer 顶边新增 `.composer-resize` 手柄（role=separator，44–280px 区间）——拖动调高、双击复位 44px、上下方向键 ±16px 微调；手调值持久化到 `printops_layout.composerH`，自动长高（autoGrow）以手调高度为下限。`#phase-back` 统一返回按钮进驻 journey-meta 行，替代 compare/review 两 pane 各自的返回钮（`data-view="intake"` 语义保留，测试 fixture 同步走 `#phase-back`）。占位文案改为「我们想印刷什么」。
- **动效与减少动态**：设置面板切换与询价/估算/品类上下文显现时触发一次 reveal 动画；聊天滚动改 `scrollBehavior()`（尊重 `prefers-reduced-motion`）；设置弹窗入场过渡配套 `dialogSettled` 测试等待，避免几何测量拿到 scale 中间值。`.gitignore` 补 Playwright 产物目录 `test-results/`。

## Unreleased - 2026-11-01（核对页底部操作台重排）

- **动作区与导出区统一为一套面板，消除"大大小小"**：此前交接单下方的三个动作按钮（主/次各 11–12px 字号、约 21px 高、三种内距）与无面板的导出区（4 列小按钮 + 通栏工单小卡）视觉互不隶属。现 `#phase-review .order-actions` 与 `.order-export` 共用同底色（--paper）+ 1px --rule 描边 + --radius-md 圆角 + 统一内距的"操作台"面板；按钮分级但同级严格等高——主按钮满行 42px/12px 字，次动作两列 38px/12px 字，导出选项 5 列等宽 36px（≤1050px 全部恢复 44px 触控基线）。
- **层级随订单状态重排**：交接单生成后主按钮"订单草稿已生成"由"红底禁用"降为安静状态条（纸深底 + 弱字），视觉焦点让给下一步「确认交接单」（升为红底主按钮，与复制订单信息并排）；确认完成后转绿底（--green-pale），与 `.draft-status.ready` 的完成语义一致。工单小卡不再通栏特置，与其它导出格式同尺寸等宽排列（预览先行交互不变）；原 `repeat(4)` 导出网格覆盖层与 `grid-column: 1/-1` 通栏规则删除，列数统一由面板规则管理（≤700px 收两列）。
- **验收**：journey_edges 22 / ui_positions 16 / ui_focus 17 / browser_smoke 13 全部复跑通过（导出交互均按 data-format 选择器定位，不受布局影响）；styles.css 版本号 bump 为 `20261101-review-desk-1`；用户订单 C213F57724BC 实景截图核验：状态条 + 红色确认/描边复制并排 + 五枚等宽导出钮一行。

## Unreleased - 2026-11-01（小卡与交接单同详）

- **工单小卡升级为"交接单图像版"，内容与印刷订单交接单一一对应**：此前小卡只挑 8 个核心字段做摘要，用户反馈需要和交接单一样详细。现 `workcard.js` 按交接单 markdown 的结构全量渲染：头部增加确认时间/确认版本/尺寸单位行；每个产品项列出**全部**生产字段（含 `dimensions.*` 尺寸明细与 `productSpecs.*` 品类参数，值空缺时与 markdown 的 text() 同规显示"待确认/待补充"，每格右上角带字段状态角标——已核对/已填写弱化、待补充/候选待核对警示色）；新增**工艺方案**节（标题/印刷方式/组成）、**印刷文件**节（文件名·检查状态、检查范围、限制、检查时间）、**文件基础检查**表（基础检查项 | 结果 | 说明，按状态着色）与**文件复核提醒**行；卡尾**交接说明** = 文档 notes + 交接阶段事项（与 markdown 同源）。画布高度随内容自适应（合成单实测约 1800+ 逻辑像素），预览对话框内滚动查看。眉题改为"印刷工单 · 交接单图像版"。
- **验收**：node --check 通过；journey work card 用例复跑通过并人工核验新卡面（全字段格、状态角标、警示值、工艺/文件/交接说明各节齐全）；尺寸提示与既有四套件不受影响（仅 workcard.js 与 index.html 版本号变更）。

## Unreleased - 2026-11-01（尺寸校验可读性）

- **尺寸阻塞文案直接教用户怎么写**：单轴/无单位尺寸（如圆形徽章的"50mm"、无单位的"90×54"）会被 `_parse_size_mm` 按"无法消歧"拒绝（解析器绝不猜直径、绝不猜单位），但原阻塞项只说"需明确 mm 数值"，用户无从知道该怎么改。现 `validate_order` 的缺失标签扩写为"成品尺寸（需明确 mm 数值，请写成 宽×高，如 50×50mm；直径等单边尺寸也请补成两轴）"，最终以"…尚未满足生产要求。"呈现在待处理清单、任务栏与对话里；既有测试只钉住"需明确 mm"子串，不受影响。
- **评审编辑器内联格式提示**：核对清单中 `size` 与 `dimensions.*` 字段的编辑器在输入框下方新增灰字提示"格式：宽×高 mm，如 50×50mm；圆形直径也请写成两轴；A4 等标准纸名可直接写"（journey.js `.review-field-hint` + styles.css），用户点"处理这一项"直达编辑器时即刻看到可抄写的格式，不必等保存后再撞校验。
- **验收**：新增单测（单轴 "50mm" 阻塞文案必须包含 "如 50×50mm"）通过；dev_check 六步全绿；journey 39 / ui_positions 16 / ui_focus 17 / browser_smoke 13 复跑全绿；活站点重启后 Computer Use 实测：待处理清单与任务栏显示新文案，"处理这一项"打开的编辑器中提示可见（用户订单 C213F57724BC 实景核验）。

## Unreleased - 2026-11-01（工单小卡导出）

- **核对与交接导出区新增第五入口「工单小卡」**：在 JSON / CSV / Markdown / 打印 PDF 之下通栏一行（`data-format="card"`，与"即下载"的数据导出视觉区隔——它先开预览再决定下载/复制）。点击后弹出现有 dialog 视觉签名（纸底 + 4px 红顶边 + 软投影，`#workcard-dialog`）的预览框：卡面画布即导出内容（所见即所得），操作区提供「下载 PNG」（`printops-workcard-{orderId}-r{revision}.png`，2x 高清，命名与 handoff 系列对齐）与「复制图片」（`ClipboardItem` 直贴聊天工具；环境不支持时按钮自动隐藏，沿用 settings-capabilities 探测模式）。revision 校验复用 `currentHandoff()`，订单已变化时照旧拒绝导出。
- **卡面为竖版摘要，零依赖 Canvas 手绘**：新增独立模块 `workcard.js`（`PrintOpsWorkCard.renderCard/cardFileName/open`，UMD 同 markdown.js，不引 html2canvas 等第三方库）。结构 = 红色印条 + 不对称铅字圆角品牌块 + eyebrow + 状态徽章（已本地确认/未确认草稿/已失效，颜色随状态域）+ mono 单号行 + 双细线分隔 + 每产品项衬线标题与 2 列参数格（数量/成品尺寸/纸张/印刷颜色/表面工艺/装订/页数/交期，只取有值字段——待确认候选 value=null 不上卡，与交接单"不提升候选"同规；超长值逐字符断行、两行后省略号）+ 黄铜交期强调条（多产品交期不一致时显示"以各产品项约定为准"，不替用户拍板；右侧为文件检查 n/n 或产品数）+ "生成于 … · 本地交接资料 · 尚未发送供应商"页脚（呼应打印页脚文案）。多产品一卡分区展示，画布高度随产品项自适应；度量与绘制共用一条布局路径，预览与导出像素一致。颜色一律运行时 `getComputedStyle` 读取 styles.css 令牌（自动继承文件末尾二次覆盖与高对比主题），字体栈与 CSS 一致。
- **配套**：`server.py` 静态白名单放行 `/workcard.js`；`index.html` 引入 `workcard.js` 并 bump `app.js` 版本号 query（`20261101-workcard-1`）；`BINDING_TARGET_IDS` 登记 `workcard-dialog`（缺失时 binding-banner 照常兜底）；导出网格 `data-format="card"` 通栏样式与 ≤1050px 44px 触控基线进 styles.css 末尾追加块；既有四导出按钮行为与文案零改动（CSV 措辞仍被测试钉死）。
- **验收**：Chromium journey **39**（新增 1：work card——确认后入口可见 → 预览对话框打开 → 画布渲染非零 → 渲染器以合成单直接驱动断言"多产品必然高于同字段单产品" → 下载文件名逐字核对 → Escape 关闭）/ browser_smoke 13 / ui_positions 16 / ui_focus 17 全部通过；node --check 通过；dev_check 快速门禁全绿（compileall / 单测 / 评估 / 知识库 / 秘密扫描 / 仓库守卫）；卡面 PNG 与对话框实景截图人工核验（纸底、徽章、参数格、交期条、页脚均按令牌渲染，导出非透明底）。

## Unreleased - 2026-10-25（历史订单批量管理与常用规格抽屉）

- **设置 → 历史订单升级为全量管理列表 + 多选批量操作**：面板由"仅归档列表"改为列出全部订单（进行中 + 已归档，最多 100 条），每行复选框 + 查看 + 导出 + 归档（进行中）/ 永久删除（红色）。列表上方常驻工具条：全选（含半选态）/「已选 N」/ **归档所选、导出所选、删除所选**——批量操作只弹**一次** confirm，逐单串行执行，单条失败（如他人客户端改过版本号触发 409）跳过并在 toast 汇总「已处理 N 个（M 个失败）」，不阻塞其余订单。"显示已归档订单"开关移到列表下方，文案改为"在左侧历史列表显示已归档订单"，语义不变（仅影响侧栏浏览）。
- **永久删除统一为一条链，未归档订单也能一键删**：`historyAction` 的 purge 分支对未归档订单自动"先归档（用归档响应的新 revision）再清除"，服务端仍保持只允许清除归档单的语义不变（零服务端改动）。侧栏右键菜单为进行中订单新增「永久删除」项（排在「归档订单」之后，键盘菜单用例聚焦行为不变）；确认文案按状态区分并明示"未归档订单会先自动归档再清除"。当前会话被删除时的完整清理序列（回合中止、session 清除、bootstrap）提取为 `teardownIfCurrentOrder`，单删与批量共用。侧栏**悬停**快捷钮维持 导出/归档 两钮不加删除：历史行仅约 160px 宽，第三个悬停钮的浮层会盖住行中心点、吞掉整行点击（实测复现），一键删除走右键菜单与设置面板。
- **常用规格沉底为侧栏固定底栏，展开在左栏内占位**：面板由滚动流里"标题行 + 常驻列表"（满列表约 210–230px，且随历史列表一起移动）改为**钉死在侧栏最底边的底栏**——侧栏改为 品牌/滚动区/底栏 三行 grid，历史与决策面板在上层滚动区里滚动，底栏纹丝不动。底栏为「＋ 保存常用」（小号虚线钮）+「常用 N ▾」（放大的主控钮，底色描边、字号更大）一行（约 30px）。点「常用」**在左栏内部展开**列表（底栏 grid 行随内容增高、上方滚动区等量收窄，max-height min(300px, 45vh) 内滚，不再浮层、不遮页面），点击条目沿用既有 sendMessage 补丁路径复用、× 删除；保存后自动展开并闪亮新条目（沿用 field-flash），外点/Escape 收起并归还焦点，与右键菜单互斥；空态提示与「8 条上限、localStorage 存储」不变。
- **验收**：Chromium journey **38**（重写 1：设置面板全量列表按 sessionId 作用域断言；新增 2：多选一次确认批量删除两单含自动归档链与 API 复核、常用规格沉底底栏全流程——含贴底不随滚动断言、展开仍在侧栏内断言、is-new 闪亮/Escape 收起）/ browser_smoke 13 / ui_positions 16 / ui_focus 17 全部通过；node --check 三文件通过；dev_check 快速门禁全绿；截图人工核验设置面板工具条（已选 1、红色删除所选、复选行）、底栏按钮大小对比与栏内展开（收起 gap=0、展开 drawerInside=true 且滚动区收窄，记录在 `reports/`，不入库）。

## Unreleased - 2026-10-25（历史归档管理与订单概览瘦身）

- **设置 → 历史归档新增归档订单管理列表**：此前该面板只有一个"显示已归档订单"开关，归档后的查看/导出只能去左侧列表悬停或右键，永久删除在归档被侧栏隐藏后无处可点。现开关下方直接列出归档订单（标题 + 归档时间），每行提供"查看"（关闭设置并切到该单）、"导出"（完整订单备份）与"永久删除"（红色，confirm 双确认不变）；列表随面板打开刷新，触屏端行按钮进入 44px 基线。历史动作的条目查找扩展为侧栏缓存 + 设置面板缓存双查（`findOrderEntry`），侧栏隐藏归档单时设置面板发起的导出/永久删除不再被 revision 查不到拦住。
- **订单概览移除"目标平台"字段行**：该行长期显示"通用印刷平台 · 未配置"这类占位噪音，无信息量；概览由 6 项变 5 项（进度分母随之更新），CSV 备份的订单概览段自动同步。供应商接口区的平台选择器保留不动（平台切换流程与 browser_smoke 用例仍依赖它）。
- **历史悬停快捷钮做扁适配扁平卡片**：31px 单行卡片右侧的查看/导出/归档悬停钮此前是 30×30 方块，比卡片还高、溢出卡片边界；改为透明底文字钮（实测高 21px），完整落在卡片内，触屏端仍恢复 44px 触控目标。
- **验收**：Chromium journey 36（新增 1 项：设置归档面板列出归档单并永久删除，API 复核确无残留；用例开头先清空 worker 级共享数据库里前序用例的归档残留，行定位按 sessionId 作用域避免同名订单歧义）/ browser_smoke 13 / ui_positions 16 / ui_focus 17 全部通过；node --check 三文件通过；dev_check 快速门禁全绿；1440px 实测历史卡片 31px / 悬停钮 21px，设置归档面板截图人工核验（列表、导出/永久删除按钮、概览 2/5 分母）。

## Unreleased - 2026-10-25（视觉密度与常用规格复用）

- **面板分隔条改为单条 1px 细线**：`.pane-splitter` 不再绘制 6px 双边框加中央 34px 拖动把手，改为透明底 + 居中 1px 线（hover/拖动/聚焦时变主题红）；命中宽度仍为 `--splitter-w`（6px），拖拽与键盘 `role="separator"` 语义不变。
- **控件整体做扁，44px 触控目标归置进窄屏媒体查询**：发送、主/次动作、导出选项、面板开关、图标钮、快捷回复、工具钮、任务栏按钮等约 10 类按钮的桌面端纵向内边距统一为 0.3em（渲染高约 22–26px），设置入口紧凑块 36→28px；散落在桌面规则里的 44px 最小高度全部移除，统一收进文件末尾的 `@media (max-width: 1050px)` 触控基线块。同时补齐两处移动端既有缺口：快捷建议按钮（约 24px）与聊天输入框（38px）此前低于 44px 基线，现随基线块恢复。
- **常用规格"保存当前工艺组合"上移到面板标题行**：删除沉底的通栏保存按钮，标题行改为「常用规格 · N 组 · ＋ 保存」；保存后新条目高亮闪烁并滚动到可见位置，toast 改为"常用规格已保存，点击列表中的组合即可复用"。点击列表条目沿用既有 sendMessage 补丁路径，复用行为不变。
- **订单历史区同步做扁**：历史订单卡片（单行标题）桌面端取消 58px 最小高度、纵向内边距 10→5px，实测 58→31px；右键菜单项 44px 最小高度改为约 0.3em 内边距，实测 44→23px，并纳入 ≤1050px 触控基线。移动端触控目标不变：卡片仍为 60px、菜单项 44px、悬停快捷钮（触屏常显）44×40。
- **验收**：Chromium journey 35 / browser_smoke 13 / ui_positions 16 / ui_focus 17 全部通过（触控补齐后四套复跑）；node --check 三文件通过；dev_check 快速门禁全绿；390px 实测快捷建议/上传/发送/聊天输入框均 ≥44px，1440px 对应控件 22–38px 保持扁平；历史卡片/右键菜单项 1440px 实测 31/23px、390px 60/44px（测量记录见 `reports/`，不入库）。

## Unreleased - 2026-10-25（前端重复代码收敛，零行为变化）

- **"确认此值"按钮统一为一个辅助函数**：app.js 新增 `needsConfirmation(meta)` 谓词与 `confirmFieldButton(field)`（内部复用 `PrintOpsJourney.button`），替换 4 处复制粘贴的确认按钮块（单产品字段、尺寸行、多产品编辑器、品类参数表单）。多产品编辑器仅按服务端 review 状态（不含置信度检查）的条件差异**有意保留**并以注释标明，不借重构改行为；journey.js 复核行的"确认候选值/拒绝候选"（不同文案与测试钉死）不动。
- **状态文案映射归置为模块级常量**：`ORDER_STATUS_LABELS`（历史列表）、`QUOTE_STATUS_LABELS`（询价）、`ESTIMATE_STATUS_LABELS`（估算标题）、`EXPORT_*_STATUS_LABELS`（导出审计 4 张表）提升到 app.js 顶部字段标签旁。导出审计措辞（已核对/候选待核对）与 journey.js 复核界面措辞（已确认/待确认）是有意分化且被测试钉死的两套词汇，**保持分离不合并**；journey.js 的字段状态表因脚本加载顺序约束留在原文件。
- **交接 CSV 序列化器提取为纯函数 `handoffCsvDocument(document)`**：escape、行构建与全部段落循环从 `exportOrder` 搬出，下载/Blob 机制留在原处；表头、状态标签与公式转义措辞逐字保留（journey_edges "csv audit" 用例钉死）。
- **tooltip 图标工厂统一**：导出 workbench.js 既有但未暴露的 `tooltipIcon`，删除 app.js 私有的等价实现 `makeTooltipIcon`，3 处调用改用共享工厂。
- **验收**：纯重构零用户可见变化，Chromium journey 35（含 CSV 审计 5 例真实下载逐项核对）/ browser_smoke 13 / ui_positions 16 / ui_focus 17 全部通过；node --check 三文件通过；dev_check 快速门禁全绿。

## Unreleased - 2026-10-25（视图空态、面板静态化与 P0-2 焦点修复）

- **比较/交接面板不再运行时搬家（HTML 源位置=运行时位置）**：`#estimate-panel`、`#recommendations`、`.order-actions`、`#order-export` 直接声明在 `index.html` 的 `#phase-compare` / `#phase-review` 内，删除 `journey.init()` 中的两行 DOM 搬移；运行时 DOM 与此前逐字节一致，父级选择器（方案卡片网格、44px 选择按钮、交接页动作卡）与打印规则全部继续命中。此前打印/DOM 检视看到的结构与运行时不同，且实施者必须核对初始化后真实 DOM 的告警随之作废（见原 `UI_POSITION_INTERACTION_PLAN` 第 6 节更新，该过程稿已清理）。
- **比较页空态按状态引导**：无品类时说明"先在对话里说明要印什么"并提供"回对话补充"按钮（复用既有 `view("intake")` + 聚焦模式）；已有品类但无方案时提示可直接"生成本项方案"。右栏两个查看入口不加禁用（A1 验收要求任何状态可导航、不自动生成）。
- **P0-2 两项失焦修复**：点击遮罩关闭左栏后焦点回到可见的 `#sidebar-toggle`（镜像 Escape 路径）；跨断点/桌面折叠隐藏当前栏位时按属主路由焦点（侧栏→`#sidebar-toggle`、订单栏→`#order-toggle`、中间栏→`#mobile-back`），仅当焦点已掉到 `<body>` 且无原生 dialog 打开时介入，用户主动 blur 不复活。`setSidebarCollapsed` 的收起兜底只在焦点原属侧栏时接管，避免跨断点时抢走其他栏位的焦点回收。后续复跑发现跨断点路径的时序竞态：Chromium 可能把媒体查询样式重算排在 resize/media-change 事件之后，同步恢复在事件回调里因焦点元素尚未失焦、面板尚未隐藏而跳过，布局落地后焦点滞留 `<body>`（约 1/4 概率复现）；`syncPaneViewport` 末尾追加双 rAF 延迟复查，布局落地后按同一组守卫补一次路由（幂等），修复后断点路由用例 10 次重复全通过。
- **验收**：Chromium journey 35 / browser_smoke 13 / ui_positions 16 / ui_focus 17（新增 2 项：断点隐藏焦点路由、遮罩关闭焦点恢复）全部通过；dev_check 六步全绿（555 项 Python）。WebKit ui_focus 复验 14/17：3 项失败为本机 WebKit 视口/媒体查询既有怪癖（栏位可见性与点击命中断言），在未改动基线上既有用例同样失败且复现一致，不属于本轮焦点逻辑回归；焦点修复在 Chromium 全量验证。

## Unreleased - 2026-10-25（聊天等待可停止）

- **等待回复期间可点"停止"回到输入，迟到的回复仍会落盘**：输入区新增 `#chat-cancel` 按钮（仅在聊天回合等待中显示，字段保存/视图加载等短暂 busy 不出现，空闲布局不变）。语义是"停止等待"而非取消服务端工作：本地不 abort 请求，服务端按会话锁照常完成并提交该轮，响应迟到时正常渲染——回复出现在对话流、本地 revision 追平；下一条消息会先等上一轮落地再发送（等待期间发送键禁用并有"正在等待上一条回复完成…"提示；等待若跨越切单/重置，排队文本不发往新会话），避免带着过期 `expectedRevision` 触发 409 冲突恢复。停止后的迟到响应不抢占用户已移走的焦点，其错误路径也不回写用户已重写的输入框草稿。同时修复永久删除当前订单时 thinking 动画 interval 在游离节点上继续计时的泄漏（对齐重置对话框的清理序列）。
- **验收**：全量 555 项 Python 通过（dev_check 六步全绿）；Chromium 浏览器 journey 35（新增 1 项：停止等待后 composer 恢复、迟到回复渲染、下一轮 revision 追平无 409）/ browser_smoke 13 / ui_positions 16 / ui_focus 15 全部通过。

## Unreleased - 2026-10-24（对话路由声明式预算）

- **接入模型 API 后长对话不再触发"请求总时限已到"**：`/api/chat` 在 planner 启用时按 dsh clampTimeout 语义声明自身有界工作量——首轮规划 + 至多 `MAX_PLANNER_TOOL_ROUNDS` 轮工具续问 + 一次禁用工具的最终总结，路由预算为 `10 秒余量 + (轮数 + 2) × PRINTOPS_LLM_TIMEOUT`（默认约 110 秒，仍受 `ROUTE_DEADLINE_CAP_SECONDS=120` 硬顶约束）。此前接入慢推理模型后，对话随历史变长、单轮延迟上升，多轮工具回合在全局 30 秒截止线上被切成 408 `REQUEST_DEADLINE`；单次模型调用仍被自身预算封顶、会话锁等待与存储提交继续共享同一剩余时间，规则模式与不经模型的路由保持全局预算不变。回归测试用 5 秒全局预算 + 5.6 秒慢 planner 复现旧代码 408、新代码 200。
- **验收**：全量 555 项 Python 通过（新增 3 项：预算公式、慢 planner 路由扩容、规则模式不扩容）。

## Unreleased - 2026-10-24（多产品依据迁移与确认一致性）

对应原《NEXT_STAGE_PRODUCT_DESIGN_PLAN》（已完结并清理）工作包 G03（统一复核、编辑和多产品作用范围）的两项登记册技术债，及复查中发现的一个拆分回归。

- **确认纸张同时解决镜像参数冲突（TD-21）**：确认 `paper` 时按 `paper_spec_key` 找到镜像品类参数（如名片材质 `productSpecs.cardStock`），以同一 source、置信度与证据同步升级其 fieldMeta——低置信替换后确认一次，paper 与镜像两条冲突同时解决，冲突面板不再残留待确认项；用户后来显式改过镜像字段时不传播，否定清空路径行为不变。
- **多产品拆分时迁移字段依据（TD-02）**：订单从单产品拆分为多产品项时，拆分前积累在顶层的产品作用域依据（纸张、尺寸、数量、页数、工艺、品类参数等）按感知 mention 归属原样迁入 `items.{itemId}.*` 键（证据引用随行搬运，置信度与状态不重算），"首条多产品消息"场景的项级置信度与徽标不再缺数据；迁移只补空、绝不覆盖同轮项级解析写下的更高置信条目；无法归属的条目与订单级键（productTypes/platform/purpose/budget/deadline）留在顶层。
- **重述产品名的消息不再拆出空壳重复项**：`nlu.perceive` 按目录词条命中逐个建项，"做名片和海报，名片90×54mm…，海报A2…"这类把品名重述一遍挂参数的说法此前会拆出 2 个空壳 + 2 个有数据项；现在同产品的后续 mention 并入该产品首个项（后值非空覆盖、置信度随值迁移、候选记录改名到存活项），一条消息 N 个产品恰好 N 个订单项，顶层兼容投影从合并后首项重新导出。
- **回归门禁去偶发**：`test_runtime_hardening` 的请求日志断言改为按 requestId 过滤——共享 logger 会把其他测试的后台流量带进 assertLogs 窗口，全量跑偶发双计数；MCP 低置信契约测试随迁移更新为项级 `items.item-1.*` 路径。
- **验收**：全量 552 项 Python（多 seed 验证）、评测 111 例字段准确率 100%（多产品 8/8）、dev_check 六步全绿、journey 34 / ui_positions 16 / ui_focus 15 全部通过。

## v1.4.0 - 2026-11-22（参考版）

本版按**参考版**层级发布（2026-11-21 拆分的两档门槛，2026-11-22 打标）：合成门禁全绿 + 活动 rate card 携公开挂牌参考价来源 + 固定边界声明；稳定版门槛（真实脱敏语料 ≥20 例、8 人真人走查、真实 dsh/模型端到端）保持组织性阻断，顺延 v1.5+。三主线按 **B → C → A** 顺序执行，参考版层级与市场标定收口于本段第 4 条；此前 Unreleased 记录（2026-10-25 至 2026-11-21 的界面与 CI 轮次）折叠见继承索引。

1. **G03 项级语义收尾（TD-23）**：带焦点的"第1项不要300g铜版纸"曾被 focus-only 短路吞掉、焦点下"不要300g铜版纸"只清 fieldMeta 不清项级值（否定块持有 `_update_item` 重建前的孤儿引用）。修复后两条回归用例在修复前各自失败、修复后 7/7，多 seed 全绿。
2. **债务与卫生批量清偿**：TD-12 分类退避（429 指数/5xx 线性/网络指数，deadline 仍优先）、TD-13 改述后偿还（tool_call_log 5000 条有界环，审计红线不动）、TD-07 secret_scan 增 Bearer/Authorization 形态、`/api/chat` 单条消息 20000 字符上限（400 MESSAGE_TOO_LONG）、TD-18 ARCHITECTURE.md 补"本地安全模型"节、TD-17 落地 docs/RELEASING.md。登记册 B.1–B.4 仅剩 TD-24 一条未偿。
3. **计价引擎 schema 3.0，18 类目录全部条件计价**：family 枚举扩展 cup/form，`schemaVersion` 首次被校验；订单侧驱动 `cupVolume`（容量档不换算）、`paperParts`（二/三/四联映射）、`boardThickness`（板厚档系数）；card 侧组件拼版大纸（整张开料不再叠损耗）、批次开机费、数量阶梯加工费（**档内累进**，档位边界总价单调不降——回归钉住 49/50/199/200）。rate card `2026.12.01` 三品类解禁并新增三个手算 golden 算例；blocked 品类原因透传 `reasonDetail`；知识库复核至 2026.11.21。PRICING.md/README 覆盖矩阵同步。
4. **参考版发布层级与市场参考价标定（2026-11-21~22）**：`--release-gate` 拆分 `--tier {stable,reference}` 两档（stable 行为一字不变）；`CONFIDENCE_LEVELS` 显式扩展 `("illustrative", "market-listed")`；活动卡增来源 `sd2000-listed-2026-11-21`（sd2000.com 未登录挂牌价，Computer Use 真实浏览器实测、非爬虫，自助口径、不含目的地运费、非成交价非授权报价），**七个品类**（名片/单页/标签/画册/PVC/包装盒/海报）`marketReference` 数量阶梯 + 形态判定（linear / base-plus-marginal / tiered / batch-setup-dominant）+ 工艺轴灵敏度，画册另含**胶装变体** `variantReferences`（100 本 +33.7%/500 本 +20.8% 对骑马订，溢价随量摊薄）。计算基率一字未动，estimate 与既有 golden 全部不变；卡 version → `2026.12.04`，worked examples 同步。知识 manifest 挂接同源来源（90 天复核 ride knowledge_review，`nextReviewAt=2027-02-19`）；采集证据 `docs/plan/sd2000-price-probe-2026-11-21.md`（7 品类 + 2 变体、口径对照实验），标定与季度复核流程 `docs/plan/market-rate-intake-template.md`；**采集面 2026-11-22 封版**，剩余可选变体转季度复核。
5. **验收（参考版）**：`--release-gate --tier reference` 在标定后的实卡上退出码 0（标定前 1）；dev_check 六步全绿；CI 四组合（windows/ubuntu × Python 3.9/3.14）在标定各提交上全绿；Mimosa deep 重扫六次均 114 项、无新 hypotheses、依赖零命中（末次 scan-2026-11-21T12-46-54.127Z，seal sha256:cb35e16f…，覆盖胶装画册标定提交 08e65d5；历次 seal 记 TD-22）。

继承的 1.3.0 后改造（Unreleased 收口索引）：恢复 GitHub Actions CI（与本机同一 dev_check 门禁，四组合 windows/ubuntu × 3.9/3.14 稳定全绿）、供应商接口一行扁平控件（166→65px，DOM 文本逐字保留）、右栏卡片堆叠与弹簧动效、composer 高度手柄与返回导航统一、核对页操作台重排、工单小卡导出与交接单图像版、尺寸校验可读性、历史订单批量管理与归档列表、历史悬停钮扁平化与视觉密度收敛、常用规格复用、前端重复代码收敛（零行为变化）、视图空态与面板静态化（P0-2 焦点修复）、聊天等待可停止、对话路由声明式预算、多产品依据迁移（TD-02）与纸张镜像确认（TD-21）。

发布门槛：稳定档（真实脱敏语料 ≥20 例、字段准确率 ≥95%、8 人真人走查、真实 dsh/模型端到端）保持组织性阻断、按预期失败；本版以**参考版**档发布（`--release-gate --tier reference` 退出码 0），对外表述一律带层级名；市场价采集面已封版，转季度复核（2027-02-19）或偏差 >15% 触发重标定。

## v1.3.0 - 2026-10-24（代码基线候选版）

本版定位为**候选版（candidate）**，延续"代码交付 ≠ 稳定发布"的口径。四条主线：

1. **内核技术债清理**：TD-01 chat() 行为保持式拆分、TD-03/04/05 内核健壮性快赢（可迭代）。
2. **知识复核机制 + illustrative 防误导**：manifest 复核时效字段、`tools/knowledge_review.py` 检查 CLI、rate card 重标定收紧 illustrative 门槛。
3. **计价参数重标定**：按工艺标准/市场通行口径人工重推示例参数（schema 2.0、引擎逻辑零改动），blocked 品类收窄。
4. **工具调用检测**：`tool_call_log` 持久化、`/api/tools/stats`、设置页统计视图、评测 `toolReport`。

**明确顺延至 1.4+（见 `docs/ROADMAP.md`）**：供应商 sandbox/live 接入（无授权）、计价引擎 schema 3.0（拼版大纸/批次开机费/设备阶梯/纸杯信封三维品类）、app.js 模块化拆分、真实语料/真人走查门槛（保持阻断并在发布检查按预期失败）。

**定稿说明**：本版为代码基线候选版，发布门槛（真实脱敏语料、真人走查、真实 dsh/模型端到端等）仍未闭合，`--release-gate` 在真实语料 0 例时按预期失败（组织性阻断，不视为本轮阻塞项）；发布定位与逐项门槛见 [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md)（原阶段验收快照 `NEXT_STAGE_ACCEPTANCE` 已完结并清理）。四条主线一句话带过：内核技术债（TD-01/03/04/05）以行为保持方式拆分 `chat()` 并补齐内核守卫；知识复核机制（90 天周期、`tools/knowledge_review.py` 离线门禁、`knowledge_review_due` 提示）与 rate card `2026.11.01` 重标定（blocked 品类 7 → 3）落地；工具调用检测（`tool_call_log` 持久化、`/api/tools/stats`、设置面板统计视图、评测 `toolReport`）上线；前端 UI 债（TD-06/11/19）完成焦点保持、绑定断言与错误文案单一来源。

### 继承的 1.2.0 后改造（Unreleased 收口索引）

以下各节的完整细节保留在下文对应标题处：

- **2026-10-23** 名片材质同步、字段来源标签清理、聊天列表文本修复
- **2026-10-23** Windows 配置写入失败根因修复（ACL (F)、历史文件自愈、瞬时占用重试、阶段化错误）
- **2026-10-23** 设置保存失败原因可见、地址校验独立控制池
- **2026-10-23** 测试连接单次往返、移除设置页明文提示
- **2026-10-23** 能力探测并行化、连通预探测与 Windows 中断写
- **2026-10-23** API Key 超时链路、探测根因与密钥存储加固
- **2026-10-23** Windows 兼容、3.14 适配与仓库外壳
- **2026-10-15** 契约、存储与计价改造（一单工作台、OrderStore 存储契约、Decimal 计价引擎、发布检查）

### 本轮改造

**内核技术债（WS-A）**

- **询价回退不再把失效请求当有效**：`_quote_request` 未指定请求 ID 时的回退只认 `awaiting_human_confirmation`/`confirmed` 状态的最新一条，没有活跃请求即返回空；订单确认、能力快照与规划器摘要不再可能读到已失效或已取消的请求。响应里的单数 `quoteRequest` 字段保留原展示口径（无活跃请求时仍显示最新一条，前端照常展示"已取消/已失效"）。
- **方案数据畸形不再炸掉选择流程**：`choose()` 对缓存方案统一形状校验——非字典、缺 `id` 的条目直接跳过，命中方案缺工艺或纸张时返回可读的"数据不完整"错误并提示重新获取推荐方案，缺标题降级为方案编号，不再出现 KeyError 500；状态加载时对缺 `finishing/paper/title` 的方案条目降级为安全默认，单个坏条目不再影响整个会话恢复。
- **更高版本的会话状态可以加载并有提示**：读到 `schemaVersion` 高于当前支持版本的会话时记录 warning（`printops.order_model`），并在订单响应 `validation.risks` 中注入提示级 `state_version_newer`，不阻断加载。
- **chat() 拆分、意图分发表驱动（TD-01）**：规划器编排段（284 行）整体提为 `_planner_chat_turn()`，`chat()` 只剩意图分发与收尾编排；7 个路由意图与 1 个查询意图收敛为有序 `INTENT_DISPATCH` 表（否定感知复用 `PLANNER_INTENT_PATTERNS`），分发顺序与重构前逐条一致；重复的失败状态集合提为 `PLANNER_RETRYABLE_FAILURE_STATUSES`/`PLANNER_FAILURE_STATUSES` 常量并统一 5 处引用。行为保持：单测 112 例全绿，评测 111 例字段准确率拆分前后均 100%。
- **新增意图分发回归**：`tests/test_intent_dispatch.py` 覆盖否定询价不触发报价工具、焦点切换后意图归属正确产品项、多产品聚合生成（含否定对照），以及同一消息命中多意图时报价优先于交接的顺序契约。

**知识与计价（WS-B）**

- 知识库新增复核时效机制：manifest 声明 90 天复核周期与下次复核日（2026-12-04），`knowledge_review_status()` 返回 ok/due/overdue（逾期宽限 30 天）与 rate card 有效期余量，日期可注入便于测试；文件缺失或解析失败降级为 unknown，不再抛异常。
- 新增 `tools/knowledge_review.py` 本地复核 CLI（纯离线）：报告复核时效与 rate card 生效窗口、比对品类目录与 rate card 覆盖差集、校验来源描述完整性；结构性不一致退出码 1，复核到期仅警告退出码 0。dev_check 非 `--quick` 路径挂载该步骤。
- 「邀请函」补进品类目录（原先仅识别与 rate card 单侧存在），目录与成本表品类差集清零。
- 示例成本表升版 `2026.11.01`：全部参数按通用工艺流程人工重推（纸张按吨价取中换算、合版/专版/数码三档开机费与运行价、表面工艺与装订后道按市场通行量级），来源改为 `industry-standard-flow-2026-10`，硬门槛（非供应商实价、不含税出厂口径、illustrative 置信）原样保留，禁止改名为市场价的规则继续生效。
- blocked 品类 7 → 3：吊牌、PVC卡、信封封套、手提袋按现有 family 枚举补齐标定并解禁；纸杯（三维结构）、联单（缺联数驱动）、PVC 展板（缺板材厚度驱动）保留 blocked 并写明原因。
- `pricing_schema` 的 confidence 收紧为单值枚举 `illustrative`，表级、来源与参数级取值越界一律拒绝。
- 计价 golden、人工算例与文档全部按新参数手工重算并经引擎核对，全程未改计价引擎逻辑。

**前端 UI（WS-D）**

- **草稿编辑不再被快照打断（TD-11）**：订单草稿侧四个重绘函数（概览/规格/工艺字段列表、尺寸行、多产品项、品类参数表单）补齐与复核清单相同的焦点契约——响应在输入途中到达时，正在编辑的输入框按稳定 `data-field-key`（订单级 `order:<fieldPath>`、产品项 `item:<itemId>:<fieldPath>`）恢复焦点与光标选区，多产品项与"直接编辑本项"编辑器的展开状态也在同一订单的重绘间保留。ui_focus 新增"响应到达时正在编辑草稿字段，焦点与选区不丢"用例（真实延迟响应 + 选区断言）。
- **缺元素不再静默吞掉整页交互（TD-06）**：页面引导接线前对绑定段引用的全部元素 ID 做一次性存在性断言；缺失项以一条 console.error 汇总并在页面顶部显示可读横幅，仅跳过缺失元素的绑定，其余照常生效——一个缺失元素不再借第一个 TypeError 让后续全部绑定失联。
- **错误文案单一来源（TD-19）**：持续错误卡与设置页的用户可见失败文案收敛到 `PrintOpsJourney.ERROR_TEXTS`（状态桶 + 已映射 code → {title, hint}），各 catch 兜底改查表、未知 code 回落服务端消息；已有文案一字未变，仅收敛来源。

**工具调用检测（WS-C）**

- 工具调用统计：所有工具调用在网关处计时并落库，覆盖 ok / failed / blocked / rejected 全部终态，拒绝与阻断的运行轨迹事件同步补充耗时（durationMs）；统计写入失败绝不影响对话主流程。
- 新增 `GET /api/tools/stats?window=30d`（支持 7/30/90 天，非法取值返回 400）：按工具聚合调用量、四态计数、成功率与平均/p95 耗时，并附 blocked 原因分布；数据仅来自本机数据库（scope: local-only），不上传不共享。令牌守卫与其他接口一致。
- 设置弹窗「工具箱」面板新增「调用统计（近 30 天）」视图：打开设置时自动刷新，展示总量、成功率、耗时与阻断原因，空数据显示"暂无记录"；渲染全程 textContent，不引入新的 HTML 插值。
- 知识库复核到期提示：距上次复核达到 90 天周期（due/overdue）时，订单响应以提示级风险 `knowledge_review_due` 注入距上次复核天数与复核建议；获取失败不影响响应。
- 存储层新增 `tool_call_log` 表（含 (tool_name, created_at) 索引，create-if-not-exists 无迁移）与可选 `ToolCallRecorder` 契约：SQLite 持久保留，内存后端以 1000 条有界环实现；评测脚本 JSON 报告新增按工具聚合的 `toolReport`。

**发布收口**

- **回归门禁去随机化（TD-20）**：`_update_order` 的冲突记录循环改按字段名排序遍历，冲突列表顺序不再随进程哈希随机化漂移（此前 `PYTHONHASHSEED` 变化会让 `test_dimension_alias_integrity` 偶发失败，7 个 seed 复跑验证全绿）；相关测试改为按字段定位目标冲突。确认 paper 后镜像参数（名片材质）的冲突仍会残留一次待确认，登记为 TD-21 顺延处理。
- `VERSION` bump 至 1.3.0（候选版），README 双语、ROADMAP、ARCHITECTURE、RELEASE_CHECKLIST 与技术债登记册同步（1.3 门槛：knowledge_review 通过、/api/tools/stats 契约、浏览器四套件、意图分发回归）。

## Unreleased - 2026-10-23（名片材质同步、字段来源标签清理、聊天列表文本修复）

- **聊天里说的纸张会写进"名片材质"**：`paper` 是聊天与规划器填写的通用字段，而名片表单显示的是 profile 参数 `cardStock`，两者此前互不同步，导致说完"铜版纸"后"名片材质"仍为空、规格计数不动。现在名片 profile 声明 `paperSpec: cardStock`，订单归一化时双向镜像；手动改任一处会同时写入另一处（以本次编辑为准），清空或说"不要300g铜版纸"时两者一起清除。
- **移除字段旁的来源标签**：删除"暂未记录可追溯来源"悬浮提示与"已填写 · 规则识别"小字；只有存在原文摘录时才保留"依据"折叠，参数表单因此不再出现噪音图标。
- **修复聊天里出现 `['…']`**：工具回退把 `assumptions` 列表直接 `str()`，Python 列表字面量漏进了对话；现在按中文分号连接成一句话。

## Unreleased - 2026-10-23（Windows 配置写入失败根因修复）

"无法写入本机配置文件 data/llm_config.json（请求号 …）"的根因不是目录权限，而是上一轮加固自己造成的：`icacls /grant:r 用户:(R,W)` 移除了继承的 DELETE 权限，而 Windows 的 `os.replace` 替换目标文件需要 DELETE，于是临时文件写得好好的，最后一步稳定报 WinError 5（拒绝访问）。诊断脚本在 `data/` 内用探针文件复现了该错误，并验证 `(F)` 可让连续两次替换成功。

- **ACL 改为 `(F)`**：仅当前用户 Full Control，仍然禁止其他账户读取，但保留替换所需的 DELETE；账户名优先 `USERDOMAIN\USERNAME`。
- **历史文件自愈**：目标文件已存在且替换被拒绝时，清只读属性并对其补一次 `(F)` 后重试，旧版本写下的 `(R,W)` 配置无需手工修 ACL。
- **瞬时占用重试**：同步盘/索引器/杀软短暂打开文件造成的 WinError 5/32/33，按 50/120/250ms 重试后再报错。
- **阶段化错误**：`ConfigWriteError` 携带阶段（创建配置目录/创建临时文件/写入临时文件/替换配置文件）、路径与 winerror；服务端日志记录请求号，toast 显示具体阶段与系统错误码（如"替换配置文件失败（Windows 错误 5：拒绝访问）"）。
- **启动即知**：`--check` 与启动日志用临时文件 + `os.replace` 探针验证 `data/` 可写；不可写时只警告，不影响规则模式使用。
- **代理故障可辨认**：Python 的 urllib 会走 Windows 系统代理；代理节点不通时 TLS 被重置，以前只报"TLS 握手失败，请检查证书"。现在网络类失败会附带代理的 host:port（不含账号密码），提示切换节点或临时关闭。
- **顺带清理两处静态扫描误报**：启动探针改用固定 SQL 字面量；供应商连接器内部的报价表 `requests` 更名为 `quotes`，避免与 HTTP 客户端同名而被 SSRF 规则误判。
- **存储层改为全字面量 SQL（review 期间）**：移除 `_BudgetConnection` 包装器，busy timeout 由 `sqlite3.connect(timeout=…)` 在每次进入 `_db()` 时按剩余预算设置（同一事务块内后续语句不再逐条收紧）；建表、隔离删除与订单列表查询都是固定语句 + 绑定参数。备份清单仍会发现额外表，但额外表按 DDL 指纹记录（契约表仍逐行摘要），避免把 sqlite_master 里的表名拼进 SQL。
- **测试**：新增重试成功、永久拒绝（阶段/临时文件清理）、只读目标自愈、消息含 winerror 等用例；同时修正 `_mkstemp_allowed()` 在临时目录删除后才 unlink 的错误，使 `KeyFileSafety` 真正执行（此前被永久跳过）。

## Unreleased - 2026-10-23（设置保存失败原因可见、地址校验独立控制池）

正确 URL 保存时提示"设置保存失败，请检查接口地址"：保存的 toast 对除"URL/模型不齐""本机内网"外的所有原因都套用同一句兜底文案，把 DNS 超时、出站连接被探测占满、配置文件不可写全部折叠成"地址有问题"。

- **保存失败显示真实原因**：toast 直接展示服务端消息与请求号（DNS 超时 6 秒、校验未开始、配置写入失败、地址被拒各有独立文案），不再用"请检查接口地址"覆盖。
- **地址校验不再被模型探测饿死**：保存时的主机名校验改用自己的 2 槽出站控制池（`CONTROL_SLOTS`）；一次卡住的探测占满 8 个模型槽位时，修复该接口的保存仍能执行。控制池本身忙时返回 429 / `OUTBOUND_BUSY`（"上一次校验仍未结束"），不再伪装成 504 DNS 超时；`bounded_io` 新增 `OutboundBusy` 区分"没抢到 worker"与"解析超时"。
- **配置文件写入失败可见**：`write_saved_config` 抛 `OSError`（只读安装目录、杀毒软件锁文件）时返回 500 / `CONFIG_WRITE_FAILED` 与可操作文案，不再落到通用 500。
- **回归**：`SaveValidation` 新增"模型池占满仍可保存""控制池忙不报 DNS 超时"两项，浏览器实测保存失败 toast 显示完整原因与请求号。

## Unreleased - 2026-10-23（测试连接单次往返、移除设置页明文提示）

"测试连接"仍然偏慢：并行化之后唯一串行的"工具结果续接"跳在真实推理模型上需要 2–9 秒（思考时长与输出长度无关，`max_tokens=1` 也不能缩短），成为总耗时的主要来源；它按模型是否回显标记判定，模型改写成总结时会被误判为"续接失败"，把可用接口降级成 JSON 兼容。

- **探测回到单次往返**：移除续接生成跳，聊天、JSON、原生工具三跳在同一轮内并发，生成请求数 4 → 3。真实端点（`qwen3.8-flash` 兼容模式）实测：串行四跳 5.8 秒 → 单次往返三跳 2.8–3.1 秒；假网关 2 秒/跳 2.05 秒。`probeTimings` 不再输出 `continuationMs`，设置页耗时行同步去掉"续接"。
- **判定不再依赖模型措辞**：`toolContinuation` 字段与"可调用，续接失败"文案一并移除；`role: tool` 回合由 Agent 运行期覆盖——native 回合被 400/404/405/422 拒绝时规划器自动改用 JSON 协议重试，无需在探测里预演。
- **设置页不再展示明文落盘提示**：删除"API Key 以明文保存在本机 data/llm_config.json（文件权限 600）…"段落，面板始终显示中性的"Key 仅由本机服务保存，不会显示在页面或接口响应中"。`/api/settings` 响应仍保留 `keyStorageWarning` 字段供审计调用方使用，只是不再渲染。
- **回归**：`tests/test_llm_probe_budget.py` 与 `tests/test_llm_adapter_protocols.py` 的跳数/并发断言更新为 3 跳、单次往返。

## Unreleased - 2026-10-23（能力探测并行化、连通预探测与 Windows 中断写）

针对浏览器实测"Agent 工具链可用 · JSON 兼容 · 8759ms"的根因：`test_capabilities` 把聊天/JSON/原生工具/续接四次生成往返**串行**执行，每次新建 TCP+TLS 连接并等模型生成完毕，零并发；单跳预算又被硬顶在 6 秒，慢推理模型因此被误判为"接口不可达"。参照开源 cc-switch 的 `speedtest.rs`（所有端点并发、共享连接池、先热身再计时）与 `stream_check.rs`（健康检查由"真实请求等 45 秒"改为 header-only 请求，收到响应头即返回）重构：

- **连通预探测**：先对 base URL 发一次不携带 API Key、不读响应体的 header-only GET（连接预算 2.5 秒）。任何 HTTP 状态都证明端点活着，只有网络级失败判定不可达并当场返回根因。实测 Windows 拒绝连接需要约 2.05 秒（并非瞬时失败），死端点不再产生三次相同的连接失败。
- **三跳并发扇出**：聊天、JSON、原生工具跳用 `ThreadPoolExecutor` 重叠执行，只有依赖原生工具结果的续接跳保持串行；预探测或任一跳先给出网络性/鉴权结论时立即早退。同一假网关 A/B：旧串行 8077ms → 新 4057ms（浏览器实测 4032ms），生成请求数不变（4 次），往返数 4 → 2。
- **单跳预算 6–15 秒**：`max(6, min(PRINTOPS_LLM_TIMEOUT, 15))`。8 秒/跳的慢推理模型不再被 6 秒硬顶误杀（旧：6.0 秒报不可达；新：16.9 秒正确判定原生工具）。
- **不可达结论 15 秒复用**：只缓存"不可达 / 服务不可用"结论，键为 URL+模型的 SHA-256 指纹（不含 API Key）；成功与鉴权结论一律不缓存。设置页标注"复用 N 秒前的不可达判定"，第二次点击自动强制重测（实测复用 443ms、强制重测 2085ms）。新增 `PRINTOPS_MODEL_TEST_FAILURE_CACHE_SECONDS`。
- **探测并发上限**：同时在飞的探测限制 2 个，等待 2 秒仍无槽位返回 429 / `MODEL_TEST_BUSY`，连点不再吃满连接与 I/O 预算。
- **耗时归因**：结果新增 `probeTimings`（gateMs/reachMs/chatMs/jsonMs/nativeMs/continuationMs/hops），设置页展示"并行探测 · 聊天 2.0s · JSON 2.0s · 工具链 2.0s · 续接 2.0s · 合计 4.0s"，按钮实时显示"测试中… x.xs"，"慢在哪一跳"不再是黑盒。
- **Windows 中断写不再是 500**：探测期间关闭设置弹窗时，Windows 以 `ConnectionAbortedError`（WSAEINTR 10053）报告这次写中断，既不是 `BrokenPipeError` 也不是 `ConnectionResetError`，此前会落到通用处理器并记成 500。新增 `server.CLIENT_ABORTS`，在 GET/POST/静态文件/响应写出四处统一按正常流量吞掉。
- **HTTPError 套接字即时释放**：urllib 抛出 HTTPError 时响应体尚未读取，连接要等 traceback 回收才释放；并行扇出会把每个 401/404/405 变成一只滞留套接字。新增 `_close_error_response`，预探测、能力跳、规划循环与健康检查四处显式关闭。
- **受限环境测试**：`KeyFileSafety` 在 `mkstemp` 的 `O_TEMPORARY` 被沙箱禁止时跳过，与 `test_runtime_hardening` 的 loopback 用例同一模式；测试内假 Key 字面量改名，避免 `tools/secret_scan.py` 把长串误判为凭据。
- **文档补全**：`.env.example` 此前缺少已在文档中承诺的 `PRINTOPS_LLM_TIMEOUT`、`PRINTOPS_REQUEST_TIMEOUT`，以及既有 `PRINTOPS_MAX_CONNECTIONS`、`PRINTOPS_SLOW_REQUEST_MS`、`PRINTOPS_SHUTDOWN_GRACE_SECONDS`，本轮补齐并加入新的复用缓存开关；`docs/RUNTIME_BUDGET.md` 修正过时的"最多四轮 6 秒探测"预算描述并补写预探测/并发/缓存语义；README 中英同步。
- **本轮验收**：`tests/test_llm_probe_budget.py` 新增并行扇出、预探测分类、跳预算上下界、失败结论复用、并发上限 429 等用例，`tests/test_runtime_hardening.py` 新增 `ClientAbortTest`；全量 494 项通过（6 项平台跳过），`python tools/dev_check.py` 五步全绿。Playwright Chromium 真实设置页：连通 4086ms、死端口 2106ms、缓存复用 443ms、强制重测 2085ms、关窗取消无迟到 toast 且 pageerrors 为空。全程使用假网关与临时目录，未读取或写入真实 `data/llm_config.json`。

## Unreleased - 2026-10-23（API Key 超时链路、探测根因与密钥存储加固）

针对"填入 API Key 测试连接超时"的浏览器实测修复（复现：黑洞端点空转 18.5 秒只报"接口不可用"）：

- **探测快速失败与根因分类**：能力探测把网络性失败（连接超时/拒绝、DNS、TLS）与鉴权失败（HTTP 401/403）分类上报，首个网络性或鉴权性失败立即终止并给出可操作文案（如"鉴权失败：HTTP 401：API Key 被拒绝或无权访问该模型"），不再 4×6 秒空转后只报"接口不可用"；实测黑洞端点 18.5s→6.1s，无效 Key 98ms 返回。
- **声明式路由预算（dsh clampTimeout 语义）**：`/api/model/test` 获得封顶 120 秒的独立预算（有界地址校验 + 最多四轮 6 秒探测 + 响应写出），慢端点不再被全局 30 秒截止线误伤成 408；显式配置更小 handler 预算的测试/加固部署保持原值。新增 `request_runtime.replace_deadline` 与 `Handler._extend_request_deadline`。
- **保存路径 DNS 快速失败**：URL 校验的不可取消系统解析等待限制在 6 秒，超时返回 504 / `ADDRESS_VALIDATION_TIMEOUT` 与"检查 DNS/代理"提示，吃掉整个请求预算变成模糊 408 的路径被消除。
- **`PRINTOPS_LLM_TIMEOUT`**：单次模型规划预算可配（默认 20 秒，5–120 封顶），慢推理模型无需修改代码即可放宽，文档要求与 `PRINTOPS_REQUEST_TIMEOUT` 同步调高。
- **密钥文件写入加固（dsh credentials-local 模式）**：`write_saved_config` 改为 mkstemp+fsync+`os.replace` 原子写，权限在落盘前收紧（POSIX 0600；Windows 用 icacls 断继承并仅授权当前用户），崩溃不再留下半写配置或明文临时文件；`read_saved_config` 在 POSIX 上对宽权限密钥文件先自愈 chmod、仍泄露则拒载。
- **前端取消与文案**：探测/保存进行中关闭设置弹窗即 abort 请求，无迟到 toast；错误 toast 附请求号；`ADDRESS_VALIDATION_TIMEOUT` 映射为"域名解析超时"提示。
- **本轮验收**：新增 `tests/test_llm_probe_budget.py` 13 项；全量 476 项通过（4 项平台跳过）；浏览器实测黑洞/401/取消三场景；开发工具链在更新后的 Node v24.22.1（Brotli/llhttp 安全修复版）与 Playwright 1.56.1 上运行，npm audit 0 漏洞。

## Unreleased - 2026-10-23（Windows 兼容、3.14 适配与仓库外壳）

本机全量 `python -m unittest discover`：463 项通过（3 项平台跳过），修复清单如下；git 历史自 GitHub `main` 恢复至 `92a71ca`。

- **CLI/MCP stdio 统一 UTF-8**：新增 `stdio_utf8.py`；`mcp_server`、`server --check`/启动横幅、`printops_local_host`、`order_backup`、`annotate_case`、`calibrate_pricing`、`dsh_mcp_smoke`、`examples/supplier_mock.py`、`tests/evaluate_agent.py`、`secret_scan`、`repo_guard` 入口写出前强制 UTF-8，修复 GBK 控制台在 `g/m²`、`≥` 等字符上的 UnicodeEncodeError；`dsh_mcp_smoke` 对解码失败子进程报 `SmokeError` 而非 AttributeError。
- **Windows 文件锁**：`SQLiteRequestJournal._connect` 改为 contextmanager 并在事务后关闭连接；`printops_local_host` 会话探测及 storage/backup/legacy 测试的 `with sqlite3.connect(...)`（只提交不关连接）统一改为 `closing(...)` 模式，消除 TEMP 目录清理 WinError 32。
- **过载与超时不再擦除已写响应**：`reject_overloaded` 先排空对端请求字节再半关闭写端；`Handler.finish` 增加有界排空；Windows 不再把刚写出的 503/408 变成 RST。请求总时限触发后，已收到请求行的连接获得与 POSIX 一致的结构化 408 `REQUEST_DEADLINE`。
- **MCP 深度嵌套守卫**：`serve()` 增加 `MAX_JSON_DEPTH=64` 输入深度守卫；Python 3.12+（可解析超深结构）与更早版本统一返回 `parse_error`。
- **Python 3.14 argparse**：`tests/evaluate_agent.py --release-gate` 的 help 文本 `95%` 转义为 `95%%`，否则 3.14 的 help 校验直接拒绝。
- **测试跨平台**：子进程管道显式 `encoding="utf-8"` 并注入 `PYTHONUTF8=1`；`read_text()` 补编码；SIGTERM 优雅退出用例在 Windows 明确跳过（3 项）；drip 时限用例接受“408 响应或 deadline abort”两种平台语义。
- **仓库外壳**：`.gitignore` 覆盖 `.dsh-ops/`、`_sec_audit/`（一次性审计残留已移出工作区）；`.gitattributes` 为 `.bat/.cmd/.ps1` 固定 CRLF、`.sh` 固定 LF；新增 `.env.example`、`data/llm_config.example.json`（FILE_MANAGEMENT 既有承诺的示例配置，不含真实凭据）、`SECURITY.md`、`CONTRIBUTING.md` 与本机一键门禁 `tools/dev_check.py`（延续 2026-09-08 移除 CI、本机检查的决策）；README 双语同步。

## Unreleased - 2026-10-15（契约、存储与计价改造）

`VERSION` 保持 `1.2.0` 候选基线，本节记录未发布改动，不将历史测试结果视为本轮发布证明。真实脱敏语料目前为空，严格发布检查保持失败；真实 dsh/模型、真人走查及实际供应商接入仍有独立验收边界。

- **一单工作台**：补充需求/比较方案/核对与交接三阶段，统一下一步与复核字段，显式item作用域、只读focus和fields接口；切页草稿保留、归档只读、旧响应隔离、按产品估算。
- **恢复与交接**：409差异恢复、候选确认不重放、未知提交按订单核对、同事务持久operationId回执；JSON/Markdown/CSV和打印消费权威交接文档，版本变化使确认失效；A4分组与页码。
- **运行与依据**：共享请求截止时间、SQLite备份恢复/保留策略接口、五个可复核成本算例与通用mock接入包。
- **扫描误报**：Google密钥模式增加token起始边界，避免浏览器PNG/ZIP内嵌Base64随机碰撞；保留文本、引号和URL参数检出，增加安全回归。
- **本轮验收**：463项Python；Chromium/WebKit各26项完整+2项边界+1项CSV定向、原Chromium8项通过；Firefox启动环境阻断。真实0例严格门槛仍失败，真人/实际手机/真实模型待验（原阶段验收稿 `NEXT_STAGE_ACCEPTANCE` 已完结并清理）。

- **业务契约与感知**：增加业务订单 schema 2.0 派生视图，缺失值为 null，低置信值以待确认候选表达；统一 cm/in/ISO 216 尺寸到 mm，克重到 g/m²，包装内外/成品/展开/刀模尺寸分开；记录原文证据、否定和修改，修复多产品字段归属。
- **存储**：新增 OrderStore 协议、SQLite/memory 实现和可信 custom registry；Memory 保留兼容 facade。订单快照、事件、消息、报价请求与审计分表，所有 Agent 保存使用 revision CAS；旧 JSON 迁移保留原文备份。内部状态迁移版本 3、业务订单 2.0、存储契约 1.0 分别管理。
- **历史**：新增后端订单列表、读取、归档、导出、浏览器旧历史导入和存储元数据 API；前端历史以后端为唯一事实来源，迁移失败保留原始浏览器数据。
- **计价**：新增 Decimal 成本引擎与版本化 JSON rate card，替代旧品类/数量阶梯系数；返回材料、准备、运行、工艺、后道、包装及最低收费补差明细和逐项来源。所有当前价格为 illustrative 人工示例，不是市场或供应商实价。
- **估算边界**：取消缺数量时按 500 兜底；单位不兼容明确阻断，名片“份”不推断为“张”；包装长宽高不推算展开面积；未标定品类、材料或工艺不套通用价格。金额区间为两位小数字符串对象，展示端使用 `displayRange`。
- **离线校准**：增加 CSV 可比报价统计工具和人工示例 CSV，归一税费/运输口径，仅生成 unpublished draft，不写入活动 rate card，不联网或自动发布。
- **供应商协议**：新增 connector registry、通用导出、local mock、可注入传输和持久化请求 journal，覆盖有界超时、幂等、取消及审计。盛大等内置模板默认未配置、未验证、不联网；未实现真实 HTTP transport、官方 API 授权或 live HTTP/MCP 入口。
- **工作台**：增加字段证据/待确认提示、参考估算组成和来源、供应商连接状态；静态白名单增加 `workbench.js`。
- **发布检查**：新增 `tests/evaluate_agent.py --release-gate`，真实语料缺失、为空、不足 20 例、无效或字段准确率低于 95% 均失败，同时保留开发回归默认行为。测试使用临时人工 fixtures，不向真实库填入合成订单。
- **验收文档**：新增存储、计价、供应商开发契约和实施验收矩阵；区分代码交付与稳定发布，最终测试总数和实际环境证据以合并后的运行记录为准。

## v1.2.0 - 2026-09-18（代码基线候选版）

本版把 v1.1.0 的受控本地集成层推进到可运维状态：模型工具协议补齐回执与受限账簿，MCP 补上信号关闭，本地服务从裸 `ThreadingHTTPServer` 升级为有界、可观测、可优雅关闭的运行时，并新增零依赖 Markdown 渲染。

**发布定位与 v1.1.0 一致，仍为候选版**：真实脱敏语料（≥20 例）、真人走查、真实 dsh headless / 模型端到端和浏览器冒烟四个门槛仍未闭合，在这些门槛关闭前请不要把它视为通用稳定发布。原规划中属于 v1.2 的“受控供应商接入”顺延至 v1.3+。

- **模型工具协议**：planner 增加工具回执与受限工具账簿；原生 `tools[].function` 与 JSON envelope 回退共用同一条有界循环，完全相同的“工具名 + 参数”不会重复调用，工具结果裁剪后回传总结。
- **会话上下文端点**：新增 `/api/session/context`，返回精简订单投影供模型与外部宿主使用；前端设置面板增加模型能力探测与展示。
- **MCP 生命周期**：`mcp_server.py` 增加 SIGINT/SIGTERM 优雅关闭，补齐工具描述、schema 与参数白名单；L0/L1 capability 边界保持不变。
- **本地运行时加固**：`server.py` 增加优雅关闭（等待在途请求后退出，退出码 0）、并发连接上限与超限拒绝、单请求 socket 超时、结构化请求日志（requestId / 方法 / 路径 / 状态 / 耗时），以及启动自检 `python3 server.py --check`。
- **部署可配置**：新增 `PRINTOPS_MEMORY_PATH`（与 MCP 侧对齐——此前 HTTP 与 MCP 可能落到不同数据库）以及 `PRINTOPS_MAX_CONNECTIONS`、`PRINTOPS_REQUEST_TIMEOUT`、`PRINTOPS_SLOW_REQUEST_MS`、`PRINTOPS_SHUTDOWN_GRACE_SECONDS`、`PRINTOPS_LOG_LEVEL`；非法 `PRINTOPS_PORT` 改为启动期报错而非静默回落。
- **关键失败路径**：会话库改为首次使用时构造，路径不可写时 `--check` 给出可读原因而不是 import 期裸 traceback；模型接口 URL 被拒时透出真实原因（内网地址 / 协议 / 凭据 / 查询参数），不再统一显示“格式不正确”。
- **Markdown 渲染**：新增零依赖渲染器 `markdown.js`，对话气泡与用户消息按 Markdown 展示标题、列表、表格、代码块、引用与链接；渲染前先转义 HTML，链接只放行 `http(s)/mailto`，未闭合标记按纯文本兜底，`_斜体_` 不解析以免误伤文件名。
- **输入框预览**：composer 增加“预览”开关，按同一渲染器核对排版；发送给后端的仍是 `#message-input` 的原始文本，`nlu.py` 解析路径不变。
- **静态白名单**：新增 `/markdown.js` 放行项与对应 MIME 类型；README 白名单说明同步更新。
- **升级提示**：静态白名单保存在服务进程内存中，更新代码后必须重启 `server.py`，否则 `/markdown.js` 返回 404；渲染器缺失时页面会给出提示而不是静默回退。
- **测试**：工作区共 325 项 Python 测试（已提交的 v1.1.0 基线为 236 项），新增 planner loop、模型协议、runtime hardening 与 Markdown 渲染覆盖；Markdown 契约测试经 node 驱动，断言输出只含白名单标签、无 `on*` 事件处理器、链接只放行 `http(s)` 与 `mailto`。

## v1.1.0 - 2026-09-10（代码基线候选版）

在 v1.0.0 本地订单内核和安全边界之上，增加受控的 MCP/dsh 本地集成层。此版本不是通用稳定版：真实脱敏语料（≥20 例）、真人走查、真实 dsh headless/模型端到端和浏览器冒烟仍待完成；真实供应商 live 接入不在本版本范围内。

- **MCP/dsh 契约**：新增标准库 JSON-RPC stdio MCP server、session binding、L0/L1 capability 边界、受信 launcher、5 个印刷 skill、profile 示例和锁定的 dsh alpha 运行时元数据。
- **无 npm/pnpm 本地路径**：新增 Python 标准库 local host 和 MCP transcript smoke，可发现 skill、执行 `initialize`/`tools/list` 与只读工具检查；明确标记为 fallback，不冒充真实 dsh 或 DeepSeek 模型。
- **模型工具协作**：支持 OpenAI-compatible 原生 `tools[].function` 与 JSON envelope fallback；planner 最多 3 轮，按“工具名 + 参数”阻止完全重复调用；模型只返回自然语言时按本地意图补齐必要的只读工具。
- **上下文传输优化**：历史限制为最近 8 条、单条最多 2,000 字符；订单摘要和工具结果分别限制 12KB；后续 native 轮次不重复发送完整工具 schema，工具参数不携带完整订单。
- **确定性边界保持不变**：所有模型/MCP 请求仍经过本地 `Agent.call_tool()`、字段与参数校验、低置信度阻断和人工确认门；未实现真实供应商网络提交或报价回写。
- **验证**：当前测试套件 236 项、111 例合成评测字段准确率 100%，MCP smoke、上下文边界和离线 native tool-call 链路通过；真实 provider/dsh/browser 验收仍是发布门槛。

- Python 3.9 运行时兼容性恢复；发布检查以本地编译、单测、评测、敏感扫描和空白检查为准，仓库当前不包含 GitHub Actions workflow。
- 仓库文本统一为 LF，并加入 `.gitattributes`，避免平台换行干扰 `git diff --check`。

## v1.0.0 - 2026-09-05

代码基线候选版。汇集 v0.9.x–v0.11.x 全部成果；149 个测试与 111 例合成评测已通过，但真实语料与真人走查门槛尚未闭合。

- 自然语言建单：16 品类目录、四种尺寸语义（含内外尺寸）、多产品拆分、修改与否定、置信度分级与低置信度拦截
- 可解释方案：经济/平衡/质感三档，合版/专版语义、参考费用区间（示例价格参数表，带版本）、交期示例、横向对比表
- 专业规则：起印量提示、开数参考、骑马钉页数约束、覆膜/烫金工艺系数
- 本地安全模型：本地访问令牌鉴权、静态路由白名单、LLM 接口 SSRF 主机校验、API Key 明文风险提醒、敏感信息扫描
- 可靠性：SQLite WAL + busy_timeout、损坏会话自动隔离恢复、询价幂等与生命周期、字段溯源与冲突记录
- 工程化：order_model/nlu/tools 模块化、GitHub Actions CI（双平台双版本）、149 个测试、111 例评测套件、真实语料评测机制
- 已知边界：供应商真实接入为下一阶段（适配器协议已就绪）；参考价格不构成报价

## v0.11.0 - 2026-09-05

1.0 发布门槛专项（发布验收清单见 `docs/RELEASE_CHECKLIST.md`）：

安全（ROADMAP P0 全部落地）：

- **静态路由白名单**：静态服务只放行 `/`、`/index.html`、`/app.js`、`/styles.css`，`/.git`、源码文件、`docs/`、运行时数据一律 404（此前实测 `/.git/config`、`server.py` 可被直接下载）。
- **本地访问令牌**：启动时生成进程内随机 token，注入到所服务的页面（`window.__PRINTOPS_TOKEN__`）；除 `/api/health` 外全部 API 要求 `X-PrintOps-Token` 头，缺失/不匹配返回 401。启动终端会打印 token 供 curl 调试。浏览器跨来源请求（Origin 与 Host 不符）直接 403，阻断网页端 CSRF/DNS-rebinding 面。
- **LLM 接口 SSRF 校验**：模型接口 URL 在配置时校验主机，拒绝环回、私有（RFC1918）、CGNAT（100.64/10）、保留与链路本地地址（含解析后指向内网的域名）；完全无法解析的主机名放行（请求时自然失败，不构成可达内网目标）。本地模型地址（如 `http://localhost:11434`）从此不再可用，如需本地推理请用带公网域名的网关。
- **Key 明文风险提示**：`/api/settings` 在检测到本机 `data/llm_config.json` 存有明文 Key 时返回 `keyStorageWarning`，设置面板同步显示提醒（更安全做法是仅用环境变量提供 Key）。
- **敏感扫描扩充**：`tools/secret_scan.py` 新增 Google/GitHub/Groq/HuggingFace/Slack/AWS/通用凭据字段 7 类模式；不再整体跳过 `data/`——JSON 文件先遮蔽敏感字段值再扫描，`llm_config.json` 中按设计存放的 Key 不触发，泄露到其他字段或文件的副本会被抓出。

可靠性：

- SQLite 开启 WAL 与 `busy_timeout=5000`，并发读写不再触发 database locked。
- 损坏会话自愈：会话状态 JSON 损坏或类型异常时，备份到 `data/corrupted/`、删除坏行、自动重置该会话，不再永久 500。
- `/api/chat` 超大请求先排空声明长度再返回 413，客户端能收到错误而不是连接重置。

工程化：

- `_update_item` 与 `_update_order` 约 220 行近似重复逻辑合并为统一的 `_apply_patch` 补丁引擎；同步修正三处单产品/多产品行为分叉（用户重述等值字段确认、productSpecs 冲突记录、切换品类时清理 item 级 provenance）。
- 清理死代码：`agent.py` 9 个未使用 import 与未引用的 `QUOTE_TERMINAL_STATUSES`，`order_model.py` 整块从未使用的重复常量，`Agent._extract_*` 旧别名。
- 新增 `tests/test_http_handler.py`（13 例，socket 级覆盖 token/403/白名单/411/413/415/400）、`tests/test_persistence.py`（WAL/损坏恢复 5 例）、`tests/test_security_units.py`（SSRF 与扫描 10 例）、`tests/test_real_corpus_eval.py`（真实语料管线 10 例：加载、套件运行、门槛四种判定与 CI 退出码，均用临时夹具验证，不向仓库写入伪造"真实"数据）；测试中的凭据形态样本全部运行时拼接，测试源码不含字面量密钥。
- **真实脱敏评测机制**：`tests/evaluate_agent.py` 支持加载 `tests/eval_cases_real.json` 单独运行并单独报告（判定四态：pending/record/pass/fail）；达到 20 例后启用字段准确率 ≥95% 硬门槛（CI 失败），不足 20 例仅记录，文件格式无效直接失败。模板文件已就位，格式说明与脱敏要求见 `docs/RELEASE_CHECKLIST.md`。新增标注辅助工具 `tools/annotate_case.py`：把脱敏原话转成待核对用例草稿（expected 仅预填 user/rule/model 来源的建议值，系统默认与方案带入不进建议；工具只打印，不读写语料文件）。真实语料仍待补充——这是 1.0 前仅剩的两项人工事项之一。
- 真人走查脚本与澄清轮数记录表入库（`docs/RELEASE_CHECKLIST.md` 门槛 7）。
- 回归：149 个单测全绿，合成评测 111 例字段准确率 100%、可完成用例完整率 100%，敏感扫描通过。
- 新增《后续完善开发计划书》（docs/DEVELOPMENT_PLAN.md + docs/plan/ 十篇路径 + 四个附录）：v0.12.0 → v1.1.0 的十条优化路径、版本级任务卡汇总与执行节奏。

## v0.10.1 - 2026-09-05

面向企业用户的方案展示升级（便捷性/专业性/方案细节与经济性）：

- 三方案卡片金额化：`recommend_processes` 为每个方案输出 `refPrice` 参考费用区间与 `refPriceBasis` 免责说明；价格计算统一到 `_reference_price` 入口（品类基数 × 数量阶跃 × 工艺系数 × 印刷方式系数），`estimate_price` 与方案卡片同源。
- `PRICE_MODEL` 新增印刷方式系数（合版 1.0 / 专版 1.6，专版版费与开机摊销）与交期示例（合版 2-4 天 / 专版 5-8 天）；方案卡片新增「参考费用」「交期参考」行，质感方案的专版溢价直接可见。
- 方案区新增**横向对比表**：印刷方式/材料/表面工艺/装订/参考费用/交期参考/适用 逐维度并列，综合推荐列红底高亮；表上方附示例参数免责说明行。
- 交期短文案（"2-4 天"）避免窄列换行；新增参考费用阶梯、专版溢价与交期示例单测（110 个测试全绿，评测 111 例 100%）。

## v0.10.0 - 2026-09-05

前端全面统一与可拖动三栏（仅 index.html / styles.css / app.js，后端未动）：

- 三栏工作台支持左右拖动分隔条：Pointer Events + 指针捕获，导航栏 180–320px、订单栏 300–480px，宽度持久化到 `printops_layout`，双击重置，键盘左右箭头 ±16px 微调，≤1050px 抽屉模式自动禁用。
- 订单栏新增与导航栏对称的收起/展开按钮；左栏收起时对应分隔条自动隐藏。
- 设计令牌统一：新增间距 `--space-1..8`、圆角 `--radius-xs..pill`、字号阶梯（全部 ≤10px 字号提升到 ≥11px）、纸色/墨色阶梯；约 135 处硬编码色值与 53 处 rgba 归并到令牌；阴影收敛为印刷偏移硬阴影与柔和投影两种。
- 按钮收敛为 primary/secondary/ghost/chip 四类基类，禁用态统一为 opacity .45 + not-allowed（仅加载中 wait）；输入框样式收敛为 `.field` 基类并统一焦点环。
- 清理：删除 `.tip-panel/.tip-label/.profile-params` 等死选择器，合并重复的 `.field-row.required-missing`，修复 `catalog-list` 重复 id 导致折叠面板空白的问题，v0.9.0 补丁块并入主规则；字段更新高亮改为一次性渐隐动画。
- 交互修复：重置订单增加原生确认弹窗；推荐方案卡片键盘可达（role=button + Enter/Space）；聊天仅在贴近底部时自动滚动；输入框随内容 38–120px 自动长高；错误出口统一为"对话流→气泡、面板动作→toast"并区分成功/失败样式；移动端抽屉增加半透明遮罩，点击外部或 Esc 关闭；内联字段清空因后端不支持空 patch，提示文案改为引导对话修改。
- 文案统一：确认前"订单草稿"、确认后"交接单"；设置状态"接口已启用/接口异常"；"智能体在线"；移除开发腔"MVP"表述；用户消息角标改为"我"；对话句带句号、toast 不带；静态资源缓存参数升级。
- 收起语义修复：三栏 grid 子元素改为显式列放置，修复「收起导航栏/订单栏后对话主区消失」的自动补位错位（存量缺陷在加入右栏收起后暴露）；收起/展开统一由对话头部的「导航」「订单」按钮承担，按钮位置常驻可见，拖拽与 390px 抽屉模式回归通过。
- 视觉验收修复：`.file-state` 的 `display:block` 覆盖 `hidden` 属性导致订单栏出现无标签空框（存量 bug）；订单历史在未选方案时误标「已选方案」；空字段占位显示字段名自身；≤420px 顶栏溢出（隐藏品牌标记与英文标语、收紧间距）。
- docs/ROADMAP.md 新增"系统优化路线图"：安全（本地鉴权、Key 明文落盘、静态目录暴露、SSRF 面）、可靠性（LLM 全局锁、阻塞无流式、重试策略、SQLite WAL、会话增长）、工程化（模块拆分收尾、双轨 NLU 一致性评测、消息长度上限、打包交付）。

## v0.9.1 - 2026-09-05

- 评测集从 5 例扩展到 111 例脱敏用例，按基础/否定/修改/歧义/多产品/尺寸格式/数量表达分组输出字段准确率；完成率口径改为"可完成用例"（14 例补全轮次后基座完整），质量门槛提高为字段准确率 ≥95% 且可完成用例完整率 ≥80%。
- 尺寸识别支持个位数维度（如 `5×5cm` 小标签），分隔符与数量判定互不干扰。
- 包装盒新增内尺寸/外尺寸语义（`productSpecs.boxSizeInner/boxSizeOuter`），订单草稿与多产品编辑同步展示；`validate_order` 在三维尺寸未标注内/外语义时给出提示（糊盒刀模以内尺寸为准）。
- 感知修复五类真实缺陷：否定窗口不再跨越标点（"不要烫金，改哑膜"正确生效）；后续修改轮（"改成可移胶"）沿用当前品类提示补齐规格上下文；"500 包装盒"的"包"不再被误判为数量单位；多产品数量归属从中心点启发式改为"数量就近跟随其后产品"规则并以中点分段保留前置限定词（"天地盖包装盒"）；"不需要内淋膜"与"智能卡含芯片"识别补齐。
- 交期识别确认无回归后评测全绿：111 例字段准确率 100%，可完成用例完整率 100%，109 个单元测试通过。

## v0.9.0 - 2026-09-05

- 规则感知引入真实置信度分级：显式标签/带单位数值 0.9 以上，裸数字、氛围词与启发式归属低于 0.75 确认阈值；生产字段低置信度时阻止生成交接单，预算/用途等偏好字段只提示不拦截；用户重述相同数量也能刷新字段确认状态。
- `estimate_price` 改为消费带版本的示例价格参数表（品类基数、数量阶跃、工艺系数、版费地板），响应携带 `pricingModelVersion`，不再输出无依据的线性估价。
- 工艺推荐引入合版/专版语义：经济/平衡方案对应合版拼单，质感方案对应专版开机，说明批次色差与颜色可控性；方案卡片新增“印刷方式”。
- `validate_order` 新增品类起印量提示；`prepare_handoff` 交接文本新增“开数参考”（大度/正度整裁数与纸张利用率，标注为参考值）。
- 供应商字段映射支持品类分层（`"*"` 通用映射 + 按品类覆盖，支持 `productSpecs.<key>` 路径），为真实平台接入固化结构。
- 代码结构拆分：`order_model.py`（数据契约与规范化）、`nlu.py`（规则感知）、`tools.py`（工具注册表）；会话状态引入 `schemaVersion`，迁移集中到 `normalize_state`。
- LLM 规划调用改为发送压缩订单摘要 + 缺失字段 + 工作流阶段；工具 schema 为每个参数补充中文描述，降低 token 消耗与参数误猜。
- 前端：订单草稿基础字段支持 inline 编辑（多产品模式保持只读，清空仍走对话否定流）；进度条改为字段信息度，不再使用按阶段虚构的百分比；左栏产品索引/工具箱默认折叠，运行状态并入决策面板；设置保存降为次级按钮、工具箱代码统一、正文与字段可读性提升。
- 新增 MIT `LICENSE`、GitHub Actions CI（编译、单测、评测、敏感信息扫描、空白检查）与 `tools/secret_scan.py`；知识版本 `2026.09.05`。

## v0.8.2 - 2026-09-04

- 重写 README，统一本地默认/验收端口为 `4174`，补充跨平台启动、端口排障、LLM 配置、安全和 GitHub 发布说明。
- 新增 `dimensions.finishedSize`、`expandedSize`、`dieCutSize` 和 `packageSize`，保留旧 `size` 字段兼容。
- 识别“成品尺寸/展开尺寸/刀模尺寸”等标注，包装盒与手提袋的长宽高不再误标为平面成品尺寸。
- 旧会话、旧 `fieldMeta` 和模型误写入的 `productSpecs` 尺寸别名会在加载或更新时自动迁移。
- 订单草稿、多产品项编辑和导出内容展示明确的尺寸语义；新增尺寸隔离与迁移回归测试。

## v0.8.1 - 2026-09-04

- 为品类参数、尺寸语义、风险边界和供应商能力档案增加可追溯的知识版本与来源清单。
- `/api/products` 返回知识清单、来源范围、成品/展开/刀模/包装三维尺寸定义及人工确认策略。
- 订单校验、工艺估算、供应商能力匹配和会话响应带回知识版本，便于后续更新规则后定位依据。
- 新增知识版本 API 与 Agent 契约测试，确保知识更新不会静默改变订单解释边界。

## v0.8.0 - 2026-09-04

- 询价请求持久化到 SQLite 会话状态，使用标准化订单、目标平台和产品项 `itemId` 生成稳定幂等键；相同请求重试会复用原请求。
- 增加 `POST /api/quote/status` 和 `POST /api/quote/cancel`，支持询价状态回查、取消及重复取消保护；订单、文件或平台变化会将活动请求标记为 `stale`。
- 询价前阻止未完成订单或未选择工艺方案，避免生成不可交付的询价；人工确认交接单后，待确认询价转为 `confirmed`，仍不会向供应商发起网络请求。
- 订单草稿增加询价状态区和请求操作；新增 Agent 与 API 生命周期测试，Python 单元测试共 68 项。

## v0.7.4 - 2026-09-04

- 交接单状态持久化，明确区分“草稿已生成”和“人工已确认”；新增 `/api/confirm`，确认动作不会向供应商提交。
- 订单字段或目标平台变化会自动撤销旧交接单和人工确认，避免继续使用过期方案。
- 多产品 PDF 预检必须指定产品项，检查结果与稳定 `itemId` 绑定；单产品继续兼容原有顶层文件字段。
- 抽出无网络副作用的 API 路由分发层，补充会话、`itemIndex`、文件归属、确认和错误路由契约测试；Python 单元测试共 63 项，订单评测保持 100% 字段准确率和完整率。

## v0.7.3 - 2026-09-04

- 为每个多产品项补齐稳定 `itemId`、独立状态和逐项校验结果，返回字段缺失、品类参数缺失与信息度。
- “处理第 N 项”后的自然语言更新只写入对应产品项；`/api/chat` 支持 `itemIndex`，并记录逐项字段来源和冲突。
- 多产品面板显示每项完成状态、信息度和下一项待补字段；保留高风险工具阻断，未将此版本描述为完整多行下单。
- 新增 [docs/ROADMAP.md](docs/ROADMAP.md)，明确 v0.8 多行订单闭环和后续质量门槛；Python 单元测试共 54 项，订单评测保持 100% 字段准确率和完整率。

## v0.7.2 - 2026-09-04

- 订单草稿新增独立产品项面板，展示每项关键数量、尺寸、材料、颜色和后道信息。
- 支持从产品项切入对话并持久化当前 `activeItemIndex`，顶部概览改为显示多项摘要，避免把单项数量误当成总订单数量。
- 多产品解析会把明确的公共参数复制到缺少该字段的产品项，产品专属参数继续保持独立。
- 浏览器实测多产品样例可显示 2 个产品项并完成逐项切换；Python 单元测试共 50 项，订单评测保持 100% 字段准确率和完整率。

## v0.7.1 - 2026-09-04

- 多产品自然语言需求会拆分为 `productTypes` 与 `items`，并按产品提及位置归属数量。
- 未拆分的多产品订单统一进入品类澄清阶段，不允许合并生成工艺推荐、价格估算、供应商询价或交接单。
- 询价、估价和交接工具返回结构化 `blocked` 原因，避免 UI 或模型把空结果误解为成功。
- 新增多产品高风险工具边界测试；Python 单元测试共 50 项，订单评测保持 100% 字段准确率和完整率。

## v0.7.0 - 2026-09-04

- 新增无网络副作用的 `SupplierAdapter` 协议和平台适配器注册表，标准订单可映射为供应商字段而不修改 Agent 主流程。
- 新增 `request_supplier_quote` 工具和“询价”对话意图：只生成带 `requestId`、能力状态和映射订单的待确认请求，不伪造价格、不直接提交供应商。
- 目标平台能力不支持时，询价请求明确阻断；支持或待确认时统一进入 `quote` 工作流阶段。
- UI 工具箱、工具 Schema、架构文档和测试同步更新；单元测试共 48 项，订单评测保持 100% 字段准确率和完整率。

## v0.6.2 - 2026-09-04

- LLM 规划器对连接失败、超时和 408/429/5xx 响应执行一次有上限的短重试，避免瞬时网络抖动直接触发规则回退。
- 重试成功后清除旧错误状态；解析错误和不可重试的业务错误不重复请求。
- 新增瞬时连接失败恢复测试；单元测试共 47 项，订单回归评测保持 100% 字段准确率和完整率。

## v0.6.1 - 2026-09-04

- 预检支持将订单平面尺寸与 PDF 的 TrimBox/MediaBox 比对，区分匹配、尺寸不一致和缺少页面框三种结果。
- 尺寸不一致只产生可解释警告，并提示确认成品尺寸与展开尺寸，避免把包装三维尺寸误当平面尺寸。
- `/api/preflight` 和公开工具契约支持 `expectedSize`；保持原稿不上传和人工印前确认边界。
- 单元测试维持 46 项全部通过，订单回归评测字段准确率和完整率维持 100%。

## v0.6.0 - 2026-09-04

- PDF 预检增加浏览器本地元数据扫描：页面框、PDF 版本、文件结束标记、颜色空间、字体嵌入标记、图片对象、透明度和叠印线索。
- `/api/preflight` 与 `preflight_file` 接收结构化 `inspection` 元数据；服务端对缺少 TrimBox/BleedBox、RGB、专色和透明度等情况给出可解释的人工确认提示。
- 明确预检边界：不上传原稿，不将轻量线索描述为专业印前放行结论。
- 新增元数据预检回归测试；单元测试共 46 项，既有 5 个订单评测场景保持 100% 字段准确率和完整率。

## v0.5.1 - 2026-09-04

- 修正数量单位识别：保留用户明确提供的张、份、本、册、个、块等单位，不再把所有品类统一写成“份”。
- 新增 `quantityValue` 与 `quantityUnit` 结构化字段，兼容旧版 `quantity` 展示文本并自动迁移旧会话。
- LLM 数量补丁经过同一套规范化，按品类生成缺数量快捷选项。
- 新增确定性回归评测脚本，覆盖尺寸、品类专属参数、多轮修改和结构品类；当前 5 个场景字段准确率与基础订单完整率均为 100%。
- 单元测试从 43 项增加到 45 项。

## v0.5.0 - 2026-09-04

- 新增 `match_supplier_capability` 能力匹配工具，按品类、材料、工艺、尺寸和交期返回支持、待确认和不支持项。
- 平面尺寸支持 A3/A4/A5/B4/B5、带单位自定义尺寸和 A3+ 档案范围判断；包装长宽高会保守转为结构/刀模待确认，不误报为平面尺寸不支持。
- 所有订单响应新增当前目标平台能力摘要；生成订单前阻止已明确不支持的材料、工艺或品类，并保留供应商人工确认边界。
- `/api/tools` 新增供应商能力工具契约，方便后续接入平台适配器和实时询价接口。
- 新增供应商能力匹配和尺寸边界测试，Python 单元测试共 43 项全部通过。

## v0.4.0 - 2026-09-04

- 新增轻量 Agent Runtime 运行记录：每次对话、选方案、预检和生成草稿都有独立 `runId`、步骤、状态和耗时。
- 新增工作流阶段：需求收集、品类澄清、方案选择、订单确认；接口同时返回阶段标签和下一步决策依据。
- 新增订单字段来源与置信度：区分用户输入、规则识别、模型推断和方案带入，低置信度字段在生成草稿前必须人工确认。
- 新增字段修改冲突记录，格式化差异不会被误判为冲突，用户确认相同值时会提升为用户来源。
- 工具注册表新增输入/输出契约，`/api/tools` 和模型上下文可读取统一结构。
- 订单记忆兼容保存最近运行记录、字段元数据和冲突信息。
- 新增 5 项 Runtime、来源和低置信度确认测试，Python 单元测试共 41 项全部通过。

## v0.3.0 - 2026-09-04

- 新增订单历史列表，自动保留最近 8 个有实际内容的订单。
- 支持多订单切换，恢复后端会话并在界面上高亮当前订单。
- 重置当前订单不会删除本地历史，方便演示时快速往返不同订单。
- 增强 PDF 上传体验：内置预览外增加页数、加密、大小和常见命名风险提示。
- 新增订单参数矛盾校验，优先识别画册页数与骑马钉装订风险。
- 订单区新增“风险与缺失”面板，统一展示必填缺失和结构化校验风险。
- 新增常用规格记忆，可保存、套用和删除最近使用的工艺组合，最多保留 8 组。
- 平台注册表新增供应商能力档案，订单交接单会标出已支持项和需人工确认项。
- 修复旧版 Safari 对结构化数据克隆的兼容问题，并支持清除可选品类参数。

## v0.2.0 - 2026-09-03

- 升级订单工作台：强化订单概览、产品规格、生产工艺和推荐方案的分区呈现。
- 新增高对比模式，改善浅色界面下的可读性和演示效果。
- 新增订单草稿导出为 JSON、CSV 和 Markdown，便于线下交接与归档。
- 产品参数表单补充必填状态与输入提示，减少无效提交。
- 保留 v0.1.0 的会话记忆、规则 Agent、可选模型接口与多平台适配能力。

## v0.1.0 - 2026-09-03

- 首个可验收 MVP 版本。
- 支持自然语言收集印刷订单、会话记忆、品类参数、工艺推荐和订单草稿。
- 支持规则 Agent 与可选的 OpenAI 兼容模型接口。
- 支持多平台注册表、白名单工具调用、请求追踪和安全的本地 Key 保存。
- 完成 VS Code 工作区式三栏布局、可折叠导航、长对话滚动和移动端适配。
