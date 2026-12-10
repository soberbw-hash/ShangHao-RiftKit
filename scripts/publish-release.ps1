param(
    [string]$Version = "0.3.0",
    [switch]$SkipBuild,
    [switch]$AllowRunning
)

# 一条命令完成：重建 exe -> 重打便携包 -> 提交 -> 打标签 -> 推送 -> 建 GitHub Release 并上传附件
$ErrorActionPreference = "Stop"
# 5.1 给原生程序传中文参数时需要 UTF-8 控制台，否则 gh 收到的标题/路径会变乱码
try {
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
    $OutputEncoding = [Console]::OutputEncoding
} catch {}
$root = Split-Path -Parent $PSScriptRoot
$gh = "C:\Program Files\GitHub CLI\gh.exe"
# PowerShell 会话里 git 常常不在 PATH（只有 Git Bash 有），自己解析一次
$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) {
    foreach ($cand in @("C:\Program Files\Git\cmd\git.exe", "C:\Program Files (x86)\Git\cmd\git.exe")) {
        if (Test-Path $cand) { $git = $cand; break }
    }
}
if (-not $git) { Write-Host "[中止] 找不到 git.exe" -ForegroundColor Red; exit 1 }
# gh 自己也要在 PATH 里找到 git，否则 release 命令会直接报错
$env:PATH = "$(Split-Path $git);$env:PATH"
$tag = "v$Version"
$pkgDir = Join-Path $root "release\ShangHao-RiftKit-便携版"
$zip = Join-Path $root "release\ShangHao-RiftKit-便携版.zip"
$exe = Join-Path $root "src-tauri\target\release\shanghao-lol.exe"
$notes = Join-Path $root "docs\RELEASE_NOTES.md"

function Step($text) {
    Write-Host ""
    Write-Host "==> $text" -ForegroundColor Cyan
}

# ---------- 0. 版本一致性（不一致直接中止，避免打出「版本号对不上」的包） ----------
Step "校验版本一致性"
$nodeBin = "C:\Users\sober\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if (-not (Test-Path $nodeBin)) { $nodeBin = (Get-Command node -ErrorAction SilentlyContinue).Source }
if (-not $nodeBin) {
    Write-Host "[中止] 找不到 node，无法校验版本" -ForegroundColor Red
    exit 1
}
& $nodeBin (Join-Path $root "scripts\version.mjs") check
if ($LASTEXITCODE -ne 0) {
    Write-Host "[中止] 版本不一致，未发布任何内容" -ForegroundColor Red
    exit 1
}

# ---------- 1. 重建 ----------
if ($SkipBuild) {
    Write-Host "    已跳过（复用现有 exe）"
} else {
    Step "重建 release 可执行文件"
    $rebuildArgs = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $PSScriptRoot "rebuild-release.ps1"))
    if ($AllowRunning) { $rebuildArgs += "-AllowRunning" }
    & powershell @rebuildArgs
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[中止] 重建失败，未发布任何内容" -ForegroundColor Red
        exit 1
    }
}

# ---------- 2. 重打便携包 ----------
Step "更新便携版目录与压缩包"
New-Item -ItemType Directory -Force -Path $pkgDir | Out-Null
Copy-Item $exe (Join-Path $pkgDir "上号-峡谷工具箱.exe") -Force
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path $pkgDir -DestinationPath $zip -CompressionLevel Optimal
$zipMB = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host "    压缩包 $zipMB MB"

# ---------- 3. 提交 ----------
Step "提交代码与安装包"
Push-Location $root
try {
    # 只提交已跟踪文件的改动与发布产物，避免把无关文件裹进发布提交
    & $git add -u
    & $git add release 2>$null
    $pending = & $git status --porcelain
    if ($pending) {
        & $git -c user.name="sober" -c user.email="sober@local" commit -q -m "release: $tag"
        Write-Host "    已提交"
    } else {
        Write-Host "    无待提交改动"
    }

    # ---------- 4. 打标签（已发布的版本不可变：存在就中止） ----------
    Step "标记 $tag"
    $localTag = & $git tag -l $tag
    if ($localTag) {
        Write-Host "[中止] 本地已存在标签 $tag。已发布的版本不可变，请使用新的版本号。" -ForegroundColor Red
        exit 1
    }
    $remoteTag = & $git ls-remote --tags origin "refs/tags/$tag"
    if ($remoteTag) {
        Write-Host "[中止] 远端已存在标签 $tag。已发布的版本不可变，请使用新的版本号。" -ForegroundColor Red
        exit 1
    }
    & $git tag -a $tag -m "ShangHao RiftKit $tag"
    if ($LASTEXITCODE -ne 0) { throw "打标签失败" }

    # ---------- 5. 推送（不使用强制推送） ----------
    Step "推送到 GitHub"
    & $git push origin main
    if ($LASTEXITCODE -ne 0) { throw "推送 main 失败" }
    & $git push origin $tag
    if ($LASTEXITCODE -ne 0) { throw "推送标签失败" }
} finally {
    Pop-Location
}

# ---------- 6. 建 Release ----------
Step "创建 GitHub Release 并上传安装包"
if (-not (Test-Path $gh)) { throw "找不到 gh.exe: $gh" }

# gh 依赖当前目录识别仓库，必须切到仓库根
Push-Location $root
try {
    # gh 在「不存在」时会往 stderr 写，Stop 策略会把它当异常；这段一律按退出码判断
    $ErrorActionPreference = "Continue"

    # GitHub 的 release 附件名会剥掉所有非 ASCII 字符（中文会被直接删掉），
    # 所以上传时用一份英文名的副本，本地压缩包保持中文名。
    $assetName = "ShangHao-RiftKit-$tag-portable.zip"
    $assetPath = Join-Path $root "release\$assetName"
    Copy-Item $zip $assetPath -Force

    $exists = & $gh release view $tag 2>$null
    if ($LASTEXITCODE -eq 0) {
        # 已发布的 Release 不允许被覆盖：附件一换，下载过的人拿到的就是另一份东西
        Write-Host "[中止] Release $tag 已存在。正式版本不可变，请提升版本号后重新发布。" -ForegroundColor Red
        Remove-Item $assetPath -Force -ErrorAction SilentlyContinue
        exit 1
    }

    & $gh release create $tag $assetPath `
        --title "上号 · 峡谷工具箱 $tag" `
        --notes-file $notes `
        --target main
    if ($LASTEXITCODE -ne 0) { throw "创建 Release 失败" }
    Remove-Item $assetPath -Force -ErrorAction SilentlyContinue

    Step "完成"
    # 用 ConvertFrom-Json 而不是 --jq：5.1 会把含引号的参数拆成多个，gh 直接报错
    $json = & $gh release view $tag --json tagName,url,assets | Out-String
    $rel = $json | ConvertFrom-Json
    Write-Host "    $($rel.tagName)  $($rel.url)"
    foreach ($a in $rel.assets) {
        Write-Host ("    附件: {0}  {1} MB  {2}" -f $a.name, [math]::Round($a.size / 1MB, 1), $a.state)
    }
} finally {
    Pop-Location
}
