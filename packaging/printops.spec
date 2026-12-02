# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller multi-entry shared-onedir spec for PrintOps (PrintOps.exe + PrintOps-MCP.exe).

通过 MERGE + 单 COLLECT 共享同一份 ``_internal/`` Python 运行时与静态资源目录，
产出：
- ``PrintOps.exe``     (Windows GUI 无黑框 + 托盘 + 自动开浏览器)
- ``PrintOps-MCP.exe`` (Windows Console stdio JSON-RPC MCP 服务)
"""

from __future__ import annotations

import os
from pathlib import Path
from PyInstaller.utils.hooks import collect_submodules

ROOT = Path(SPECPATH).resolve().parent
ICON_PATH = ROOT / "packaging" / "assets" / "printops.ico"

APP_VERSION_FILE = os.environ.get("PRINTOPS_APP_VERSION_FILE") or None
MCP_VERSION_FILE = os.environ.get("PRINTOPS_MCP_VERSION_FILE") or None

# 仅包含运行期所需的只读资源，绝不打包 data/、tests/、.git/ 等运行态或开发文件
SHARED_DATAS = [
    (str(ROOT / "web"), "web"),
    (str(ROOT / "rate_cards"), "rate_cards"),
    (str(ROOT / "schemas"), "schemas"),
    (str(ROOT / "VERSION"), "."),
]
if ICON_PATH.is_file():
    SHARED_DATAS.append((str(ICON_PATH), "packaging/assets"))

HIDDEN_IMPORTS = sorted(set(collect_submodules("printops")))

EXCLUDED_MODULES = [
    "tkinter",
    "_tkinter",
    "tcl",
    "tk",
    "unittest",
    "pydoc",
    "doctest",
    "test",
    "idlelib",
    "turtle",
    "turtledemo",
    "lib2to3",
    "ensurepip",
    "venv",
    "pip",
    "setuptools",
    "pkg_resources",
    "distutils",
]

block_cipher = None

app_a = Analysis(
    [str(ROOT / "printops" / "desktop" / "launcher.py")],
    pathex=[str(ROOT)],
    binaries=[],
    datas=SHARED_DATAS,
    hiddenimports=HIDDEN_IMPORTS,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=EXCLUDED_MODULES,
    noarchive=False,
    optimize=0,
)

mcp_a = Analysis(
    [str(ROOT / "printops" / "desktop" / "mcp_entry.py")],
    pathex=[str(ROOT)],
    binaries=[],
    datas=[],
    hiddenimports=HIDDEN_IMPORTS,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=EXCLUDED_MODULES,
    noarchive=False,
    optimize=0,
)

MERGE(
    (app_a, "PrintOps", "PrintOps"),
    (mcp_a, "PrintOps-MCP", "PrintOps-MCP"),
)

app_pyz = PYZ(app_a.pure, app_a.zipped_data, cipher=block_cipher)
mcp_pyz = PYZ(mcp_a.pure, mcp_a.zipped_data, cipher=block_cipher)

app_exe = EXE(
    app_pyz,
    app_a.scripts,
    [],
    exclude_binaries=True,
    name="PrintOps",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(ICON_PATH) if ICON_PATH.is_file() else None,
    version=APP_VERSION_FILE,
)

mcp_exe = EXE(
    mcp_pyz,
    mcp_a.scripts,
    [],
    exclude_binaries=True,
    name="PrintOps-MCP",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon=str(ICON_PATH) if ICON_PATH.is_file() else None,
    version=MCP_VERSION_FILE,
)

coll = COLLECT(
    app_exe,
    app_a.binaries,
    app_a.datas,
    mcp_exe,
    mcp_a.binaries,
    mcp_a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="PrintOps",
)
