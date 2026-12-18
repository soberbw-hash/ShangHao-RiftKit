# DATA_SOURCES.md — 数据源与口径说明

每条业务数据必须携带统一元信息：`source`（来源）、`region`（CN/KR/GLOBAL/MIXED/UNKNOWN）、`patch`、`mode`、`role`、`rankTier`、`sampleSize`、`sampleUnit`、`updatedAt`/`collectedAt`、`authorization`、`ttlSeconds`、`isStale`、`status`。来源状态分五级：可信 / 正常 / 待核验（降权并提示）/ 异常（不作可靠推荐）/ 数据冲突（保留记录待验证）。

**数据质量链路**：采集 → 清洗 → 版本校验 → 异常检测 → 交叉验证 → 推荐生成。硬规则：只同源、同版本、同地区、同模式、同样本口径才可直接比较胜率（`canCompareProvenance`）；排序使用 Wilson 95% 置信下界（`wilsonLowerBound`）；未核验地区绝不标成国服。

| 数据域 | 来源与真实口径 | 地区 | 当前状态 / 缺失处理 |
| --- | --- | --- | --- |
| 英雄 / 装备 / 符文 | Riot Data Dragon 16.24.1 静态快照 | GLOBAL | 正常；离线用内置快照并标版本 |
| 排位攻略（出装/符文/加点） | OP.GG 排位统计（KR 翡翠+ 与 Global All 分路） | MIXED | 正常（2026-12-18 已核验 16.24/KR/Global 元数据并抽查）：逐分路抓取、无分路不再默认 MID |
| 海克斯大乱斗统计（强化/组合/联动） | ARAMKit 16.24 · 2026-12-12 · 全分段 | UNKNOWN（站点未标服务器） | 正常（2026-12-18 已核验 v16.24/全分段/3456.9万局）：联动基准必须同为 ARAMKit（`aramHeroBase`），不跨源 |
| 阿伦海斗（强化/英雄/流派） | Alunhex 16.24 · 2026-12-12 · 参考与国服合计 1375 万场（含 47.5 万国服样本） | MIXED | 正常（2026-12-18 已核验官网更新日志） |
| 海斗攻略观点 / 避坑 | 虎牙官方工具公开 CDN，抓取于 2026-12-11 | CN | 正常（2026-12-18 已核验官网与 CDN 可访问）；是攻略经验，不是统计胜率 |
| 海克斯强化资料 | CommunityDragon 16.24 客户端资源 | GLOBAL | 正常；界面写“已收录”，不称官方全量统计 |
| 个人战绩与对局 | 国服 LCU 已授权本机接口（SQLite 缓存） | CN | 正常；仅本机个人实况，不代表全体统计；无数据不评定 |
| 游戏安装 / 性能 / 宿主联动 / 官方资讯 | 本地文件系统、Win32 API、Named Pipe、官网公开接口（见代码） | CN | 原有策略不变；缺失显式标注 |

数据包（`game-data/manifest.json`）保留 SHA-256 与条目数校验及签名更新；Rust 加载器继续兼容旧包结构。

**同步与体检**：`scripts/sync-config.mjs` 统一解析各源最新版本（也可环境变量覆盖），`scripts/check_data_versions.mjs` 体检本地快照是否落后。

**推荐分层**：`features/recommendations/modeRecommendations.ts` 按 峡谷排位 / 极地大乱斗 / 海克斯大乱斗 分别给出出装与证据口径；`features/skills/skillMechanics.ts` 把加点拆成主副优先级（不推算 1-18 级顺序）并附技能冷却；`features/modes/modeBalance.ts` 按 模式+英雄+版本 独立查询平衡修正。品质巡检见 `features/data-quality/datasets.ts` 的 `dataQualityReport`。

