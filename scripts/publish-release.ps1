# 一次正式发布：重建 → 打包 → 签名清单 → 上传 → 校验下载字节 → 发布。
#
# 设计原则：
# - 版本化产物先传、先校验，再发布；稳定清单入口（latest.json）指向同一 Release
# - 已存在的标签 / Release 一律拒绝覆盖（正式版本不可变）
# - 私钥只从环境变量 RIFTKIT_SIGNING_KEY 或本机 .keys\update-signing-key.pem 读取
#
# 用法：
#   # 只在本地产出并校验全部产物（不发版，不发网络）
#   powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1 -LocalOnly
#
#   # 完整发布（需要已登录 gh，且工作区干净）
#   $env:RIFTKIT_SIGNING_KEY = Get-Content .keys\update-signing-key.pem -Raw
#   powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1

param(
    [string]$Version = "",
    [switch]$SkipBuild,
    [switch]$AllowRunning,
    [switch]$LocalOnly,
    [switch]$Draft
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
try {
    [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
    $OutputEncoding = [Console]::OutputEncoding
} catch {}
$root = Split-Path -Parent $PSScriptRoot
# gh 优先从 PATH / 环境变量发现，避免把开发机路径写死
$gh = $env:RIFTKIT_GH_PATH
if (-not $gh) {
    $cmd = Get-Command gh -ErrorAction SilentlyContinue
    if ($cmd) { $gh = $cmd.Source }
}
if (-not $gh) {
    foreach ($cand in @(
        "C:\Program Files\GitHub CLI\gh.exe",
        "$env:LOCALAPPDATA\Programs\GitHub CLI\gh.exe"
    )) {
        if (Test-Path $cand) { $gh = $cand; break }
    }
}
$git = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $git) {
    foreach ($cand in @("C:\Program Files\Git\cmd\git.exe", "C:\Program Files (x86)\Git\cmd\git.exe")) {
        if (Test-Path $cand) { $git = $cand; break }
    }
}
if (-not $git) { Write-Host "[中止] 找不到 git.exe" -ForegroundColor Red; exit 1 }
$env:PATH = "$(Split-Path $git);$env:PATH"

function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

if (-not $Version) {
    $Version = (Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
}
$tag = "v$Version"
$releaseDir = Join-Path $root "artifacts\release"
$portableDir = Join-Path $root "release\ShangHao-RiftKit-便携版"
$portableZip = Join-Path $root "release\ShangHao-RiftKit-便携版.zip"
# GitHub 附件名必须 ASCII：中文名会被 gh 截断成 "ShangHao-RiftKit-.zip"
$portableAsset = "ShangHao-RiftKit-$Version-portable.zip"
$portableUpload = Join-Path $releaseDir $portableAsset
$mainExe = Join-Path $root "src-tauri\target\release\shanghao-lol.exe"
$helperExe = Join-Path $root "src-tauri\target\release\riftkit-updater.exe"
$updateAsset = "ShangHao-RiftKit-$Version-win64.exe"
$installerAsset = "ShangHao-RiftKit-$Version-x64-setup.exe"
$baseUrl = "https://github.com/soberbw/ShangHao-RiftKit/releases/download/$tag"

# ---------- 0. 版本一致性 ----------
Step "校验版本一致性"
$nodeBin = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $nodeBin) { Write-Host "[中止] 找不到 node" -ForegroundColor Red; exit 1 }
& $nodeBin (Join-Path $root "scripts\version.mjs") check
if ($LASTEXITCODE -ne 0) { Write-Host "[中止] 版本不一致，未发布任何内容" -ForegroundColor Red; exit 1 }

# ---------- 1. 重建 ----------
if ($SkipBuild) {
    Write-Host "    已跳过构建（复用现有 exe）"
} else {
    Step "重建 release 可执行文件（含 riftkit-updater）"
    $rebuildArgs = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $PSScriptRoot "rebuild-release.ps1"))
    if ($AllowRunning) { $rebuildArgs += "-AllowRunning" }
    & powershell @rebuildArgs
    if ($LASTEXITCODE -ne 0) { Write-Host "[中止] 重建失败，未发布任何内容" -ForegroundColor Red; exit 1 }
}
foreach ($p in @($mainExe, $helperExe)) {
    if (-not (Test-Path $p)) { Write-Host "[中止] 缺少产物: $p" -ForegroundColor Red; exit 1 }
}

# ---------- 2. 归集发布产物 ----------
Step "归集版本化产物"
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
New-Item -ItemType Directory -Force -Path $portableDir | Out-Null

$updatePath = Join-Path $releaseDir $updateAsset
Copy-Item $mainExe $updatePath -Force
Copy-Item $helperExe (Join-Path $portableDir "riftkit-updater.exe") -Force
Copy-Item $mainExe (Join-Path $portableDir "上号-峡谷工具箱.exe") -Force
if (Test-Path $portableZip) { Remove-Item $portableZip -Force }
Compress-Archive -Path (Join-Path $portableDir "*") -DestinationPath $portableZip -CompressionLevel Optimal
Copy-Item $portableZip $portableUpload -Force

Step "打包安装程序"
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-installer.ps1") -Version $Version -OutFile (Join-Path $releaseDir $installerAsset)
if ($LASTEXITCODE -ne 0) { Write-Host "[中止] 安装包构建失败" -ForegroundColor Red; exit 1 }

# ---------- 3. 签名清单 ----------
Step "生成签名清单"
$signArgs = @(
    (Join-Path $PSScriptRoot "sign-update.mjs"),
    "--exe", $updatePath,
    "--version", $Version,
    "--url", "$baseUrl/$updateAsset",
    "--out", $releaseDir,
    "--name", $updateAsset,
    "--min", "0.5.0",
    "--notes", ([System.IO.File]::ReadAllText((Join-Path $root "docs\RELEASE_NOTES.md"), [System.Text.Encoding]::UTF8))
)
& $nodeBin @signArgs
if ($LASTEXITCODE -ne 0) { Write-Host "[中止] 更新清单签名失败" -ForegroundColor Red; exit 1 }

$installerPath = Join-Path $releaseDir $installerAsset
& $nodeBin (Join-Path $PSScriptRoot "sign-update.mjs") `
    --exe $installerPath --version $Version --url "$baseUrl/$installerAsset" `
    --out $releaseDir --name $installerAsset --manifest-name "first-install.json" --min "0.5.0" `
    --notes "峡谷工具箱 $Version 首装包"
if ($LASTEXITCODE -ne 0) { Write-Host "[中止] 首装清单签名失败" -ForegroundColor Red; exit 1 }

# ---------- 4. 摘要清单 ----------
Step "生成 SHA-256 清单"
$checksumFile = Join-Path $releaseDir "SHA256SUMS.txt"
$lines = @()
# 只对本次版本化产物与三个清单做摘要：旧版本留在目录里的包不参与发布
$checksumTargets = @(
    $installerPath,
    $updatePath,
    $portableUpload,
    (Join-Path $releaseDir "latest.json"),
    (Join-Path $releaseDir "latest-v1.json"),
    (Join-Path $releaseDir "first-install.json"),
    (Join-Path $releaseDir "public-key.txt")
)
foreach ($f in $checksumTargets) {
    $h = (Get-FileHash $f -Algorithm SHA256).Hash.ToLower()
    $lines += "$h  $(Split-Path $f -Leaf)"
}
$lines | Set-Content $checksumFile -Encoding utf8
$lines | ForEach-Object { Write-Host "    $_" }

$publicKey = (Get-Content (Join-Path $releaseDir "public-key.txt") -Raw).Trim()

if ($LocalOnly) {
    Step "本地流程完成（未推送、未发版）"
    Write-Host "    产物目录 : $releaseDir"
    Write-Host "    便携包   : $portableZip"
    Write-Host "    清单     : latest.json / latest-v1.json / first-install.json"
    Write-Host "    公钥     : $publicKey"
    Write-Host "    更新包   : $updateAsset"
    Write-Host "    首装包   : $installerAsset"
    exit 0
}

# ---------- 5. 提交与标签 ----------
Step "提交并打标签 $tag"
Push-Location $root
try {
    & $git add -A
    # 构建产物不进源码仓库（release/ 已忽略），只提交源码、素材与文档变更（含新增文件）
    if (& $git status --porcelain) {
        & $git -c user.name="sober" -c user.email="sober@local" commit -q -m "release: $tag"
        Write-Host "    已提交"
    }
    if (& $git tag -l $tag) { Write-Host "[中止] 本地已存在标签 $tag（正式版本不可变）" -ForegroundColor Red; exit 1 }
    if (& $git ls-remote --tags origin "refs/tags/$tag") { Write-Host "[中止] 远端已存在标签 $tag" -ForegroundColor Red; exit 1 }
    & $git tag -a $tag -m "ShangHao RiftKit $tag"
    if ($LASTEXITCODE -ne 0) { throw "打标签失败" }

    Step "推送到 GitHub"
    & $git push origin main
    if ($LASTEXITCODE -ne 0) { throw "推送 main 失败" }
    & $git push origin $tag
    if ($LASTEXITCODE -ne 0) { throw "推送标签失败" }
} finally { Pop-Location }

# ---------- 6. 草稿 Release + 上传 + 回读校验 ----------
Step "创建草稿 Release 并上传"
if (-not (Test-Path $gh)) { throw "找不到 gh.exe: $gh" }
Push-Location $root
try {
    $ErrorActionPreference = "Continue"
    & $gh release view $tag 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[中止] Release $tag 已存在，正式版本不可变" -ForegroundColor Red
        exit 1
    }

    $upload = @(
        $installerPath,
        $updatePath,
        $portableUpload,
        (Join-Path $releaseDir "latest.json"),
        (Join-Path $releaseDir "latest-v1.json"),
        (Join-Path $releaseDir "first-install.json"),
        (Join-Path $releaseDir "public-key.txt"),
        $checksumFile
    )
    & $gh release create $tag @upload --draft --title "上号 · 峡谷工具箱 $tag" --notes-file (Join-Path $root "docs\RELEASE_NOTES.md") --target main
    if ($LASTEXITCODE -ne 0) { Write-Host "[中止] 创建 Release 失败" -ForegroundColor Red; exit 1 }

    Step "回读校验下载字节"
    $verifyDir = Join-Path $env:TEMP "riftkit-release-verify-$Version"
    if (Test-Path $verifyDir) { Remove-Item $verifyDir -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $verifyDir | Out-Null
    $ok = $true
    foreach ($asset in @($installerAsset, $updateAsset, $portableAsset, "latest.json")) {
        & $gh release download $tag --pattern $asset --dir $verifyDir --clobber
        if ($LASTEXITCODE -ne 0) { Write-Host "    [失败] 无法下载 $asset" -ForegroundColor Red; $ok = $false; continue }
        $localHash = (Get-FileHash (Join-Path $releaseDir $asset) -Algorithm SHA256 -ErrorAction SilentlyContinue).Hash
        if (-not $localHash) { $localHash = (Get-FileHash (Join-Path $releaseDir $asset) -Algorithm SHA256).Hash }
        $remoteHash = (Get-FileHash (Join-Path $verifyDir $asset) -Algorithm SHA256).Hash
        if ($localHash -ne $remoteHash) {
            Write-Host "    [失败] $asset 下载字节与本地不一致" -ForegroundColor Red
            $ok = $false
        } else {
            Write-Host "    [通过] $asset $($remoteHash.Substring(0,12))…" -ForegroundColor Green
        }
    }
    if (-not $ok) {
        Write-Host "[中止] 上传校验未通过，Release 保持草稿状态" -ForegroundColor Red
        exit 1
    }

    if (-not $Draft) {
        Step "发布 Release"
        & $gh release edit $tag --draft=false
        if ($LASTEXITCODE -ne 0) { throw "发布 Release 失败" }
    }

    $json = & $gh release view $tag --json tagName,url,assets | Out-String
    $rel = $json | ConvertFrom-Json
    Write-Host "    $($rel.tagName)  $($rel.url)"
    foreach ($a in $rel.assets) {
        Write-Host ("    附件: {0}  {1} MB  {2}" -f $a.name, [math]::Round($a.size / 1MB, 1), $a.state)
    }
} finally { Pop-Location }
