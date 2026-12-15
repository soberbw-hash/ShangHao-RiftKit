<p align="center"><img src="assets/brand/riftkit-icon-1024.png" width="76" alt="上号 · 峡谷工具箱"></p>

<h1 align="center">上号 · 峡谷工具箱</h1>

<p align="center">玩英雄联盟国服时，选人看阵容，打完查战绩，想换打法就翻攻略。</p>

<p align="center"><a href="https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest">下载 Windows 版</a>　·　<a href="docs/KNOWN_LIMITATIONS.md">已知限制</a>　·　<a href="https://github.com/soberbw-hash/ShangHao-RiftKit/releases">更新记录</a></p>

## 先选一种打开方式

- **经常用**：下载文件名以 `x64-setup.exe` 结尾的安装版，按提示安装。
- **先试试**：下载以 `portable.zip` 结尾的便携版，完整解压后启动。
- **已经在用上号**：也能从上号工具箱打开。插件可以独立运行、单独更新，不用为它重装上号。

需要 Windows 10 / 11 64 位和 WebView2。安装版与便携版共用 `%LOCALAPPDATA%\ShangHao-LoL` 下的用户数据。程序默认用普通权限运行。当前未做 Authenticode 代码签名；请核对发行来源和校验文件，遵守设备安全策略。

## 打一局，什么时候看什么

| 什么时候 | 打开哪里 | 你能看到什么 |
| --- | --- | --- |
| 选人时 | 战局洞察 | 客户端当前提供的阵容、分路、符文、段位、近期表现和伤害构成 |
| 想看某个玩家 | 战绩 → 玩家查询 | 粘贴 `名字#编号` 查询可见战绩，点进单局看装备、输出、承伤和视野 |
| 这一局打完 | 单局详情 | 看表现拆解；配置自己的模型后可做 AI 复盘 |
| 换英雄或换模式 | 攻略 | 翻出装、加点、强化图鉴；海斗图鉴可比较双强化和装备组合 |

没有连上客户端时，请认准「演示」和「实况」标记。可查到的场次取决于客户端提供的记录，本地历史会随使用累积，不等于完整生涯战绩。组队信息还需要上号授权，不能把同队记录直接当作一起开黑的证据。

## 看看攻略怎么用

使用浏览器预览与项目自带静态资料。没有连接国服客户端、读取账号或测试自动化。

**按英雄查出装和符文**

![峡谷工具箱攻略页的英雄列表、推荐出装、符文和技能加点](docs/readme/champion-guide.jpg)

**用海斗图鉴对比双强化**

![海斗图鉴中可切换组合胜率、装备联动与样本场次](docs/readme/arena-codex.jpg)

## 选人、快捷沟通和提醒

可以准备多顺位选禁候选、队友预选避让和大乱斗替补席偏好。常用短语、阵容摘要用于选人阶段；进游戏后不能据此往局内聊天里发消息。

自动接受、自动选禁等行为在不同客户端上的表现需要实机核验。按需开启，先看[自动化说明](docs/AUTOMATION.md)和[使用边界](docs/COMPLIANCE.md)。程序不读取游戏内存，不注入客户端；这不代表获得官方背书。

[战绩如何保存](docs/SESSIONS.md) · [数据来源](docs/DATA_SOURCES.md) · [上号联动](docs/HOST_PROTOCOL.md) · [更新校验](docs/UPDATE_PROTOCOL.md)

<details>
<summary>本地开发与验证</summary>

使用 Rust、Tauri 与前端工具链。克隆后在仓库根目录执行：

```powershell
pnpm install
pnpm run verify
pnpm run version:check
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
```

版本以 [package.json](package.json) 为准。`pnpm run verify:visual` 用于检查界面，不能替代国服实机验证。构建和发布请分开操作，见[开发说明](docs/DEVELOPMENT.md)、[架构](docs/ARCHITECTURE.md)和[发布流程](docs/RELEASE.md)。

</details>
