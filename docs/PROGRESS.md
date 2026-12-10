# PROGRESS.md — 开发进度与恢复检查点

## 2026-12-10 · v0.6.0 检查点（宿主接入 / 独立更新 / 安装发布）

已完成：

- 安装形态：每用户 NSIS（`%LOCALAPPDATA%\Programs\ShangHao-RiftKit`，入口 `ShangHao-RiftKit.exe`），
  注册表 `InstallDir` 与卸载项 `DisplayVersion`，开始菜单/桌面快捷方式，与便携版共用 `%LOCALAPPDATA%\ShangHao-LoL`
- 宿主协议：令牌启动即写（48 hex、原子写、ACL 仅当前用户）、页面白名单与能力列表对齐、
  `hello` 回传身份/协议范围/能力、`getUpdateStatus` / `checkUpdate` / `requestUpdate` 真实行为
- 独立更新：内置 HTTPS 清单 + 固定 Ed25519 公钥、清单 v2（产品绑定/来源白名单/最低兼容/摘要）、
  后台检查与退避、`riftkit-updater.exe` 在旧进程退出后替换并回滚、自更新后同步卸载项版本
- 修复：`CURRENT_SCHEMA_VERSION` 落后于迁移（v4）导致二次启动拒绝打开数据库
- 自动化：选人/禁用加去重与悬停确认、执行结果可诊断；新增选人期自动播报
- 发布链路：`publish-release.ps1` 产出首装包/更新包/三份签名清单/摘要；`verify-release.mjs` 独立验签；
  GitHub Actions 走「草稿 → 上传 → 回读校验 → 发布」

已在本机验证：静默安装与注册表、单实例聚焦、管道握手/主题/页面跳转、
令牌 48 位与 ACL、旧 0.5.0 → 0.6.0 辅助进程替换与损坏回滚、发布清单签名。

尚需实机：真实国服客户端下的选人/禁用命中与自动播报（需要一局完整流程）。


> 最后更新：2026-12-07 21:45 (UTC+8)

## 当前阶段
- **Phase 5：全量自动化测试、Release 构建与视觉验收**（已完成本地验证闭环）

## 本轮已完成事项
1. 完成独立目录 `C:\Users\sober\.gemini\antigravity\scratch\ShangHao-LoL` 的工程搭建与全套治理文档（`AGENTS.md`, `GEMINI.md`, `docs/PRODUCT_SPEC.md`, `docs/DESIGN_SYSTEM.md`, `docs/COMPLIANCE.md`, `docs/DATA_SOURCES.md`, `docs/RESEARCH.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/FEATURE_MATRIX.md`, `docs/ARCHITECTURE.md`, `docs/HOST_PROTOCOL.md`, `docs/UPDATE_PROTOCOL.md`, `docs/SECURITY.md`, `docs/DEVELOPMENT.md`, `docs/ACCEPTANCE.md`, `docs/RELEASE.md`, `docs/KNOWN_LIMITATIONS.md`）。
2. 提取并实现了与上号（v3.4.25）高度统一的冰蓝液态玻璃设计系统（`src/design-system/tokens.css`, `tokens.ts`, `components.tsx`），含浅色/夜航深色/跟随系统/跟随宿主主题、Switch/Slider/SegmentedControl/StatusPill/FeatureHoverPopover（360ms 悬停气泡、键盘聚焦、98% 不透明防透字）及完整 `AppShell`。
3. 实现了 `FeatureRegistry` 单一真源（17 项核心功能开关与状态机）与确定性纯函数评分引擎（`src/features/scoring/engine.ts`）。
4. 实现了全量 A–N 16 个业务与系统页面，以及静态英雄/装备/符文/海克斯/大乱斗修正百科数据。
5. 实现了 Rust + Tauri 2 后端（SQLite WAL 迁移与备份、Windows DPAPI 凭据加密、日志脱敏、路径安全、国服安装/进程/lockfile 探测、Windows 性能采集与可逆优化事务回滚、Named Pipe 协议分发、Ed25519+SHA-256 更新验签）。
6. 实现了独立 `packages/host-sdk`、`integration/manifest/toolbox-manifest.json`、`integration/mock-host/mockHost.ts` 与 `integration/host-example/`。
7. 修复了独立编译 `shanghao-lol.exe` 缺少 `custom-protocol` 特性导致尝试访问开发端口的问题：已在 `src-tauri/Cargo.toml` 增加 `custom-protocol = ["tauri/custom-protocol"]` 并使用 `--features custom-protocol` 重编，产出内嵌完整前端资源的独立 `shanghao-lol.exe`（15,099,392 字节），同时在 `lib.rs` 与 `AppShell.tsx` 完善了关闭行为（最小化托盘/直接退出）。
8. 完成默认窗口尺寸（`1220×820`）与视觉去冗余升级：消除“框套框”重边框，将每页控制开关精简整合为页内紧凑开关（保留 360ms 悬停气泡），在 `1220×820` 实测 `Overview`/`Prophet`/`Matches`/`Performance`/`Personalization`/`SquadArchive` 均实现 `scrollHeight=740, clientHeight=740`（零多余滚动条），修复 `Button` `whitespace-nowrap`，并增强 Rust 端国服安装路径探测（注册表 + 运行进程 + 多盘符 `WeGameApps`）。
9. 已按用户确认执行「方案 A：极简 6 大主入口」重构：左侧栏收敛为 `概览 / 对局 / 战绩 / 百科 / 工具箱 + 底部设置`（子栏目与原上号设置风格一致）；「对局先知」与「战绩中心」未开局时默认保持干净空白态，并提供开发期可一键移除的「开发预览示例」开关；对齐了 6 档马匹名称配置、发送马匹筛选、自动接受/秒选/Ban 人/发消息选项与自己/用户马匹查询入口，并重新产出内嵌最新版前端的 `shanghao-lol.exe`。
10. 完成全界面文字与图标降噪：在 `SectionCard` 与 `EmptyState` 中新增 `InfoHint` `(i)` 悬停气泡替代长段说明文字，标题栏「独立模式」胶囊改为联动小图标，「开发预览示例」按钮精简为纯小眼睛图标，同步重编并启动 `shanghao-lol.exe`；同时已在桌面与开始菜单创建快捷方式。
11. 移除左侧导航栏底部「收起」按钮，保持 6 大入口常驻展开，重新产出并启动最终版 `shanghao-lol.exe`。
12. 新增独立左侧菜单入口「上号联动」（[HostLinkPage.tsx](src/pages/HostLinkPage.tsx)），将上号宿主协议连接、语音房成员状态、能力协商、宿主主题同步、ASR 转录时间轴对齐与 Mock Host 联调汇聚一处；「开黑档案」与「个性化」彻底还原为纯独立能力，重编并启动 `shanghao-lol.exe`。
13. 重新设计 LoL 主题应用图标（海克斯科技深蓝八角徽章 + 鎏金立体 `L` 纹章，同步覆盖桌面/开始菜单 `.ico` 快捷方式与应用内 `BrandMark`），并完成全界面细节微调：「概览」消除底卡与置顶项重复并精简为 `(i)` 提示，「先知配置与查询」实现 6 个开关右侧垂直对齐及「查询用户马匹」单行对齐。
14. 完成基于 `Sona / Pengu Loader / hh-lol-prophet / League Akari / Camille` 的深度调研与资产级 V2 升级：通过 [fetch_lol_assets.mjs](scripts/fetch_lol_assets.mjs) 离线内置 Riot DataDragon `16.23.1` + CommunityDragon 官方资产（69 英雄头像、40 技能图标、60 装备图标、10 召唤师技能、22 符文/系别、10 段位徽章），封装 `LoLAssets` 组件库并全面落地到「对局先知」5v5 对称战绩缩略卡、「战绩中心」六神装/符文/召唤师技能流水、「英雄百科」技能/出装路径/克制搭档头像、「AI 教练」待复盘对局卡片及「特殊模式」棱彩/金色/银色海克斯徽章。
15. 完成最新一轮全量测试、视觉与 Release 重构验收：
   - `tsc --noEmit`：0 错误；
   - `vitest run`：3 个测试文件 10/10 通过；
   - `cargo test --offline`：10/10 通过（含 Windows DPAPI、SQLite 迁移、Ed25519 验签、协议白名单等）；
   - `vite build`：生产包构建通过；
   - Playwright + Edge 无头浏览器：1120×760 与 1440×900 多页面、明暗主题、悬停气泡、Mock Host 联调、Dry-Run 演练 10 张截图全部生成且 0 控制台/页面错误。

## 后续如需继续（下一阶段任务）
1. **国服实机客户端联调（`verified-cn-live`）**：在运行《英雄联盟》国服客户端的机器上实机验证 `LeagueClientUx` LCU 会话事件流（排队→ReadyCheck→选人→加载→对局→结算）。
2. **宿主主程序独立接入**：由其他协同 Agent 读取 `integration/manifest/toolbox-manifest.json`、`packages/host-sdk/` 与 `integration/host-example/INTEGRATION_GUIDE.md`，在上号主程序侧完成工具箱 UI 与 Named Pipe 对接（本次严格保持原上号目录零修改）。
3. **正式发布签名（`blocked`）**：配置所有者持有的离线 Ed25519 发布私钥与 Windows Authenticode 证书后运行 `tauri build` 生成 NSIS 安装包并发布。

## 信息架构重构（2026-12-09）

- 取消一级入口「概览」：内容与「战局洞察」重复，且没有独特职责。连接状态/在线切换/管理员重启/自定义路径迁入战局页顶部连接条；好友实时动态迁入战局页底部。
- 拆出一级入口「选禁自动化」：原「战局洞察」卡片内的「规则与战力配置」标签页独立成页（自动接受/自动唤醒/段位查询/战报发送/选禁预置/6 档战力/大乱斗秒抢），并明确标注全部自动化默认关闭。
- 新增首次上手引导（三步，状态由真实 clientStatus 驱动，可关闭并持久化）；标题栏新增「功能总览」入口，「功能管理」更名为「功能总览」并支持置顶排序（置顶状态改为持久化）。
- `SectionCard` 的说明从隐藏的 ⓘ tooltip 改为可见副标题（最多两行），全局可读性提升。
- 新增最小窗口（980×680）横向溢出检查到 visual_verify；截图脚本同步新导航。

## 架构重构（v0.4.0，2026-12-10）

- **状态中心**：新增 `src-tauri/src/state/`，Rust 成为唯一客户端状态真源；主窗口与悬浮窗改为订阅 `riftkit://game-state`，删除两处 `setInterval` 轮询与旧的 `spawn_lcu_event_monitor`。
- **快照协议**：`version` 单调递增 + `sessionId` 会话代次；前端丢弃乱序旧事件。
- **功能开关**：新增 `src/features/registry/featureState.ts`，`auto.*` 类开关读写 `prophetConfig`；「全部关闭/预设/恢复默认/导入」统一走该入口并即时同步 Rust；导入配置不再能激活自动化。
- **功能注册表**：删除 6 个已下线条目，新增 4 个真实自动化条目（auto.accept / auto.pickBan / auto.aramGrab / auto.sendReport）。
- **数据隔离**：`list_matches_for_identity(region, puuid, limit)` 取代无过滤查询；TTL 缓存 Key 加查询范围；拉取失败与空结果区分；收藏清理改为一次性迁移。
- **安全**：`mask_secret` 字符边界、AI Endpoint URL 解析校验、密钥与地址绑定、Named Pipe 配对令牌握手 + 读取期长度限制 + 超时、窗口命令真实执行。
- **版本**：`scripts/version.mjs` 单一真源；发布脚本不可变（不删标签/不强推/不覆盖附件）；CI 拆分读写权限，发布仅由标签触发。
- **UI**：战绩页新增「个人英雄表现」六维雷达（纯本地数据计算，样本不足标注）。
- **验证**：tsc 0 错误；vitest 8 文件 40 用例；cargo test 29 用例；visual_verify 0 破图 0 报错；exe 0.4.0（23.9 MB）已构建。
