# UPDATE_PROTOCOL.md — 独立更新协议（v2）

> 本文描述**当前源码已实现**的更新链路。未实现的环节会明确注明，不用「已预留」掩盖。

## 1. 分发身份

- 产品 ID：`com.shanghao.riftkit`（历史 ID `com.shanghao.lol-assistant` 记录在宿主清单 `legacyProductIds`）
- 平台：Windows x64
- 分发形式：便携版（解压即用）+ 每用户 NSIS 安装版
- 稳定清单入口：`https://github.com/soberbw/ShangHao-RiftKit/releases/latest/download/latest.json`
- 内置公钥（Ed25519，32 字节 hex）：
  `a7f8fb0bf4944bef92e869884d04f138aa6bb8297f9986eb8f7fd446cf1dec8b`

清单地址与公钥编译进正式版（`updater/service.rs` 的 `DEFAULT_FEED_URL` /
`DEFAULT_PUBLIC_KEY_HEX`）；私钥只在发布环境 `RIFTKIT_SIGNING_KEY` 或 `.keys/update-signing-key.pem`。

## 2. 清单格式

```json
{
  "schemaVersion": 2,
  "productId": "com.shanghao.riftkit",
  "version": "0.6.0",
  "minCompatibleVersion": "0.5.0",
  "arch": "x86_64",
  "artifactName": "ShangHao-RiftKit-0.6.0-win64.exe",
  "downloadUrl": "https://github.com/soberbw/ShangHao-RiftKit/releases/download/v0.6.0/ShangHao-RiftKit-0.6.0-win64.exe",
  "sha256": "<更新包摘要>",
  "signatureHex": "<Ed25519 签名>",
  "changelog": "本次更新说明"
}
```

签名原文：

- **v2（当前）**：`"{productId}|{version}|{arch}|{artifactName}|{sha256}"`
- **v1（旧）**：`"{version}|{arch}|{artifactName}|{sha256}"`

v2 把 `productId` 纳入签名原文（须等于 `com.shanghao.riftkit`），防止清单被换成别的产品。
客户端同时接受 v1/v2；发布时另出 `latest-v1.json` 供 0.3.x 手动升级（见 §8）。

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
3. 写 `pending-update.json`（版本 / 路径 / 摘要 / 已验签清单原文）
4. 清理 `updates/` 中不再被引用的旧 `staged-*.exe(.part)`
5. 状态切到 `staged`，等待退出、空闲静默重启或用户点「立即重启更新」

## 5. 替换：独立辅助进程

主程序**不覆盖自身**。`riftkit-updater.exe` 与主程序同目录，主程序只负责拉起它。

```
riftkit-updater.exe --parent-pid <pid> --source <staged> --target <exe>
                    --sha256 <hash> --version <ver> [--restart] [--silent] [--log <path>]
```

路径约束（`validate_update_paths`）：目标名只能是 `ShangHao-RiftKit.exe` 或
`shanghao-lol.exe` 且与辅助进程同目录；暂存包须在 `ShangHao-LoL\updates\` 下且不含 `..`。

流程：校验路径与 marker 里的清单签名/版本/摘要 → 等父进程退出（最多 120 秒）→
校验暂存包摘要 → 已是同摘要则清理退出 → 目标改名 `*.exe.old`、复制新文件、再算 SHA-256 →
任一步失败删新文件并把 `.old` 改回 → 成功后清理暂存与 marker；
`--restart` 时只启动工具箱自己（`--silent` 给新进程传 `--silent` 只驻留托盘；
启动失败重试一次）。日志写入 `%LOCALAPPDATA%\ShangHao-LoL\updates\updater.log`。

安装版被替换后，主程序启动时若位于 `%LOCALAPPDATA%\Programs\ShangHao-RiftKit`
会同步卸载项的 `DisplayVersion`。辅助进程缺失时，启动阶段兜底替换（重新验签 →
校验摘要 → 改名旧程序 → 复制新程序 → 体积校验失败回滚），本轮不再检查更新；
验签失败的坏标记连带暂存包一并清理。

## 6. 自动检查与无感应用

- 启动 20 秒后首次检查，之后每 6 小时复查；排队/选人/加载/对局/重连阶段不检查不下载
- 失败退避 5→10→20→40→80→160 分钟（上限 180）；检查与下载同一把互斥锁
- 只有签名有效且版本更高才自动下载；暂存后停止轮询
- 应用时机（全程无弹窗）：
  1. **空闲静默重启**：主窗口在托盘、客户端处于未启动/登录/大厅/结算，且连续 60 秒
     → 辅助进程替换后 `--silent` 拉起新进程（只驻留托盘，不抢焦点）
  2. **正常退出**：`shutdown_app` / `ExitRequested` / `Exit` 三处幂等拉起辅助进程
     （不重启，下次打开即新版）
  3. **手动**：关于页或宿主 `requestUpdate` 的「立即重启更新」（显示主窗口重启）

## 7. 发布（可运行步骤）

```powershell
# 本地完整产出并自检（不发网络）
powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1 -SkipBuild -LocalOnly

# 正式发布（需要 gh 登录 + 私钥）
$env:RIFTKIT_SIGNING_KEY = Get-Content .keys\update-signing-key.pem -Raw
powershell -ExecutionPolicy Bypass -File scripts\publish-release.ps1
```

产物：首装包、更新包（原始 exe）、便携 zip、`latest.json`、`latest-v1.json`、
`first-install.json`、`public-key.txt`、`SHA256SUMS.txt`。
顺序：**先传版本化产物 → 回读校验字节 → 再发布 Release**（`latest.json` 随 Release 生效）。

## 8. 未实现 / 已知限制

- 增量更新（当前整包替换，约 10 MB）
- Authenticode 代码签名（当前只有 Ed25519 清单签名；Windows 可能仍提示未知发布者）
- 0.3.x 无法自动升级到 0.6.0，只能手动安装首装包
- 断点续传（失败后重新下载整包）
