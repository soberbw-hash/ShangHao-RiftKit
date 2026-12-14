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

## 下载

**[⬇ 前往 Releases 下载](https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest)**

两种形态，同一份用户数据（`%LOCALAPPDATA%\ShangHao-LoL`）：

- **安装版**：`ShangHao-RiftKit-<版本>-x64-setup.exe`，每用户安装到
  `%LOCALAPPDATA%\Programs\ShangHao-RiftKit`，不需要管理员权限，带开始菜单与桌面快捷方式
- **便携版**：解压即用，适合放 U 盘或临时试用

其他说明：

- Windows 10 / 11 64 位，需要 WebView2 运行时（Win11 自带）
- 默认以普通权限启动；需要提权的操作会在界面里明确提示「以管理员身份重启」
- 首次运行若提示「未知发布者」，点「更多信息 → 仍要运行」（当前没有 Authenticode 证书）
- 正式版内置签名清单与公钥，启动后自动检查更新，退出或点「重启峡谷工具箱」时完成替换
- 完整更新记录见 [Releases](https://github.com/soberbw-hash/ShangHao-RiftKit/releases)

> 当前源码版本 v0.6.0。正式发布只由版本标签触发，已发布的版本不可变。

---

## 核心定位与设计原则

- **纯合规零注入架构**：不依赖 Pengu Loader，不修改/注入游戏客户端进程或 DOM；全部实战功能基于本地官方 **LCU API** 与 **Live Client Data API**（严格限制 `127.0.0.1` 回环），并内置自动置顶/贴靠工作区体验。
- **聚焦 5 个高频工作区 + 底层设置**：收敛为 **战局洞察 / 选禁自动化 / 战绩 / 资料 / 客户端** 与底部 **设置**，默认采用中性炭黑分层深色界面（支持切换浅色与跟随系统），关键数据统一等宽数字对齐（`tabular-nums`）。
- **诚实隔离实况与演示**：未启动游戏或未进对局时保持干净状态并清晰标注「演示 / 实况」，绝不将离线演示样本伪装为真实对局数据。
- **开黑与独立双模式**：支持独立完整运行；从「上号」工具箱打开可配对并接收主题。语音房和转录需上号另行授权推送，3.5.2 尚未提供。

---

## 核心功能矩阵

### 1. 战局洞察（5v5 Scout）
- **高信噪比对称 5v5 面板**：英雄头像 + 分路角标 + 召唤师技能/基石符文 + 段位徽章 + 等宽胜率/KDA + 综合战力评分与自定义 6 档趣味标签。
- **伤害构成对比栏**：顶部实时展示己方与敌方 **AD / AP / 混合伤害比例**，辅助一秒判断出装与抗性选择。
- **开黑同车与上号联动**：自动识别共同对局小队并用同色左侧竖条标注，上号授权推送房间成员后可高亮同房队友。
- **独有整齐选人战报（`1楼~5楼`）**：一键复制或通过 LCU 选人聊天通道发送对齐排版的中性战力摘要（支持过滤自身与自定义档位），也可在进入选人后自动发送一次。
- **查人（名称 / # / 编号）**：三段式输入，粘贴 `名字#1234` 整串会自动识别并填好两边；可在「战绩 → 玩家查询」查看。

- **逐场详情**　对局概览每人最多 30 场，点击己方或敌方卡片查看公开战绩，按需扩展到 100 场。点击任意一局查看装备、伤害、承伤和视野。
- **海斗图鉴**　在「攻略」按英雄查看双强化与强化装备联动的胜率和场次、反查强化、比较英雄及试算属性互转。图鉴采用 [ARAMKit 16.24 全分段快照](https://aramkit.cn/zh-CN/champions/ryze)。局内提示在卡名上方显示评级、胜率与选取率。

### 2. 实战自动化与准备（Rust 后端 + 防误 Ban 保护）
- **智能自动接受对局**：进入 `ReadyCheck` 时通过标准 LCU 接口自动确认，随时一键关停。
- **防内讧自动选禁（1–3 顺位候选）**：自动读取队友已预选（Hover）英雄，若目标命中队友预选则**自动跳过并顺延安全目标**，绝不误 Ban 队友。
- **大乱斗（ARAM）替补席秒抢**：支持配置预设优先级列表与自定义延迟，替补席出现目标英雄时自动换入。
- **选人聊天快捷消息**：常用沟通短语一键发送到选人聊天通道，大厅外自动复制到剪贴板。

### 3. 战绩、资料百科与海克斯图标库
- **个人战绩与单局复盘**：本机对局明细、模式 / 胜负筛选、单局评分拆解；接入自己的模型后可对本局生成战术复盘。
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

### 一条命令出包 / 发版

```powershell
# 构建 release（会先关掉运行中的实例，再校验 exe 里嵌的确实是本轮前端）
pnpm run rebuild

# 版本一致性（package.json 是唯一真源，不一致会中止）
pnpm run version:check

# 构建 + 提交 + 打标签 + 推送 + 建 GitHub Release（已存在的标签/Release 会中止）
powershell -ExecutionPolicy Bypass -File scripts/publish-release.ps1 -Version 0.4.0
```

> 程序以管理员权限运行时无法被普通权限结束，`rebuild-release.ps1 -AllowRunning` 会把被占用的 exe 改名让路，从而在不退出程序的情况下完成构建。

> 说明：如运行在无网络离线环境，可参考 `package.json` 中的 `assets:fetch` 在线同步静态资源；本地 LCU 测试与 UI 自动化回归可通过 `pnpm run verify:visual` 验证。
