# SESSIONS.md — 四类会话与数据一致性

本文说明 RiftKit 如何区分「客户端 / 账号 / 选人 / 比赛」四种身份，以及为什么不能用
一个自增数字代替它们。

## 1. 为什么要拆

v0.7 只有一个 `session_generation`，且只在 LCU 端口变化时递增。由此产生两个真实问题：

- **同一个客户端连打十场，十场共用一个代次** → 开黑档案用代次去重，只记录了第一场；
- **换号不换端口时代次不变** → 上一个账号的异步结果可以覆盖新账号的界面。

## 2. 四个身份

| 会话 | 字段 | 来源 | 何时变化 |
|---|---|---|---|
| ClientSession | `clientSessionId` | LCU 端口 + 客户端进程号 | 客户端重启 / LCU 重开 |
| AccountSession | `accountSessionId` | `current-summoner.puuid` | 换号、登出 |
| LobbySession | `lobbySessionId` | `gameflow.session.gameData.gameId`；缺失时用「进入选人」令牌 | 每场选人 |
| MatchSession | `matchSessionId` | 同上 gameId，仅在加载/对局/结算阶段暴露 | 每场比赛 |

`sessionGeneration` 仍然保留，但它现在表示「客户端重启**或**账号切换」的单调代次，
只用于让旧异步结果作废，不再当作比赛身份。

**拿不到可靠标识时一律返回 `null`**，绝不用 `0` 充当唯一身份。前端遇到 `null`
时按「未知」处理（例如不写同队记录）。

## 3. 请求合并

`GameStateService::refresh_once` 不再只是「用锁排队」：

1. 每个调用者进门先领一个递增序号 `my_seq`；
2. 抢到锁的那位把「本次探测覆盖到的最大序号」写进 `covered_seq`，再去做 IO；
3. 后面进来的调用者发现 `covered_seq >= my_seq`，说明别人的探测已经包含了自己的请求，
   直接复用快照；
4. 另外距上次探测不足 350 ms 也直接复用；
5. 用户点「重新探测」时置 `force_next`，绕过上述两条。

## 4. 阵容数据只有一份

选人阶段队友换英雄不会改变 gameflow 阶段，靠阶段变化触发刷新会漏数据。
现在由 `spawn_loop` 在选人阶段每 3.5 秒集中探测一次双方阵容，指纹（队伍 + puuid +
英雄 + 昵称）变化时才广播 `riftkit://lobby-slots`。主窗口与悬浮窗都只订阅这一份，
不再各自调 LCU。

离开选人后：加载/对局/结算期间保留数据（那正是要看双方战力的时候），回到大厅或
登录界面才清空。

## 5. 异步结果的上下文校验

前端所有异步动作（战绩、同步、阵容、好友）在发起时记下
`puuid | sessionGeneration | lobbySessionId`，返回时再比一次；不一致直接丢弃。
`matchesInFlight` 这类布尔量只防重复调用，防不了跨账号、跨局污染。

## 6. 跨窗口配置

主题与账号配置只存在 Rust/SQLite（`app_settings` 的 `cfg:<name>` 键）：

- 写入：`save_app_config` → 落库 → 广播 `riftkit://config`；
- 读取：窗口启动时 `load_app_config`，先渲染真源值再等增量；
- localStorage 只是启动缓存，不再作为跨窗口的真源；
- 广播会回到发送者，`configStore` 用「应用远端值」标记避免回环写入。

## 7. 数据库隔离

- `match_cache`：`(match_id, region, puuid)` 主键，读取按 puuid + region 过滤；
- `teammate_encounters`：`(account_puuid, match_key, puuid)` 唯一，按账号隔离；
- `ai_reports`：`(account_puuid, match_id)` 建立索引，换账号看不到别人的报告。

迁移到 v5 时旧同队表原样改名为 `teammate_encounters_legacy` 保留，不删除历史数据。
