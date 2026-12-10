# HOST_PROTOCOL.md — 上号 ↔ 峡谷工具箱 本地协议 v1

> 本文描述**当前源码已实现**的行为，字段名与 `src-tauri/src/host/mod.rs`、
> `packages/host-sdk/src/index.ts` 保持一致。未实现的能力不会写进能力列表。

## 1. 身份与安装位置

| 项 | 值 |
|---|---|
| 产品 ID | `com.shanghao.riftkit` |
| 显示名 | 上号 · 峡谷工具箱（ShangHao RiftKit） |
| 宿主 ID | `com.shanghao.desktop` |
| 安装目录 | `%LOCALAPPDATA%\Programs\ShangHao-RiftKit`（每用户，不需要管理员） |
| 安装入口 | `%LOCALAPPDATA%\Programs\ShangHao-RiftKit\ShangHao-RiftKit.exe` |
| 便携版 | 任意目录，入口文件名由解压决定；与安装版共用同一份用户数据 |
| 用户数据 | `%LOCALAPPDATA%\ShangHao-LoL`（数据库、设置、战绩缓存、配对令牌） |
| 卸载项 | `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\ShangHaoRiftKit` |
| 更新清单 | `https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest/download/latest.json` |

安装版与便携版**是同一个程序**：单实例互斥量 `Local\ShangHaoRiftKit.SingleInstance.v1`
由先启动的实例持有。宿主拉起已安装版本时，如果工具已经在运行，新进程只做一件事：
`EnumWindows` 找到标题含「峡谷工具箱」的窗口，`ShowWindow(SW_RESTORE)` + `SetForegroundWindow`，然后退出。

## 2. 传输与安全边界

- **通道**：Windows Named Pipe `\\.\pipe\ShangHao.Toolbox.LoL.v1`
- **编码**：UTF-8，行分隔 JSON（`\n`），单条消息上限 `1 MiB`
- **并发**：最多 4 个连接；未认证连接 20 秒超时，已认证空闲 5 分钟断开
- **配对令牌**：`%LOCALAPPDATA%\ShangHao-LoL\host_pairing_token.txt`
  - 固定 **48 个十六进制字符**（24 字节随机数）
  - 进程启动最早期写入（早于管道监听），先写临时文件再原子改名
  - 文件 ACL 只保留当前用户，断开继承（不含 Users / Everyone）
  - 已存在且合法的令牌不会被轮换，已配对的宿主继续可用
  - 权限收紧失败不会阻断启动，但会在日志中记录
- **禁止**：任意 Shell 执行、任意文件读写、LCU 原始凭证透传、共享数据库路径

## 3. 握手

连接建立后的**第一个请求**必须是 `hello`，否则立即断开且不计入「已连接」。

请求：
```json
{
  "protocolVersion": "1.0",
  "requestId": "req-001",
  "type": "request",
  "method": "hello",
  "payload": {
    "hostId": "com.shanghao.desktop",
    "hostVersion": "3.5.1",
    "nonce": "7f3c...",
    "pairingToken": "<48 位十六进制>"
  }
}
```

成功响应：
```json
{
  "protocolVersion": "1.0",
  "requestId": "req-001",
  "type": "response",
  "success": true,
  "result": {
    "productId": "com.shanghao.riftkit",
    "appVersion": "0.6.0",
    "protocolVersion": "1.0",
    "protocolRange": { "min": "1.0", "max": "1.0" },
    "hostId": "com.shanghao.desktop",
    "standalone": false,
    "capabilities": ["hello", "showWindow", "focusWindow", "setTheme", "..."]
  }
}
```

失败：`UNAUTHORIZED`（令牌不符）或 `INVALID_MESSAGE`（协议版本不符）。令牌错误时连接直接关闭。

`negotiation` 约定：宿主只应调用 `capabilities` 里出现的方 法；工具在未来版本新增可选能力时，
旧宿主不需要重发协议版本，按能力列表降级即可。

## 4. 方法清单

### 宿主 → 工具（本条实现）

| 方法 | 行为 | 备注 |
|---|---|---|
| `hello` | 认证并返回身份、版本、能力 | 必须携带配对令牌 |
| `getVersion` | `{ version }` | 不触发 IO |
| `getCapabilities` | `{ capabilities }` | 与 `hello` 一致 |
| `getStatus` | 运行状态、是否独立运行、游戏阶段快照 | 需要运行中的应用上下文 |
| `showWindow` / `hideWindow` / `focusWindow` | 真实窗口操作 | 主窗口 label = `main` |
| `openPage` | 跳转到白名单页面 | 非法 pageId 返回 `PERMISSION_DENIED` |
| `setTheme` | 切换 light / dark / system，可带 6 位 hex accent | 只影响工具箱自身 |
| `getUpdateStatus` | 返回真实更新阶段 | 见下表 |
| `checkUpdate` | 启动「检查 → 下载暂存」同一套流程 | 异步执行，本次返回 `{started:true,status}` |
| `requestUpdate` | 已暂存时启动辅助进程并退出重启 | 未暂存返回 `UPDATE_NOT_STAGED` |
| `subscribeEvents` / `unsubscribeEvents` | 连接级事件订阅 | 必须在这条连接里调用 |
| `requestShutdown` | 统一退出流程（回滚临时优化后退出） | — |

页面白名单（与 `NavPageId` 一致）：
`prophet` `autoRules` `matches` `players` `analysis` `squad` `automation` `guides`
`specialModes` `tools` `personalization` `collection` `aiCoach` `funTraining`
`squadArchive` `hostLink` `featureManager` `settings` `about`

### 工具 → 宿主（按授权读取）

`getRoomContext`、`getAuthorizedFriends`、`getAuthorizedGameStatus`、`publishGameStatus`、
`getAuthorizedRecordingMetadata`、`getAuthorizedTranscript`、`publishGameSessionSummary`。

这些能力**当前一律未授权**：房间名、好友资料、录音、转录、游戏账号数据都须由用户在
上号一侧单独明确授权后才会产生数据。当前联动只使用窗口、主题、版本与更新四项。

## 5. 事件

`subscribeEvents` 成功后，连接会收到：
```json
{
  "protocolVersion": "1.0",
  "type": "event",
  "event": "game-state",
  "subscription": "default",
  "seq": 12,
  "payload": { "sessionId": 3, "version": 42, "status": { "phase": "champ-select" } }
}
```
事件积压时旧值会被丢弃（不阻塞状态服务），`seq` 单调递增供宿主判断是否跳号。

## 6. 更新状态语义

| phase | 含义 |
|---|---|
| `idle` | 尚未检查 |
| `checking` | 正在拉取并验签清单 |
| `available` | 有更高版本，签名有效 |
| `downloading` | 正在下载并校验 |
| `staged` | 已下载、验签、摘要一致，等待退出或重启 |
| `failed` | 失败，`message` 给出真实原因（断网、签名不符、限流等） |

宿主不需要按工具版本重发；`getUpdateStatus` 与 `checkUpdate` 的协议保持稳定。

## 7. 打开方式与主题

- 上号打开工具箱时传入 `setTheme { theme }`（`light` / `dark`），工具箱即时切换
- 单独启动时使用工具自己的主题设置，上号不会覆盖
- 宿主断开后主题保持最后一次设置，不闪回

## 8. 错误码

`INVALID_MESSAGE` | `PAYLOAD_TOO_LARGE` | `UNAUTHORIZED` | `UNKNOWN_METHOD` |
`UNSUPPORTED_CAPABILITY` | `PERMISSION_DENIED` | `RATE_LIMITED` | `TIMEOUT` | `INTERNAL_ERROR`

实现特有：`NO_RUNTIME`（缺少应用上下文，如单元测试）、`WINDOW_UNAVAILABLE`、
`WINDOW_OPERATION_FAILED`、`NAVIGATE_FAILED`、`THEME_FAILED`、`UPDATE_NOT_CONFIGURED`、
`UPDATE_NOT_STAGED`、`UPDATE_APPLY_FAILED`。
