@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul 2>nul
cd /d "%~dp0"

set "PYTHONUTF8=1"
set "HAS_ARGS="
if not "%~1"=="" set "HAS_ARGS=1"

set "PY_OK="
set "PY_EXE="
set "PY_ARG="
set "CUSTOM_PY="

if defined PRINTOPS_PYTHON set "CUSTOM_PY=%PRINTOPS_PYTHON:"=%"
if defined CUSTOM_PY if "%CUSTOM_PY: =%"=="" set "CUSTOM_PY="
if defined CUSTOM_PY (
  call :check_py "%CUSTOM_PY%" ""
  if not defined PY_OK (
    >&2 echo [PrintOps] 指定的 PRINTOPS_PYTHON 不可用或版本低于 3.9：%CUSTOM_PY%
    call :maybe_pause
    exit /b 1
  )
)

if not defined PY_OK if exist "%~dp0.venv\Scripts\python.exe" call :check_py "%~dp0.venv\Scripts\python.exe" ""
if not defined PY_OK if exist "%~dp0venv\Scripts\python.exe" call :check_py "%~dp0venv\Scripts\python.exe" ""
if not defined PY_OK call :check_py py -3
if not defined PY_OK call :check_py python ""
if not defined PY_OK call :check_py python3 ""
if not defined PY_OK call :check_py py ""

if not defined PY_OK (
  >&2 echo [PrintOps] 未检测到可用的 Python 3.9+ 运行环境。
  >&2 echo 请安装 Python 3.9+（安装时勾选 Add Python to PATH），或从 GitHub Releases 下载免安装 Windows 版。
  call :maybe_pause
  exit /b 1
)

set "LAUNCH_CALL="
if /i "%PY_EXE:~-4%"==".bat" set "LAUNCH_CALL=call"
if /i "%PY_EXE:~-4%"==".cmd" set "LAUNCH_CALL=call"

if defined PY_ARG (
  %LAUNCH_CALL% "%PY_EXE%" %PY_ARG% -B -m printops.desktop.launcher --detach %*
) else (
  %LAUNCH_CALL% "%PY_EXE%" -B -m printops.desktop.launcher --detach %*
)
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" call :maybe_pause
exit /b %RC%

:check_py
if "%~1"=="" exit /b 0
if "%~2"=="" (
  call "%~1" -B -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)" >nul 2>nul
) else (
  call "%~1" %~2 -B -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)" >nul 2>nul
)
if not errorlevel 1 (
  set "PY_EXE=%~1"
  set "PY_ARG=%~2"
  set "PY_OK=1"
)
exit /b 0

:maybe_pause
if defined HAS_ARGS exit /b 0
if defined CI exit /b 0
if /i "%PRINTOPS_NO_PAUSE%"=="1" exit /b 0
echo "%cmdcmdline:"=%" | find /i "/c" >nul 2>nul
if not errorlevel 1 pause
exit /b 0
