# 发布操作手册（RELEASING）

本文回答"**怎么**发布一个版本"；"**能不能**发布"由 [RELEASE_CHECKLIST](RELEASE_CHECKLIST.md) 判定——候选版允许组织性门槛（真实语料、真人走查、真实 dsh/模型）未闭合，但必须在 CHANGELOG 写明口径，不得把候选版描述成稳定版。

## 1. 收口版本文档

1. `VERSION` 文件 bump 到目标版本（候选版同样 bump，沿用 1.3.0 的 `chore(release): vX.Y.Z candidate` 模式）；
2. CHANGELOG 新增版本段落，逐条主线一句话带过并链接证据文档；Unreleased 段清空；
3. ROADMAP「当前阶段」节与顺延清单更新；README 的版本描述、能力矩阵与文档索引核对；
4. 债务登记册（`docs/plan/appendix-tech-debt.md`）过一遍：已偿条目迁入 B.5 趋势表，"待排期"超过三个版本的条目升级为活跃风险。

## 2. 发布门禁

本机与 CI 共用同一条门禁，发布前以本机全量为准：

```bash
python scripts/dev_check.py            # 编译 + 单测 + 评测 + 知识复核 + MCP冒烟 + 架构守卫 + secret_scan + repo_guard
npm run test:browser:all
```

发布加跑 [RELEASE_CHECKLIST](RELEASE_CHECKLIST.md)「发布前最终检查」的逐条命令（含 `--release-gate`；真实语料为 0 时它按预期失败，候选版记录该结果即可）。全部输出保存到 `reports/`（不入库），关键结论摘录入 CHANGELOG。

## 3. 打标签与推送

```bash
git status                 # 工作树必须干净
git tag -a vX.Y.Z -m "PrintOps vX.Y.Z（候选版/稳定版，口径见 CHANGELOG）"
git push origin main --tags
```

推送后观察 GitHub Actions 四组合（windows 3.9/3.14 + ubuntu 两组合）全绿；若 CI 复现本机未复现的失败，先修复再重打标签，不带着红 CI 出 Release。

## 4. GitHub Release 资产与自动化工作流

已配置 [`.github/workflows/release.yml`](../.github/workflows/release.yml)（推送 `v*` 标签或手动 `workflow_dispatch` 触发）：
1. **门禁与源码打包（`ubuntu-latest`）**：校验 `VERSION` 与标签匹配、执行 `scripts/dev_check.py` 与 `tests/evaluate_agent.py --release-gate --tier reference`，产出 `sdist`/`wheel`/源码 zip；
2. **Windows 可执行文件构建与冒烟（`windows-latest`）**：在门禁全绿后通过 `scripts/build_windows.py --mode all --smoke` 产出绿色便携包 `PrintOps-vX.Y.Z-win64-portable.zip`（含 `PrintOps.exe` + `PrintOps-MCP.exe`）与 Inno Setup 安装包 `PrintOps-vX.Y.Z-win64-setup.exe`，并在无源码隔离临时目录自动验证便携自检、HTTP 建单落盘、安装态目录回落及 MCP JSON-RPC 握手；
3. **统一校验与草稿发布**：汇总全部 Linux/Windows 资产生成统一 `SHA256SUMS.txt`；打标签推送后默认生成带 Windows 下载指引、SmartScreen 提示与合规边界声明的 GitHub Release 草稿，供人工核验后正式公开。

本地 Windows 构建命令（仅需在独立虚拟环境安装构建期依赖 `packaging/requirements-build.txt`，运行时仍零第三方依赖）：

```bash
python -m pip install -r packaging/requirements-build.txt
python scripts/build_windows.py --mode all --smoke
```

本地也可使用 `git archive` 手工生成源码包并附校验和：

```bash
git archive --format=zip --prefix=PrintOps-vX.Y.Z/ vX.Y.Z -o PrintOps-vX.Y.Z-source.zip
sha256sum PrintOps-vX.Y.Z-source.zip > SHA256SUMS.txt      # Windows Git Bash 自带 sha256sum
```

Release 说明直接引用 CHANGELOG 对应段落，逐字保留口径：示例估算不构成报价；订单不会被自动发送给供应商；真实语料/真人走查门槛状态如实标注。

## 5. 发布后

- 核对 Release 页资产与 SHA256SUMS 一致；
- 在债务登记册/ROADMAP 记录发布日期与下一个版本的目标主线；
- 不回改已发布 tag；发现问题走新提交 + 新 tag。
