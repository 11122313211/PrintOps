"""Desktop launcher entry point for PrintOps.exe (Python stdlib only).

负责以桌面应用形态运行 PrintOps 本地工作台：
1. 路径初始化与滚动文件日志；
2. 基于数据目录的 Windows 单实例保护（二次双击自动唤醒已有浏览器页面）；
3. 启动自检失败时弹出中文原生错误框，避免 GUI 无黑框模式下静默闪退；
4. 端口冲突自动顺延（4174–4194），就绪后自动拉起默认浏览器；
5. 通过纯标准库 Win32 系统托盘常驻，支持优雅停机与安全释放 SQLite。
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import webbrowser

from printops.desktop.win_tray import (
    IS_WINDOWS,
    SingleInstanceLock,
    TrayCallbacks,
    WinTrayApp,
    copy_to_clipboard,
    mutex_name_for_data_dir,
    open_path_in_shell,
    show_message_dialog,
)
from printops.runtime import paths, stdio_utf8
from printops.web import server as web_server

LOGGER = logging.getLogger("printops.desktop.launcher")
INSTANCE_FILE_NAME = ".runtime_instance.json"


def instance_file_path(data_dir: Path | None = None) -> Path:
    """Return the runtime instance descriptor path inside the active data directory."""
    return (data_dir or web_server.DATA_DIR) / INSTANCE_FILE_NAME


def write_instance_file(url: str, port: int, data_dir: Path | None = None) -> Path:
    """Atomically persist active loopback URL & PID (never stores ACCESS_TOKEN)."""
    target = instance_file_path(data_dir)
    target.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "pid": os.getpid(),
        "url": url,
        "port": int(port),
        "version": paths.read_version(),
        "storageMode": web_server.STORAGE_MODE,
        "startedAt": datetime.now(timezone.utc).isoformat(),
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    fd, tmp_name = tempfile.mkstemp(prefix=".printops-inst-", dir=str(target.parent))
    tmp_path = Path(tmp_name)
    try:
        os.write(fd, raw)
        os.close(fd)
        os.replace(tmp_path, target)
    except OSError:
        try:
            os.close(fd)
        except OSError:
            pass
        tmp_path.unlink(missing_ok=True)
        raise
    return target


def read_instance_file(data_dir: Path | None = None) -> dict[str, object] | None:
    target = instance_file_path(data_dir)
    if not target.is_file():
        return None
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except (OSError, ValueError):
        return None


def cleanup_instance_file(data_dir: Path | None = None) -> None:
    """Remove instance descriptor only if it belongs to this process."""
    target = instance_file_path(data_dir)
    info = read_instance_file(data_dir)
    if info is not None and info.get("pid") not in (None, os.getpid()):
        return
    try:
        target.unlink(missing_ok=True)
    except OSError:
        pass


def probe_health(url: str, *, timeout: float = 1.5) -> bool:
    """Check whether a local PrintOps HTTP server responds cleanly on /api/health."""
    health_url = url.rstrip("/") + "/api/health"
    req = urllib.request.Request(health_url, method="GET")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(req, timeout=timeout) as resp:
            if resp.status != 200:
                return False
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            return bool(isinstance(data, dict) and data.get("ok"))
    except (OSError, urllib.error.URLError, ValueError):
        return False


def wait_until_ready(url: str, *, timeout: float = 3.0) -> bool:
    deadline = time.monotonic() + max(0.2, timeout)
    while time.monotonic() < deadline:
        if probe_health(url, timeout=0.5):
            return True
        time.sleep(0.08)
    return False


def _notify_error(message: str, log_path: Path | None, *, gui: bool) -> None:
    LOGGER.error("%s", message)
    web_server._safe_write_line(message, err=True)
    if gui:
        detail = message
        if log_path is not None:
            detail += f"\n\n运行日志：{log_path}"
        show_message_dialog("PrintOps 启动失败", detail, error=True)


def main(argv: list[str] | None = None) -> int:
    stdio_utf8.configure()
    parser = argparse.ArgumentParser(
        prog="PrintOps",
        description="PrintOps 本地印刷订单工作台（Windows 桌面启动器）",
    )
    parser.add_argument("--port", type=int, default=None,
                        help=f"指定监听端口（默认 {web_server.DEFAULT_PORT}，桌面模式冲突自动顺延）")
    parser.add_argument("--data-dir", default=None,
                        help="覆盖可写数据目录（默认便携版同级 data/，安装版 %%LOCALAPPDATA%%\\PrintOps\\data）")
    parser.add_argument("--check", action="store_true",
                        help="仅执行启动自检并输出 JSON，不启动服务")
    parser.add_argument("--no-browser", action="store_true",
                        help="启动后不自动打开系统默认浏览器")
    parser.add_argument("--no-tray", action="store_true",
                        help="以纯后台/控制台服务模式运行，不创建系统托盘图标")
    parser.add_argument("--version", action="store_true",
                        help="输出 PrintOps 版本号并退出")
    args = parser.parse_args(argv)

    if args.version:
        web_server._safe_write_line(f"PrintOps {paths.read_version()}")
        return 0

    if args.data_dir:
        web_server.apply_data_dir(args.data_dir)

    # CLI 自检与无托盘模式直接委托标准 HTTP 服务入口，确保行为与 server.py 100% 一致
    if args.check or args.no_tray or not IS_WINDOWS:
        forwarded: list[str] = []
        if args.port is not None:
            forwarded.extend(["--port", str(args.port)])
        if args.data_dir:
            forwarded.extend(["--data-dir", str(args.data_dir)])
        if args.check:
            forwarded.append("--check")
        else:
            if args.port is None:
                forwarded.append("--auto-port")
            if not args.no_browser:
                forwarded.append("--open-browser")
        return web_server.main(forwarded)

    # Windows GUI 桌面托盘模式
    log_path = web_server.configure_logging(force_file=True)
    port = web_server.PORT if args.port is None else args.port
    if not 0 <= port <= 65535:
        _notify_error(f"端口 {port} 超出有效范围（0-65535）。", log_path, gui=True)
        return 1

    # 单实例互斥锁（按数据目录隔离）
    lock = SingleInstanceLock(mutex_name_for_data_dir(web_server.DATA_DIR))
    if not lock.acquire():
        existing = read_instance_file(web_server.DATA_DIR)
        existing_url = str(existing.get("url", "")) if existing else ""
        if existing_url and probe_health(existing_url, timeout=1.5):
            LOGGER.info("检测到 PrintOps 已在运行，直接唤醒浏览器 url=%s", existing_url)
            if not args.no_browser:
                webbrowser.open(existing_url)
            lock.release()
            return 0
        # 偶发前一个实例正在退出：稍作等待再检查，不直接报错
        LOGGER.warning("检测到已有互斥锁但健康检查未响应，继续尝试按常规流程启动")

    problems = web_server.startup_checks(None)
    config_problem = web_server.config_write_probe(web_server.LLM_CONFIG_PATH.parent)
    if problems:
        lock.release()
        _notify_error("启动自检未通过：\n• " + "\n• ".join(problems), log_path, gui=True)
        return 1
    if config_problem:
        LOGGER.warning("%s（模型设置将无法保存）", config_problem)

    try:
        httpd = web_server.bind_server(port, auto_port=(args.port is None))
    except OSError as error:
        lock.release()
        _notify_error(
            f"无法监听本地端口 {web_server.LOOPBACK_HOST}:{port}（{error}）。\n"
            "请关闭占用端口的程序，或在命令行通过 --port 指定其他端口。",
            log_path,
            gui=True,
        )
        return 1

    bound_port = httpd.server_address[1]
    url = f"http://localhost:{bound_port}"
    write_instance_file(url, bound_port, web_server.DATA_DIR)
    LOGGER.info(
        "desktop server starting url=%s pid=%s version=%s storageMode=%s dataDir=%s",
        url, os.getpid(), paths.read_version(), web_server.STORAGE_MODE, web_server.DATA_DIR,
    )

    stop_event = threading.Event()
    tray_ref: list[WinTrayApp] = []

    def _serve_worker() -> None:
        try:
            httpd.serve_forever(poll_interval=0.25)
        except Exception:
            LOGGER.exception("HTTP 服务后台线程异常退出")
        finally:
            stop_event.set()
            if tray_ref:
                tray_ref[0].request_exit()

    server_thread = threading.Thread(target=_serve_worker, name="printops-http-server", daemon=True)
    server_thread.start()

    if wait_until_ready(url, timeout=3.0) and not args.no_browser:
        webbrowser.open(url)

    def _shutdown_server() -> None:
        if stop_event.is_set():
            return
        LOGGER.info("收到桌面退出请求，开始优雅关闭 HTTP 服务")
        threading.Thread(target=httpd.shutdown, name="printops-desktop-shutdown", daemon=True).start()

    def _on_open_ui() -> None:
        webbrowser.open(url)

    def _on_copy_url() -> None:
        copy_to_clipboard(url)

    def _on_open_data_dir() -> None:
        web_server.DATA_DIR.mkdir(parents=True, exist_ok=True)
        open_path_in_shell(web_server.DATA_DIR)

    def _on_open_log_file() -> None:
        target = log_path or web_server.default_log_file()
        if target.is_file():
            open_path_in_shell(target)
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            open_path_in_shell(target.parent)

    callbacks = TrayCallbacks(
        on_open_ui=_on_open_ui,
        on_copy_url=_on_copy_url,
        on_open_data_dir=_on_open_data_dir,
        on_open_log_file=_on_open_log_file,
        on_quit=_shutdown_server,
    )

    tray = WinTrayApp(
        tooltip=f"PrintOps v{paths.read_version()} ({url})",
        callbacks=callbacks,
        icon_path=paths.APP_ICON_PATH,
        balloon_title="PrintOps 本地印刷工作台已启动",
        balloon_text=f"正在运行于 {url}，右键托盘图标可打开数据目录或安全退出。",
    )
    tray_ref.append(tray)
    restore_signals = web_server.install_signal_handlers(httpd)

    try:
        tray.run()
    except Exception as error:
        LOGGER.exception("系统托盘初始化失败")
        _notify_error(f"系统托盘初始化失败，服务已停止：{error}", log_path, gui=True)
    finally:
        restore_signals()
        _shutdown_server()
        server_thread.join(timeout=max(1.0, web_server.SHUTDOWN_GRACE_SECONDS))
        if not httpd.wait_for_idle(web_server.SHUTDOWN_GRACE_SECONDS):
            LOGGER.warning("优雅关闭超时，仍有 %s 个请求在途", web_server.IN_FLIGHT.active())
        httpd.server_close()
        cleanup_instance_file(web_server.DATA_DIR)
        lock.release()
        LOGGER.info("desktop server stopped pid=%s", os.getpid())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
