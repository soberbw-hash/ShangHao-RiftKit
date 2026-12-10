# ARCHITECTURE.md — 系统架构（v0.4.0）

> 本文件描述**当前源码的真实结构**。尚未实现的能力会明确标注，不做「已预留」式描述。

## 1. 运行拓扑

单个 Windows x64 可执行程序（Tauri 2 + WebView2 + Rust），三类进程内角色：

1. **主窗口**（`main`）：完整工作区界面。
2. **悬浮窗**（`overlay`）：独立 WebView，展示当前对局信息，不拥有管理权限。
3. **后台服务**：与主进程同生命周期，负责游戏状态、自动化、宿主协议、数据库。

数据目录：`%LOCALAPPDATA%\ShangHao-LoL\`

- `data/shanghao_lol.db` — SQLite（WAL）
- `vault/` — DPAPI 加密的凭据
- `backups/` — 客户端配置快照
- `host_pairing_token.txt` — 宿主配对令牌（当前 Windows 用户可读）

## 2. Rust 模块职责

| 模块 | 职责 | 备注 |
|---|---|---|
| `state/` | **单一游戏状态真源**：自适应轮询、会话代次、版本号、事件广播（`riftkit://game-state`） | v0.4.0 新增 |
| `game/` | LCU 会话编排与阶段映射 | 已按职责拆为 `discovery.rs`（安装发现/凭证）、`process.rs`（进程扫描/探测）、`transport.rs`（回环请求）、`matches.rs`（战绩解析） |
| `features/` | 自动化规则、准备确认、选人 tick、符文/召唤师技能写入 | 由 `state` 循环驱动 |
| `database/` | SQLite 连接、迁移、战绩缓存（按 puuid 隔离）、设置、笔记 | |
| `host/` | Named Pipe 服务端：配对令牌握手、长度限制、超时、真实命令执行 | v0.4.0 重写 |
| `ai/` | Endpoint 校验（URL 解析）、OpenAI 兼容调用 | |
| `security/` | DPAPI 加解密、脱敏、路径边界校验 | |
| `backup/` | 客户端配置文件备份与恢复 | |
| `updater/` | 检查 / 下载 / 验签 / 暂存 / 下次启动替换与回滚；更新前快照 | 未配置生产公钥，默认关闭 |
| `performance/` | 历史遗留采样与可逆优化事务 | 仅保留旧版本数据回滚 |
| `core/` | 应用路径解析 | |

**命令层（`lib.rs`）只做**：接收参数 → 调用服务 → 返回结构。业务逻辑不下沉到命令里。

## 3. 游戏状态数据流

```
LCU (127.0.0.1)
   ↑ 单次探测（单飞）
GameStateService ── snapshot(version, sessionId) ── event: riftkit://game-state
   │                                                     │
   ├─ 主窗口：订阅事件 + 首屏读快照                        ├─ 悬浮窗：订阅同一事件
   └─ 自动化调度（ready-check / champ-select）             └─ 宿主 getStatus
```

约束（v0.4.0 起）：

- 前端**不再**用 `setInterval` 轮询 LCU；窗口隐藏时不发起请求。
- 快照带单调递增 `version`，前端丢弃乱序到达的旧事件。
- 轮询间隔集中在 `state::poll_interval`，按阶段自适应（选人 700ms / 局内 5s / 未启动 3s）。
- `sessionId` 变化即代表客户端重启或换号，旧异步结果一律丢弃。

## 4. 配置与功能开关

- **`prophetConfig`** 是自动化配置的唯一真源（自动接受 / 选人 / 禁用 / 大乱斗 / 战报）。
- **`featureState.ts`** 是开关的唯一读写入口：`auto.*` 读写 `prophetConfig`，其余读写 `featureToggles`。
- 「全部关闭」「套用预设」「恢复默认」「导入配置」都走同一入口，并立即把结果推给 Rust（`syncAutomationRules`）。
- 导入配置会强制把 `requiresConfirmationToEnable` 的功能压回关闭，包括 `prophetConfig` 中的自动化字段。

## 5. 数据隔离

- 战绩表 `match_cache` 以 `puuid` 为隔离键，可选 `(region, puuid)`。
- 查询空身份时返回空集，**不会**退化成「全部账号」。
- 战绩 TTL 缓存 Key = `puuid#limit`，避免小范围结果被当作完整结果。
- 未连接客户端时回退到「上次使用的账号」（`app_settings.last_identity_puuid`）。

## 6. 宿主协议（ShangHao Toolbox Protocol v1）

- 传输：Windows Named Pipe `\\.\pipe\ShangHao.Toolbox.LoL.v1`
- 首个请求必须是 `hello` 且携带 `pairingToken`；否则返回 `UNAUTHORIZED` 并断开，且不计入「已连接」。
- 单条消息在读取过程中即受限（1 MiB），超限直接断开，不会先读满内存。
- 未认证 20s、已认证空闲 300s 自动断开；同时最多 4 个连接。
- 已实现真实执行：`showWindow` / `hideWindow` / `focusWindow` / `openPage` / `setTheme` / `getStatus` / `requestShutdown`。
- 事件订阅已实现：连接内调用 `subscribeEvents` 后，状态变化以 `type: "event", event: "game-state"` 推送；断开自动退订。
- 未实现并如实报错：`checkUpdate` / `getUpdateStatus` / `requestUpdate`（`UPDATE_NOT_CONFIGURED`）。
- 配对令牌位于 `host_pairing_token.txt`；测试宿主读取同一文件即可完成握手。

## 7. 前端结构

- `src/app/App.tsx`：初始化订阅 → 拉快照 → 阶段切换按需拉取。
- `src/stores/slices/`：`ui`（导航/主题）、`lcu`（状态快照）、`automation`（配置与开关）、`scout`（战绩/战局）、`squad`（宿主）。
- `src/features/growth/profile.ts`：六维成长画像的纯函数实现，全部由本地对局计算。
- `src/design-system/`：Token、组件、材质规则（玻璃只用于窗口边缘）。

## 8. 已知结构性欠账

- `game/mod.rs` 仍有约 1700 行，混合探测、HTTP、解析、缓存；下一步应按「安装发现 / 进程检测 / 会话 / 传输 / 解析」拆包。
- `AppRuntime` 是单一聚合状态，尚未拆成独立服务注册表。
- 单实例机制未实现（Windows 用户级互斥量未接入）。
- 数据包仍是编译期内置，未做运行时热更新（见 KNOWN_LIMITATIONS）。
