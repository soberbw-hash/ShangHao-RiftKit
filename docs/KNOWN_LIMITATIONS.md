# KNOWN_LIMITATIONS.md — 已知限制与待实机项

1. **国服实时客户端实机验证（`verified-cn-live`）**：本开发环境未运行真实国服《英雄联盟》客户端与实时对局，LCU 探测/lockfile 适配与状态机已在 Rust/TS 单元测试及模拟客户端中验证通过，真实国服排队/选人/加载全阶段需实机补测。
2. **Authenticode 与正式更新发布渠道**：当前未配置正式代码签名证书与线上 Release 服务器；独立更新器已完成 Ed25519 测试签名、SHA-256、防降级与路径穿越防护的完整本地闭环验证。
3. **硬件温度传感器与 PresentMon ETW**：普通用户权限下部分主板/显卡温度传感器不可读取，性能中心对不可读传感器如实显示 `N/A（需专用驱动/未暴露）`，绝不伪造温度数值；PresentMon CLI 为可选外部探测集成，缺失时采用 Windows 进程/CPU/内存/网络官方 API 采集并明确标注口径。
4. **上号主程序工具箱入口**：依据隔离铁律，本次未修改原 `C:\Users\sober\sh3424-release` 任何代码；已提供完整 `integration/manifest/`、`packages/host-sdk/`、`integration/mock-host/` 与 `integration/host-example/` 供独立授权任务接入。

## v0.4.0 新增的明确未完成项

5. **单实例机制**：尚未接入 Windows 用户级命名互斥量。重复双击仍可能创建第二个实例，两个实例会各自初始化数据库与宿主管道（管道用 `first_pipe_instance(false)`，不会崩，但状态会各自独立）。这是下一轮优先级最高的项。
6. **自动更新闭环**：`updater/` 只有清单签名校验与更新前快照，没有下载、替换、回滚。宿主协议 `checkUpdate` / `getUpdateStatus` / `requestUpdate` 返回 `UPDATE_NOT_CONFIGURED`，不使用假成功。
7. **宿主事件订阅**：`subscribeEvents` / `unsubscribeEvents` 返回 `UNSUPPORTED`。当前宿主只能请求-响应，不能接收应用推送。
8. **`game/mod.rs` 拆包**：已移除内部轮询与自动化调度，但安装探测、进程扫描、LCU 传输、战绩解析仍在同一模块（约 1700 行）。目标是拆成 `discovery` / `process` / `transport` / `parser` 四个子模块。
9. **SQLite 一致性备份**：当前仍是「WAL checkpoint 后复制文件」，未改用 SQLite Online Backup API；并发写入时快照可能不一致。
10. **评分引擎分模式与版本化**：`features/scoring` 仍使用统一权重，未按模式/分路重排权重，也没有评分规则版本号与历史重算机制。
11. **静态数据包外置**：英雄/装备/符文/皮肤/强化仍是 TypeScript 模块直接打包，未拆成可独立更新的版本化数据包。
