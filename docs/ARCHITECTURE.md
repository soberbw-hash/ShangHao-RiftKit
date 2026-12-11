# 架构（只写代码里看不出来的部分）

## 拓扑

```
WebView2 (React)  ──invoke/event──  Rust (Tauri)  ──HTTPS 回环──  LCU (国服客户端)
                                          └── SQLite (%LOCALAPPDATA%\ShangHao-LoL\data)
                                          └── 命名管道（宿主 v1 协议）
```

两个窗口共用同一份前端产物：主窗口 `main`，悬浮窗 `?mode=overlay`。

## 唯一调度器

`state::GameStateService` 是唯一轮询与自动化入口：探测 → 快照 → 广播 `riftkit://game-state`。
前端不自己定时查询 LCU；选人阵容由它集中探测后广播 `riftkit://lobby-slots`。

## 关键数据流

1. `probe_live_status`：5 个互不依赖的读请求并发发出（`fan_out5`），按阶段映射会话
2. 会话代次只在「客户端变化 / 账号变化」时推进；四类会话见 `docs/SESSIONS.md`
3. 前端收到快照 → `applyGameState` → 各页面只读 store

## 分层边界

| 层 | 位置 | 规则 |
|---|---|---|
| 领域类型 | `src/types/domain.ts` | 前后端共享形状，字段可空表示「客户端没给」而非 0 |
| 领域逻辑 | `src/features/*` | 纯函数，可单测；不碰 window/tauri |
| 桥接 | `src/services/bridge.ts` | 唯一的 invoke 出口 |
| 状态 | `src/stores/slices/*` | 只做状态与副作用编排 |
| 界面 | `src/pages`, `src/components` | 不写业务计算 |

## 结构性欠账（知情，不假装没有）

- `src-tauri/src/lib.rs` 仍是单文件入口（约 1.3k 行），命令注册与窗口逻辑可再拆
- `game/mod.rs` 混了探测、选人、战绩三件事，后续可按 `probe/`、`scout/`、`history/` 拆
- 悬浮窗与主窗口各自持有 store 实例，靠广播同步；没有共享 worker
