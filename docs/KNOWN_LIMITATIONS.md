# KNOWN_LIMITATIONS.md — 已知限制与待实机项

1. **国服实时客户端实机验证（`verified-cn-live`）**：本开发环境未运行真实国服《英雄联盟》客户端与实时对局，LCU 探测/lockfile 适配与状态机已在 Rust/TS 单元测试及模拟客户端中验证通过，真实国服排队/选人/加载全阶段需实机补测。
2. **Authenticode 与正式更新发布渠道**：当前未配置正式代码签名证书与线上 Release 服务器；独立更新器已完成 Ed25519 测试签名、SHA-256、防降级与路径穿越防护的完整本地闭环验证。
3. **硬件温度传感器与 PresentMon ETW**：普通用户权限下部分主板/显卡温度传感器不可读取，性能中心对不可读传感器如实显示 `N/A（需专用驱动/未暴露）`，绝不伪造温度数值；PresentMon CLI 为可选外部探测集成，缺失时采用 Windows 进程/CPU/内存/网络官方 API 采集并明确标注口径。
4. **上号主程序工具箱入口**：依据隔离铁律，本次未修改原 `C:\Users\sober\sh3424-release` 任何代码；已提供完整 `integration/manifest/`、`packages/host-sdk/`、`integration/mock-host/` 与 `integration/host-example/` 供独立授权任务接入。
