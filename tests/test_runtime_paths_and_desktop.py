"""Unit tests for dual-root paths, headless stdio/logging, desktop launcher, and packaging helpers."""

from __future__ import annotations

import io
import json
import logging
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

from printops.desktop import launcher, mcp_entry, win_tray
from printops.runtime import paths, stdio_utf8
from printops.web import server as web_server
from scripts import build_windows


class DualRootPathsTest(unittest.TestCase):
    def test_dev_mode_defaults_to_repo_data(self):
        data_dir, mode = paths.resolve_data_dir_with_mode(frozen=False, env={})
        self.assertEqual(mode, "dev")
        self.assertEqual(data_dir, paths.REPO_ROOT / "data")

    def test_env_override_wins_in_dev_and_frozen(self):
        with tempfile.TemporaryDirectory() as tmp:
            custom = Path(tmp) / "custom-data"
            for is_frozen in (False, True):
                data_dir, mode = paths.resolve_data_dir_with_mode(
                    frozen=is_frozen,
                    executable_dir=Path(tmp) / "app",
                    env={"PRINTOPS_DATA_DIR": str(custom)},
                )
                self.assertEqual(mode, "env")
                self.assertEqual(data_dir, custom.resolve())

    def test_frozen_portable_flag_selects_sibling_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe_dir = Path(tmp) / "PrintOps-Portable"
            exe_dir.mkdir()
            (exe_dir / paths.PORTABLE_FLAG_NAME).write_text("portable\n", encoding="utf-8")
            data_dir, mode = paths.resolve_data_dir_with_mode(
                frozen=True,
                executable_dir=exe_dir,
                env={"LOCALAPPDATA": str(Path(tmp) / "LocalAppData")},
            )
            self.assertEqual(mode, "portable")
            self.assertEqual(data_dir, (exe_dir / "data").resolve())

    def test_frozen_existing_writable_data_dir_selects_portable(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe_dir = Path(tmp) / "PrintOps-Unzipped"
            (exe_dir / "data").mkdir(parents=True)
            data_dir, mode = paths.resolve_data_dir_with_mode(
                frozen=True,
                executable_dir=exe_dir,
                env={"LOCALAPPDATA": str(Path(tmp) / "LocalAppData")},
            )
            self.assertEqual(mode, "portable")
            self.assertEqual(data_dir, (exe_dir / "data").resolve())

    def test_frozen_installed_falls_back_to_localappdata(self):
        with tempfile.TemporaryDirectory() as tmp:
            exe_dir = Path(tmp) / "ProgramFilesSim" / "PrintOps"
            exe_dir.mkdir(parents=True)
            local_app = Path(tmp) / "LocalAppData"
            data_dir, mode = paths.resolve_data_dir_with_mode(
                frozen=True,
                executable_dir=exe_dir,
                env={
                    "LOCALAPPDATA": str(local_app),
                    "ProgramFiles": str(Path(tmp) / "ProgramFilesSim"),
                },
            )
            self.assertEqual(mode, "installed")
            self.assertEqual(data_dir, local_app / "PrintOps" / "data")

    def test_frozen_protected_dir_ignores_existing_data_without_flag(self):
        with tempfile.TemporaryDirectory() as tmp:
            pf = Path(tmp) / "ProgramFilesSim"
            exe_dir = pf / "PrintOps"
            (exe_dir / "data").mkdir(parents=True)
            local_app = Path(tmp) / "LocalAppData"
            data_dir, mode = paths.resolve_data_dir_with_mode(
                frozen=True,
                executable_dir=exe_dir,
                env={
                    "LOCALAPPDATA": str(local_app),
                    "ProgramFiles": str(pf),
                },
            )
            self.assertEqual(mode, "installed")
            self.assertEqual(data_dir, local_app / "PrintOps" / "data")

    def test_bundle_root_uses_meipass_when_frozen(self):
        with tempfile.TemporaryDirectory() as tmp:
            meipass = Path(tmp) / "_internal"
            meipass.mkdir()
            with mock.patch.object(sys, "_MEIPASS", str(meipass), create=True):
                self.assertEqual(paths.resolve_bundle_root(frozen=True), meipass.resolve())


class HeadlessStreamAndServerTest(unittest.TestCase):
    def test_stdio_utf8_configure_handles_none_streams(self):
        with mock.patch.object(sys, "stdout", None), mock.patch.object(sys, "stderr", None):
            stdio_utf8.configure(stdin=False)

    def test_configure_logging_writes_rotating_file_when_stderr_is_none(self):
        root_logger = logging.getLogger()
        before = list(root_logger.handlers)
        with tempfile.TemporaryDirectory() as tmp:
            log_file = Path(tmp) / "logs" / "printops.log"
            try:
                with mock.patch.object(sys, "stderr", None):
                    returned = web_server.configure_logging(log_file=log_file)
                self.assertEqual(returned, log_file.resolve())
                web_server.LOGGER.info("headless-log-probe")
                for h in list(root_logger.handlers):
                    if h not in before:
                        h.flush()
                self.assertTrue(log_file.is_file())
                self.assertIn("headless-log-probe", log_file.read_text(encoding="utf-8"))
            finally:
                for h in list(root_logger.handlers):
                    if h not in before:
                        root_logger.removeHandler(h)
                        h.close()

    def test_bind_server_auto_port_advances_past_occupied_port(self):
        blocker = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        blocker.bind(("127.0.0.1", 0))
        blocker.listen(1)
        occupied_port = blocker.getsockname()[1]
        httpd = None
        try:
            httpd = web_server.bind_server(occupied_port, auto_port=True, max_attempts=10)
            bound_port = httpd.server_address[1]
            self.assertGreater(bound_port, occupied_port)
            self.assertLessEqual(bound_port, occupied_port + 9)
        finally:
            if httpd is not None:
                httpd.server_close()
            blocker.close()

    def test_server_check_json_includes_packaging_metadata(self):
        with tempfile.TemporaryDirectory() as tmp:
            data_dir = Path(tmp) / "isolated-data"
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.bind(("127.0.0.1", 0))
                free_port = sock.getsockname()[1]
            env = {k: v for k, v in os.environ.items() if not k.startswith("PRINTOPS_")}
            env["PYTHONUTF8"] = "1"
            proc = subprocess.run(
                [sys.executable, "-m", "printops.desktop.launcher",
                 "--check", "--port", str(free_port), "--data-dir", str(data_dir)],
                cwd=str(paths.REPO_ROOT),
                env=env,
                capture_output=True,
                text=True,
                encoding="utf-8",
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stderr)
            payload = json.loads(proc.stdout.strip())
            self.assertTrue(payload["ok"])
            self.assertEqual(payload["version"], paths.read_version())
            self.assertEqual(payload["storageMode"], "cli")
            self.assertEqual(Path(payload["dataDir"]).resolve(), data_dir.resolve())
            self.assertEqual(Path(payload["memoryPath"]).resolve(), (data_dir / "agent.sqlite3").resolve())

    def test_single_start_bat_unifies_on_desktop_launcher(self):
        script = paths.REPO_ROOT / "start.bat"
        self.assertTrue(script.is_file(), "start.bat must exist as the single startup script")
        for legacy in ("start_windows.bat", "start_windows.ps1", "start_mac.sh"):
            self.assertFalse((paths.REPO_ROOT / legacy).exists(), f"legacy script should be removed: {legacy}")

        raw = script.read_bytes()
        text = raw.decode("utf-8")
        self.assertFalse(raw.startswith(b"\xef\xbb\xbf"), "cmd.exe .bat must not have UTF-8 BOM")
        self.assertGreater(raw.count(b"\r\n"), 0)
        self.assertEqual(raw.count(b"\n"), raw.count(b"\r\n"), "start.bat must use CRLF")
        self.assertIn("printops.desktop.launcher", text)
        self.assertIn("-B", text)
        self.assertIn("--detach", text)
        self.assertIn("PRINTOPS_PYTHON", text)
        self.assertIn(".venv", text)
        self.assertNotIn("pythonw.exe", text, "pythonw handoff belongs in launcher.py")

        pyproject = (paths.REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8")
        self.assertIn('printops = "printops.desktop.launcher:main"', pyproject)

    @unittest.skipUnless(os.name == "nt", "Windows-only start.bat launcher check")
    def test_start_bat_works_from_cmd_and_powershell(self):
        with tempfile.TemporaryDirectory() as tmp:
            spaced = Path(tmp) / "dir with space"
            spaced.mkdir()
            data_dir = spaced / "script data"
            shim = spaced / "py shim.cmd"
            shim.write_text(f'@"{sys.executable}" %*\r\n', encoding="utf-8")
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
                sock.bind(("127.0.0.1", 0))
                free_port = sock.getsockname()[1]
            env = {k: v for k, v in os.environ.items() if not k.startswith("PRINTOPS_")}
            env["PYTHONUTF8"] = "1"
            env["PRINTOPS_NO_PAUSE"] = "1"
            env["PRINTOPS_PYTHON"] = str(shim)

            bat = subprocess.run(
                ["cmd", "/c", "start.bat", "--check", "--port", str(free_port), "--data-dir", str(data_dir)],
                cwd=str(paths.REPO_ROOT), env=env, capture_output=True, text=True, encoding="utf-8", check=False,
            )
            self.assertEqual(bat.returncode, 0, bat.stderr or bat.stdout)
            bat_payload = json.loads(bat.stdout.strip().splitlines()[-1])
            self.assertTrue(bat_payload["ok"])
            self.assertEqual(Path(bat_payload["dataDir"]).resolve(), data_dir.resolve())

            bat_bad = subprocess.run(
                ["cmd", "/c", "start.bat"],
                cwd=str(paths.REPO_ROOT),
                env=dict(env, PRINTOPS_PYTHON=str(spaced / "missing_python.exe")),
                capture_output=True, text=True, encoding="utf-8", check=False, timeout=15,
            )
            self.assertNotEqual(bat_bad.returncode, 0)
            self.assertIn("PRINTOPS_PYTHON", bat_bad.stderr)

            ps_exe = shutil.which("powershell") or shutil.which("pwsh")
            if ps_exe:
                ps_data = str(data_dir).replace("'", "''")
                ps_bat = subprocess.run(
                    [ps_exe, "-NoProfile", "-Command",
                     f"& .\\start.bat --check --port {free_port} --data-dir '{ps_data}'; exit $LASTEXITCODE"],
                    cwd=str(paths.REPO_ROOT), env=env, capture_output=True, text=True, encoding="utf-8", check=False,
                )
                self.assertEqual(ps_bat.returncode, 0, ps_bat.stderr or ps_bat.stdout)
                ps_payload = json.loads(ps_bat.stdout.strip().splitlines()[-1])
                self.assertTrue(ps_payload["ok"])
                self.assertEqual(Path(ps_payload["dataDir"]).resolve(), data_dir.resolve())

    def test_server_open_browser_timer_is_daemon_and_cancelled_on_shutdown(self):
        fake_httpd = mock.MagicMock()
        fake_httpd.server_address = ("127.0.0.1", 4174)
        fake_httpd.max_connections = 64
        fake_httpd.wait_for_idle.return_value = True
        fake_timer = mock.MagicMock()

        with mock.patch.object(web_server, "configure_logging"), \
             mock.patch.object(web_server, "startup_checks", return_value=[]), \
             mock.patch.object(web_server, "config_write_probe", return_value=""), \
             mock.patch.object(web_server, "bind_server", return_value=fake_httpd), \
             mock.patch.object(web_server, "install_signal_handlers", return_value=lambda: None), \
             mock.patch.object(web_server, "_safe_write_line"), \
             mock.patch.object(web_server.threading, "Timer", return_value=fake_timer) as timer_cls:
            rc = web_server.main(["--open-browser"])

        self.assertEqual(rc, 0)
        timer_cls.assert_called_once()
        self.assertTrue(fake_timer.daemon)
        fake_timer.start.assert_called_once()
        fake_timer.cancel.assert_called_once()

    def test_trace_jump_pill_keeps_horizontal_capsule_without_44px_min_height(self):
        css = (paths.REPO_ROOT / "frontend" / "src" / "styles" / "layout.css").read_text(encoding="utf-8")
        media_idx = css.index("@media (max-width: 1050px)")
        media_block = css[media_idx : css.index("@media (max-width: 1050px) and (max-height: 480px)")]
        for rule in media_block.split("}"):
            if "{" not in rule:
                continue
            selector, body = rule.split("{", 1)
            if ".harness-meta-pill.is-action" in selector and "::after" not in selector:
                self.assertNotIn("min-height", body)
        self.assertIn(".harness-meta-pill.is-action::after", media_block)


class DesktopLauncherAndBuildHelpersTest(unittest.TestCase):
    def test_instance_file_roundtrip_excludes_access_token_and_guards_pid(self):
        with tempfile.TemporaryDirectory() as tmp:
            data_dir = Path(tmp)
            target = launcher.write_instance_file("http://localhost:4174", 4174, data_dir)
            raw_text = target.read_text(encoding="utf-8")
            self.assertNotIn(web_server.ACCESS_TOKEN, raw_text)
            info = launcher.read_instance_file(data_dir)
            self.assertIsNotNone(info)
            assert info is not None
            self.assertEqual(info["pid"], os.getpid())
            self.assertEqual(info["port"], 4174)

            # 改写为其他 PID 后 cleanup 不得误删
            target.write_text(json.dumps({**info, "pid": os.getpid() + 999999}), encoding="utf-8")
            launcher.cleanup_instance_file(data_dir)
            self.assertTrue(target.is_file())

            # 恢复本 PID 后正常清理
            target.write_text(json.dumps(info), encoding="utf-8")
            launcher.cleanup_instance_file(data_dir)
            self.assertFalse(target.is_file())

    def test_mutex_name_is_deterministic_and_per_data_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            a = Path(tmp) / "dirA"
            b = Path(tmp) / "dirB"
            self.assertEqual(win_tray.mutex_name_for_data_dir(a), win_tray.mutex_name_for_data_dir(a))
            self.assertNotEqual(win_tray.mutex_name_for_data_dir(a), win_tray.mutex_name_for_data_dir(b))

    @unittest.skipUnless(os.name == "nt", "Windows-only named mutex check")
    def test_windows_single_instance_mutex(self):
        with tempfile.TemporaryDirectory() as tmp:
            name = win_tray.mutex_name_for_data_dir(Path(tmp) / f"mutex-{os.getpid()}")
            first = win_tray.SingleInstanceLock(name)
            second = win_tray.SingleInstanceLock(name)
            try:
                self.assertTrue(first.acquire())
                self.assertFalse(second.acquire())
                self.assertTrue(second.already_running)
            finally:
                second.release()
                first.release()

    def test_launcher_honors_env_no_tray_and_no_browser(self):
        with mock.patch.object(launcher, "IS_WINDOWS", True), \
             mock.patch.object(web_server, "main", return_value=0) as server_main, \
             mock.patch.dict(os.environ, {"PRINTOPS_NO_TRAY": "1", "PRINTOPS_NO_BROWSER": "true"}, clear=False):
            rc = launcher.main(["--detach"])
        self.assertEqual(rc, 0)
        server_main.assert_called_once_with(["--auto-port"])

        with mock.patch.object(launcher, "IS_WINDOWS", True), \
             mock.patch.object(web_server, "main", return_value=0) as server_main, \
             mock.patch.dict(os.environ, {"PRINTOPS_NO_TRAY": "1", "PRINTOPS_NO_BROWSER": "0"}, clear=False):
            rc = launcher.main(["--detach", "--port", "4205"])
        self.assertEqual(rc, 0)
        server_main.assert_called_once_with(["--port", "4205", "--open-browser"])

    def test_launcher_detach_forwards_flags_and_releases_lock_before_spawn(self):
        events: list[str] = []

        class FakeLock:
            def __init__(self, _name: str) -> None:
                pass

            def acquire(self) -> bool:
                events.append("acquire")
                return True

            def release(self) -> None:
                events.append("release")

        captured: dict[str, object] = {}

        def fake_spawn(pyw: Path, parsed_args, *, no_browser: bool, cwd=None):
            events.append("spawn")
            captured["pyw"] = pyw
            captured["argv"] = launcher.build_detached_argv(parsed_args, no_browser=no_browser)
            return mock.MagicMock()

        fake_pyw = Path("/fake/dir with space/pythonw.exe")
        with mock.patch.object(launcher, "IS_WINDOWS", True), \
             mock.patch.object(paths, "is_frozen", return_value=False), \
             mock.patch.object(launcher, "is_gui_python_executable", return_value=False), \
             mock.patch.object(launcher, "find_pythonw_executable", return_value=fake_pyw), \
             mock.patch.object(launcher, "SingleInstanceLock", FakeLock), \
             mock.patch.object(launcher, "spawn_detached_gui", side_effect=fake_spawn), \
             mock.patch.object(web_server, "apply_data_dir") as apply_dir, \
             mock.patch.object(web_server, "_safe_write_line"), \
             mock.patch.dict(os.environ, {"PRINTOPS_NO_TRAY": "", "PRINTOPS_NO_BROWSER": ""}, clear=False):
            rc = launcher.main(["--detach", "--port", "4210", "--data-dir", "D:/My Orders", "--no-browser"])

        self.assertEqual(rc, 0)
        apply_dir.assert_called_once_with("D:/My Orders")
        self.assertEqual(events, ["acquire", "release", "spawn"])
        self.assertEqual(captured["pyw"], fake_pyw)
        self.assertEqual(
            captured["argv"],
            ["-B", "-m", "printops.desktop.launcher", "--port", "4210", "--data-dir", "D:/My Orders", "--no-browser"],
        )

    def test_launcher_single_instance_wakes_existing_before_detaching(self):
        class BusyLock:
            def __init__(self, _name: str) -> None:
                self.released = False

            def acquire(self) -> bool:
                return False

            def release(self) -> None:
                self.released = True

        with mock.patch.object(launcher, "IS_WINDOWS", True), \
             mock.patch.object(paths, "is_frozen", return_value=False), \
             mock.patch.object(launcher, "is_gui_python_executable", return_value=False), \
             mock.patch.object(launcher, "SingleInstanceLock", BusyLock), \
             mock.patch.object(launcher, "wait_for_existing_instance", return_value="http://localhost:4174"), \
             mock.patch.object(launcher, "spawn_detached_gui") as spawn_mock, \
             mock.patch.object(launcher.webbrowser, "open") as open_mock, \
             mock.patch.object(web_server, "_safe_write_line"), \
             mock.patch.dict(os.environ, {"PRINTOPS_NO_TRAY": "", "PRINTOPS_NO_BROWSER": ""}, clear=False):
            rc = launcher.main(["--detach"])

        self.assertEqual(rc, 0)
        open_mock.assert_called_once_with("http://localhost:4174")
        spawn_mock.assert_not_called()

    def test_wait_for_existing_instance_retries_until_healthy(self):
        reads = [None, {"url": "http://localhost:4174"}, {"url": "http://localhost:4174"}]
        probes = [False, True]
        with mock.patch.object(launcher, "read_instance_file", side_effect=reads), \
             mock.patch.object(launcher, "probe_health", side_effect=probes), \
             mock.patch.object(launcher.time, "sleep"):
            url = launcher.wait_for_existing_instance(timeout=1.0, poll_interval=0.02)
        self.assertEqual(url, "http://localhost:4174")

    def test_launcher_returns_nonzero_when_tray_run_fails(self):
        class OkLock:
            def __init__(self, _name: str) -> None:
                self.released = False

            def acquire(self) -> bool:
                return True

            def release(self) -> None:
                self.released = True

        fake_httpd = mock.MagicMock()
        fake_httpd.server_address = ("127.0.0.1", 4174)
        fake_httpd.wait_for_idle.return_value = True
        fake_tray = mock.MagicMock()
        fake_tray.run.side_effect = OSError("Shell_NotifyIconW failed")

        with self.assertLogs("printops.desktop.launcher", level="ERROR") as logs, \
             mock.patch.object(launcher, "IS_WINDOWS", True), \
             mock.patch.object(launcher, "SingleInstanceLock", OkLock), \
             mock.patch.object(web_server, "configure_logging", return_value=None), \
             mock.patch.object(web_server, "startup_checks", return_value=[]), \
             mock.patch.object(web_server, "config_write_probe", return_value=""), \
             mock.patch.object(web_server, "bind_server", return_value=fake_httpd), \
             mock.patch.object(web_server, "install_signal_handlers", return_value=lambda: None), \
             mock.patch.object(launcher, "write_instance_file"), \
             mock.patch.object(launcher, "cleanup_instance_file"), \
             mock.patch.object(launcher, "wait_until_ready", return_value=False), \
             mock.patch.object(launcher, "WinTrayApp", return_value=fake_tray), \
             mock.patch.object(launcher, "_notify_error") as notify_mock, \
             mock.patch.dict(os.environ, {"PRINTOPS_NO_TRAY": "", "PRINTOPS_NO_BROWSER": "1"}, clear=False):
            rc = launcher.main(["--foreground"])

        self.assertEqual(rc, 1)
        self.assertTrue(any("系统托盘初始化失败" in line for line in logs.output))
        notify_mock.assert_called_once()
        fake_httpd.server_close.assert_called_once()

    def test_mcp_entry_version_flag(self):
        buf = io.StringIO()
        with mock.patch.object(sys, "stdout", buf):
            code = mcp_entry.main(["--version"])
        self.assertEqual(code, 0)
        self.assertIn(paths.read_version(), buf.getvalue())

    def test_build_windows_icon_and_version_helpers(self):
        self.assertEqual(build_windows.parse_version_tuple("1.6.0"), (1, 6, 0, 0))
        self.assertEqual(build_windows.parse_version_tuple("2.3.4-rc1"), (2, 3, 4, 1))
        with tempfile.TemporaryDirectory() as tmp:
            icon = build_windows.generate_app_icon(Path(tmp) / "test.ico")
            raw = icon.read_bytes()
            # ICO 文件头：reserved=0, type=1, count=4 (16/32/48/256)
            self.assertEqual(raw[:6], b"\x00\x00\x01\x00\x04\x00")
            self.assertGreater(len(raw), 5000)


if __name__ == "__main__":
    unittest.main()
