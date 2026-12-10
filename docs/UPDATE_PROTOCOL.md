# UPDATE_PROTOCOL.md — 独立更新协议（v2）

> 本文描述**当前源码已实现**的更新链路。未实现的环节会明确注明，不用「已预留」掩盖。

## 1. 分发身份

- 产品 ID：`com.shanghao.riftkit`（历史 ID `com.shanghao.lol-assistant` 记录在宿主清单 `legacyProductIds`）
- 平台：Windows x64
- 分发形式：便携版（解压即用）+ 每用户 NSIS 安装版
- 稳定清单入口：`https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest/download/latest.json`
- 内置公钥（Ed25519，32 字节 hex）：
  `a7f8fb0bf4944bef92e869884d04f138aa6bb8297f9986eb8f7fd446cf1dec8b`

清单地址与公钥编译进正式版（`src-tauri/src/updater/service.rs` 的
`DEFAULT_FEED_URL` / `DEFAULT_PUBLIC_KEY_HEX`）。私钥只存在于发布环境
`RIFTKIT_SIGNING_KEY` Secret 或本机 `.keys/update-signing-key.pem`。

## 2. 清单格式

```json
{
  "schemaVersion": 2,
  "productId": "com.shanghao.riftkit",
  "version": "0.6.0",
  "minCompatibleVersion": "0.5.0",
  "arch": "x86_64",
  "artifactName": "ShangHao-RiftKit-0.6.0-win64.exe",
  "downloadUrl": "https://github.com/soberbw-hash/ShangHao-RiftKit/releases/download/v0.6.0/ShangHao-RiftKit-0.6.0-win64.exe",
  "sha256": "<更新包摘要>",
  "signatureHex": "<Ed25519 签名>",
  "changelog": "本次更新说明"
}
```

签名原文：

- **v2（当前）**：`"{productId}|{version}|{arch}|{artifactName}|{sha256}"`
- **v1（旧）**：`"{version}|{arch}|{artifactName}|{sha256}"`

为什么升级格式：v1 没有产品绑定，一个被换过的清单可以把别的产品的安装包塞进来。
v2 把 `productId` 放进签名原文，客户端再校验它必须等于 `com.shanghao.riftkit`。

**兼容路径**：客户端同时接受 v1 与 v2。发布 v2 时脚本额外产出 `latest-v1.json`，
供仍在使用 0.3.x（只认四字段签名）的用户手动下载升级；0.3.x 无法自动跨到 0.6.0，
这是已知且经过确认的限制。

## 3. 客户端校验

| 检查 | 规则 | 失败处理 |
|---|---|---|
| 协议 | `downloadUrl` 必须 `https://`，不得带用户名/密码 | 拒绝解析 |
| 来源 | 主机必须是 `github.com` / `*.githubusercontent.com` / `releases.shanghao.com` | 拒绝解析 |
| 体积 | 清单 ≤ 256 KiB，安装包 ≤ 256 MiB | 中止 |
| 签名 | Ed25519，公钥为内置固定值 | 拒绝 |
| 产品 | v2 的 `productId` 必须匹配 | 拒绝 |
| 架构 | `arch == "x86_64"` | 拒绝 |
| 版本 | 必须高于当前版本 | 视为已是最新 |
| 兼容 | 当前版本不得低于 `minCompatibleVersion` | 拒绝并提示先升级中间版本 |
| 摘要 | SHA-256 必须逐字节一致 | 拒绝落盘 |

## 4. 下载与暂存

1. 流式读入，累计超过 256 MiB 立即中止
2. 先写 `updates/staged-<ver>.exe.part`，回读校验后再改名为 `.exe`
3. 写 `pending-update.json`（版本 / 路径 / 摘要）
4. 状态切到 `staged`，等待退出或用户点「重启峡谷工具箱」

## 5. 替换：独立辅助进程

主程序**不覆盖自身**。`riftkit-updater.exe` 与主程序同目录，主程序只负责拉起它。

```
riftkit-updater.exe --parent-pid <pid> --source <staged> --target <exe>
                    --sha256 <hash> --version <ver> [--restart] [--log <path>]
```

流程：

1. `OpenProcess(SYNCHRONIZE)` + `WaitForSingleObject` 等父进程退出（最多 120 秒）
2. 校验暂存包摘要；不一致直接放弃，原程序不动
3. 若目标已经是同一摘要（重复触发）→ 清理暂存并成功退出
4. 目标改名为 `*.exe.old` → 复制新文件 → 再算 SHA-256
5. 任一步失败：删掉新文件、把 `.old` 改名回来，退出码 1
6. 成功：删除暂存与 `pending-update.json`；`--restart` 时只启动工具箱自己
7. 全过程写入 `%LOCALAPPDATA%\ShangHao-LoL\updates\updater.log`

安装版被替换后，主程序启动时检测自己是否位于
`%LOCALAPPDATA%\Programs\ShangHao-RiftKit`，并同步卸载项的 `DisplayVersion`。

辅助进程缺失（被杀软删除等）时，主程序启动阶段仍有兜底替换逻辑，
但正常路径不会走到它。

## 6. 自动检查

- 启动 20 秒后首次检查，之后每 6 小时复查
- 失败退避：5 → 10 → 20 → 40 → 80 → 160 分钟（上限 180）
- 检查与下载共用一把互斥锁；宿主 `checkUpdate`、界面按钮、后台定时器不会并发下载
- 只有签名有效且版本更高才会自动下载；下载完成即停止轮询
- 正常退出或用户点「重启峡谷工具箱」时才应用；只有工具箱自己重启

## 7. 发布（可运行步骤）

```powershell
# 本地完整产出并自检（不发网络）
powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1 -SkipBuild -LocalOnly

# 正式发布（需要 gh 登录 + 私钥）
$env:RIFTKIT_SIGNING_KEY = Get-Content .keys\update-signing-key.pem -Raw
powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1
```

产物：安装版首装包、更新包（原始 exe）、便携 zip、`latest.json`、`latest-v1.json`、
`first-install.json`、`public-key.txt`、`SHA256SUMS.txt`。

发布顺序：**先传版本化产物 → 回读校验字节 → 再发布 Release**。
`releases/latest/download/latest.json` 只有在 Release 正式发布后才指向新版本。

## 8. 未实现 / 已知限制

- 增量更新（当前整包替换，约 24 MB）
- Authenticode 代码签名（当前只有 Ed25519 清单签名；Windows 可能仍提示未知发布者）
- 0.3.x 无法自动升级到 0.6.0，只能手动安装首装包
- 断点续传（失败后重新下载整包）
