<p align="center"><img src="assets/brand/riftkit-icon-1024.png" width="76" alt="上号 · 峡谷工具箱"></p>

<h1 align="center">上号 · 峡谷工具箱 (ShangHao RiftKit)</h1>

<p align="center">
  面向英雄联盟国服的轻量化桌面工具箱：选人战力洞察、分路选禁自动化、双行战报拼图、全英雄配装符文一键导入与海斗图鉴，基于 Tauri 2 + React + Rust 构建，开源免费、不读取游戏内存、不注入客户端。
</p>

<p align="center">
  <a href="https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest"><b>下载最新 Windows 版</b></a>　·　
  <a href="https://github.com/soberbw-hash/ShangHao-RiftKit/releases">更新记录</a>　·　
  <a href="docs/KNOWN_LIMITATIONS.md">已知限制</a>　·　
  <a href="docs/COMPLIANCE.md">使用边界</a>
</p>

---

## 下载与安装说明

> 需要 **Windows 10 / 11 64 位** 与系统自带 **WebView2**；当前推荐从 [Releases 页面](https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest) 选择以下版本：

| 下载文件 | 体积 | 适用场景 | 说明 |
| --- | --- | --- | --- |
| **`ShangHao-RiftKit-*-x64-setup.exe`** | ~9.6 MB | **绝大多数用户 / 首次安装（推荐）** | 标准安装向导，自动生成桌面快捷方式并支持应用内一键签名升级 |
| **`ShangHao-RiftKit-*-portable.zip`** | ~10.5 MB | 便携免安装 / U 盘随带 | 完整解压至文件夹后运行（保留同目录 `riftkit-updater.exe` 即可在线升级） |
| **已在用上号** | — | 上号工具箱宿主联动 | 可直接通过上号联动面板配对拉起，亦支持独立运行与独立更新 |

- 安装版与便携版共用本地用户数据目录，升级或切换运行方式不会丢失战绩缓存与个人偏好。
- 默认以普通权限运行，所有远程更新包与攻略数据包均通过本地 Ed25519 公钥签名及 SHA-256 校验后才生效；未做 Authenticode 代码签名时如遇系统提示，请核对官方 Release 校验摘要。

---

## 核心功能一览

### 1. 对局洞察与局内悬浮窗

- **选人即时洞察**：进入英雄选择后自动展示双方阵容、识别国服大区与段位徽章，并并发拉取近 30 场战绩估算综合战力与团队伤害构成。
- **局内智能悬浮窗**：紧贴客户端或游戏边缘展示，随对局阶段自动切换「队伍 / 选人 / 海克斯 / 攻略」页签，并支持在选人阶段一键发送阵容提示或手动/自动应用推荐符文与出装。
- **大乱斗与海斗适配**：支持识别替补席英雄胜率排行与平衡性修正，大乱斗可开启替补席候选秒抢；进入海克斯三选一界面时，通过 Windows 原生 OCR 自动匹配强化方案并提示适配度。

<p align="center">
  <img src="docs/readme/overlay-guide.jpg" width="340" alt="局内悬浮窗：智能切页与一键导入符文出装">
</p>

---

### 2. 战绩分析、三位数战力与开黑档案

- **WeGame 同款 KD 与模式隔离**：全端 KD 采用近 30 天口径与 `(K + A) / D * 3` 算式；召唤师峡谷单双/灵活/匹配与极地/海斗/斗魂等娱乐模式样本严格隔离统计，互不污染。
- **150–999 三位数战力体系**：基于时间衰减有效样本与多维表现生成 `150–999` 战力值（`500` 为基准），直观区分不同水平区间。
- **个人分析与单局拆解**：提供 6 维六边形能力雷达图、近期评分趋势折线图与单局正负评分拆解；支持按 `名字#编号` 查询他人公开战绩，接入 DeepSeek 或本地 Ollama 等 OpenAI 兼容模型即可一键 AI 复盘。
- **开黑档案**：实时识别常用好友在线/对局状态、已开局时长与大乱斗完局提醒，方便等人开黑。

---

### 3. 自动化选禁与双行战报排版

- **分路独立选禁与进房预设**：可分别配置「匹配/通用」及「上单 / 打野 / 中单 / 下路 / 辅助」五个分路的独立自动选人与禁用开关、多顺位候选与腾空位，支持排位进房间后自动设置主/副分路偏好，自动避让队友预选英雄。
- **拟真随机延迟**：自动接受对局、自动选禁与大乱斗备战席抢人内置毫秒级随机抖动，降低机械操作风险。
- **三套统一字数战力标签**：「马匹三字（通天代 / 纯大腿 / 上等马 / 中等马 / 下等马 / 小牛马）」、「直白两字」、「趣味三字（大魔王 / 强力腿 / 靠谱哥 / 正常人 / 下饭王 / 真坐牢）」一键切换，并可勾选仅发送指定档位标签。
- **默认双行战绩与拼图排版**：默认发送包含 `🔥连胜 / 💔连败` 与近场击杀战绩的「双行战绩」，也可切换「极简单行」或通过可视化拖拽拼图自定义行内顺序，弹窗内置 **268px 客户端聊天框窄窗实时预览** 防止误换行。

| 选禁自动化与战力标签 | 队内战报拼图与窄窗预览 |
| :---: | :---: |
| ![选禁自动化与战力评价标签配置](docs/readme/automation-rules.jpg) | ![队内战报双行默认与拼图自定义预览](docs/readme/report-preview.jpg) |

---

### 4. 英雄攻略百科、海斗图鉴与大法师计算器

- **173 名英雄 16.24 资料库**：覆盖英雄梯队、难打克制与推荐搭档、多套合并去重六神装与多套符文方案，支持 **中文同音字 / 拼音首字母 / 外号 / 英文** 搜索，选定英雄即可一键或自动写入客户端符文页与商店配装方案。
- **海斗图鉴（ARAMKit 16.24 全分段数据）**：支持 **组合胜率**（双强化搭配）、**装备联动**、**强化池检索**、**双英雄对比** 与 **属性互转试算**，清晰标明胜率、选取率与样本场次。
- **大法师互刷计算器**：勾选英雄、海克斯强化与急速装备，快速判断 Q ⇄ W 等双技能/三技能组合达到无限互刷所需的冷却缩减缺口与推荐加点等级。

![英雄攻略：多套出装符文、海斗9强化与技能加点](docs/readme/champion-guide.jpg)

| 海斗图鉴（双强化与装备联动） | 大法师冷却互刷计算器 |
| :---: | :---: |
| ![海斗图鉴：组合胜率与样本筛选](docs/readme/arena-codex.jpg) | ![大法师计算器：互刷急速缺口与等级控点](docs/readme/archmage-calc.jpg) |

---

## 界面与工程特性

- **浅色液态玻璃与 HarmonyOS Sans SC**：全界面采用统一浅色毛玻璃视觉风格与完整中文 HarmonyOS Sans SC 字体，并针对 **1K / 2K / 4K** 与 **100% / 125% / 150% DPI** 做自适应与零微滚动校验。
- **轻量化包体**：主程序内嵌全量图标均按原尺寸无损观感转换为 WebP，NSIS 安装包仅 ~9.6 MB，加载零网络依赖即可展示本地静态百科。
- **扩展阅读**：
  - [自动化规则与延迟说明](docs/AUTOMATION.md)
  - [合规与使用边界](docs/COMPLIANCE.md)
  - [本地战绩与会话保存机制](docs/SESSIONS.md)
  - [数据来源说明](docs/DATA_SOURCES.md)
  - [上号宿主通信协议](docs/HOST_PROTOCOL.md)
  - [签名更新校验协议 (v2)](docs/UPDATE_PROTOCOL.md)

<details>
<summary>本地开发与校验指令（开发者展开）</summary>

使用 **Rust + Tauri 2 + Vite / React / TypeScript** 工具链。克隆仓库后在根目录执行：

```powershell
pnpm install
pnpm run verify            # typecheck + eslint + vitest + vite build
pnpm run verify:visual     # Playwright 自动化渲染、图标完整性与 DPI 溢出检查
node scripts/version.mjs check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

- 版本号以 [package.json](package.json) 为准，同步更新见 `node scripts/version.mjs sync`。
- `pnpm run verify:visual` 基于静态预览与浏览器截图验证界面布局，不替代国服客户端实机联调；更多说明见 [开发文档](docs/DEVELOPMENT.md)、[系统架构](docs/ARCHITECTURE.md) 与 [发布流程](docs/RELEASE.md)。

</details>

---

## 开源协议

本项目依据 [AGPL-3.0-or-later](LICENSE) 开源协议发布；使用或二次分发请保留原作者署名与协议声明。
