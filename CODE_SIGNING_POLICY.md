# Code Signing Policy / 代码签名政策

> **Attribution / 声明**: Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).  
> *(Status: enrollment in progress; signed release artifacts will explicitly indicate verified SignPath Foundation signatures in release notes and `SHA256SUMS.txt`.)*

PrintOps 面向 Windows 终端用户分发的官方二进制文件与安装包，计划通过 [SignPath Foundation](https://signpath.org/) 的免费开源代码签名计划进行 Authenticode 数字签名。本文件公开说明签名范围、构建溯源、团队角色与用户隐私承诺。

---

## 1. Signed Artifacts / 签名覆盖范围

仅对通过本仓库官方 GitHub Releases 免费公开分发的 Windows 构建产物进行签名：

- `PrintOps.exe`（本地印刷订单工作台 Windows 桌面启动器）
- `PrintOps-MCP.exe`（本地 stdio JSON-RPC MCP 适配器）
- `PrintOps-v<VERSION>-win64-setup.exe`（基于已签名二进制封装的 Inno Setup 安装程序）
- `PrintOps-v<VERSION>-win64-portable.zip` 内封装的上述已签名可执行文件

**Build Provenance / 构建溯源保证**：
- 仅在受信任的 **GitHub-hosted Actions runners**（`.github/workflows/release.yml`）中，由本公开仓库受保护分支与正式版本标签（`v*`）自动构建并通过全部单元测试、评测门禁与隔离冒烟检查的产物，才会提交至 SignPath 请求签名。
- **绝不对**开发者个人电脑本地构建的任何二进制文件进行签名；维护者永不接触签名私钥（私钥全程托管于 SignPath HSM）。

---

## 2. Team Roles & Access Control / 团队角色与访问控制

按照 SignPath Foundation 开源治理规范，本仓库成员职责划分为以下角色：

| Role / 角色 | GitHub Account / 成员 | Responsibilities / 职责说明 |
| --- | --- | --- |
| **Authors / Committers** | `@11122313211` (Project Maintainer) | 编写代码、维护文档、合入经核验的变更并推送发布标签。 |
| **Reviewers** | `@11122313211` (Project Maintainer) | 审查外部 Pull Request、检查依赖与安全边界（零第三方运行时依赖、`dev_check.py` 与 `secret_scan.py` 全绿）。 |
| **Approvers** | `@11122313211` (Project Maintainer) | 在 SignPath 控制台核对 Git 提交哈希、CI 日志与产物校验和后，人工审批或通过受控发布策略批准签名请求。 |

- **MFA Enforcement / 强制多因素认证**：所有拥有本 GitHub 仓库写权限及 SignPath 审批权限的维护者均已启用强多因素认证（MFA）。
- **License & Distribution / 协议与免费分发**：PrintOps 采用 OSI 认证的 [GNU Affero General Public License v3.0 (AGPL-3.0)](LICENSE)，源码完全公开，全部构建产物通过 GitHub Releases 免费向公众提供，无广告、无捆绑、无恶意行为。

---

## 3. Privacy Policy / 隐私与网络行为声明

PrintOps 是一款**本地优先（Local-First）**、**零第三方运行时依赖**的印刷订单整理工具：

- **Zero Telemetry / 零遥测与零追踪**：PrintOps 不包含任何使用统计、埋点分析、崩溃上报或后台静默联网检查更新逻辑。
- **Local Data Ownership / 本地数据主权**：所有订单会话（SQLite）、本地日志和 PDF 预检均仅在用户本机运行，原稿文件永不离开用户浏览器或本机磁盘。
- **Explicit User-Initiated Network Only / 仅响应用户显式配置的出站请求**：软件本身默认纯离线规则运行；仅当用户在设置界面主动填写第三方 OpenAI 兼容模型地址与 API Key 时，才会向用户指定的端点发起对话请求（内置 SSRF 私网校验与禁 3xx 重定向）；所有供应商交接单与询价单均为本地草稿，不会自动发送外部供应商。

---

## 4. Reporting Security or Signing Issues / 异常与漏洞反馈

如怀疑官方发布包被篡改、遇到签名校验异常或安全软件误报，请通过以下方式联系：
- 安全漏洞私密披露：[GitHub Security Advisories](https://github.com/11122313211/PrintOps/security/advisories/new)（详见 [SECURITY.md](SECURITY.md)）
- 普通打包或误报问题：[GitHub Issues](https://github.com/11122313211/PrintOps/issues)
