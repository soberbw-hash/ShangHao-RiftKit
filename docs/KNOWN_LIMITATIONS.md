# KNOWN_LIMITATIONS.md — 已知限制与待实机项

1. **国服实时客户端实机验证（`verified-cn-live`）**：本开发环境未运行真实国服《英雄联盟》客户端与实时对局，LCU 探测/lockfile 适配与状态机已在 Rust/TS 单元测试及模拟客户端中验证通过，真实国服排队/选人/加载全阶段需实机补测。
2. **Authenticode 与正式更新发布渠道**：当前未配置正式代码签名证书与线上 Release 服务器；独立更新器已完成 Ed25519 测试签名、SHA-256、防降级与路径穿越防护的完整本地闭环验证。
3. **硬件温度传感器与 PresentMon ETW**：普通用户权限下部分主板/显卡温度传感器不可读取，性能中心对不可读传感器如实显示 `N/A（需专用驱动/未暴露）`，绝不伪造温度数值；PresentMon CLI 为可选外部探测集成，缺失时采用 Windows 进程/CPU/内存/网络官方 API 采集并明确标注口径。
4. **上号主程序工具箱入口**：依据隔离铁律，本次未修改原 `C:\Users\sober\sh3424-release` 任何代码；已提供完整 `integration/manifest/`、`packages/host-sdk/`、`integration/mock-host/` 与 `integration/host-example/` 供独立授权任务接入。

## v0.4.0 新增的明确未完成项

5. **独立更新闭环**：`updater/` 只有清单签名校验与更新前快照，没有下载、替换、回滚；宿主 `checkUpdate` / `requestUpdate` 返回 `UPDATE_NOT_CONFIGURED`。生产签名材料未配置，因此不搭建「看起来能用」的假闭环。
6. **静态数据包外置**：英雄 / 装备 / 符文 / 皮肤 / 强化仍是 TypeScript 模块直接打包，未拆成可独立更新的版本化数据包。
7. **`game` 模块第二层拆分**：安装发现与进程扫描已移出（`discovery.rs` / `process.rs`），LCU 传输与战绩解析仍在 `mod.rs` 的 `impl` 里。
8. **评分历史重算**：已有规则版本号与「跨版本不可比较」判定，但没有对历史对局按新版本批量重算的入口。

## v0.4.0 收尾已完成（此前列在未完成项里）

- 单实例：Windows 用户级互斥量 + 按窗口标题聚焦已有实例，且在数据库初始化之前判定
- SQLite 一致性备份：改用官方 Online Backup API，备份后实际打开并做 `integrity_check`
- 宿主事件订阅：`subscribeEvents` / `unsubscribeEvents` 可用，状态变化以 `game-state` 事件推送
- 评分引擎：按模式重排权重（大乱斗 / 斗技场不吃视野与经济权重），规则版本 `sh-lol-score-v1.3.0`
