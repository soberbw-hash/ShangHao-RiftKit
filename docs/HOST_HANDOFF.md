# 上号接入材料（峡谷工具箱 v0.6.0）

> 给上号主程序用的**正式材料**。所有值都来自本次实际构建产物，不是示例。
> 摘要会随每次发版变化，以 Release 里的 `SHA256SUMS.txt` 为准。

## 1. 身份

| 项 | 值 |
|---|---|
| productId | `com.shanghao.riftkit` |
| 显示名 | 上号 · 峡谷工具箱 |
| 宿主 hostId | `com.shanghao.desktop` |
| 协议 | `1.0`（min `1.0` / max `1.0`） |
| 管道 | `\\.\pipe\ShangHao.Toolbox.LoL.v1` |
| 安装形态 | 每用户 NSIS，无需管理员 |

## 2. 首装

| 项 | 值 |
|---|---|
| 安装包资产名 | `ShangHao-RiftKit-0.6.0-x64-setup.exe` |
| 安装包摘要（当前构建） | `1c8e45346d7b1b77a9b24d088875e2d954723636d8338e2030ed358c01311899` |
| 首装清单 | `https://github.com/soberbw-hash/ShangHao-RiftKit/releases/download/v0.6.0/first-install.json` |
| 安装位置 | `%LOCALAPPDATA%\Programs\ShangHao-RiftKit` |
| 入口 | `%LOCALAPPDATA%\Programs\ShangHao-RiftKit\ShangHao-RiftKit.exe` |
| 静默安装 | `ShangHao-RiftKit-<ver>-x64-setup.exe /S` |
| 卸载 | 同目录 `Uninstall.exe`，或 `HKCU\...\Uninstall\ShangHaoRiftKit` |

首装包校验流程（建议）：

1. 下载 `first-install.json`（≤ 256 KiB），用固定公钥验证 `signatureHex`
2. 签名原文：`com.shanghao.riftkit|{version}|x86_64|{artifactName}|{sha256}`
3. `version` 必须等于期望版本；`productId` 必须等于 `com.shanghao.riftkit`；`arch` 必须是 `x86_64`
4. 下载安装包，校验 SHA-256 与清单一致
5. 再执行 `/S` 静默安装

> 当前上号侧的本地入口只允许首次安装**已验证的 v0.3.0 官方发行包**；
> 接入 v0.6.0 需要把上面的清单地址与公钥登记为可信来源。

## 3. 固定公钥

```
a7f8fb0bf4944bef92e869884d04f138aa6bb8297f9986eb8f7fd446cf1dec8b
```

Ed25519，32 字节 hex。私钥只在发布环境 Secret（`RIFTKIT_SIGNING_KEY`）。

## 4. 更新

| 项 | 值 |
|---|---|
| 稳定清单 | `https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest/download/latest.json` |
| 更新包资产名 | `ShangHao-RiftKit-<ver>-win64.exe`（原始 exe，不是安装器） |
| 更新包摘要（0.6.0） | `01ad6a401c175a8a64f91947ab137a881812d6f50133dcb8964f3c8137627bb5` |
| 更新方式 | 工具内自动检查、下载、暂存；退出或用户点「重启峡谷工具箱」后由 `riftkit-updater.exe` 替换 |
| 上号需要做的 | 只调用 `getUpdateStatus` / `checkUpdate`，**不需要**按工具版本重发 |

上号不需要自己下载工具更新包：工具自己完成校验、替换与重启。

## 5. 启动与窗口

1. 优先读取 `HKCU\Software\ShangHao-RiftKit\InstallDir`，没有则用默认安装目录
2. 若入口不存在 → 走首装
3. 存在 → `ShellExecute` 启动 `ShangHao-RiftKit.exe`
4. 工具已运行时，第二个进程会激活已有窗口后退出，不会出现两个实例
5. 启动后通过管道 `hello` 握手，再 `setTheme { theme: "light" | "dark" }` 同步主题

## 6. 授权边界

当前联动**只使用**：窗口、主题、版本、更新。

房间名、好友资料、录音、转录、游戏账号数据都需要在上号一侧单独、明确授权，
工具侧对应能力当前一律返回未授权，不会产生任何数据。

禁止：共享数据库、传递 LCU 凭证、传递发布私钥。
