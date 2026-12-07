# ARCHITECTURE.md — 系统架构说明

## 1. 进程与运行拓扑
`ShangHao-LoL` 为单可执行桌面程序（Windows x64，Tauri 2 + WebView2 + Rust 后端），支持两种启动入口并共享同一二进制、同一单实例锁与同一本地数据目录（`%LOCALAPPDATA%\ShangHao-LoL\`）：
1. **独立模式（Standalone）**：用户直接运行 `ShangHao-LoL.exe`。无需上号账号，完整运行战绩、攻略、评分、性能、训练、个性化、AI 教练与个人开黑档案。
2. **宿主托管模式（Host-Managed）**：上号主程序通过工具箱入口启动或唤醒 `ShangHao-LoL.exe --host-pipe=\\.\pipe\ShangHao.Toolbox.LoL.v1`（或连接助手常驻监听管道）。宿主断开/退出时仅将宿主联动能力置为 `disconnected`，助手自身不退出、不崩溃；助手更新或重启时只退出助手进程，绝不重启或触碰上号主程序。

## 2. 模块分层
- **UI & 业务层（`src/`）**：
  - `src/design-system/`：完全对齐上号 `3.4.25` 的 Token、主题、动效曲线与公共基础组件。
  - `src/features/registry/`：唯一真源 `FeatureRegistry`，统一定义功能元数据、依赖、权限、默认状态、生命周期及结构化悬停说明。
  - `src/features/scoring/`：纯函数确定性评分引擎，前后端规则版本一致。
  - `src/stores/`：Zustand 状态树，订阅精准切片，严禁在渲染层维护重复开关真值。
  - `src/services/bridge.ts`：统一 IPC 网关（Tauri `invoke`/事件订阅，浏览器开发预览时自动降级到带显著 `[预览沙盒]` 标识的受控适配器）。
- **Rust 原生后端（`src-tauri/src/`）**：
  - `core/`：单实例协调、应用生命周期、优雅停机清理队列、诊断导出。
  - `database/`：SQLite（`rusqlite` bundled + WAL 模式）、版本化迁移、事务与备份恢复。
  - `security/`：Windows DPAPI 凭据加密、日志脱敏、路径边界校验、Ed25519 签名验证。
  - `game/`：国服安装探测、客户端进程监测、受控 LCU 只读适配器、事件总线与会话代次隔离。
  - `performance/`：Windows API 系统/进程/内存/网络采集、可逆优化事务引擎（应用前落盘日志，退出/关闭自动回滚）。
  - `host/`：`ShangHao Toolbox Protocol v1` Named Pipe 服务端/客户端、能力白名单拦截、局域网只读视图服务（默认关闭）。
  - `updater/`：独立清单获取、Ed25519 + SHA-256 双校验、并发锁、数据库升级前自动快照备份。
- **宿主集成包（`packages/host-sdk/`, `integration/`）**：
  - 独立 TypeScript SDK、Manifest 规范、Mock Host 联调器、上号主程序工具箱最小接入文档。

## 3. 生命周期与资源保护
- 页面隐藏/窗口最小化/检测到正在进行对局时：暂停非必要背景动画与高频图表重绘，延后外部 AI 推理与大批量战绩拉取，确保游戏与上号实时语音零抢占。
- 模块关闭即释放对应后台任务与定时器；共享客户端轮询按引用计数管理。
