# 自动化边界

只通过 LCU 本地接口操作，**不模拟键鼠、不注入进程、不读游戏内存**。

## 用到的接口

| 用途 | 接口 |
|---|---|
| 读选人状态 | `GET /lol-champ-select/v1/session` |
| 提交选人/禁用 | `PATCH /lol-champ-select/v1/session/actions/{id}` |
| 预选（悬停） | `PATCH /lol-champ-select/v1/session/my-selection` |
| 接受对局 | `POST /lol-matchmaking/v1/ready-check/accept` |
| 队内聊天 | `POST /lol-chat/v1/conversations/{id}/messages` |

## 执行时机

唯一调度器 `state::GameStateService`（约 0.7s 一轮）：

| 阶段 | 动作 |
|---|---|
| `ReadyCheck` | `autoAccept` 打开时自动接受 |
| `ChampSelect` | 自动选人 / 自动禁用 / 自动播报 / 大乱斗替补换人 |

## 自动播报

- 进选人后发一次，内容为整队战力速览（楼层/位置/档位/英雄/胜率/KDA/评分）
- 请求体带 `type: "chat"`；失败降级只发 `body`；发完回读最近消息确认入列，未出现则 6s 后重试
- 需要队友数据，因此开启播报会自动打开「查询队友段位」；UI 上有显式提示
- 人没齐（<5）不推，避免发出半份战报

## 大乱斗替补

读 `bench` 列表，按候选顺序 1→2→3 依次尝试，每次间隔 `aramSwapDelayMs`，
失败不重试同一英雄，避免刷接口。

## 诊断

日志：`%LOCALAPPDATA%\ShangHao-LoL\logs\auto-broadcast.log`（只记文件，不占界面）。
出问题时先看是「没数据 / 没登录 / 接口拒绝」哪一类。

## 为什么没有「进游戏后自动发」

LCU 在 `InProgress` 阶段不接受聊天写入；模拟键盘属于不合规操作，不做。
