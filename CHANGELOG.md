# CHANGELOG.md

## [0.4.0] - 2026-12-10

架构重构：Rust 成为唯一游戏状态真源，功能开关与真实运行配置合并，数据按账号隔离。

### Changed
- 新增 `state` 服务：单一自适应轮询驱动客户端状态，主窗口与悬浮窗改为订阅 `riftkit://game-state` 事件，删除两处 `setInterval` 轮询。
- 状态快照带 `sessionId` 与单调递增 `version`，前端丢弃乱序到达的旧事件。
- 功能开关统一入口 `featureState.ts`：`auto.*` 类开关读写 `prophetConfig`，「全部关闭」会真正把自动化推给后端。
- 宿主协议改为「先认证后连接」：首个请求必须是携带配对令牌的 `hello`。
- 版本管理收敛为 `scripts/version.mjs`（package.json 为唯一真源）。
- 宿主清单产品身份统一为 `com.shanghao.riftkit`，保留 `legacyProductIds`。

### Fixed
- 本地战绩查询不再混账号：`match_cache` 按 puuid（可选区域）过滤，空身份直接返回空集。
- 战绩 TTL 缓存键包含查询范围，避免「最近 10 场」被当成「最近 30 场」的完整结果。
- 战绩拉取失败与「真的没有对局」区分开（返回 `Result`，同步失败会提示原因）。
- 默认收藏清理改为一次性迁移，不再每次启动都改写用户数据。
- `mask_secret` 按字符边界切分，中文/emoji 密钥不再 panic。
- AI Endpoint 用真实 URL 解析校验：拒绝内嵌用户名密码、`#` 片段与伪造 loopback 域名。
- 更换模型地址后不再自动携带旧密钥，必须重新保存。
- Named Pipe 单条消息在读取过程中即受限，不再先无限读入再检查；连接有认证超时与空闲超时。
- 断线只影响发起连接，不再由任意连接改变全局「已连接」状态。

### Removed
- 功能注册表中的失效条目（秒排提醒 / BP 策略预设 / 准备阶段辅助 / 性能仪表盘 / 极速模式 / 视觉定制）。
- `game::spawn_lcu_event_monitor`（被状态服务取代）。

### Added (0.4.0 收尾)
- 单实例：用户级命名互斥量 + 按窗口标题聚焦已有实例，在任何初始化之前判定。
- 宿主事件订阅：`subscribeEvents` / `unsubscribeEvents`，状态变化以 `game-state` 事件推送。
- 评分引擎按模式重排权重（大乱斗 / 斗技场不计视野与经济），规则版本 `sh-lol-score-v1.3.0`。

### Added (0.4.0 更新闭环)
- `updater::service`：检查（先验签）→ 下载（256 MiB 上限、流式）→ SHA-256 + Ed25519 校验 → 暂存 → 下次启动替换，失败自动回滚。
- 关于页「检查更新」接到真实链路；宿主 `getUpdateStatus` / `checkUpdate` / `requestUpdate` 返回真实状态。

### Changed (0.4.0 收尾)
- SQLite 备份改用官方 Online Backup API，备份后实际打开做 `integrity_check`。
- `game` 模块拆出 `discovery.rs`（安装发现 / 凭证）与 `process.rs`（进程扫描 / 探测）。
- 宿主 `openPage` / `setTheme` 在前端真正落到导航与主题（此前宿主侧成功、界面无反应）。

### Known limitations
- 宿主 `checkUpdate` / `subscribeEvents` 仍返回明确的「未配置 / 未实现」，不使用假成功。
- 本机无运行中的国服客户端，选人期与对局内的真实数据流未做实机验证。

## [0.3.0] - 2026-12-10

信息架构重构与自动化修复。完整说明见 [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md)。

### Changed
- 一级导航收敛为 **战局洞察 / 选禁自动化 / 战绩 / 资料 / 客户端 + 设置**；原「工具箱」拆解归位，每个功能只剩一个入口。
- 战绩页只承担自己的对局记录与单局复盘；查人统一走战局洞察（名称 / `#` / 编号三段式，支持整串粘贴）。
- 材质分层：玻璃与模糊只用于窗口边缘，内容区改实心面；字号从 16 档收敛为 7 档。
- 卡片说明不再占版面，统一收进标题右侧的 ⓘ。
- 关于页版本号改为读取运行时 `appVersion`，不再写死。

### Fixed
- 自动发送战报：三个字段此前从未传给后端，开关是空的；现按选人阶段触发、本局去重、失败可重试。
- 空档位筛选会把所有玩家过滤掉，导致一条战报都发不出去且无提示。
- `build.rs` 缺 `rerun-if-changed: ../dist`，Tauri 长期嵌入旧资源索引（表现为图标变黑、界面像旧版）。
- 卡片 `flex-1` 在内容超出容器时压扁内容、造成行与行重叠。
- 快捷消息此前只能复制到剪贴板，现可一键发送到选人聊天。
- 默认配置里硬编码的 3 个收藏英雄已清空，并对旧配置做一次性迁移。

### Removed
- 性能诊断、战绩 CSV/JSON 导出、玩家档案（本地备忘录）、重复的「预设与自动化」开关卡、在线状态切换、毛玻璃不透明度 / 粒子背景 / 娱乐称号 / 昵称发光。

### Tooling
- `pnpm run rebuild`：关实例 → 构建前端 → 编译 release → 三重校验（含"exe 内嵌的是本轮前端"）。
- `scripts/publish-release.ps1`：重建 → 重打便携包 → 提交 → 打标签 → 推送 → 建 Release 并上传附件。

## [0.1.0-alpha] - 2026-12-07
### Added
- 初始化独立工程 `ShangHao-LoL`，建立治理文档、需求追踪矩阵与上号冰蓝液态玻璃设计系统。
- 完成 Tauri 2 + Rust 后端（SQLite 迁移、DPAPI 安全存储、国服客户端状态机、性能采集与可逆优化事务引擎、Named Pipe 宿主协议服务端、Ed25519 签名更新器）。
- 完成 `packages/host-sdk`、`integration/manifest`、`integration/mock-host` 与 `integration/host-example`。
- 实现 A–N 全模块业务页面与公共组件、确定性评分引擎及完整自动化测试。
