# RELEASE.md — 发布与签名操作说明

> 正式推送、打标签与 Release 发布必须由项目所有者明确授权。

## 一次性准备

1. 生成发布密钥（只需一次）：

   `node scripts/sign-update.mjs --init-key --exe <现有 exe> --version 0.0.0 --url https://github.com/x/y`

   **不要**把它提交到仓库。把 `.keys/update-signing-key.pem` 的内容存进 GitHub
   Secret `RIFTKIT_SIGNING_KEY`（Settings → Secrets → Actions → Environment `release`）。

2. 公钥已经写进客户端（`src-tauri/src/updater/service.rs` 的 `DEFAULT_PUBLIC_KEY_HEX`）。
   换密钥等于让所有旧版本失去可信升级路径，不要轻易做。

## 本地完整产出（不发网络）

`powershell -ExecutionPolicy Bypass -File scripts/publish-release.ps1 -SkipBuild -LocalOnly`

`node scripts/verify-release.mjs`

产物在 `artifacts/release/`：首装包、更新包、`latest.json`、`latest-v1.json`、
`first-install.json`、`public-key.txt`、`SHA256SUMS.txt`。

## 正式发布

`$env:RIFTKIT_SIGNING_KEY = Get-Content .keys/update-signing-key.pem -Raw`

`powershell -ExecutionPolicy Bypass -File scripts/publish-release.ps1`

脚本顺序：版本一致性 → 重建（含 `riftkit-updater`）→ 归集产物 → 打包安装器
→ 签名三份清单 → 摘要 → 提交/打标签/推送 → 草稿 Release → 上传
→ 回读校验字节 → 正式发布。

## CI

`.github/workflows/release.yml` 在推送 `v*` 标签时执行同一套流程，
签名密钥来自 Environment `release` 的 `RIFTKIT_SIGNING_KEY`。
标签与 `package.json` 版本不一致会直接中止。

## 产物命名

| 产物 | 文件名 |
|---|---|
| 首装包 | `ShangHao-RiftKit-<ver>-x64-setup.exe` |
| 更新包 | `ShangHao-RiftKit-<ver>-win64.exe` |
| 便携包 | `ShangHao-RiftKit-<ver>-portable.zip` |
| 更新清单 | `latest.json`（v2）、`latest-v1.json`（兼容旧客户端） |
| 首装清单 | `first-install.json` |

## 校验

- `node scripts/verify-release.mjs`：签名、产品、架构、来源、摘要、版本
- 客户端内置公钥必须与 `public-key.txt` 一致；不一致时脚本会失败
- 上传后必须回读下载并比对 SHA-256，字节不一致不得发布
