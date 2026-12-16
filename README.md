<p align="center"><img src="assets/brand/riftkit-icon-1024.png" width="76" alt="上号 · 峡谷工具箱"></p>

# 上号 · 峡谷工具箱

**英雄联盟国服的 Windows 桌面助手。** 选人时看看阵容缺什么，换英雄时查一套出装，打完再拿实际表现对照。可以独立使用，也能从[上号](https://github.com/soberbw-hash/shanghao)打开。

**[下载 Windows 版](https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest)** · [版本记录](CHANGELOG.md) · [已知限制](docs/KNOWN_LIMITATIONS.md) · [数据来源](docs/DATA_SOURCES.md)

![使用流程示意：在攻略中查搭配，连接客户端看阵容，打完在战绩里复盘](docs/readme/match-tour.svg)

## 第一次打开

1. 使用 Windows 10 / 11 x64 和 WebView2。日常使用选 `x64-setup.exe`，想先试试选 `portable.zip` 并完整解压。已安装上号的用户也可以从「工具箱」安装，两个程序分别更新。
2. 暂时不登录游戏也能先翻攻略。要看实际战绩，请启动国服客户端、登录，在桌面助手的「设置 → 通用 → 当前连接」核对账号、大区和阶段。
3. **看清「演示」和「实况」标记。** 下图用浏览器预览和项目静态资料展示布局，不是某位玩家的真实对局。

安装版和便携版共用 `%LOCALAPPDATA%\ShangHao-LoL` 下的数据。程序默认以普通权限运行。发布清单有签名，但当前程序没有 Authenticode 代码签名。请从正式发行页下载并核对 `SHA256SUMS.txt`，遵守设备安全策略。

## 换英雄：先挑打法，再看细节

在「攻略」里选英雄和分路。对照不同的出装、基石符文和加点顺序，再看常见克制与搭档。如果阵容或模式不同，别只盯第一套推荐。

![英雄攻略：左边切换英雄，右边比较装备、符文和加点](docs/readme/champion-guide.jpg)

**玩海斗？** 进入图鉴，按名字、简称或外号找英雄。对比双强化和装备联动时，把胜率和样本场次放在一起看。资料快照不是本场对局的实时预测。

![海斗图鉴：按英雄筛选强化组合，比较胜率、选取率和样本](docs/readme/arena-codex.jpg)

## 组队和选人：知道谁在等，阵容缺什么

| 想做的事 | 到哪里看 |
| --- | --- |
| 等朋友打完这局 | 「战绩 → 开黑档案」查看在线熟人动态，对正在对局的好友点「等他打完」，等他返回大厅时提醒 |
| 看双方阵容 | 「战局洞察」按客户端实际提供的信息展示分路、符文、近期表现和伤害构成。悬浮窗可随阶段切换内容 |
| 提前想好备选 | 分路设置多顺位候选，考虑队友预选和大乱斗替补席偏好。常用短语、阵容摘要只用于选人阶段，不能据此在局内发言 |

同队记录不代表主动组队。只有获得上号房间上下文授权，才可以结合房间信息判断一起开黑的情况。[上号联动说明](docs/HOST_PROTOCOL.md)

## 赛后：先看一局，再看趋势

- **查人**：在「战绩 → 玩家查询」粘贴 `名字#编号`，查看客户端允许展示的记录。匿名和隐藏信息不会被补全。
- **复盘一局**：在单局详情对照装备、输出、承伤和视野；AI 复盘也在这里，需要配置自己的模型。使用外部服务前确认允许提交相关对局数据。
- **看长期表现**：「个人分析」按英雄、模式和能力维度整理本地样本。少于四场先显示「数据积累中」。客户端返回场数有限，[保存在本机的战绩](docs/SESSIONS.md)不代表完整生涯。

## 服务边界与排查

- **看不到刚才那局？** 先确认连接状态、账号和大区。结算同步、选人记录、播报和自动接受或选禁仍需在对应客户端实际核验，不能凭演示页判断生效。
- **哪些操作需要留意？** 在使用任何自动化前先阅读[功能说明](docs/AUTOMATION.md)和[使用边界](docs/COMPLIANCE.md)，以游戏及平台规则为准。项目不提供内存读取、注入、还原匿名身份或自动对局操作，不代表获得官方背书。
- **更新失败？** 核对[更新校验机制](docs/UPDATE_PROTOCOL.md)和发行文件；不要通过关闭系统防护来处理。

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


[项目许可 · AGPL v3](LICENSE) · [更新历史](https://github.com/soberbw-hash/ShangHao-RiftKit/releases)
