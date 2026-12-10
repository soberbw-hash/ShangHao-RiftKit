# 用 NSIS 打每用户安装包。
#
# 产物：artifacts\release\ShangHao-RiftKit-<版本>-x64-setup.exe
# 安装位置：%LOCALAPPDATA%\Programs\ShangHao-RiftKit（与便携版共用同一份用户数据）
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File scripts\build-installer.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\build-installer.ps1 -Version 0.6.0

param(
    [string]$Version = "",
    [string]$OutFile = ""
)

$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$root = Split-Path -Parent $PSScriptRoot

function Write-Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

if (-not $Version) {
    $Version = (Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
}
if (-not $OutFile) {
    $OutFile = Join-Path $root "artifacts\release\ShangHao-RiftKit-$Version-x64-setup.exe"
}

$mainExe = Join-Path $root "src-tauri\target\release\shanghao-lol.exe"
$helperExe = Join-Path $root "src-tauri\target\release\riftkit-updater.exe"
foreach ($p in @($mainExe, $helperExe)) {
    if (-not (Test-Path $p)) {
        Write-Host "[失败] 找不到可执行文件: $p" -ForegroundColor Red
        Write-Host "       请先运行 scripts\rebuild-release.ps1" -ForegroundColor Red
        exit 1
    }
}

Write-Step "定位 NSIS"
$makensis = $null
$candidates = @(
    (Join-Path $env:LOCALAPPDATA "tauri\NSIS\Bin\makensis.exe"),
    (Join-Path $env:LOCALAPPDATA "tauri\NSIS\makensis.exe"),
    "C:\Program Files (x86)\NSIS\makensis.exe",
    "C:\Program Files\NSIS\makensis.exe"
)
foreach ($c in $candidates) {
    if (Test-Path $c) { $makensis = $c; break }
}
if (-not $makensis) {
    $cmd = Get-Command makensis -ErrorAction SilentlyContinue
    if ($cmd) { $makensis = $cmd.Source }
}
if (-not $makensis) {
    Write-Host "[失败] 找不到 makensis.exe（NSIS）" -ForegroundColor Red
    exit 1
}
Write-Host "    $makensis" -ForegroundColor DarkGray

Write-Step "打包安装程序 v$Version"
New-Item -ItemType Directory -Force -Path (Split-Path $OutFile) | Out-Null
if (Test-Path $OutFile) { Remove-Item $OutFile -Force }

& $makensis "/INPUTCHARSET" "UTF8" "/DAPP_VERSION=$Version" "/DOUT_FILE=$OutFile" (Join-Path $root "scripts\build_installer.nsi")
if ($LASTEXITCODE -ne 0) {
    Write-Host "[失败] makensis 返回 $LASTEXITCODE" -ForegroundColor Red
    exit 1
}
if (-not (Test-Path $OutFile)) {
    Write-Host "[失败] 安装包没有生成: $OutFile" -ForegroundColor Red
    exit 1
}

$hash = (Get-FileHash $OutFile -Algorithm SHA256).Hash.ToLower()
$size = (Get-Item $OutFile).Length / 1MB
Write-Host ""
Write-Host "安装包已生成" -ForegroundColor Green
Write-Host ("  文件      : {0}" -f $OutFile)
Write-Host ("  体积      : {0:N1} MB" -f $size)
Write-Host ("  SHA-256   : {0}" -f $hash)
exit 0
