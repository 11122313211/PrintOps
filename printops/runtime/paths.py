"""Canonical repository, bundled asset, and writable data paths for PrintOps (stdlib only).

开发态与打包态（PyInstaller onedir/onefile）采用“双根分离”模型：
- 只读资源根 ``BUNDLE_ROOT``：存放 ``web/``、``rate_cards/``、``schemas/``、``VERSION`` 与图标；
- 可写数据根 ``DATA_DIR``：存放 ``agent.sqlite3``、``llm_config.json``、``backups/``、``logs/``。
"""

from __future__ import annotations

import os
from pathlib import Path
import sys
import tempfile
from typing import Mapping

REPO_ROOT = Path(__file__).resolve().parents[2]
PORTABLE_FLAG_NAME = "portable.flag"


def is_frozen() -> bool:
    """Return True when running inside a frozen bundle (e.g., PyInstaller)."""
    return bool(getattr(sys, "frozen", False))


def resolve_executable_dir(*, frozen: bool | None = None) -> Path:
    """Return the directory hosting the packaged executable, or REPO_ROOT in dev mode."""
    use_frozen = is_frozen() if frozen is None else bool(frozen)
    if use_frozen:
        return Path(sys.executable).resolve().parent
    return REPO_ROOT


def resolve_bundle_root(*, frozen: bool | None = None) -> Path:
    """Return the read-only root containing static web assets, rate cards, and VERSION."""
    use_frozen = is_frozen() if frozen is None else bool(frozen)
    if use_frozen:
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            return Path(meipass).resolve()
        return resolve_executable_dir(frozen=True)
    return REPO_ROOT


def _is_protected_install_dir(path: Path, env: Mapping[str, str]) -> bool:
    """Detect Windows system/Program Files installation trees that are typically read-only."""
    if os.name != "nt" and not any(k in env for k in ("ProgramFiles", "ProgramFiles(x86)", "SystemRoot")):
        return False
    normalized = os.path.normcase(str(path.resolve()))
    for key in ("ProgramFiles", "ProgramFiles(x86)", "ProgramW6432", "SystemRoot", "ProgramData"):
        raw = (env.get(key) or "").strip()
        if not raw:
            continue
        prefix = os.path.normcase(str(Path(raw).resolve()))
        if normalized == prefix or normalized.startswith(prefix + os.sep):
            return True
    return False


def _probe_dir_writable(directory: Path) -> bool:
    """Verify real filesystem write permission by creating and removing a tiny temp file."""
    try:
        if not directory.is_dir():
            return False
        fd, probe = tempfile.mkstemp(prefix=".printops-write-probe-", dir=str(directory))
        try:
            os.close(fd)
        finally:
            Path(probe).unlink(missing_ok=True)
        return True
    except OSError:
        return False


def _installed_data_dir(env: Mapping[str, str]) -> Path:
    """Return the per-user writable data directory for installed Windows/POSIX builds."""
    local_app_data = (env.get("LOCALAPPDATA") or "").strip()
    if local_app_data:
        return Path(local_app_data) / "PrintOps" / "data"
    if os.name == "nt":
        return Path.home() / "AppData" / "Local" / "PrintOps" / "data"
    xdg_data = (env.get("XDG_DATA_HOME") or "").strip()
    if xdg_data:
        return Path(xdg_data) / "printops" / "data"
    return Path.home() / ".local" / "share" / "printops" / "data"


def resolve_data_dir_with_mode(
    *,
    frozen: bool | None = None,
    executable_dir: Path | None = None,
    env: Mapping[str, str] | None = None,
) -> tuple[Path, str]:
    """Resolve the writable data directory and active storage mode.

    Precedence:
    1. Explicit ``PRINTOPS_DATA_DIR`` environment variable -> ``"env"``
    2. Development / source tree (non-frozen) -> ``REPO_ROOT / "data"`` (``"dev"``)
    3. Frozen portable build (``portable.flag`` beside exe, or non-protected writable
       ``<exe_dir>/data``) -> ``<exe_dir> / "data"`` (``"portable"``)
    4. Frozen installed build -> ``%LOCALAPPDATA%\\PrintOps\\data`` (``"installed"``)
    """
    active_env = os.environ if env is None else env
    override = (active_env.get("PRINTOPS_DATA_DIR") or "").strip()
    if override:
        return Path(override).expanduser().resolve(), "env"

    use_frozen = is_frozen() if frozen is None else bool(frozen)
    if not use_frozen:
        return REPO_ROOT / "data", "dev"

    exe_dir = (executable_dir if executable_dir is not None else resolve_executable_dir(frozen=True)).resolve()
    portable_flag = exe_dir / PORTABLE_FLAG_NAME
    portable_data = exe_dir / "data"

    if portable_flag.is_file():
        return portable_data, "portable"
    if not _is_protected_install_dir(exe_dir, active_env) and _probe_dir_writable(portable_data):
        return portable_data, "portable"
    return _installed_data_dir(active_env), "installed"


def resolve_data_dir(
    *,
    frozen: bool | None = None,
    executable_dir: Path | None = None,
    env: Mapping[str, str] | None = None,
) -> Path:
    """Return only the resolved writable data directory."""
    path, _mode = resolve_data_dir_with_mode(frozen=frozen, executable_dir=executable_dir, env=env)
    return path


def storage_mode(
    *,
    frozen: bool | None = None,
    executable_dir: Path | None = None,
    env: Mapping[str, str] | None = None,
) -> str:
    """Return the active storage mode string (dev / env / portable / installed)."""
    _path, mode = resolve_data_dir_with_mode(frozen=frozen, executable_dir=executable_dir, env=env)
    return mode


def read_version(version_path: Path | None = None) -> str:
    """Read the canonical PrintOps version string from VERSION."""
    target = version_path or VERSION_PATH
    try:
        text = target.read_text(encoding="utf-8").strip()
        return text or "0.0.0-dev"
    except OSError:
        return "0.0.0-dev"


BUNDLE_ROOT = resolve_bundle_root()
EXECUTABLE_DIR = resolve_executable_dir()
WEB_ROOT = BUNDLE_ROOT / "web"
DATA_DIR, STORAGE_MODE = resolve_data_dir_with_mode()
LOG_DIR = DATA_DIR / "logs"
RATE_CARDS_DIR = BUNDLE_ROOT / "rate_cards"
DEFAULT_RATE_CARD = RATE_CARDS_DIR / "cn-local-reference.json"
SCHEMAS_DIR = BUNDLE_ROOT / "schemas"
VERSION_PATH = BUNDLE_ROOT / "VERSION"
APP_ICON_PATH = BUNDLE_ROOT / "packaging" / "assets" / "printops.ico"
