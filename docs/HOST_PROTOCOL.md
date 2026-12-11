# 宿主协议 v1（线上契约）

> 字段与 `src-tauri/src/host/mod.rs`、`packages/host-sdk/src/index.ts` 一一对应。
> 只写已实现的能力；未授权能力不会出现在 `capabilities` 里。

## 身份与位置

| 项 | 值 |
|---|---|
| 产品 ID | `com.shanghao.riftkit` |
| 宿主 ID | `com.shanghao.desktop` |
| 安装 | `%LOCALAPPDATA%\Programs\ShangHao-RiftKit\ShangHao-RiftKit.exe`（每用户，免管理员） |
| 用户数据 | `%LOCALAPPDATA%\ShangHao-LoL` |
| 更新清单 | `.../releases/latest/download/latest.json` |

安装版与便携版是同一个程序；单实例互斥量 `Local\ShangHaoRiftKit.SingleInstance.v1`。
已在运行时，宿主拉起的新进程只做 `ShowWindow(SW_RESTORE)` + `SetForegroundWindow` 后退出。

## 通道与安全

- 命名管道 `\\.\pipe\ShangHao.Toolbox.LoL.v1`，UTF-8 行分隔 JSON，单条 ≤ 1 MiB
- 最多 4 连接；未认证 20s 超时，已认证空闲 5min 断开
- 配对令牌：`%LOCALAPPDATA%\ShangHao-LoL\host_pairing_token.txt`，48 位十六进制
  - 启动最早期写入（早于管道监听），临时文件 + 原子改名，ACL 仅当前用户
  - 合法令牌不轮换；收紧 ACL 失败只记日志，不阻断启动
- 不提供：任意 Shell、任意文件读写、LCU 原始凭证透传

## 握手

首个请求必须是 `hello`，否则断开。

```json
{ "protocolVersion": "1.0", "requestId": "req-001", "type": "request", "method": "hello",
  "payload": { "hostId": "com.shanghao.desktop", "hostVersion": "3.5.1",
               "nonce": "7f3c...", "pairingToken": "<48 位十六进制>" } }
```

成功返回：`productId` `appVersion` `protocolVersion` `protocolRange{min,max}`
`hostId` `standalone` `capabilities[]`。
失败：`UNAUTHORIZED`（令牌不符，连接随即关闭）/ `INVALID_MESSAGE`（版本不符）。

宿主只调用 `capabilities` 中出现的方法；新增能力靠能力列表协商，不重发协议版本。

## 方法

宿主 → 工具：`hello` `getVersion` `getCapabilities` `getStatus`
`showWindow` `hideWindow` `focusWindow`（主窗口 label = `main`）
`openPage`（白名单外返回 `PERMISSION_DENIED`）`setTheme`（light/dark/system + 6 位 hex）
`getUpdateStatus` `checkUpdate` `requestUpdate`（未暂存返回 `UPDATE_NOT_STAGED`）
`subscribeEvents` `unsubscribeEvents`（连接级）`requestShutdown`（统一退出，先回滚优化）。

工具 → 宿主：`getRoomContext` `getAuthorizedFriends` `getAuthorizedGameStatus`
`publishGameStatus` `getAuthorizedRecordingMetadata` `getAuthorizedTranscript`
`publishGameSessionSummary`。
**当前一律未授权**——房间、好友、录音、转录都要用户在上号侧单独授权。

## 事件

```json
{ "protocolVersion": "1.0", "type": "event", "event": "game-state",
  "subscription": "default", "seq": 12,
  "payload": { "sessionId": 3, "version": 42, "status": { "phase": "champ-select" } } }
```

`seq` 单调递增；跳号表示积压时丢过旧值（不阻塞状态服务）。

## 更新状态

`idle` / `checking` / `available` / `downloading` / `staged` / `failed`（带 message）。

## 错误码

`UNAUTHORIZED` `INVALID_MESSAGE` `UNSUPPORTED_METHOD` `PERMISSION_DENIED`
`UPDATE_NOT_STAGED` `INTERNAL`。错误响应带 `message`，不泄露本地路径。
