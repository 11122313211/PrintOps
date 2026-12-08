# PrintOps Coding Agent 工作指南（AGENTS.md）

本文件是面向所有 AI 编程智能体（Claude Code、Codex、Cursor、Antigravity 等）与人类贡献者的**单一权威协作规范**。动手修改代码或文档前，请先阅读“不可逾越的红线”与“架构边界”。

---

## 1. 项目定位与不可逾越的红线

PrintOps 是面向非印刷专业用户的**本地优先印刷订单前置整理智能体**（`Python 3.9+` 纯标准库运行时）。任何变更都必须严守以下 6 条红线：

1. **零第三方运行时依赖**：`printops/`、根目录入口垫片与 `scripts/` 只能使用 Python 标准库；前端源码位于 `frontend/`（构建期使用 Vite 6 + React 19 + TypeScript + Tailwind CSS v4 编译输出纯静态产物至 `web/`），运行期与终端打包（`start.bat` / `server.py` / `PrintOps.exe`）100% 零 Node.js、零外部 CDN 与零第三方运行时依赖。Node.js / Vite / Playwright 仅用于开发构建与浏览器测试，不得成为启动产品的依赖。
2. **确定性内核权威 & 人工确认门禁**：后端 `OrderStore` + CAS `revision` 是唯一权威状态源；模型和外部 MCP 客户端只能提出受限候选（默认低置信 `< 0.75` 阻断估价/交接），严禁绕过本地校验或静默跳过人工确认。
3. **禁止伪造真实供应商或真实价格**：当前无真实供应商授权与 live 网络写操作，内置供应商模板保持 `verified=false`、`networkEnabled=false`；示例估算与公开挂牌参考价均不得改称为“供应商正式报价”或“实时市场价”。
4. **禁止伪造真实语料或放宽发布门禁**：`tests/eval_cases_real.json` 只能存放经人工逐项核对的脱敏真实订单；真实语料不足 20 例时，`--release-gate` 必须按预期退出码 `1` 阻断（参考版走 `--release-gate --tier reference`）。
5. **隐私与安全底线**：严禁提交真实客户原稿、订单数据、API Key 或任何 `data/*.sqlite3` / `data/llm_config.json`；不得关闭 SSRF 私网校验、Host 白名单、本地令牌鉴权或 3xx 禁重定向。
6. **工作区洁净**：不要把个人/第三方 AI 工具的临时运行目录（如 `.zcode/`、`.mimosa/`、`.dsh-ops/`、`.claude/` 等）提交进 Git；长期协作规范统一沉淀在本文件与 `docs/`。

---

## 2. 仓库分层布局与依赖规则

```text
printops/
  runtime/   # 纯通用运行时：单调截止时间 (deadline.py)、路径、UTF-8 管道
  storage/   # 可替换 OrderStore 契约、SQLite WAL+CAS、memory、备份恢复、保留策略
  domain/    # 印刷领域核：order_model、order_contract、knowledge、nlu、units、vocab
  pricing/   # Decimal 计价引擎、schema 3.0 与只读量价/What-If 模拟器
  supplier/  # 供应商适配器、连接器注册表（默认无网络）
  tools/     # 8 个白名单纯领域工具与 TOOL_SCHEMAS
  llm/       # OpenAI-compatible 适配器、双协议解析、96KB 6 级裁剪、三跳探测、Plan 校验
  agent/     # 有状态 Agent 门面、规划循环、补丁引擎、溯源、工具网关、上下文投影
  mcp/       # 标准库 stdio JSON-RPC MCP server（session 绑定、L0/L1 分级）
  web/       # 轻量 HTTP API、声明式路由预算、防路径穿越静态白名单
web/         # 无构建原生 ESM (web/js/*.js) + 模块化 CSS (web/css/*.css)
scripts/     # 全部离线门禁、复核、评测对比、标注与运维 CLI（不要再使用历史 tools/ 路径）
tests/       # Python unittest (test_*.py) + Playwright E2E (*.spec.mjs) + 评测脚本
```

- 根目录保留 `server.py`、`agent.py`、`mcp_server.py` 等薄兼容垫片，保持既有启动与导入路径零破坏；不要在根目录新建与已有目录同名的 `.py` 文件。
- **跨层禁止边**由 `scripts/arch_guard.py` 通过 AST 强制检查（0 循环依赖、`knowledge -/-> pricing`、`storage.sqlite -/-> order_model`、`order_contract -/-> tools`、`supplier.adapters -/-> supplier.connectors`）。

---

## 3. 必跑门禁与常用命令

本机与 GitHub Actions CI（`.github/workflows/ci.yml`）执行同一条门禁：

```bash
# 快速回路（编译 + 架构/文档守卫 + 敏感扫描 + 仓库边界）
python scripts/dev_check.py --quick

# 全量门禁（提交 PR / 发布前必跑：8 步全绿）
python scripts/dev_check.py

# 单跑专项检查
python -m unittest discover -s tests -p "test_*.py"
PYTHONPATH=. python tests/evaluate_agent.py
PYTHONPATH=. python tests/evaluate_agent.py --release-gate --tier reference
python scripts/arch_guard.py
python scripts/secret_scan.py
python scripts/repo_guard.py

# 浏览器全量 E2E（6 个 Playwright 套件；需提前 npm ci && npm run test:browser:install）
npm run test:browser:all
```

> Windows 注意事项：涉及中文 stdout/stderr 的脚本须调用 `stdio_utf8.configure()` 或 `PYTHONIOENCODING=utf-8`；跨平台逻辑须兼顾 Windows SQLite 文件锁与无 `SIGTERM` 差异。

---

## 4. 文档单一事实源（SSOT）与提交约定

核心活文档仅维持以下 6 份，**不要在非活文档中重复拷贝当前版本号或测试总数**：

| 活文档 | 唯一职责 |
| --- | --- |
| `VERSION` + `CHANGELOG.md` | 版本号与每个版本的实际变更及验证证据 |
| `README.md` / `README.en.md` | 产品定位、快速启动、能力矩阵与验收口径 |
| `docs/ARCHITECTURE.md` | 模块边界、运行时与本地安全模型 |
| `docs/ROADMAP.md` | 北极星目标、当前阶段与后续优先级 |
| `docs/RELEASE_CHECKLIST.md` + `docs/RELEASING.md` | 发布门槛判定（稳定版/参考版）与发版操作步骤 |
| `docs/plan/appendix-tech-debt.md` + `appendix-risk-register.md` | 技术债台账（TD-*）与风险监控登记 |

- 行为或契约变化写入 `CHANGELOG.md` 的 `Unreleased` 段；新发现技术债登记入 `appendix-tech-debt.md`。
- 提交信息采用 Conventional Commits：`feat|fix|docs|refactor|test|perf|ci|chore(scope): 简明摘要`。
- 修改 `scripts/` 或活文档命令后，务必运行 `python scripts/arch_guard.py` 验证活文档引用路径无漂移。
