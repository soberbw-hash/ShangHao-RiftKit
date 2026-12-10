# 旧版 → 新版 的真实替换验证（不联网、不启动 GUI）
#
# 用两个真实构建验证：
#   1. 正常升级：辅助进程把旧 exe 换成新 exe，摘要一致，旧文件留 .old
#   2. 包损坏：辅助进程拒绝替换，旧 exe 保持不变
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File scripts\verify-update-flow.ps1 `
#       -OldExe "src-tauri\target\release\shanghao-lol.exe.running-194225.bak" `
#       -NewExe "src-tauri\target\release\shanghao-lol.exe"

param(
    [Parameter(Mandatory = $true)][string]$OldExe,
    [Parameter(Mandatory = $true)][string]$NewExe,
    [string]$WorkDir = ""
)

$ErrorActionPreference = "Stop"
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$root = Split-Path -Parent $PSScriptRoot
if (-not $WorkDir) { $WorkDir = Join-Path $env:TEMP "riftkit-update-verify" }

$helper = Join-Path $root "src-tauri\target\release\riftkit-updater.exe"
foreach ($p in @($OldExe, $NewExe, $helper)) {
    if (-not (Test-Path $p)) { Write-Host "[失败] 找不到 $p" -ForegroundColor Red; exit 1 }
}
$OldExe = (Resolve-Path $OldExe).Path
$NewExe = (Resolve-Path $NewExe).Path

if (Test-Path $WorkDir) { [System.IO.Directory]::Delete($WorkDir, $true) }
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null

$dataDir = Join-Path $env:LOCALAPPDATA "ShangHao-LoL"
$marker = Join-Path $dataDir "pending-update.json"
$markerBackup = "$marker.verify-backup"
if (Test-Path $marker) { Copy-Item $marker $markerBackup -Force }

function Sha256($path) { (Get-FileHash $path -Algorithm SHA256).Hash.ToLower() }

$newHash = Sha256 $NewExe
$oldHash = Sha256 $OldExe
$failures = 0
function Check($ok, $label) {
    if ($ok) { Write-Host "  [通过] $label" -ForegroundColor Green }
    else { Write-Host "  [失败] $label" -ForegroundColor Red; $script:failures += 1 }
}

Write-Host "`n== 1. 正常升级 ==" -ForegroundColor Cyan
$target = Join-Path $WorkDir "ShangHao-RiftKit.exe"
$staged = Join-Path $WorkDir "staged-0.6.0.exe"
Copy-Item $OldExe $target -Force
Copy-Item $NewExe $staged -Force
@{
    version    = "0.6.0"
    stagedPath = $staged
    sha256     = $newHash
} | ConvertTo-Json | Set-Content $marker -Encoding utf8

& $helper --source $staged --target $target --sha256 $newHash --version "0.6.0" --log (Join-Path $WorkDir "updater.log")
$code = $LASTEXITCODE
Check ($code -eq 0) "辅助进程退出码 0（实际 $code）"
Check ((Sha256 $target) -eq $newHash) "目标已替换为新版本摘要"
Check (-not (Test-Path $staged)) "暂存文件已清理"
Check (-not (Test-Path $marker)) "pending-update.json 已清理"
Check (Test-Path "$target.old") "旧程序保留为 .exe.old"

Write-Host "`n== 2. 包损坏时回滚 ==" -ForegroundColor Cyan
Copy-Item $OldExe $target -Force
$broken = Join-Path $WorkDir "staged-broken.exe"
Copy-Item $NewExe $broken -Force
# 篡改 1 个字节，摘要与清单不一致
$bytes = [System.IO.File]::ReadAllBytes($broken)
$bytes[$bytes.Length - 1] = $bytes[$bytes.Length - 1] -bxor 0xFF
[System.IO.File]::WriteAllBytes($broken, $bytes)
@{
    version    = "0.6.0"
    stagedPath = $broken
    sha256     = $newHash
} | ConvertTo-Json | Set-Content $marker -Encoding utf8

& $helper --source $broken --target $target --sha256 $newHash --version "0.6.0" --log (Join-Path $WorkDir "updater.log")
$code2 = $LASTEXITCODE
Check ($code2 -ne 0) "损坏包被拒绝（退出码 $code2）"
Check ((Sha256 $target) -eq $oldHash) "旧程序保持不变"

# 收尾：恢复真实 marker（如果之前有），否则不留残留
if (Test-Path $markerBackup) {
    Move-Item $markerBackup $marker -Force
} else {
    Remove-Item $marker -ErrorAction SilentlyContinue
}

Write-Host ""
if ($failures -gt 0) {
    Write-Host "未通过 $failures 项" -ForegroundColor Red
    exit 1
}
Write-Host "旧版 → 新版替换与回滚验证全部通过" -ForegroundColor Green
Write-Host "  旧版本摘要 $($oldHash.Substring(0,12))…"
Write-Host "  新版本摘要 $($newHash.Substring(0,12))…"
exit 0
