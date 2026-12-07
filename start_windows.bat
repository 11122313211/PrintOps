@echo off
setlocal EnableExtensions
chcp 65001 >nul 2>nul
cd /d "%~dp0"

set "PY_CMD="
set "PY_EXE="
set "PY_ARG="
if defined PRINTOPS_PYTHON call :check_py "%PRINTOPS_PYTHON%" ""
if not defined PY_CMD call :check_py py -3
if not defined PY_CMD call :check_py python ""
if not defined PY_CMD call :check_py py ""

if not defined PY_CMD (
  echo [PrintOps] 未检测到可用的 Python 3.9+ 运行环境。
  echo 请安装 Python 3.9+（安装时勾选 Add Python to PATH），或从 GitHub Releases 下载免安装 Windows 版。
  if "%~1"=="" pause
  exit /b 1
)

if not "%~1"=="" goto :run_console
if /i "%PRINTOPS_NO_TRAY%"=="1" goto :run_console

set "PYW_EXE="
for /f "usebackq delims=" %%W in (`"%PY_EXE%" %PY_ARG% -B -c "import pathlib, sys; w = pathlib.Path(sys.executable).with_name('pythonw.exe'); print(w if w.is_file() else '')" 2^>nul`) do set "PYW_EXE=%%W"
if defined PYW_EXE (
  start "" /D "%~dp0" "%PYW_EXE%" -B -m printops.desktop.launcher
  if not errorlevel 1 exit /b 0
)

:run_console
"%PY_EXE%" %PY_ARG% -B -m printops.desktop.launcher %*
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" if "%~1"=="" pause
exit /b %RC%

:check_py
if "%~2"=="" (
  "%~1" -B -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)" >nul 2>nul
  if not errorlevel 1 (
    set "PY_EXE=%~1"
    set "PY_ARG="
    set "PY_CMD=1"
  )
) else (
  "%~1" %~2 -B -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)" >nul 2>nul
  if not errorlevel 1 (
    set "PY_EXE=%~1"
    set "PY_ARG=%~2"
    set "PY_CMD=1"
  )
)
exit /b 0
