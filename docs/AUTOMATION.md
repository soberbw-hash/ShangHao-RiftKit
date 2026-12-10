# AUTOMATION.md — 选人自动化与自动播报

本文说明「自动接受 / 自动选人 / 自动禁用 / 选人期自动播报」的真实实现边界，
以及为什么某些操作在客户端侧不可能做到。

## 1. 数据来源与授权

所有操作只通过 LCU 本地接口完成（读取 `lockfile` 得到端口与令牌）：

- 读写选人会话：`/lol-champ-select/v1/session`
- 提交动作：`PATCH /lol-champ-select/v1/session/actions/{id}`
- 预选（悬停）：`PATCH /lol-champ-select/v1/session/my-selection`
- 接受对局：`POST /lol-matchmaking/v1/ready-check/accept`
- 选人聊天：`POST /lol-chat/v1/conversations/{id}/messages`

**不模拟键鼠、不注入进程、不读取游戏内存。**

## 2. 执行时机

`state` 服务是唯一的调度器（1 秒一次的状态轮询）：

| 阶段 | 动作 |
|---|---|
| `ReadyCheck` | `autoAccept` 打开时自动接受 |
| `ChampSelect` | 自动选人 / 自动禁用 / 自动播报 / 大乱斗替补席换人 |
| 其它 | 不动作 |

前置条件（任一不满足都不会执行，并会在「执行状态」里写明原因）：

- 能发现 LCU 凭证（客户端在运行、权限足够）
- `needAdmin == false`
- 对应的开关已打开

## 3. 自动选人 / 自动禁用

1. 只处理 `actorCellId == 自己` 且 `isInProgress == true`、`completed == false` 的动作
2. 候选列表按顺序尝试，跳过已被队友预选或已完成的英雄
3. 先 PATCH `my-selection` 悬停，250ms 后再 PATCH 动作并 `completed: true`
4. 同一局的同一个动作只提交一次（键为 `gameId:actionId:type`），避免每秒重复请求被限流
5. 成功与失败都会写入最近一次执行记录，界面「执行状态」直接展示

如果一直显示「当前不是你的选人/禁用回合」，说明还没轮到你；
显示「候选英雄都已被占用」则去改候选列表。

## 4. 自动播报

- 开关：`autoSendLobbyMsg`（自动化页只有一行「自动播报」+ 开关）
- 内容：前端把当前对局的战力速览交给 Rust（`set_auto_broadcast`），每人一行：
  `2楼｜打野｜▲ 上等马｜盲僧｜胜率 62%｜KDA 4.1/3.2/8.0｜评分 78.9`
- 通道：`POST /lol-chat/v1/conversations/{championSelect}/messages`
  请求体 `{"body": "...", "type": "chat"}`（与 hh-lol-prophet 一致）；
  个别版本不接受 `type`，失败后自动降级为只发 `body`
- 时机：进入 `ChampSelect` 后，每个对局只发一次；没有队友数据时不发空消息
- 确认：发送后回读最近 3 条消息，确认内容真的出现在聊天室，否则当作失败重试（间隔 6 秒）
- 日志：`%LOCALAPPDATA%\ShangHao-LoL\logs\auto-broadcast.log`

## 5. 为什么没有「进游戏后自动发上等马」

进入游戏（`InProgress`）之后，LCU 不再提供聊天写入接口；
游戏内聊天只能靠模拟键盘（输入法、窗口焦点、反作弊）实现，
这与本项目「只用官方接口」的约束冲突，因此**不做**。

可选替代：

- 选人期就把话术发出去（当前实现）
- 对局结束后在结算大厅发送（可后续按需增加）

## 6. 诊断

界面路径：**自动化 → 执行状态**

显示：当前阶段、是否需要管理员、账号名、最近一次动作与原因、最近执行时间。
命令行可用 `scripts/host-probe.ps1` 之外的调试入口读取同一份报告
（`automation_diagnostics` 命令）。

## 7. 已知限制

- 客户端以管理员权限运行时，普通权限的工读取不到凭证 → 需要「以管理员身份重启」
- 国服客户端在选人阶段切换账号或重连时，`gameId` 可能为 0，去重粒度会变粗
- 自动禁用严格避让队友预选，因此候选很少时可能选择「不操作」而不是误禁
