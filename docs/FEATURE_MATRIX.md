# FEATURE_MATRIX.md — 功能池需求追踪矩阵

状态定义：`planned` | `implemented-unverified` | `verified-local` | `verified-cn-live` | `blocked` | `excluded`

| ID | 模块 | 功能名称 | 默认开关 | 合规/允许条件 | 实现文件 | 配置项 | 验收案例 | 当前状态 | 证据路径 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A-01 | 战局洞察 | 连接与客户端阶段监控 | 开启 | 本地受控只读 | `src/pages/ProphetPage.tsx`（顶部连接条）, `src-tauri/src/game/mod.rs` | `overview.clientMonitor` | 未启动/连接/选人阶段切换与进程探测 | verified-local | `artifacts/verification/v2-01-prophet-dark.png`, `cargo test` |
| A-02 | 战局洞察 | 账号/在线状态/好友实时动态 | 开启 | 本地缓存或授权客户端 | `src/pages/ProphetPage.tsx` | `overview.accountSummary` | 未登录时禁用在线切换并给出原因 | verified-local | `artifacts/verification/v2-01-prophet-dark.png` |
| A-03 | 全局 | 三步上手引导 + 功能总览 | 开启 | 本地 | `src/components/OnboardingGuide.tsx`, `src/pages/FeatureManagerPage.tsx` | `overview.quickToggles` | 引导可关闭并持久化；功能总览支持搜索/置顶/状态筛选 | verified-local | `artifacts/verification/v2-01-prophet-dark.png`, `v2-06e-featuremap-dark.png` |
| B-01 | 对局先知 | 己方/敌方合规对局分析面板 | 开启 | 禁止破匿名；无数据单列 | `src/pages/ProphetPage.tsx` | `prophet.panel` | 匿名队友单列、红蓝方展示与排序 | verified-local | `artifacts/verification/02-prophet-light.png` |
| B-02 | 对局先知 | 自定义马匹评级与阈值配置 | 开启 | 不含侮辱性自动发送 | `src/features/scoring/engine.ts`, `src/pages/ProphetPage.tsx` | `prophet.horseTiers` | 阈值调整实时重算分组 | verified-local | `tests/scoring.test.ts`, `02-prophet-light.png` |
| B-03 | 对局先知 | 阵容输出构成/坦度/控制与共同对局 | 开启 | 本地计算 | `src/pages/ProphetPage.tsx` | `prophet.panel` | 物魔混伤/控制/开黑车队识别 | verified-local | `artifacts/verification/02-prophet-light.png` |
| B-04 | 对局先知 | 合规对局摘要复制/分享卡片 | 关闭 | 默认私人展示，用户手动触发 | `src/pages/ProphetPage.tsx` | `prophet.shareSummary` | 脱敏导出分享文本 | verified-local | `src/pages/ProphetPage.tsx` |
| C-01 | 评分引擎 | 多模式/多位置确定性纯函数评分引擎 | 开启 | 标注启发式限制 | `src/features/scoring/engine.ts` | `scoring.weights` | 单测：辅助/坦克/0死/短局/缺字段 | verified-local | `tests/scoring.test.ts` (4/4 passed) |
| D-01 | 便捷自动化 | 匹配成功与结算桌面提醒 | 开启 | 纯提醒无客户端写操作 | `src/pages/AutomationPage.tsx` | `auto.matchNotify` | 阶段触发配置 | verified-local | `src/pages/AutomationPage.tsx` |
| D-02 | 便捷自动化 | 英雄/Ban 预设与队友预选保护提示 | 开启 | 不强制 Ban 队友预选 | `src/pages/AutomationPage.tsx` | `auto.presets` | 按分路保存首选/备选与冲突警示 | verified-local | `src/pages/AutomationPage.tsx` |
| D-03 | 便捷自动化 | 个人符文/召唤师技能/装备方案记忆 | 开启 | 本地保存 | `src/pages/AutomationPage.tsx`, `src/pages/GuidesPage.tsx` | `auto.presets` | 分路配置持久化 | verified-local | `src/stores/appStore.ts` |
| D-04 | 便捷自动化 | 快捷消息模板（手动一键复制/发送） | 开启 | 合规文案 | `src/pages/AutomationPage.tsx` | `auto.presets` | 模板增删改与一键复制 | verified-local | `src/pages/AutomationPage.tsx` |
| D-05 | 便捷自动化 | 自动接受/选禁/交换/配置候选开关 | **关闭** | 须二次确认与国服受限声明，禁止模拟键鼠 | `src/pages/AutomationPage.tsx`, `docs/COMPLIANCE.md` | `auto.candidateActions` | 默认关闭、须二次弹窗确认、国服接口许可待核验 | blocked | `tests/featureRegistry.test.ts`, `docs/COMPLIANCE.md` |
| E-01 | 战绩中心 | 玩家查询、收藏备注分组与历史缓存 | 开启 | 仅公开/已授权记录 | `src/pages/MatchHistoryPage.tsx` | `matches.center` | 收藏/备注/跨记录筛选 | verified-local | `artifacts/verification/03-matches-light.png` |
| E-02 | 战绩中心 | 对局流水与全场记分板详情 | 开启 | 标注自有 MVP/SVP 口径 | `src/pages/MatchHistoryPage.tsx` | `matches.center` | 单局分项加减分拆解 | verified-local | `artifacts/verification/03-matches-light.png` |
| E-03 | 战绩中心 | 筛选分析与 CSV/JSON 导出 | 开启 | 本地统计，不编造隐藏分 | `src/pages/MatchHistoryPage.tsx` | `matches.center` | 合法 CSV/JSON 导出 | verified-local | `src/pages/MatchHistoryPage.tsx` |
| F-01 | 英雄攻略 | 英雄/装备/符文百科与克制协同资料 | 开启 | 静态开源数据标注版本与来源 | `src/pages/GuidesPage.tsx`, `src/data/knowledgeBase.ts` | `guides.encyclopedia` | 搜索英雄/装备合成树/符文树 | verified-local | `artifacts/verification/08-guides-light.png` |
| F-02 | 英雄攻略 | 个人出装/符文收藏与自定义方案 | 开启 | 本地存储 | `src/pages/GuidesPage.tsx` | `guides.encyclopedia` | 新建与保存自定义出装思路 | verified-local | `artifacts/verification/08-guides-light.png` |
| G-01 | 特殊模式 | 大乱斗/海斗/斗魂/无限火力修正与百科 | 开启 | 禁止对局实时胜率外挂推荐 | `src/pages/SpecialModesPage.tsx` | `modes.special` | 英雄平衡修正%检索与海克斯强化收藏 | verified-local | `artifacts/verification/09-special-modes-light.png` |
| G-02 | 特殊模式 | 强化图鉴与历史强化选择复盘 | 开启 | 仅事后记录与静态机制 | `src/pages/SpecialModesPage.tsx` | `modes.special` | 海克斯分级筛选与收藏 | verified-local | `artifacts/verification/09-special-modes-light.png` |
| H-01 | 个性化 | 壁纸、毛玻璃透明度、主题色与极简模式 | 关闭(特效) | 仅助手自身 UI，游戏中降动画 | `src/pages/PersonalizationPage.tsx` | `theme.personalization` | 浅色/深色/跟随宿主与壁纸预览 | verified-local | `artifacts/verification/05-personalization-dark.png` |
| H-02 | 个性化 | 个人名片、流光昵称与娱乐称号 | 关闭 | 与真实段位严格分离标记 | `src/pages/PersonalizationPage.tsx` | `theme.personalization` | 一键恢复默认上号主题 | verified-local | `artifacts/verification/05-personalization-dark.png` |
| I-01 | 实用工具 | 客户端路径管理、快捷启动与诊断 | 开启 | 不修改上号文件，不强杀关键进程 | `src/pages/ToolsPage.tsx`, `src-tauri/src/game/mod.rs` | `tools.utilities` | 路径探测/手动选择/会话代次诊断 | verified-local | `src/pages/ToolsPage.tsx`, `cargo test` |
| I-02 | 实用工具 | 游戏设置/按键多存档备份与恢复 | 关闭 | 恢复前自动二次备份与校验 | `src/pages/ToolsPage.tsx` | `tools.utilities` | 备份创建、校验与回滚准备 | verified-local | `src/pages/ToolsPage.tsx` |
| J-01 | 收藏资讯 | 皮肤百科/心愿单与系列检索 | 开启 | 不编造拥有状态或商城价格 | `src/pages/CollectionNewsPage.tsx` | `collection.news` | 皮肤系列搜索、心愿单增删 | verified-local | `src/pages/CollectionNewsPage.tsx` |
| J-02 | 收藏资讯 | 周免、国服官方公告与赛事赛程 | 关闭(联网) | 用户启用后联网，否则离线提示 | `src/pages/CollectionNewsPage.tsx` | `collection.news` | 官网公告与 LPL 赛程入口 | verified-local | `src/pages/CollectionNewsPage.tsx` |
| K-01 | 性能中心 | 真实硬件/进程监控与网络连通性检测 | 关闭(高频) | Windows 官方 API，标注测量口径 | `src/pages/PerformancePage.tsx`, `src-tauri/src/performance/mod.rs` | `perf.monitor` | CPU/内存/电源方案采样与无传感器降级 | verified-local | `artifacts/verification/06-performance-dryrun.png`, `cargo test` |
| K-02 | 性能中心 | 一键体检与带事务日志的可逆系统优化 | 关闭 | 禁止不安全优化，退出/升级自动恢复 | `src/pages/PerformancePage.tsx`, `src-tauri/src/performance/mod.rs` | `perf.reversibleOpt` | Dry-Run 演练、SQLite 事务落盘与恢复 | verified-local | `artifacts/verification/06-performance-dryrun.png`, `cargo test` |
| L-01 | AI 教练 | 自配 API/Ollama 复盘与脱敏授权 | 关闭 | Key 存 Windows DPAPI，游戏中延后 | `src/pages/AiCoachPage.tsx`, `src-tauri/src/security/mod.rs` | `ai.coach` | DPAPI 加密往返、脱敏确认、结构化报告 | verified-local | `cargo test` (`dpapi_roundtrip_on_windows`) |
| M-01 | 娱乐训练 | 转盘/BP 模拟/猜谜小游戏 | 开启 | 独立模拟，不向正式对局发输入 | `src/pages/FunTrainingPage.tsx` | `fun.training` | 随机转盘、BP 禁用模拟、猜谜得分 | verified-local | `src/pages/FunTrainingPage.tsx` |
| M-02 | 娱乐训练 | 独立惩戒反应毫秒训练场 | 开启 | 独立模拟，不向正式对局发输入 | `src/pages/FunTrainingPage.tsx` | `fun.training` | 惩戒反应毫秒计测 | verified-local | `src/pages/FunTrainingPage.tsx` |
| N-01 | 开黑档案 | 周期档案与战报分享 | 开启 | 样本量修正，无巨大水印 | `src/pages/SquadArchivePage.tsx` | `squad.archive` | 生成并复制周期战报 | verified-local | `artifacts/verification/10-squad-archive-mockhost.png` |
| N-02 | 开黑档案 | 宿主协议联动（`Toolbox Protocol v1`） | 关闭(无宿主) | 仅经 `Toolbox Protocol v1` 授权 | `src/pages/SquadArchivePage.tsx`, `integration/mock-host/`, `src-tauri/src/host/mod.rs` | `squad.archive` | Mock Host 联调与断连降级 | verified-local | `tests/hostProtocol.test.ts`, `10-squad-archive-mockhost.png` |
| N-03 | 开黑档案 | 局域网只读手机联动视图 | **关闭** | 仅用户主动启用 + 配对 PIN + 只读 | `src/pages/SquadArchivePage.tsx` | `squad.archive` | 默认关闭，开启生成随机 PIN 并可撤销 | verified-local | `artifacts/verification/10-squad-archive-mockhost.png` |
| S-01 | 系统 | Feature Registry 功能管理、方案与导入导出 | 开启 | 版本化 Schema 校验 | `src/pages/FeatureManagerPage.tsx`, `src/features/registry/featureRegistry.ts` | `system.featureManager` | 搜索/悬停气泡/方案切换/配置导入导出 | verified-local | `artifacts/verification/04-feature-manager-hover.png`, `tests/featureRegistry.test.ts` |
| S-02 | 系统 | 应用设置、单实例托盘、置顶与多账号隔离 | 开启 | 本地持久化 | `src/pages/SettingsPage.tsx`, `src-tauri/src/lib.rs` | `system.settings` | 关闭行为/多账号切换 | verified-local | `src/pages/SettingsPage.tsx` |
| S-03 | 系统 | 关于、契约自检与独立签名更新器 | 开启 | Ed25519 + SHA-256 验证 | `src/pages/AboutUpdatePage.tsx`, `src-tauri/src/updater/mod.rs` | `system.updater` | Ed25519 验签/防降级/路径安全单测 | verified-local | `cargo test` (`verifies_valid_ed25519...`) |
| X-01 | 明确排除 | 录像/回放/注入/强查隐私/自动走位/无CD换人 | 禁止 | 永久禁止 | - | - | 确认全仓无此类实现 | excluded | `docs/COMPLIANCE.md` |
