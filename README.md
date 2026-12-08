<div align="center">
  <img src="assets/brand/riftkit-icon-1024.png" width="128" height="128" alt="上号 · 峡谷工具箱 (ShangHao RiftKit)" />
  <h1>上号 · 峡谷工具箱 (ShangHao RiftKit)</h1>
  <p><strong>你的英雄联盟国服对局工具箱</strong></p>
  <p>一款独立、模块化、可持续迭代的英雄联盟国服桌面工具（零 DLL 注入 · 零前置 Loader · 深色桌面美学）</p>
  <p>
    <code>简洁</code> · <code>实用</code> · <code>自由配置</code> · <code>独立更新</code>
  </p>
</div>

---

## 核心定位与设计原则

- **纯合规零注入架构**：不依赖 Pengu Loader，不修改/注入游戏客户端进程或 DOM；全部实战功能基于本地官方 **LCU API** 与 **Live Client Data API**（严格限制 `127.0.0.1` 回环），并内置自动置顶/贴靠工作区体验。
- **聚焦 5 大高频工作区 + 底层设置**：收敛繁杂入口为 **概览 / 战局 / 战绩 / 出装 / 工具箱** 与底部 **设置**，默认采用中性炭黑分层深色界面（支持切换浅色与跟随系统），关键数据统一等宽数字对齐（`tabular-nums`）。
- **诚实隔离实况与演示**：未启动游戏或未进对局时保持干净状态并清晰标注「演示 / 实况」，绝不将离线演示样本伪装为真实对局数据。
- **开黑与独立双模式**：支持独立完整运行；连接「上号」宿主（`ShangHao Toolbox Protocol v1` Named Pipe）后，自动识别同语音房队友并支持一键同步战况。

---

## 核心功能矩阵

### 1. 战局洞察（5v5 Scout）
- **高信噪比对称 5v5 面板**：英雄头像 + 分路角标 + 召唤师技能/基石符文 + 段位徽章 + 等宽胜率/KDA + 综合战力评分与自定义 6 档趣味标签。
- **伤害构成对比栏**：顶部实时展示己方与敌方 **AD / AP / 混合伤害比例**，辅助一秒判断出装与抗性选择。
- **开黑同车与上号联动**：自动识别共同对局小队并用同色左侧竖条标注，同时高亮当前「上号」语音房开黑队友。
- **独有整齐选人战报（`1楼~5楼`）**：一键复制或通过 LCU 选人聊天通道发送对齐排版的中性战力摘要（支持过滤自身与自定义档位）。
- **本地避坑 / 大腿小本本**：点击任意玩家卡片可在详情抽屉一键记录「大腿 / 避坑」标签并持久化至本地 SQLite，下次排到自动提醒。

### 2. 实战自动化与准备（Rust 后端 + 防误 Ban 保护）
- **智能自动接受对局**：进入 `ReadyCheck` 时通过标准 LCU 接口自动确认，随时一键关停。
- **防内讧自动选禁（1–3 顺位候选）**：自动读取队友已预选（Hover）英雄，若目标命中队友预选则**自动跳过并顺延安全目标**，绝不误 Ban 队友。
- **大乱斗（ARAM）替补席秒抢**：支持配置预设优先级列表与自定义延迟，替补席出现目标英雄时自动换入。
- **D/F 闪现自适应一键符文**：自动记忆你的闪现键位（`D` 或 `F`），在出装/详情页一键写入推荐符文页并同步召唤师技能。
- **客户端轻量状态切换 & 好友动态**：支持一键切换 `在线 / 离开 / 离线隐身` 状态，并在概览展示好友当前游戏模式与对局进度。

### 3. 战绩、出装百科与海克斯图标库
- **战绩与车队档案**：个人战绩明细、评分拆解、CSV/JSON 导出、车队默契档案与避坑名单集中管理。
- **峡谷 / 大乱斗 / 斗魂竞技场**：展示英雄 **T 级徽章（T1/T2）**、推荐出装路径、技能加点、大乱斗平衡修正，以及完整匹配 **海克斯强化真实图标** 的图鉴检索与收藏。
- **三级资源兜底链**：本地静态资源（经量化压缩） → Data Dragon / CommunityDragon 官方 CDN 回退 → 精致矢量兜底图标，确保实战无碎裂图。

---

## 技术栈与目录结构

| 层级 | 核心实现 |
| --- | --- |
| **桌面内核 & 后端** | Tauri v2 + Rust（`tokio` / `reqwest` / `rustls` / `rusqlite` SQLite WAL + Windows DPAPI 安全存储） |
| **前端架构** | React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Zustand（按 `lcu / automation / scout / squad / ui` 切片订阅） |
| **宿主联动协议** | Windows Named Pipe `\\.\pipe\ShangHao.Toolbox.LoL.v1` + [packages/host-sdk](packages/host-sdk/src/index.ts) |
| **合规台账** | [docs/COMPLIANCE.md](docs/COMPLIANCE.md) · [docs/HOST_PROTOCOL.md](docs/HOST_PROTOCOL.md) · [docs/SECURITY.md](docs/SECURITY.md) |

---

## 本地开发与验证

```powershell
# 安装依赖
pnpm install

# 类型检查、单元测试与前端生产构建
pnpm run typecheck
pnpm test
pnpm run build

# Rust 后端检查、单测与桌面端打包
cargo check --offline --manifest-path src-tauri/Cargo.toml
cargo test --offline --manifest-path src-tauri/Cargo.toml
cargo build --offline --release --features custom-protocol --manifest-path src-tauri/Cargo.toml
```

> 说明：如运行在无网络离线环境，可参考 `package.json` 中的 `assets:fetch` 在线同步静态资源；本地 LCU 测试与 UI 自动化回归可通过 `pnpm run verify:visual` 验证。
