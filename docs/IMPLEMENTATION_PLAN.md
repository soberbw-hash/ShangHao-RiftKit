# IMPLEMENTATION_PLAN.md — 工程实施计划

## 阶段划分与依赖顺序

### Phase 1：工程骨架、治理文档与视觉设计系统
- 确定技术栈：**Tauri 2 + Rust 后端（`rusqlite` bundled SQLite + Tokio + Windows APIs）+ React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Zustand + Lucide**。
- 建立完全对齐上号（`sh3424-release` v3.4.25）的 `src/design-system/`：Tokens（Light/Dark/FollowSystem/FollowHost）、液态玻璃面板、WindowFrame 标题栏、可收纳左侧导航栏、Switch/Slider/Button/SegmentedControl/Tooltip/Popover/EmptyState/Skeleton/Toast。
- 完成 `FeatureRegistry` 核心元数据驱动架构与状态机（`disabled` / `enabled` / `waiting-client` / `waiting-login` / `waiting-phase` / `running` / `paused` / `unavailable` / `permission-denied` / `incompatible` / `error`）。

### Phase 2：Rust 后端底座、SQLite 持久化、安全存储与国服连接管理器
- SQLite 迁移系统（`schema_migrations`、配置/账号隔离、战绩缓存、评分记录、标签备注、优化事务日志、AI 历史、开黑档案、战报、训练成绩）。
- Windows 安全存储（DPAPI / Credential Vault 封装）保存敏感 AI Key 与会话凭据，日志脱敏器。
- 国服客户端连接管理器（单实例锁、游戏路径自动检测与手动指定、WeGame/LeagueClientUx 进程感知、受控只读 LCU 会话适配、状态机、会话代次防并发污染、指数退避重连）。

### Phase 3：宿主协议 v1、Manifest、SDK、Mock Host 与独立更新器
- `packages/host-sdk/`：协议类型、客户端/服务端编解码、错误码、超时与重放保护、能力协商。
- `integration/manifest/` + `integration/mock-host/` + `integration/host-example/`：独立工具箱 Manifest、可交互 Mock Host 测试台、上号最小接入示例文档与代码。
- Windows Named Pipe（`\\.\pipe\ShangHao.Toolbox.LoL.v1`）服务端与协议契约测试。
- 独立更新器：Ed25519 签名清单校验、SHA-256 校验、版本/架构兼容校验、路径穿越防护、并发更新锁、临时系统修改自动恢复、更新前数据库备份。

### Phase 4：完整业务功能池（A–N 全模块真实实现）
- **A 概览**：连接/账号/阶段/熟练度/战绩摘要/开黑状态/常用开关与诊断入口。
- **B 对局先知 & C 评分引擎**：纯函数确定性评分引擎（多角色/多模式权重、小样本修正、短局排除、缺失重归一、启发式限制声明）、自定义趣味马匹评级、己方/敌方合规分析面板、匿名保护、无数据单列、本地合规分享卡片。
- **D 便捷与自动化**：匹配/结算提醒、英雄/Ban 预设、队友预选保护提示、个人符文/装备方案、快捷消息模板；合规受控候选开关（默认关闭 + 明确边界提示）。
- **E 战绩中心**：账号/指定玩家/名称+Tag 查询、收藏/置顶/备注/标签/分组、虚拟列表分批加载、全场记分板、筛选、六维画像、共同对局、CSV/JSON 导出、图片/文字战报分享。
- **F 英雄攻略、装备与符文**：英雄/装备/符文/克制/协同/职业出装/版本改动百科，完整中文静态知识库 + 可选在线 Data Dragon 同步，明确标注版本/地区/来源。
- **G 特殊模式**：极地大乱斗、海克斯大乱斗、斗魂竞技场、无限火力、克隆、终极魔咒书规则与平衡修正百科、强化图鉴搜索/收藏、海斗历史复盘。
- **H 个性化**：静态/动态/本地视频壁纸与裁切预览、透明度与毛玻璃调节、多头像/流光昵称/生涯名片/娱乐段位（与真实段位严格区分）、主题导入导出、极简模式。
- **I 实用工具**：一键启动与路径管理、多账号配置隔离、游戏设置/按键多存档备份恢复、数据源诊断、好友状态提醒、置顶小窗模式、通行证查看。
- **J 收藏资讯**：皮肤百科/收藏心愿单、熟练度与成就进度、周免、国服公告/赛事赛程与独立提醒。
- **K 性能中心**：Windows 真实 CPU/内存/GPU/网络连通性与延迟采集、Game Mode/电源方案/双显卡检测、带事务日志与退出自动恢复的可逆优化、一键体检、优化前后对比记录。
- **L AI 教练**：用户自配 OpenAI 兼容/Ollama 接口、连接测试、脱敏字段预览与授权、单局/多局/英雄池结构化复盘（事实/推断/不确定/建议分离）、用量与历史管理。
- **M 娱乐训练**：随机转盘、BP 模拟、战术白板地图、头像/技能/台词猜谜、装备/符文测验、独立补刀/走A节奏/惩戒反应/反应速度交互训练场、桌宠/状态小组件。
- **N 开黑档案与上号联动**：个人周期档案、开黑默契/日历/荣誉墙/图片战报、宿主授权房间上下文与已有 ASR 文本时间轴对齐分析、局域网只读手机联动服务（配对 Token + 过期撤销）。

### Phase 5：全量自动化测试、打包配置与实机/视觉验收
- Rust 单元测试 + Vitest 业务逻辑/协议/状态机/评分引擎测试 + Playwright 无头浏览器多分辨率多主题截图验收 + Tauri Release 编译与 NSIS 打包配置。
- 生成完整测试与视觉验收报告，更新 `docs/FEATURE_MATRIX.md`、`docs/PROGRESS.md`、`docs/ACCEPTANCE.md`、`docs/KNOWN_LIMITATIONS.md`。
