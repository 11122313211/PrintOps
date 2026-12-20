#!/usr/bin/env python3
"""Build & smoke-test PrintOps Windows executables (PyInstaller + Inno Setup).

仅使用 Python 标准库编排构建期工具（PyInstaller / Inno Setup），
确保 PrintOps 运行时零第三方依赖红线不受破坏。

常用命令：
    python scripts/build_windows.py --mode portable --smoke
    python scripts/build_windows.py --mode all --smoke
    python scripts/build_windows.py --generate-icon
"""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[1]
PACKAGING_DIR = ROOT / "packaging"
SPEC_PATH = PACKAGING_DIR / "printops.spec"
ISS_PATH = PACKAGING_DIR / "printops.iss"
ICON_PATH = PACKAGING_DIR / "assets" / "printops.ico"
README_WIN_PATH = PACKAGING_DIR / "README-Windows.txt"
VERSION_PATH = ROOT / "VERSION"
BUILD_DIR = ROOT / "build"
DIST_DIR = ROOT / "dist"


def _configure_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        if stream is None:
            continue
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            try:
                reconfigure(encoding="utf-8")
            except (ValueError, OSError):
                pass


def read_version() -> str:
    return VERSION_PATH.read_text(encoding="utf-8").strip()


def parse_version_tuple(version: str) -> tuple[int, int, int, int]:
    numbers = [int(n) for n in re.findall(r"\d+", version)]
    while len(numbers) < 4:
        numbers.append(0)
    return tuple(numbers[:4])  # type: ignore[return-value]


# ---------------------------------------------------------------------------
# Pure-stdlib multi-resolution Windows .ico generator (16/32/48 DIB + 256 PNG)
# ---------------------------------------------------------------------------

def _render_icon_rgba(size: int) -> bytearray:
    """Render a crisp PrintOps blueprint + CMYK crop-mark icon into RGBA bytes."""
    buf = bytearray(size * size * 4)
    radius = size * 0.20
    margin = max(1.0, size * 0.04)

    # 几何“P”与纸张/套准印前设计（归一化坐标 0..1）
    for y in range(size):
        fy = (y + 0.5) / size
        for x in range(size):
            fx = (x + 0.5) / size

            # 圆角矩形 SDF（抗锯齿）
            dx = max(margin + radius - (x + 0.5), (x + 0.5) - (size - margin - radius), 0.0)
            dy = max(margin + radius - (y + 0.5), (y + 0.5) - (size - margin - radius), 0.0)
            dist = math.hypot(dx, dy) - radius
            alpha = max(0.0, min(1.0, 0.5 - dist))
            if alpha <= 0.0:
                continue

            # 深靛蓝印前蓝图背景渐变
            t = 0.55 * fy + 0.45 * fx
            r = int(17 + (32 - 17) * t)
            g = int(31 + (64 - 31) * t)
            b = int(58 + (104 - 58) * t)
            a = int(round(alpha * 255))

            # 细蓝图内框线（出血参考线风格）
            in_border_x = 0.14 <= fx <= 0.86
            in_border_y = 0.14 <= fy <= 0.86
            on_frame = (
                (in_border_x and (abs(fy - 0.14) < 0.022 or abs(fy - 0.86) < 0.022))
                or (in_border_y and (abs(fx - 0.14) < 0.022 or abs(fx - 0.86) < 0.022))
            )
            if on_frame:
                r, g, b = 74, 126, 178

            # 四角 CMYK 印刷色块标（右下角黄、左下角品红、右上角青、左上角白）
            dot_r = 0.055 if size >= 32 else 0.08
            corners = (
                (0.22, 0.22, (241, 245, 249)),  # 白/纸
                (0.78, 0.22, (0, 188, 212)),    # Cyan
                (0.22, 0.78, (230, 57, 70)),    # Magenta
                (0.78, 0.78, (255, 183, 3)),    # Yellow
            )
            for cx, cy, col in corners:
                if math.hypot(fx - cx, fy - cy) <= dot_r:
                    r, g, b = col

            # 中央高对比度几何“P”字标（主干 + 上半圆环）
            in_stem = 0.33 <= fx <= 0.455 and 0.27 <= fy <= 0.75
            in_top_bar = 0.33 <= fx <= 0.58 and 0.27 <= fy <= 0.375
            in_mid_bar = 0.33 <= fx <= 0.58 and 0.475 <= fy <= 0.575
            # 右侧半圆碗
            bowl_cx, bowl_cy = 0.57, 0.4225
            bowl_d = math.hypot(fx - bowl_cx, fy - bowl_cy)
            in_bowl = fx >= bowl_cx and 0.055 <= bowl_d <= 0.1525

            if in_stem or in_top_bar or in_mid_bar or in_bowl:
                r, g, b = 248, 250, 252

            idx = (y * size + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = a
    return buf


def _encode_png(size: int, rgba: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw_rows = bytearray()
    stride = size * 4
    for y in range(size):
        raw_rows.append(0)  # Filter type None
        raw_rows.extend(rgba[y * stride:(y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows), level=9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def _encode_bmp_dib(size: int, rgba: bytes) -> bytes:
    """Encode 32-bit BGRA bottom-up DIB + 1-bit AND mask for classic Win32 compatibility."""
    header = struct.pack(
        "<IIIHHIIIIII",
        40,              # biSize
        size,            # biWidth
        size * 2,        # biHeight (XOR + AND mask)
        1,               # biPlanes
        32,              # biBitCount
        0,               # BI_RGB
        size * size * 4, # biSizeImage
        0, 0, 0, 0,
    )
    xor_pixels = bytearray()
    for y in range(size - 1, -1, -1):
        row_start = y * size * 4
        for x in range(size):
            i = row_start + x * 4
            r, g, b, a = rgba[i], rgba[i + 1], rgba[i + 2], rgba[i + 3]
            xor_pixels.extend((b, g, r, a))
    and_row_bytes = ((size + 31) // 32) * 4
    and_mask = bytes(and_row_bytes * size)
    return header + bytes(xor_pixels) + and_mask


def generate_app_icon(output_path: Path = ICON_PATH) -> Path:
    """Write a standard multi-size Windows .ico (16/32/48 DIB + 256 PNG)."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    sizes = (16, 32, 48, 256)
    images: list[tuple[int, bytes]] = []
    for sz in sizes:
        rgba = bytes(_render_icon_rgba(sz))
        payload = _encode_png(sz, rgba) if sz >= 256 else _encode_bmp_dib(sz, rgba)
        images.append((sz, payload))

    header = struct.pack("<HHH", 0, 1, len(images))
    directory = bytearray()
    offset = 6 + 16 * len(images)
    for sz, payload in images:
        w = 0 if sz >= 256 else sz
        h = 0 if sz >= 256 else sz
        directory.extend(struct.pack("<BBBBHHII", w, h, 0, 0, 1, 32, len(payload), offset))
        offset += len(payload)

    blob = header + bytes(directory) + b"".join(payload for _sz, payload in images)
    output_path.write_bytes(blob)
    return output_path


# ---------------------------------------------------------------------------
# PyInstaller Windows VSVersionInfo metadata generator
# ---------------------------------------------------------------------------

def write_version_info_file(
    target: Path,
    *,
    version: str,
    internal_name: str,
    original_filename: str,
    file_description: str,
) -> Path:
    v = parse_version_tuple(version)
    target.parent.mkdir(parents=True, exist_ok=True)
    content = f"""# UTF-8
VSVersionInfo(
  ffi=FixedFileInfo(
    filevers={v},
    prodvers={v},
    mask=0x3f,
    flags=0x0,
    OS=0x40004,
    fileType=0x1,
    subtype=0x0,
    date=(0, 0)
  ),
  kids=[
    StringFileInfo(
      [
        StringTable(
          '080404B0',
          [
            StringStruct('CompanyName', 'PrintOps Contributors'),
            StringStruct('FileDescription', {file_description!r}),
            StringStruct('FileVersion', {version!r}),
            StringStruct('InternalName', {internal_name!r}),
            StringStruct('LegalCopyright', 'AGPL-3.0-or-later - PrintOps Contributors'),
            StringStruct('OriginalFilename', {original_filename!r}),
            StringStruct('ProductName', 'PrintOps'),
            StringStruct('ProductVersion', {version!r}),
          ]
        )
      ]
    ),
    VarFileInfo([VarStruct('Translation', [2052, 1200])])
  ]
)
"""
    target.write_text(content, encoding="utf-8")
    return target


# ---------------------------------------------------------------------------
# Tool discovery & build steps
# ---------------------------------------------------------------------------

def _run(cmd: list[str], *, env: dict[str, str] | None = None, cwd: Path = ROOT) -> None:
    print(f"[RUN] {' '.join(cmd)}", flush=True)
    proc = subprocess.run(cmd, cwd=str(cwd), env=env, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"命令执行失败 (exit={proc.returncode}): {' '.join(cmd)}")


def find_iscc() -> Path | None:
    found = shutil.which("iscc") or shutil.which("ISCC.exe")
    if found:
        return Path(found)
    candidates = [
        Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")) / "Inno Setup 6" / "ISCC.exe",
        Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Inno Setup 6" / "ISCC.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "Inno Setup 6" / "ISCC.exe",
    ]
    for path in candidates:
        if path.is_file():
            return path
    return None


def _verify_web_bundle() -> None:
    """Verify compiled Vite frontend artifacts exist under web/ before PyInstaller bundles them."""
    web_dir = ROOT / "web"
    index_html = web_dir / "index.html"
    if not index_html.is_file():
        raise RuntimeError("缺少前端构建入口 web/index.html，请先运行 npm run build")
    assets_dir = web_dir / "assets"
    if not assets_dir.is_dir():
        raise RuntimeError("缺少前端构建产物目录 web/assets/，请先运行 npm run build")
    html_text = index_html.read_text(encoding="utf-8")
    referenced = re.findall(r'''(?:src|href)=["'](/assets/[^"'?#]+)["']''', html_text)
    if not referenced:
        raise RuntimeError("web/index.html 未引用任何 /assets/ 前端构建产物，请检查 npm run build")
    for rel_url in referenced:
        target = web_dir / rel_url.lstrip("/")
        if not target.is_file() or target.stat().st_size == 0:
            raise RuntimeError(f"web/index.html 引用的前端资源缺失或为空：{target}")
    for engine_name in ("markdown.js", "pdf_parser.js", "blueprint.js", "workcard.js"):
        engine_path = assets_dir / "engines" / engine_name
        if not engine_path.is_file() or engine_path.stat().st_size == 0:
            raise RuntimeError(f"缺少前端纯引擎产物：{engine_path}")


def build_pyinstaller_bundle(python_exe: str, version: str) -> Path:
    _verify_web_bundle()
    if not ICON_PATH.is_file():
        generate_app_icon(ICON_PATH)

    ver_dir = BUILD_DIR / "version_info"
    app_ver = write_version_info_file(
        ver_dir / "printops_app_version.txt",
        version=version,
        internal_name="PrintOps",
        original_filename="PrintOps.exe",
        file_description="PrintOps 本地印刷订单工作台",
    )
    mcp_ver = write_version_info_file(
        ver_dir / "printops_mcp_version.txt",
        version=version,
        internal_name="PrintOps-MCP",
        original_filename="PrintOps-MCP.exe",
        file_description="PrintOps 本地 stdio MCP 适配器",
    )

    env = dict(os.environ)
    env["PRINTOPS_APP_VERSION_FILE"] = str(app_ver)
    env["PRINTOPS_MCP_VERSION_FILE"] = str(mcp_ver)
    env["PYTHONUTF8"] = "1"

    bundle_dir = DIST_DIR / "PrintOps"
    if bundle_dir.exists():
        shutil.rmtree(bundle_dir)

    _run(
        [
            python_exe, "-m", "PyInstaller",
            "--clean",
            "--noconfirm",
            "--distpath", str(DIST_DIR),
            "--workpath", str(BUILD_DIR / "pyinstaller"),
            str(SPEC_PATH),
        ],
        env=env,
    )

    for required in ("PrintOps.exe", "PrintOps-MCP.exe", "_internal"):
        if not (bundle_dir / required).exists():
            raise RuntimeError(f"PyInstaller 产物缺少必需项：{bundle_dir / required}")

    if README_WIN_PATH.is_file():
        shutil.copy2(README_WIN_PATH, bundle_dir / "README-Windows.txt")
    license_src = ROOT / "LICENSE"
    if license_src.is_file():
        shutil.copy2(license_src, bundle_dir / "LICENSE.txt")

    return bundle_dir


def package_portable_zip(bundle_dir: Path, version: str) -> Path:
    zip_name = f"PrintOps-v{version}-win64-portable.zip"
    zip_path = DIST_DIR / zip_name
    if zip_path.exists():
        zip_path.unlink()

    prefix = f"PrintOps-v{version}-win64"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for file_path in sorted(bundle_dir.rglob("*")):
            if file_path.is_file():
                rel = file_path.relative_to(bundle_dir).as_posix()
                zf.write(file_path, f"{prefix}/{rel}")
        # 便携包标识文件：存在时程序默认落盘至同级 data/
        zf.writestr(
            f"{prefix}/portable.flag",
            "PrintOps portable mode marker. Remove this file to use %LOCALAPPDATA%\\PrintOps\\data.\n",
        )

    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print(f"[OK] 便携版压缩包已生成：{zip_path} ({size_mb:.2f} MB)", flush=True)
    return zip_path


def build_inno_installer(bundle_dir: Path, version: str, *, allow_missing: bool = False) -> Path | None:
    iscc = find_iscc()
    if iscc is None:
        if allow_missing:
            print("[WARN] 未检测到 Inno Setup 6 (ISCC.exe)，跳过安装包生成。", flush=True)
            return None
        raise RuntimeError("未找到 Inno Setup 6 (ISCC.exe)，无法生成 Setup.exe 安装包")

    base_name = f"PrintOps-v{version}-win64-setup"
    _run([
        str(iscc),
        f"/DMyAppVersion={version}",
        f"/DMySourceDir={bundle_dir}",
        f"/DMyOutputDir={DIST_DIR}",
        f"/DMyOutputBaseFilename={base_name}",
        f"/DMyIconPath={ICON_PATH}",
        str(ISS_PATH),
    ])
    setup_path = DIST_DIR / f"{base_name}.exe"
    if not setup_path.is_file():
        raise RuntimeError(f"Inno Setup 未生成预期安装包：{setup_path}")
    size_mb = setup_path.stat().st_size / (1024 * 1024)
    print(f"[OK] 安装包已生成：{setup_path} ({size_mb:.2f} MB)", flush=True)
    return setup_path


# ---------------------------------------------------------------------------
# Isolated end-to-end smoke verification on real packaged executables
# ---------------------------------------------------------------------------

def _pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _http_request(url: str, *, method: str = "GET", headers: dict[str, str] | None = None,
                  body: bytes | None = None, timeout: float = 5.0) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req, timeout=timeout) as resp:
        return int(resp.status), resp.read()


def run_smoke_tests(portable_zip: Path, expected_version: str) -> None:
    """Verify packaged PrintOps.exe & PrintOps-MCP.exe from an isolated source-free temp folder."""
    print("[SMOKE] 开始在无源码隔离目录验证真实 exe 产物...", flush=True)
    with tempfile.TemporaryDirectory(prefix="printops-exe-smoke-") as tmp_root:
        tmp = Path(tmp_root)
        extract_root = tmp / "extracted"
        with zipfile.ZipFile(portable_zip, "r") as zf:
            zf.extractall(extract_root)

        subdirs = [p for p in extract_root.iterdir() if p.is_dir()]
        if len(subdirs) != 1:
            raise RuntimeError(f"便携包顶层目录结构异常：{subdirs}")
        app_dir = subdirs[0]
        app_exe = app_dir / "PrintOps.exe"
        mcp_exe = app_dir / "PrintOps-MCP.exe"
        cwd_outside = tmp / "outside_cwd"
        cwd_outside.mkdir(parents=True, exist_ok=True)

        # 清理可能继承自宿主的覆写变量，确保测试的是默认打包行为
        clean_env = {
            k: v for k, v in os.environ.items()
            if not k.startswith("PRINTOPS_")
        }
        clean_env["PYTHONUTF8"] = "1"

        # 1) 便携模式 --check 冒烟（在任意外部 CWD 运行）
        check_port = _pick_free_port()
        proc = subprocess.run(
            [str(app_exe), "--check", "--port", str(check_port)],
            cwd=str(cwd_outside),
            env=clean_env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=30,
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"便携模式 --check 失败 (exit={proc.returncode}): {proc.stdout}\n{proc.stderr}")
        payload = json.loads(proc.stdout.strip())
        assert payload.get("ok") is True, f"--check 返回非 ok: {payload}"
        assert payload.get("storageMode") == "portable", f"预期 portable 模式，实际: {payload}"
        assert payload.get("version") == expected_version, f"版本不一致: {payload}"
        assert Path(payload["dataDir"]).resolve() == (app_dir / "data").resolve(), payload
        print(f"  [PASS] 1/4 便携模式 --check 自检通过 (storageMode=portable, version={expected_version})", flush=True)

        # 2) 真实 HTTP 服务 + 静态资源 + 规则建单 + SQLite 落盘验证
        serve_port = _pick_free_port()
        server_proc = subprocess.Popen(
            [str(app_exe), "--no-browser", "--no-tray", "--port", str(serve_port)],
            cwd=str(cwd_outside),
            env=clean_env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        try:
            base_url = f"http://127.0.0.1:{serve_port}"
            ready = False
            deadline = time.monotonic() + 15.0
            while time.monotonic() < deadline:
                if server_proc.poll() is not None:
                    out, err = server_proc.communicate(timeout=3)
                    raise RuntimeError(f"PrintOps.exe 提前退出: {out.decode('utf-8', 'replace')}\n{err.decode('utf-8', 'replace')}")
                try:
                    status, body = _http_request(base_url + "/api/health", timeout=1.0)
                    if status == 200 and json.loads(body.decode("utf-8")).get("ok"):
                        ready = True
                        break
                except (OSError, urllib.error.URLError, ValueError):
                    time.sleep(0.15)
            if not ready:
                raise RuntimeError("PrintOps.exe 在 15 秒内未就绪 /api/health")

            status, html_bytes = _http_request(base_url + "/")
            assert status == 200, f"GET / 状态异常: {status}"
            html_text = html_bytes.decode("utf-8")
            token_match = re.search(r'window\.__PRINTOPS_TOKEN__\s*=\s*"([^"]+)"', html_text)
            assert token_match, "index.html 未注入 window.__PRINTOPS_TOKEN__"
            token = token_match.group(1)

            script_assets = re.findall(r'''<script[^>]+src=["'](/assets/[^"'?#]+)["']''', html_text)
            css_assets = re.findall(r'''<link[^>]+href=["'](/assets/[^"'?#]+\.css)["']''', html_text)
            assert script_assets, "index.html 未包含 Vite /assets/*.js 入口脚本"
            assert css_assets, "index.html 未包含 Vite /assets/*.css 样式表"
            for asset_path in (script_assets[0], css_assets[0], "/assets/engines/blueprint.js"):
                status, asset_bytes = _http_request(base_url + asset_path)
                assert status == 200 and len(asset_bytes) > 100, f"静态资源 {asset_path} 加载失败 (status={status})"

            auth_headers = {"X-PrintOps-Token": token, "Content-Type": "application/json"}
            status, prod_bytes = _http_request(base_url + "/api/products", headers=auth_headers)
            assert status == 200 and "名片" in prod_bytes.decode("utf-8"), "/api/products 返回异常"

            chat_req = json.dumps({"text": "印500张双面名片 300g铜版纸"}, ensure_ascii=False).encode("utf-8")
            status, chat_bytes = _http_request(
                base_url + "/api/chat", method="POST", headers=auth_headers, body=chat_req, timeout=10.0,
            )
            assert status == 200, f"POST /api/chat 失败: {status}"
            chat_data = json.loads(chat_bytes.decode("utf-8"))
            assert chat_data.get("sessionId"), f"未返回 sessionId: {chat_data}"
            assert chat_data.get("order", {}).get("productType") == "名片", f"品类识别异常: {chat_data}"

            db_file = app_dir / "data" / "agent.sqlite3"
            assert db_file.is_file() and db_file.stat().st_size > 0, f"SQLite 未落盘至便携目录: {db_file}"
            print("  [PASS] 2/4 真实 PrintOps.exe HTTP + Vite 静态资源 + 建单 + SQLite 落盘验证通过", flush=True)
        finally:
            server_proc.terminate()
            try:
                server_proc.wait(timeout=8)
            except subprocess.TimeoutExpired:
                server_proc.kill()
                server_proc.wait(timeout=5)

        # 3) 安装模式回落测试（移除 portable.flag，隔离 LOCALAPPDATA）
        installed_dir = tmp / "installed_sim"
        shutil.copytree(app_dir, installed_dir)
        (installed_dir / "portable.flag").unlink(missing_ok=True)
        shutil.rmtree(installed_dir / "data", ignore_errors=True)
        fake_localappdata = tmp / "fake_localappdata"
        fake_localappdata.mkdir(parents=True, exist_ok=True)
        installed_env = dict(clean_env, LOCALAPPDATA=str(fake_localappdata))
        proc_inst = subprocess.run(
            [str(installed_dir / "PrintOps.exe"), "--check", "--port", str(_pick_free_port())],
            cwd=str(cwd_outside),
            env=installed_env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=30,
            check=False,
        )
        if proc_inst.returncode != 0:
            raise RuntimeError(f"安装模式 --check 失败: {proc_inst.stdout}\n{proc_inst.stderr}")
        inst_payload = json.loads(proc_inst.stdout.strip())
        assert inst_payload.get("storageMode") == "installed", f"预期 installed 模式，实际: {inst_payload}"
        expected_inst_data = (fake_localappdata / "PrintOps" / "data").resolve()
        assert Path(inst_payload["dataDir"]).resolve() == expected_inst_data, inst_payload
        print("  [PASS] 3/4 安装模式自适应回落 %LOCALAPPDATA%\\PrintOps\\data 验证通过", flush=True)

        # 4) PrintOps-MCP.exe stdio JSON-RPC 握手与 L0 / L0,L1 工具列表验证
        mcp_requests = (
            json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2024-11-05"}}) + "\n"
            + json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}) + "\n"
        )
        for cap_args, expected_count, label in (
            ([], 6, "默认 L0"),
            (["--capabilities", "L0,L1"], 10, "L0,L1"),
        ):
            mcp_proc = subprocess.run(
                [str(mcp_exe), "--allow-any-session", *cap_args],
                input=mcp_requests,
                cwd=str(cwd_outside),
                env=clean_env,
                capture_output=True,
                text=True,
                encoding="utf-8",
                timeout=30,
                check=False,
            )
            if mcp_proc.returncode != 0:
                raise RuntimeError(f"PrintOps-MCP.exe ({label}) 冒烟失败 (exit={mcp_proc.returncode}): {mcp_proc.stderr}")
            lines = [line for line in mcp_proc.stdout.splitlines() if line.strip()]
            assert len(lines) >= 2, f"MCP ({label}) 响应行数不足: {mcp_proc.stdout}"
            init_resp = json.loads(lines[0])
            tools_resp = json.loads(lines[1])
            assert init_resp.get("result", {}).get("serverInfo", {}).get("name") == "printops-mcp", init_resp
            tools = tools_resp.get("result", {}).get("tools", [])
            assert len(tools) == expected_count, f"MCP ({label}) 工具数量异常: 期望 {expected_count}，实际 {len(tools)}"
        print("  [PASS] 4/4 PrintOps-MCP.exe JSON-RPC 握手与能力分级 (L0=6, L0+L1=10) 验证通过", flush=True)

    print("[SMOKE] 全部 4 项打包产物端到端冒烟验证通过！", flush=True)


def main(argv: list[str] | None = None) -> int:
    _configure_stdio()
    parser = argparse.ArgumentParser(description="构建并验证 PrintOps Windows EXE 发布包")
    parser.add_argument(
        "--mode",
        choices=("binaries", "package", "portable", "installer", "all", "smoke-only"),
        default="all",
        help="构建目标：binaries（仅 PyInstaller）、package（基于已有 dist/PrintOps 封装 ZIP+Setup）、"
             "portable（便携 ZIP）、installer（Inno Setup）、all（全部）、smoke-only（仅跑隔离冒烟）",
    )
    parser.add_argument("--python", default=sys.executable, help="装有 PyInstaller 的 Python 路径")
    parser.add_argument("--smoke", action="store_true", help="构建完成后在无源码隔离目录运行真实 exe 冒烟验证")
    parser.add_argument("--generate-icon", action="store_true", help="仅重新生成 packaging/assets/printops.ico 并退出")
    parser.add_argument(
        "--skip-installer-if-missing",
        action="store_true",
        help="若本机未安装 Inno Setup 6，则跳过 Setup.exe 而不报错（CI 环境请勿启用）",
    )
    args = parser.parse_args(argv)

    if args.generate_icon:
        icon = generate_app_icon(ICON_PATH)
        print(f"[OK] 已生成多尺寸 Windows 图标：{icon} ({icon.stat().st_size} bytes)")
        return 0

    if os.name != "nt":
        print("[ERROR] Windows EXE 打包必须在 Windows 环境中运行。", file=sys.stderr)
        return 2

    version = read_version()
    print(f"PrintOps Windows Packaging · version={version} · mode={args.mode}", flush=True)

    bundle_dir = DIST_DIR / "PrintOps"
    portable_zip = DIST_DIR / f"PrintOps-v{version}-win64-portable.zip"

    if args.mode == "smoke-only":
        if not portable_zip.is_file():
            raise RuntimeError(f"未找到便携包以执行冒烟：{portable_zip}")
        run_smoke_tests(portable_zip, version)
        return 0

    if args.mode in ("binaries", "portable", "installer", "all"):
        bundle_dir = build_pyinstaller_bundle(args.python, version)
    else:
        for required in ("PrintOps.exe", "PrintOps-MCP.exe", "_internal"):
            if not (bundle_dir / required).exists():
                raise RuntimeError(f"--mode package 需要先构建 dist/PrintOps，缺少：{bundle_dir / required}")

    if args.mode == "binaries":
        print(f"[OK] PyInstaller 二进制目录已就绪：{bundle_dir}", flush=True)
        return 0

    built_zip: Path | None = None
    if args.mode in ("package", "portable", "all"):
        built_zip = package_portable_zip(bundle_dir, version)

    if args.mode in ("package", "installer", "all"):
        build_inno_installer(bundle_dir, version, allow_missing=args.skip_installer_if_missing)

    if args.smoke:
        if built_zip is None:
            built_zip = package_portable_zip(bundle_dir, version)
        run_smoke_tests(built_zip, version)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
