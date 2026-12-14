# 峡谷工具箱接手提示词

请接手 soberbw-hash/ShangHao-RiftKit。用中文沟通。交接基线为 v0.8.10，请先核对本地改动、远端 main 和最新 Release，保护已有工作与用户设置。阅读 AGENTS.md，只查任务相关文件。直接修改真实代码，避免重复审查。UI 保持紧凑、简洁，避免盖住游戏文字。

1. 优先联调上号。Tauri 端见 src-tauri/src/host/mod.rs，前端见 HostLinkPage、useHostContext 和 MatchHistoryPage。上号 3.5.2 可配对和发送主题，尚未提供房间、转录。按 docs/HOST_PROTOCOL.md 在单独授权的上号宿主任务中实现共享、撤回和刷新。不可读取宿主数据库，不可把本地勾选算作用户授权。
2. 战局概览默认每人 30 场，段位并行查。点击双方卡片弹出 PlayerDetailDrawer，RecentMatches 支持单局。expand_player_matches 仅扩展当前公开玩家至 100 场。请实测国服首屏延迟、切换账号和匿名场景。
3. SeaLab 已合并英雄查找和数据筛选，进对局不再停用动画。海斗自动识别看 GameHud、hudBadge、owned 和 hud.rs。局内标签在卡名上方，离开选人清空战绩。实测不同缩放、长说明、重抽、混沌和质变，避免误记候选。BuildLab 和 SeaLab 使用 ARAMKit 16.24 快照，双强化和单强化装备分开统计。参考 ApexLoL 的功能，不声称全部移植。
4. 运行 npm run verify、npm run verify:visual 和 cargo test --manifest-path src-tauri/Cargo.toml --lib。区分模拟、实机和发布状态。新版本仅在用户授权后按 docs/UPDATE_PROTOCOL.md 打包发布，保护签名私钥与配对令牌。
