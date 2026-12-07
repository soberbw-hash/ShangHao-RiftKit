# RELEASE.md — 发布与签名操作说明

> 正式发布必须由项目所有者明确授权，私钥严禁提交至仓库。

## 发布流水线（`.github/workflows/release.yml`）
1. `pnpm run typecheck` & `pnpm run test`
2. `cargo test --manifest-path src-tauri/Cargo.toml`
3. `pnpm run build` & `cargo tauri build --target x86_64-pc-windows-msvc`
4. 使用离线 Ed25519 私钥对生成的 NSIS 安装包计算 SHA-256 并签名生成 `latest-manifest.json`
5. 如具备企业 EV/OV Authenticode 证书，对 `ShangHao-LoL.exe` 与安装包进行 Windows 代码签名
6. 将安装包与 `latest-manifest.json` 上传至可信发布渠道（GitHub Releases）
