param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$LauncherArgs
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Test-PrintOpsPython {
    param([string]$Exe, [string[]]$PrefixArgs = @())
    if ([string]::IsNullOrWhiteSpace($Exe)) { return $false }
    try {
        & $Exe @PrefixArgs -B -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 9) else 1)" *> $null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

$pyExe = $null
$pyPrefix = @()
$candidates = @()
if (-not [string]::IsNullOrWhiteSpace($env:PRINTOPS_PYTHON)) {
    $candidates += ,@($env:PRINTOPS_PYTHON, @())
}
$candidates += @(
    @("py", @("-3")),
    @("python", @()),
    @("python3", @()),
    @("py", @())
)

foreach ($cand in $candidates) {
    if (Test-PrintOpsPython -Exe $cand[0] -PrefixArgs $cand[1]) {
        $pyExe = $cand[0]
        $pyPrefix = $cand[1]
        break
    }
}

if (-not $pyExe) {
    Write-Error "未检测到可用的 Python 3.9+ 运行环境。请安装 Python 3.9+（勾选 Add Python to PATH），或从 GitHub Releases 下载免安装 Windows 版。"
    exit 1
}

$hasArgs = $LauncherArgs -and $LauncherArgs.Count -gt 0
if (-not $hasArgs -and $env:PRINTOPS_NO_TRAY -ne "1") {
    $pywPath = (& $pyExe @pyPrefix -B -c "import pathlib, sys; w = pathlib.Path(sys.executable).with_name('pythonw.exe'); print(w if w.is_file() else '')" 2>$null | Out-String).Trim()
    if (-not [string]::IsNullOrWhiteSpace($pywPath) -and (Test-Path $pywPath)) {
        Start-Process -FilePath $pywPath -ArgumentList "-B", "-m", "printops.desktop.launcher" -WorkingDirectory $PSScriptRoot | Out-Null
        Write-Host "PrintOps 已在系统托盘启动，正在打开默认浏览器..."
        exit 0
    }
}

& $pyExe @pyPrefix -B -m printops.desktop.launcher @LauncherArgs
exit $LASTEXITCODE
