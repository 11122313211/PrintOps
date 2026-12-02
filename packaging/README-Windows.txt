PrintOps Windows 桌面版使用说明
================================

1. 启动与使用
- 双击 PrintOps.exe 即可启动本地印刷订单工作台，程序会自动打开系统默认浏览器。
- 启动后屏幕右下角系统托盘会出现 PrintOps 图标：
  * 左键双击 / 右键「打开 PrintOps 工作台」：重新打开浏览器界面
  * 右键「复制访问地址」：复制本地访问 URL（默认 http://localhost:4174）
  * 右键「打开数据目录」：打开订单数据库与配置文件所在目录
  * 右键「查看运行日志」：打开排障日志文件
  * 右键「退出 PrintOps」：安全保存数据库并彻底退出后台服务
- 再次双击 PrintOps.exe 不会重复报错，将直接唤醒已打开的工作台页面。

2. 数据与配置存放位置
- 绿色便携版（目录内含 portable.flag）：订单库与配置保存在程序同级 data\ 目录，
  整个文件夹拷走即可随身迁移数据。
- 标准安装版（由 Setup.exe 安装）：订单库与配置保存在
  %LOCALAPPDATA%\PrintOps\data\，程序升级或卸载均不会删除您的历史订单。
- 高级用户可通过环境变量 PRINTOPS_DATA_DIR 或命令行参数 --data-dir 自定义数据目录。

3. 本地 MCP 集成（供外部 AI 客户端调用）
- 同目录下的 PrintOps-MCP.exe 为标准 stdio JSON-RPC MCP 服务，默认与 PrintOps.exe
  共享同一份订单库（agent.sqlite3）。
- 示例命令：PrintOps-MCP.exe --session-id <会话ID>

4. Windows SmartScreen 首次运行提示
- 当前开源发布包暂未附加商业代码签名证书。若首次双击时 Windows Defender
  弹出「Windows 已保护你的电脑」提示，请核对 SHA256SUMS.txt 校验和一致后，
  点击「更多信息」→「仍要运行」。

5. 重要产品边界声明
- 价格估算仅基于内置参考价目表，用于本地试算与方案比较，不构成供应商正式报价。
- 交接单生成与询价准备均需人工显式核对与确认，PrintOps 不会自动向外部供应商下单。
