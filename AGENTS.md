# AGENTS.md — ShangHao-LoL 工程强制规范

> 唯一工作区边界：`C:\Users\sober\.gemini\antigravity\scratch\ShangHao-LoL`

## 1. 隔离红线（最高优先级）
1. **绝对禁止**修改、写入、删除、格式化或安装依赖到原有「上号（ShangHao）」主程序目录（`C:\Users\sober\sh3424-release` 或其他非本仓库路径）。
2. 禁止以 Git Submodule 依附主程序、禁止共享主程序数据库、禁止从主程序源码目录动态加载代码、禁止修改主程序配置文件/音频服务/录音文件。
3. 所有宿主联动必须通过 `ShangHao Toolbox Protocol v1`（见 `docs/HOST_PROTOCOL.md`）及受控本地 Named Pipe 完成；宿主最小接入示例仅放在 `integration/host-example/`。

## 2. 合规与安全红线
1. **禁止开发与提供**：游戏录像/回放/自动高光/视频剪辑、内存读取/DLL 注入/封包篡改、反作弊绕过、匿名身份还原/强查隐藏战绩、自动走位/连招/正式对局脚本、无 CD 换英雄、违法强化实时胜率推荐或自动选择、未拥有皮肤解锁、伪造对外段位、密码收集、关闭系统安全或来历不明驱动、不可恢复的系统优化。
2. 自动化候选（自动接受/选禁/交换/符文配置/点赞等）必须严格按 `docs/COMPLIANCE.md` 核验国服适用依据；默认关闭，未获准前仅提供提醒/手动确认/本地预设，禁止模拟键鼠绕开限制。
3. AI 密钥与敏感凭据仅存 OS 安全存储（Windows Credential Manager / DPAPI），绝不写入普通 JSON、日志或提交仓库。

## 3. 开发与验证纪律
1. 任何功能开发前先核对 `docs/PRODUCT_SPEC.md`、`docs/IMPLEMENTATION_PLAN.md` 与 `docs/FEATURE_MATRIX.md`。
2. 功能行与开关由统一 `FeatureRegistry` 驱动，禁止假开关、假数据、空白壳页面或 TODO 冒充完成；不可用或待实机条件的功能如实标注状态（`planned` / `implemented-unverified` / `verified-local` / `verified-cn-live` / `blocked` / `excluded`）。
3. 视觉严格遵循 `docs/DESIGN_SYSTEM.md` 提取自上号主程序的真实 Token 与液态玻璃语言，禁止私自改为高饱和赛博朋克/紫蓝渐变后台模板。
4. 每次改动必须执行类型检查、单元测试、构建与视觉截图检查，并更新 `docs/PROGRESS.md`。

## 4. 关键文档索引
- 产品总规范：[docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md)
- 实施计划：[docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- 需求与功能矩阵：[docs/FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md)
- 架构说明：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- 设计系统（提取自上号 v3.4.25）：[docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
- 宿主协议 v1：[docs/HOST_PROTOCOL.md](docs/HOST_PROTOCOL.md)
- 独立更新协议：[docs/UPDATE_PROTOCOL.md](docs/UPDATE_PROTOCOL.md)
- 合规台账：[docs/COMPLIANCE.md](docs/COMPLIANCE.md)
- 调研记录：[docs/RESEARCH.md](docs/RESEARCH.md)
- 数据源说明：[docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)
- 安全规范：[docs/SECURITY.md](docs/SECURITY.md)
- 进度记录：[docs/PROGRESS.md](docs/PROGRESS.md)
