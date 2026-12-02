"""Pure-stdlib Windows native tray icon, single-instance mutex, and dialogs via ctypes.

严格遵循 PrintOps 零第三方运行时依赖红线：仅使用 Python 标准库 ``ctypes`` 调用
``kernel32`` / ``user32`` / ``shell32`` 原生 Win32 API，不引入 ``pystray`` / ``pywin32``。
在非 Windows 平台上所有导出符号均可安全导入并优雅降级。
"""

from __future__ import annotations

import ctypes
from dataclasses import dataclass
import hashlib
import logging
import os
from pathlib import Path
from typing import Callable

LOGGER = logging.getLogger("printops.desktop.tray")

IS_WINDOWS = os.name == "nt"

# 托盘菜单命令 ID
CMD_OPEN_UI = 1001
CMD_COPY_URL = 1002
CMD_OPEN_DATA_DIR = 1003
CMD_OPEN_LOG_FILE = 1004
CMD_QUIT = 1099


@dataclass(frozen=True)
class TrayCallbacks:
    """Tray menu action callbacks."""

    on_open_ui: Callable[[], None]
    on_copy_url: Callable[[], None]
    on_open_data_dir: Callable[[], None]
    on_open_log_file: Callable[[], None]
    on_quit: Callable[[], None]


def mutex_name_for_data_dir(data_dir: Path) -> str:
    """Derive a per-data-directory Windows mutex name so isolated test instances never collide."""
    normalized = os.path.normcase(str(Path(data_dir).resolve()))
    digest = hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:16]
    return f"Local\\PrintOpsDesktop-{digest}"


if IS_WINDOWS:
    from ctypes import wintypes

    LRESULT = ctypes.c_ssize_t
    WPARAM = ctypes.c_size_t
    LPARAM = ctypes.c_ssize_t
    ULONG_PTR = ctypes.c_size_t
    HCURSOR = getattr(wintypes, "HCURSOR", wintypes.HANDLE)
    HICON = getattr(wintypes, "HICON", wintypes.HANDLE)
    HBRUSH = getattr(wintypes, "HBRUSH", wintypes.HANDLE)
    HMENU = getattr(wintypes, "HMENU", wintypes.HANDLE)

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    shell32 = ctypes.WinDLL("shell32", use_last_error=True)

    # Win32 常量
    ERROR_ALREADY_EXISTS = 183
    WM_DESTROY = 0x0002
    WM_CLOSE = 0x0010
    WM_QUERYENDSESSION = 0x0011
    WM_ENDSESSION = 0x0016
    WM_COMMAND = 0x0111
    WM_USER = 0x0400
    WM_TRAYICON = WM_USER + 20
    WM_LBUTTONDBLCLK = 0x0203
    WM_RBUTTONUP = 0x0205
    WM_CONTEXTMENU = 0x007B

    NIM_ADD = 0x00000000
    NIM_MODIFY = 0x00000001
    NIM_DELETE = 0x00000002
    NIF_MESSAGE = 0x00000001
    NIF_ICON = 0x00000002
    NIF_TIP = 0x00000004
    NIF_INFO = 0x00000010
    NIIF_INFO = 0x00000001

    IMAGE_ICON = 1
    LR_LOADFROMFILE = 0x00000010
    LR_DEFAULTSIZE = 0x00000040
    IDI_APPLICATION = 32512

    MF_STRING = 0x00000000
    MF_SEPARATOR = 0x00000800
    TPM_RIGHTBUTTON = 0x0002
    TPM_NONOTIFY = 0x0080
    TPM_RETURNCMD = 0x0100

    MB_OK = 0x00000000
    MB_ICONERROR = 0x00000010
    MB_ICONINFORMATION = 0x00000040
    CF_UNICODETEXT = 13
    GMEM_MOVEABLE = 0x0002

    WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT, WPARAM, LPARAM)

    class WNDCLASSW(ctypes.Structure):
        _fields_ = [
            ("style", wintypes.UINT),
            ("lpfnWndProc", WNDPROC),
            ("cbClsExtra", ctypes.c_int),
            ("cbWndExtra", ctypes.c_int),
            ("hInstance", wintypes.HINSTANCE),
            ("hIcon", HICON),
            ("hCursor", HCURSOR),
            ("hbrBackground", HBRUSH),
            ("lpszMenuName", wintypes.LPCWSTR),
            ("lpszClassName", wintypes.LPCWSTR),
        ]

    class GUID(ctypes.Structure):
        _fields_ = [
            ("Data1", wintypes.DWORD),
            ("Data2", wintypes.WORD),
            ("Data3", wintypes.WORD),
            ("Data4", ctypes.c_ubyte * 8),
        ]

    class NOTIFYICONDATAW(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("hWnd", wintypes.HWND),
            ("uID", wintypes.UINT),
            ("uFlags", wintypes.UINT),
            ("uCallbackMessage", wintypes.UINT),
            ("hIcon", HICON),
            ("szTip", ctypes.c_wchar * 128),
            ("dwState", wintypes.DWORD),
            ("dwStateMask", wintypes.DWORD),
            ("szInfo", ctypes.c_wchar * 256),
            ("uTimeoutOrVersion", wintypes.UINT),
            ("szInfoTitle", ctypes.c_wchar * 64),
            ("dwInfoFlags", wintypes.DWORD),
            ("guidItem", GUID),
            ("hBalloonIcon", HICON),
        ]

    # 显式声明 64 位安全的函数签名
    kernel32.CreateMutexW.argtypes = [wintypes.LPVOID, wintypes.BOOL, wintypes.LPCWSTR]
    kernel32.CreateMutexW.restype = wintypes.HANDLE
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel32.CloseHandle.restype = wintypes.BOOL
    kernel32.GetModuleHandleW.argtypes = [wintypes.LPCWSTR]
    kernel32.GetModuleHandleW.restype = wintypes.HMODULE
    kernel32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
    kernel32.GlobalAlloc.restype = wintypes.HGLOBAL
    kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]
    kernel32.GlobalLock.restype = wintypes.LPVOID
    kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
    kernel32.GlobalUnlock.restype = wintypes.BOOL
    kernel32.GlobalFree.argtypes = [wintypes.HGLOBAL]
    kernel32.GlobalFree.restype = wintypes.HGLOBAL

    user32.DefWindowProcW.argtypes = [wintypes.HWND, wintypes.UINT, WPARAM, LPARAM]
    user32.DefWindowProcW.restype = LRESULT
    user32.RegisterClassW.argtypes = [ctypes.POINTER(WNDCLASSW)]
    user32.RegisterClassW.restype = wintypes.ATOM
    user32.UnregisterClassW.argtypes = [wintypes.LPCWSTR, wintypes.HINSTANCE]
    user32.UnregisterClassW.restype = wintypes.BOOL
    user32.CreateWindowExW.argtypes = [
        wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD,
        ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
        wintypes.HWND, HMENU, wintypes.HINSTANCE, wintypes.LPVOID,
    ]
    user32.CreateWindowExW.restype = wintypes.HWND
    user32.DestroyWindow.argtypes = [wintypes.HWND]
    user32.DestroyWindow.restype = wintypes.BOOL
    user32.PostQuitMessage.argtypes = [ctypes.c_int]
    user32.PostQuitMessage.restype = None
    user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, WPARAM, LPARAM]
    user32.PostMessageW.restype = wintypes.BOOL
    user32.GetMessageW.argtypes = [ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT]
    user32.GetMessageW.restype = wintypes.BOOL
    user32.TranslateMessage.argtypes = [ctypes.POINTER(wintypes.MSG)]
    user32.TranslateMessage.restype = wintypes.BOOL
    user32.DispatchMessageW.argtypes = [ctypes.POINTER(wintypes.MSG)]
    user32.DispatchMessageW.restype = LRESULT
    user32.LoadImageW.argtypes = [
        wintypes.HINSTANCE, wintypes.LPCWSTR, wintypes.UINT,
        ctypes.c_int, ctypes.c_int, wintypes.UINT,
    ]
    user32.LoadImageW.restype = wintypes.HANDLE
    user32.LoadIconW.argtypes = [wintypes.HINSTANCE, wintypes.LPCWSTR]
    user32.LoadIconW.restype = HICON
    user32.DestroyIcon.argtypes = [HICON]
    user32.DestroyIcon.restype = wintypes.BOOL
    user32.CreatePopupMenu.argtypes = []
    user32.CreatePopupMenu.restype = HMENU
    user32.AppendMenuW.argtypes = [HMENU, wintypes.UINT, ULONG_PTR, wintypes.LPCWSTR]
    user32.AppendMenuW.restype = wintypes.BOOL
    user32.SetMenuDefaultItem.argtypes = [HMENU, wintypes.UINT, wintypes.UINT]
    user32.SetMenuDefaultItem.restype = wintypes.BOOL
    user32.SetForegroundWindow.argtypes = [wintypes.HWND]
    user32.SetForegroundWindow.restype = wintypes.BOOL
    user32.TrackPopupMenu.argtypes = [
        HMENU, wintypes.UINT, ctypes.c_int, ctypes.c_int,
        ctypes.c_int, wintypes.HWND, wintypes.LPVOID,
    ]
    user32.TrackPopupMenu.restype = wintypes.BOOL
    user32.DestroyMenu.argtypes = [HMENU]
    user32.DestroyMenu.restype = wintypes.BOOL
    user32.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
    user32.GetCursorPos.restype = wintypes.BOOL
    user32.MessageBoxW.argtypes = [wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.UINT]
    user32.MessageBoxW.restype = ctypes.c_int
    user32.OpenClipboard.argtypes = [wintypes.HWND]
    user32.OpenClipboard.restype = wintypes.BOOL
    user32.EmptyClipboard.argtypes = []
    user32.EmptyClipboard.restype = wintypes.BOOL
    user32.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]
    user32.SetClipboardData.restype = wintypes.HANDLE
    user32.CloseClipboard.argtypes = []
    user32.CloseClipboard.restype = wintypes.BOOL

    shell32.Shell_NotifyIconW.argtypes = [wintypes.DWORD, ctypes.POINTER(NOTIFYICONDATAW)]
    shell32.Shell_NotifyIconW.restype = wintypes.BOOL


class SingleInstanceLock:
    """Process-level named mutex guard preventing duplicate desktop instances."""

    def __init__(self, name: str) -> None:
        self.name = name
        self._handle: int | None = None
        self.already_running = False

    def acquire(self) -> bool:
        """Acquire mutex; returns True if primary instance, False if already running."""
        if not IS_WINDOWS:
            return True
        ctypes.set_last_error(0)
        handle = kernel32.CreateMutexW(None, False, self.name)
        if not handle:
            LOGGER.warning("CreateMutexW 失败 err=%s，降级允许启动", ctypes.get_last_error())
            return True
        last_err = ctypes.get_last_error()
        self._handle = int(handle)
        if last_err == ERROR_ALREADY_EXISTS:
            self.already_running = True
            return False
        return True

    def release(self) -> None:
        if IS_WINDOWS and self._handle:
            try:
                kernel32.CloseHandle(self._handle)
            except OSError:
                pass
            self._handle = None


def show_message_dialog(title: str, message: str, *, error: bool = False) -> None:
    """Display a native Windows message box; no-op on non-Windows."""
    if not IS_WINDOWS:
        return
    flags = MB_OK | (MB_ICONERROR if error else MB_ICONINFORMATION)
    try:
        user32.MessageBoxW(None, str(message), str(title), flags)
    except OSError:
        pass


def copy_to_clipboard(text: str) -> bool:
    """Copy a Unicode string to the Windows clipboard via Win32 API."""
    if not IS_WINDOWS:
        return False
    encoded = (str(text) + "\0").encode("utf-16-le")
    if not user32.OpenClipboard(None):
        return False
    hmem = None
    try:
        user32.EmptyClipboard()
        hmem = kernel32.GlobalAlloc(GMEM_MOVEABLE, len(encoded))
        if not hmem:
            return False
        locked = kernel32.GlobalLock(hmem)
        if not locked:
            kernel32.GlobalFree(hmem)
            hmem = None
            return False
        try:
            ctypes.memmove(locked, encoded, len(encoded))
        finally:
            kernel32.GlobalUnlock(hmem)
        if not user32.SetClipboardData(CF_UNICODETEXT, hmem):
            kernel32.GlobalFree(hmem)
            hmem = None
            return False
        # 成功后由剪贴板接管内存所有权，不得再调用 GlobalFree
        hmem = None
        return True
    finally:
        user32.CloseClipboard()
        if hmem:
            kernel32.GlobalFree(hmem)


def open_path_in_shell(path: Path) -> bool:
    """Open a file or folder in Windows Explorer / associated app."""
    try:
        target = Path(path)
        if not target.exists():
            return False
        if hasattr(os, "startfile"):
            os.startfile(str(target))  # type: ignore[attr-defined]
            return True
        return False
    except OSError:
        return False


class WinTrayApp:
    """Minimal native Windows Notification Area icon with context menu and shutdown hook."""

    def __init__(
        self,
        *,
        tooltip: str,
        callbacks: TrayCallbacks,
        icon_path: Path | None = None,
        balloon_title: str = "",
        balloon_text: str = "",
    ) -> None:
        self.tooltip = tooltip[:127]
        self.callbacks = callbacks
        self.icon_path = icon_path
        self.balloon_title = balloon_title[:63]
        self.balloon_text = balloon_text[:255]
        self._hwnd: int | None = None
        self._hicon: int | None = None
        self._owns_icon = False
        self._class_name = f"PrintOpsTrayWindow_{os.getpid()}"
        self._wndproc = None
        self._icon_added = False
        self._quit_invoked = False

    def _invoke_quit_once(self) -> None:
        if self._quit_invoked:
            return
        self._quit_invoked = True
        try:
            self.callbacks.on_quit()
        except Exception:
            LOGGER.exception("托盘退出回调异常")

    def request_exit(self) -> None:
        """Thread-safe request to close the tray window and exit the message loop."""
        if IS_WINDOWS and self._hwnd:
            user32.PostMessageW(self._hwnd, WM_CLOSE, 0, 0)

    def _load_icon(self) -> int:
        if self.icon_path and Path(self.icon_path).is_file():
            loaded = user32.LoadImageW(
                None,
                str(Path(self.icon_path)),
                IMAGE_ICON,
                0,
                0,
                LR_LOADFROMFILE | LR_DEFAULTSIZE,
            )
            if loaded:
                self._owns_icon = True
                return int(loaded)
        self._owns_icon = False
        return int(user32.LoadIconW(None, ctypes.cast(IDI_APPLICATION, wintypes.LPCWSTR)))

    def _show_context_menu(self, hwnd: int) -> None:
        menu = user32.CreatePopupMenu()
        if not menu:
            return
        try:
            user32.AppendMenuW(menu, MF_STRING, CMD_OPEN_UI, "打开 PrintOps 工作台")
            user32.SetMenuDefaultItem(menu, CMD_OPEN_UI, 0)
            user32.AppendMenuW(menu, MF_STRING, CMD_COPY_URL, "复制访问地址")
            user32.AppendMenuW(menu, MF_STRING, CMD_OPEN_DATA_DIR, "打开数据目录")
            user32.AppendMenuW(menu, MF_STRING, CMD_OPEN_LOG_FILE, "查看运行日志")
            user32.AppendMenuW(menu, MF_SEPARATOR, 0, None)
            user32.AppendMenuW(menu, MF_STRING, CMD_QUIT, "退出 PrintOps")

            pt = wintypes.POINT()
            user32.GetCursorPos(ctypes.byref(pt))
            user32.SetForegroundWindow(hwnd)
            selected = user32.TrackPopupMenu(
                menu,
                TPM_RIGHTBUTTON | TPM_NONOTIFY | TPM_RETURNCMD,
                pt.x,
                pt.y,
                0,
                hwnd,
                None,
            )
            if selected:
                self._dispatch_command(int(selected))
            # 触发菜单正常失焦，避免右键后菜单残留
            user32.PostMessageW(hwnd, 0, 0, 0)
        finally:
            user32.DestroyMenu(menu)

    def _dispatch_command(self, cmd_id: int) -> None:
        try:
            if cmd_id == CMD_OPEN_UI:
                self.callbacks.on_open_ui()
            elif cmd_id == CMD_COPY_URL:
                self.callbacks.on_copy_url()
            elif cmd_id == CMD_OPEN_DATA_DIR:
                self.callbacks.on_open_data_dir()
            elif cmd_id == CMD_OPEN_LOG_FILE:
                self.callbacks.on_open_log_file()
            elif cmd_id == CMD_QUIT:
                self._invoke_quit_once()
                if self._hwnd:
                    user32.DestroyWindow(self._hwnd)
        except Exception:
            LOGGER.exception("处理托盘菜单命令 cmd=%s 失败", cmd_id)

    def _build_nid(self, hwnd: int, flags: int) -> NOTIFYICONDATAW:
        nid = NOTIFYICONDATAW()
        nid.cbSize = ctypes.sizeof(NOTIFYICONDATAW)
        nid.hWnd = hwnd
        nid.uID = 1
        nid.uFlags = flags
        nid.uCallbackMessage = WM_TRAYICON
        nid.hIcon = self._hicon or 0
        nid.szTip = self.tooltip
        if flags & NIF_INFO:
            nid.szInfoTitle = self.balloon_title
            nid.szInfo = self.balloon_text
            nid.dwInfoFlags = NIIF_INFO
            nid.uTimeoutOrVersion = 4000
        return nid

    def run(self) -> None:
        """Create hidden window + tray icon and pump Win32 messages until quit."""
        if not IS_WINDOWS:
            raise RuntimeError("WinTrayApp 仅支持 Windows 平台")

        hinstance = kernel32.GetModuleHandleW(None)
        self._hicon = self._load_icon()

        def _proc(hwnd: int, msg: int, wparam: int, lparam: int) -> int:
            if msg == WM_TRAYICON:
                event = lparam & 0xFFFF
                if event == WM_LBUTTONDBLCLK:
                    self._dispatch_command(CMD_OPEN_UI)
                elif event in (WM_RBUTTONUP, WM_CONTEXTMENU):
                    self._show_context_menu(hwnd)
                return 0
            if msg == WM_COMMAND:
                self._dispatch_command(wparam & 0xFFFF)
                return 0
            if msg == WM_QUERYENDSESSION:
                # 响应 Windows 关机/注销事件，先安全排空 HTTP 与 SQLite
                self._invoke_quit_once()
                return 1
            if msg == WM_ENDSESSION:
                if wparam:
                    self._invoke_quit_once()
                    user32.DestroyWindow(hwnd)
                return 0
            if msg == WM_CLOSE:
                self._invoke_quit_once()
                user32.DestroyWindow(hwnd)
                return 0
            if msg == WM_DESTROY:
                if self._icon_added:
                    nid = self._build_nid(hwnd, 0)
                    shell32.Shell_NotifyIconW(NIM_DELETE, ctypes.byref(nid))
                    self._icon_added = False
                user32.PostQuitMessage(0)
                return 0
            return int(user32.DefWindowProcW(hwnd, msg, wparam, lparam))

        self._wndproc = WNDPROC(_proc)
        wc = WNDCLASSW()
        wc.lpfnWndProc = self._wndproc
        wc.hInstance = hinstance
        wc.lpszClassName = self._class_name
        wc.hIcon = self._hicon

        atom = user32.RegisterClassW(ctypes.byref(wc))
        if not atom:
            raise OSError(f"RegisterClassW 失败: err={ctypes.get_last_error()}")

        try:
            hwnd = user32.CreateWindowExW(
                0,
                self._class_name,
                "PrintOps Desktop Tray",
                0,
                0, 0, 0, 0,
                None, None, hinstance, None,
            )
            if not hwnd:
                raise OSError(f"CreateWindowExW 失败: err={ctypes.get_last_error()}")
            self._hwnd = int(hwnd)

            flags = NIF_MESSAGE | NIF_ICON | NIF_TIP
            if self.balloon_text:
                flags |= NIF_INFO
            nid = self._build_nid(self._hwnd, flags)
            if not shell32.Shell_NotifyIconW(NIM_ADD, ctypes.byref(nid)):
                raise OSError(f"Shell_NotifyIconW(NIM_ADD) 失败: err={ctypes.get_last_error()}")
            self._icon_added = True

            msg = wintypes.MSG()
            while True:
                ret = user32.GetMessageW(ctypes.byref(msg), None, 0, 0)
                if ret <= 0:
                    break
                user32.TranslateMessage(ctypes.byref(msg))
                user32.DispatchMessageW(ctypes.byref(msg))
        finally:
            if self._icon_added and self._hwnd:
                nid = self._build_nid(self._hwnd, 0)
                shell32.Shell_NotifyIconW(NIM_DELETE, ctypes.byref(nid))
                self._icon_added = False
            if self._owns_icon and self._hicon:
                user32.DestroyIcon(self._hicon)
                self._hicon = None
            user32.UnregisterClassW(self._class_name, hinstance)
            self._hwnd = None
