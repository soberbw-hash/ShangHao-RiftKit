# DATA_SOURCES.md — 数据源与口径说明

每条业务数据必须携带统一元信息：`source`（来源）、`region`（大区/地区）、`patch`（游戏版本）、`sampleSize`（样本量，如有）、`updatedAt`（更新时间）、`authorization`（授权范围）、`ttlSeconds`（缓存 TTL）、`isStale`（是否过期）。

| 数据域 | 主数据源 | 备用 / 静态数据源 | 缓存与 TTL | 缺失/拒绝处理 |
| --- | --- | --- | --- | --- |
| 游戏安装与客户端状态 | 本地文件系统检测 + 用户指定路径 + `LeagueClientUx` lockfile（仅内存短期会话） | 手动配置大区与路径 | 内存实时状态机，退避重连 | 未安装/未启动时显示明确引导，不报系统错误 |
| 英雄 / 装备 / 符文 / 皮肤元数据 | Riot Data Dragon (`ddragon.leagueoflegends.com`) / CommunityDragon (`raw.communitydragon.org`) 公开静态清单 | 内置离线核心英雄/装备/符文知识库快照（标注版本号与快照日期） | SQLite 本地元数据表，TTL 7 天 | 离线时回退内置静态快照并标注“离线快照” |
| 个人战绩与对局详情 | 国服客户端已授权接口（实机连接时写入 SQLite 本地缓存） | 无实机连接时仅读取历史真实已缓存记录或本地演示沙盒（显式标注 `[演示样本]`） | SQLite 持久化 + LRU 上限（默认保留最近 2000 场） | 隐私/无数据单独归类“暂无数据/受隐私保护”，绝不评定“下等马” |
| 特殊模式与海克斯强化 | CommunityDragon 强化/模式公开资料 + 内置国服常见大乱斗/海斗/斗魂修正百科 | 手动查询与个人历史记录 | SQLite 缓存，TTL 7 天 | 禁止对局实时胜率外挂推荐，仅展示公开静态机制与个人记录 |
| 官方资讯与赛事 | 英雄联盟国服官网公告 (`lol.qq.com`) / 官方赛事公开接口（需用户主动启用联网刷新） | 离线提示与本地收藏夹 | SQLite 缓存，TTL 30 分钟 | 联网失败或未启用时显示“暂未刷新/离线” |
| 性能与网络指标 | Windows 官方 API（`sysinfo` / Win32 Memory & Process / Power Scheme / Ping ICMP 明确目标） | 设备传感器不可用时显式标注 `N/A（传感器未暴露）` | 环形内存缓冲 + SQLite 采样摘要 | 普通公网 ping 显式标注“本地网络参考，非腾讯游戏服真实延迟” |
| 宿主联动上下文 | `ShangHao Toolbox Protocol v1` Named Pipe | 独立运行模式自动隐藏/降级联动入口 | 内存会话态 | 宿主未运行时不模拟假房间成员 |
