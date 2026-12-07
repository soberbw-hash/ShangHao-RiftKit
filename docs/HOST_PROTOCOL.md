# HOST_PROTOCOL.md — ShangHao Toolbox Protocol v1

## 1. 传输与安全边界
- **本地传输通道**：Windows Named Pipe `\\.\pipe\ShangHao.Toolbox.LoL.v1`（UTF-8 行分隔 JSON / 长度前缀帧，单消息上限 `1 MiB`）。
- **连接隔离与认证**：
  1. Pipe 创建时限制仅当前 Windows SID 用户访问（`first_pipe_instance` / DACL 保护）。
  2. 握手阶段 `hello` 必须交换 `protocolVersion: "1.0"`、`hostId`、`hostVersion`、`nonce` 与会话配对令牌（由可信安装目录或用户配对生成），防止重放与任意进程冒充。
  3. 明确禁止任意 Shell 执行、任意文件读写、LCU 原始凭证透传、共享数据库路径访问。

## 2. 消息信封（Envelope）
请求：
```json
{
  "protocolVersion": "1.0",
  "requestId": "req-001",
  "type": "request",
  "method": "setTheme",
  "payload": { "theme": "light", "accent": "#4DA3FF" }
}
```
响应：
```json
{
  "protocolVersion": "1.0",
  "requestId": "req-001",
  "type": "response",
  "success": true,
  "result": { "applied": true }
}
```
错误：`{ "success": false, "error": { "code": "UNSUPPORTED_CAPABILITY", "message": "..." } }`。

## 3. 方法清单与访问方向
### 宿主 → 助手（管理控制）
- `hello` / `getVersion` / `getCapabilities` / `getStatus`
- `showWindow` / `hideWindow` / `focusWindow`
- `openPage`（白名单页面 ID 校验）
- `setTheme`（仅校验过的有限 Token：`light` | `dark` | `system` 及合法 hex accent）
- `getUpdateStatus` / `checkUpdate` / `requestUpdate` / `requestShutdown`
- `subscribeEvents` / `unsubscribeEvents`（含 `subscription` 与单调递增 `seq`）

### 助手 → 宿主（按能力协商读取，可撤回授权）
- `getRoomContext`（当前房间名、成员基础昵称与阶段，不含隐私 token）
- `getAuthorizedFriends`（仅已授权可见好友在线状态）
- `getAuthorizedGameStatus` / `publishGameStatus`
- `getAuthorizedRecordingMetadata` / `getAuthorizedTranscript`（仅已授权的录音时间范围与转录文本，绝不触碰原始音频文件或未授权录音）
- `publishGameSessionSummary`

## 4. 错误码标准
`INVALID_MESSAGE` | `PAYLOAD_TOO_LARGE` | `UNAUTHORIZED` | `UNKNOWN_METHOD` | `UNSUPPORTED_CAPABILITY` | `PERMISSION_DENIED` | `RATE_LIMITED` | `TIMEOUT` | `INTERNAL_ERROR`
