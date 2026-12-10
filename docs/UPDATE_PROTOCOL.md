# UPDATE_PROTOCOL.md — 更新协议（v0.4.0 实现）

> 本文描述**当前源码已实现**的更新链路。未实现的环节会明确注明，不用「已预留」掩盖。

## 1. 产品与分发身份

- 产品 ID：`com.shanghao.riftkit`（历史 ID `com.shanghao.lol-assistant` 记录在宿主清单 `legacyProductIds`）
- 平台：Windows x64
- 分发形式：便携版（解压即用）+ 可选 NSIS 安装包

## 2. 清单格式

JSON，直接放在更新源 URL 上（强制 HTTPS）：

```json
{
  "version": "0.5.0",
  "minCompatibleVersion": "0.4.0",
  "arch": "x86_64",
  "artifactName": "ShangHao-RiftKit-0.5.0-win64.exe",
  "downloadUrl": "https://example.com/ShangHao-RiftKit-0.5.0-win64.exe",
  "sha256": "<安装包摘要>",
  "signatureHex": "<Ed25519 签名>",
  "changelog": "本次更新说明"
}
```

签名原文：`"{version}|{arch}|{artifactName}|{sha256}"`，Ed25519，公钥为 32 字节 hex。

## 3. 客户端流程

| 阶段 | 行为 | 失败处理 |
|---|---|---|
| 检查 | GET 清单（20s 超时，≤256 KiB），**先验签**再比较版本 | 记录 `failed` 与原因，不写入任何文件 |
| 可用 | 版本必须大于当前版本（防降级） | 同版本 / 更低版本视为「已是最新」 |
| 下载 | 流式读入，累计超过 256 MiB 立即中止 | 中止并保留原程序 |
| 校验 | SHA-256 + 验签 + 架构 + 路径安全 | 任何一个不过都不落盘 |
| 暂存 | 写 `updates/staged-<ver>.exe`，回读再校验一次 | 回读不一致直接删除 |
| 标记 | 写 `pending-update.json`（版本 / 路径 / 摘要） | 写失败则清理暂存文件 |
| 应用 | **下次启动**时执行替换 | 见下 |

## 4. 替换与回滚

Windows 不能覆盖正在运行的 exe，所以：

1. 启动时（拿到单实例锁之后、初始化数据库之前）读 `pending-update.json`
2. 重新校验暂存文件摘要
3. 当前 exe → 重命名为 `shanghao-lol.exe.old`
4. 复制暂存文件到原路径，校验体积一致
5. 成功：删暂存与标记，`.old` 保留一个周期；失败：把 `.old` 改名回来

最坏情况是「本次仍运行旧版本」，不会出现「程序消失」。下次启动若无标记，顺带清理 `.old`。

## 5. 密钥与配置

- 更新源 URL 与公钥由 `update_configure` 写入 `app_settings`（`update_feed_url` / `update_public_key`）
- **两者缺一，更新服务直接拒绝工作**并给出原因：不在没有发布者签名的前提下做自动更新
- 生产公钥尚未配置，因此默认状态是「自动更新不可用」，而不是「假装已更新」

## 6. 与宿主协议对接

| 方法 | 行为 |
|---|---|
| `getUpdateStatus` | 返回真实状态（phase / 版本 / 签名是否已验证 / 消息） |
| `checkUpdate` | 启动后台检查，本次返回 `{started:true, status}` |
| `requestUpdate` | 仅当状态为 `staged` 时返回 `restartRequired:true`；否则 `UPDATE_NOT_STAGED` + 原因 |

## 7. 自己发布一次更新（可运行步骤）

```powershell
# 1. 构建并打包（生成 exe 与便携 zip）
pnpm run rebuild

# 2. 生成签名清单（首次会在 .keys/update-signing-key.pem 生成私钥，务必自行备份）
node scripts/sign-update.mjs --exe "release/ShangHao-RiftKit-便携版/上号-峡谷工具箱.exe" `
     --version 0.4.1 --url https://你的域名/ShangHao-RiftKit-0.4.1.exe --out release

# 3. 把 release/latest.json 与 release/ShangHao-RiftKit-0.4.1.exe 上传到该 HTTPS 目录

# 4. 应用内「设置 → 关于」展开「更新源配置」，
#    填清单地址与终端打印的 publicKeyHex，保存后再点「检查更新」
```

清单地址必须指向 `latest.json`；安装包地址必须与清单里的 `downloadUrl` 一致，否则下载会 404。

私钥文件已被 `.gitignore` 的 `*.pem` 规则排除，不要提交，也不要跨机器混用。

## 8. 未实现

- 增量更新（当前是整包替换）
- 安装版（NSIS）的静默升级：便携版替换逻辑不适用于已安装程序的卸载项
- 生产签名材料的私钥分发流程
