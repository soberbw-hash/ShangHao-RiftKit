# 四类会话与数据一致性

## 四个身份

| 会话 | 字段 | 何时变化 |
|---|---|---|
| Client | `clientSessionId` | 客户端重启 / LCU 重开（端口 + 进程号派生） |
| Account | `accountSessionId` | 换号、登出（真实 puuid） |
| Lobby | `lobbySessionId` | 每场选人（gameId，缺失时用进入选人的令牌） |
| Match | `matchSessionId` | 每场比赛；只在加载/对局/结算暴露 |

`sessionGeneration` 仍保留，但只表示「客户端重启或账号切换」的单调代次，
用于让旧异步结果作废，**不再当作比赛身份**。

拿不到可靠标识时一律 `None`/`null`——绝不用 0 冒充。前端遇到 null 按未知处理
（例如不写同队记录）。

## 为什么拆

旧实现只有一个代次且只在端口变化时递增：
同一个客户端连打十场共用一个值，开黑档案因此只记了第一场；
换号不换端口时代次不变，旧账号的异步结果能覆盖新账号。

## 请求合并

`refresh_once` 不再是「排队跑三次」：每个调用者领一个递增序号，
抢到锁的人先记录「本次探测覆盖到的最大序号」再做 IO；
后续调用者发现已被覆盖就直接复用。另有 350ms 最小间隔，主动刷新可强制绕过。

## 一份阵容

选人阶段 `spawn_loop` 每 3.5s 探测一次双方阵容，指纹（队伍+puuid+英雄+昵称）变化才广播
`riftkit://lobby-slots`。主窗口与悬浮窗都只订阅这一份。离开选人后：加载/对局/结算保留，
回大厅或登录才清空。

## 异步结果校验

所有异步动作在发起时记下 `puuid|sessionGeneration|lobbySessionId` 的指纹
（`src/services/requestContext.ts`），返回时再比一次，不一致直接丢弃。
指纹用 JSON 而非分隔符拼接——属性测试证明了拼接会撞键。

## 跨窗口配置

主题与账号配置只存 Rust/SQLite（`app_settings` 的 `cfg:*`），写入即广播 `riftkit://config`；
localStorage 只是启动缓存。广播会回到发送者，`configStore` 用「应用远端值」标记防回环。

## 数据库隔离

- `match_cache`：`(match_id, region, puuid)`
- `teammate_encounters`：`(account_puuid, match_key, puuid)` 唯一
- `ai_reports`：按 `(account_puuid, match_id)` 建索引

v5 迁移把旧同队表原样改名 `teammate_encounters_legacy` 保留，不删历史数据。
