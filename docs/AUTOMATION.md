# 自动化边界

只通过 LCU 本地接口操作，**不模拟键鼠、不注入进程、不读游戏内存**。

## 用到的接口

| 用途 | 接口 |
|---|---|
| 读选人状态 | `GET /lol-champ-select/v1/session` |
| 提交选人/禁用 | `PATCH /lol-champ-select/v1/session/actions/{id}` |
| 手动预选（悬停） | `PATCH /lol-champ-select/v1/session/my-selection` |
| 接受对局 | `POST /lol-matchmaking/v1/ready-check/accept` |
| 队内聊天 | `POST /lol-chat/v1/conversations/{id}/messages` |

## 执行时机

唯一调度器 `state::GameStateService`（约 0.7s 一轮）：

| 阶段 | 动作 |
|---|---|
| `ReadyCheck` | `autoAccept` 打开时自动接受 |
| `ChampSelect` | 自动选人 / 自动禁用 / 自动播报 / 大乱斗替补换人 |

## 自动播报

- 每局选人发送一次。自定义文本留空时，按勾选档位发送当前队伍的公开战绩。暂缺样本时等待下一轮查询，匿名玩家不发送。
- 战报格式为`楼层 位置｜战力 档位｜胜率｜KDA`（不含本局英雄）
- 战力 = 评分整数（0-100）；KDA 只显示 `(K+A)/D`
- 表头标注「RiftKit｜近N场综合」，N 取有效场次的中位数
- 样本取最近 20 场，并按时间衰减加权：6 小时内 1.0、24 小时 0.75、3 天 0.45、更早 0.25
- 请求体带 `type: "chat"`；400/422 时降级只发 `body`。失败间隔 6 秒再试，成功后回读确认，已受理但未回显时不再重发
- 播报联动队友段位查询

## 大乱斗替补

读 `bench` 列表，按 1→2→3 依次尝试，间隔 `aramSwapDelayMs`。已拿到更高顺位时不再向下换人。

## 诊断

日志：`logs\auto-broadcast.log`。选禁见同目录 `auto-pick.log`。

## 为什么进游戏后不发

LCU 在 `InProgress` 阶段不接受聊天写入；模拟键盘不合规，不做。
