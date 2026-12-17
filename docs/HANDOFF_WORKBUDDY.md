# 上号 · 峡谷工具箱（ShangHao RiftKit）开发交接文档

> 生成时间：2026-12-17 22:32 (UTC+8)
> 仓库路径：`C:\Users\sober\.gemini\antigravity\scratch\ShangHao-LoL`
> 远端仓库：`https://github.com/soberbw-hash/ShangHao-RiftKit.git`
> 交接对象：WorkBuddy（中文沟通）

---

## 一、当前基线与工作区状态

1. **已提交并发布的基线版本**：`v0.8.14`（提交 `fded294`，GitHub Release 已本机打包上传：`https://github.com/soberbw-hash/ShangHao-RiftKit/releases/tag/v0.8.14`）。
2. **当前工作区未提交的已完成改动（基于 `fded294`，已通过 `npm.cmd run verify` 与 `npm.cmd run verify:visual`）**：
   - **战局洞察 · 5v5 段位整列对齐**：
     - [src/features/prophet/PlayerScoutCard.tsx](src/features/prophet/PlayerScoutCard.tsx)：将卡片网格从 `grid-cols-[auto_minmax(0,1fr)_72px_auto]` 改为固定列宽 `grid-cols-[auto_minmax(0,1fr)_76px_172px]`，段位列 `w-[76px]`、右侧战力列 `w-[172px]`，保证整列段位徽章垂直对齐，不再随胜率位数（如 `0%` vs `44.8%`）或 `暂无战绩` 左右偏移。
   - **商店出门装永远置顶 + 海斗独立出门装体系**：
     - [src/stores/slices/automationSlice.ts](src/stores/slices/automationSlice.ts)：`ProphetOptionsConfig` 新增 `seaStarterMode?: "guardian" | "rush" | "custom" | "off"`（默认 `"guardian"`）与 `seaStarterItems?: string[]`。
     - [src/features/augments/shop.ts](src/features/augments/shop.ts)：
       - `shopBlocks` 改为**出门装永远排第一栏**（标题 `★ <英雄名> · 出门装` / `★ <英雄名> · 海斗出门装`，保留英雄名确认），首选流派放第二栏（`★ <流派名>`），消灭“长-短-长”排版断层。
       - 海斗模式（`preferSea = true`）彻底剔除 `生命药水 (2003)`、`复用型药水 (2031)`、`红水晶 (1028)`、多兰系列与打野宠；支持 4 种模式：`guardian`（默认：对应 950G 守护者神器 `3184/3177/3112/2051` + 首件核心散件 + 鞋子）、`rush`（直憋首件大件与散件，不放守护者）、`custom`（自定义最多 6 件）、`off`（不导出门栏，首栏直接六神）。
     - [src/features/augments/SeaStarterPicker.tsx](src/features/augments/SeaStarterPicker.tsx)：新增“海斗出门装单独设置”紧凑条与弹窗组件（挂载于 [LoadoutPanel.tsx](src/features/augments/LoadoutPanel.tsx) 与 [GuidesPage.tsx](src/pages/GuidesPage.tsx)）。
     - [src/features/augments/loadout.ts](src/features/augments/loadout.ts) 与 [tests/loadout.test.ts](tests/loadout.test.ts)：已接入并补充全套单测。
3. **补充说明**：
   - **本地桌面版已同步重编**：[src-tauri/target/release/shanghao-lol.exe](src-tauri/target/release/shanghao-lol.exe)（`2026-12-17 22:33:18`，`11.7 MB`）已包含上述工作区全部改动，双击桌面「上号 · 峡谷工具箱」快捷方式即可直接体验。
   - **本地可点击设计原型**：`C:\Users\sober\.gemini\antigravity\brain\a59f2a11-98c5-44c0-92a9-7afa8fe6ddfd\tab-overlay-prototype.html`（展示了局内 `Tab` 与扩展战况面板的海克斯暗金 UI 与 UI 缩放效果）。
   - 用户明确**暂不修改软件名称**（“名字你就先别动”）。

---

## 二、待开发任务清单（按推荐顺序推进）

### 任务 1：选人阶段 3 张英雄卡下方标签宽度收窄（修复溢出卡框）
- **用户反馈**：实拍图显示，海克斯大乱斗刚进选人「选择你的英雄」3 张英雄卡下方贴着的 `T3 胜率 49.1% | 暴击流` 条比上方英雄卡本体更宽，左右伸出卡框外，观感拥挤。
- **原因**：[src/features/augments/hudBadge.ts](src/features/augments/hudBadge.ts) 的 `cardBox` 使用 `Math.floor(width * 0.72 * space) - 6`，其中的 `space` 是相邻两张卡**中心点到中心点**的间距（含两卡之间的缝隙），未扣除卡间留白。
- **怎么做**：
  1. 在 `cardBox` 中，当 `draft === true`（选人 3 张英雄卡）时对宽度乘以收窄系数（约 `0.80 ~ 0.84`，例如 `Math.min(430, Math.floor(width * 0.72 * space * 0.82) - 6)`），使徽章宽度严格落于卡片正下方边框内，彼此保留清晰间距；
  2. 同时检查 `draft === false`（局内海克斯强化 3 选 1 卡）是否也有宽度超出卡框的情况，按需要同步微调；
  3. 确认 [tests/hudBadge.test.ts](tests/hudBadge.test.ts) 边界测试全部通过并补一条验证宽度不超过卡距 `0.85` 的断言。

---

### 任务 2：选人战绩条统一右侧字段（消灭 KDA 与“本英雄 0%”来回跳变）
- **用户反馈**：选人左侧每个队友下方的黑色战绩条里，有的人右边写 `KDA 10.6`，有的人右边写 `本英雄 0%`，标准不统一，且只玩 1 场输了就显示 `本英雄 0%` 容易误导（用户已明确同意按之前推荐方案修改）。
- **现状代码**：[src/features/augments/GameHud.tsx](src/features/augments/GameHud.tsx) 第 99–104 行：
  `second: personal.validCount ? "本英雄 " + personal.winRate + "%" : "KDA " + agg.kdaRatio.toFixed(1)`
- **怎么做**：
  1. 右侧默认**统一固定显示 `KDA X.X`**（整列看下来对齐统一）；
  2. 仅当玩家**当前英雄近期样本 `personal.validCount >= 3`** 时，才切换/标注带场次的“本英雄”信息（如 `本${personal.validCount}场 ${personal.winRate}%`），彻底避免 1~2 场偶然输赢显示 `本英雄 0%` / `100%` 顶掉 KDA。

---

### 任务 3：选人顶部「可用」备战席头像下方新增简明胜率徽章
- **用户反馈**：海克斯大乱斗 / 大乱斗选人界面的顶部「可用」备战席英雄（最多 10 个方格头像），希望在每个可用英雄头像底下挂一个小巧美观的简单胜率标签，排版舒适不遮挡。
- **现有基础**：
  - [src-tauri/src/game/mod.rs](src-tauri/src/game/mod.rs) 的 `parse_draft_snapshot` 已经从 LCU `/lol-champ-select/v1/session` 解析了 `bench`（`benchChampions` 的 `championId` 列表），前端目前在 `DraftAssistPanel` 等处读取；
  - 选人浮层主窗口状态在 [src-tauri/src/hud.rs](src-tauri/src/hud.rs) + [src/features/augments/GameHud.tsx](src/features/augments/GameHud.tsx)。
- **怎么做**：
  1. **数据同步**：让选人状态快照 / `hud::Frame`（或 `riftkit://draft-bench` 事件）在选人期同步当前 `bench` 英雄 ID 列表（最多 10 个）到 `augment-overlay` 窗口的 `GameHud.tsx`。
  2. **胜率与色阶**：海斗/大乱斗模式（`queueId === 2400 || queueId === 450`）从 `mayhem(heroId)` 取胜率；其它模式回退静态胜率/隐藏。配色沿用海克斯暗底：高胜率（≥52%）用海克斯青 `--hud-aqua`，中等用暖白/金色 `--hud-muted`/`--hud-gold`，低胜率（<48%）用 `--hud-danger`。
  3. **坐标与绘制**：
     - 参考用户截图：备战席位于 `LeagueClientUxRender` 窗口中上部（`y` 约 `0.075 ~ 0.145` 之间，共 10 个槽位横向等距排列，下方紧挨选人倒计时条，**注意千万不要压住倒计时数字与换人点击区域**）。建议把小药丸紧贴头像下沿（`h` 约 `16~22px` 物理像素，宽度略小于单个备战席头像宽度）。
     - 在 [src/features/augments/hudBadge.ts](src/features/augments/hudBadge.ts) 新增 `benchBox(frame, index)` 并补入 [tests/hudBadge.test.ts](tests/hudBadge.test.ts) 多分辨率（1080p / 2K / 4K）不重叠断言。
     - 在 [src-tauri/src/hud.rs](src-tauri/src/hud.rs) 的 `Frame::accepts` 放行备战席标签（或拆成 `"bench"` / `"draft_hud"` 类型，放宽总数上限至 `15` 并按标签 `y` 区间分别做合法性校验：`team` 在左侧、`bench` 在顶部 `y <= height * 0.18`），继续用 `WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT` 穿透窗口绘制，切出选人阶段自动清空。

---

### 任务 4（核心大功能）：游戏内 `Tab` 官方战绩面板附着 + `Tab + Space` 战况分析与胜率预测（含 UI 大小自适应）
> 用户已确认**全部按推荐设计执行**，并提出关键避坑：**波浪键 `~` 与 WeGame 冲突，不能用 `~`！**

1. **最终快捷键方案（零冲突、最顺手）**：
   - **单按 `Tab`（或玩家自改的计分板键）**：保持官方战绩面板正常展开，同时在其左右外侧附着轻量精简胶囊。
   - **切换详细战况面板**：推荐默认为 **`Tab + Space（空格）`**（按住 `Tab` 时，左手大拇指本来就在空格上；`Space` 在游戏内只回中镜头，与 WeGame、Windows 系统 `Alt+Tab`、LOL 技能 `QWERDF` 零冲突）。
     - 交互手感：按住 `Tab` 默认展示模式 ①（侧边附着条）；按住 `Tab` 期间按下 `Space`（点按切换或长按均可，建议按住 `Tab` 时点一下 `Space` 即切到模式 ②，再点一下 `Space` 切回模式 ①），**松开 `Tab` 立刻全部隐藏**。
     - 在「设置」里预留可选切换副键：`Space`（默认推荐）、`Ctrl`、`CapsLock`、鼠标侧键（`XButton1`）。

2. **真实 UI 缩放 & 玩家改键自适应（关键需求）**：
   - 实测用户本机 LOL 配置文件路径为 `C:\WeGameApps\英雄联盟（含经典模式）\Game\Config\PersistedSettings.json`（及 `game.cfg`），通用路径为 `<install_path>\Game\Config\PersistedSettings.json`。
   - 其中关键配置字段已实测确认存在：
     - `Game.cfg -> [HUD] -> GlobalScale`（本机用户实际值为 `0.5000`，即把游戏 UI 调小到 50%！不同玩家范围 `0.00 ~ 1.00+`）
     - `Game.cfg -> [HUD] -> MirroredScoreboard`（`1` 或 `0`，影响计分板双方是否镜像排布）
     - `Input.ini -> [HUDEvents] -> evtHoldShowScoreBoard`（如 `[Tab]`，兼容玩家自行改绑计分板键）
   - **实现要求**：
     - Rust 端进入 `ClientPhase::InGame` 时读取 `<install_path>\Game\Config\PersistedSettings.json`（带文件 mtime 缓存或进局读一次 + 定时检查，玩家中途改 UI 大小也能很快跟上），提取 `GlobalScale`、`MirroredScoreboard` 与 `evtHoldShowScoreBoard`。
     - 结合 [src-tauri/src/hud.rs](src-tauri/src/hud.rs) `foreground(false)` 获取的 `League of Legends.exe` 客户区 `[x, y, width, height]`，按 `GlobalScale` 等比例换算官方 Tab 计分板的中心矩形与 5 行高度，从而算出模式 ① 附着条的精确 `(x, y, w, h)` 以及模式 ② WebView 的等比缩放尺寸；同时在浮层右上角留一个极小的手动微调滑块（±15% 偏移，按分辨率记忆），给极端带鱼屏/超分屏兜底。

3. **真实局内数据接入（合规且完整）**：
   - [src-tauri/src/game/mod.rs](src-tauri/src/game/mod.rs) 第 1447 行已有 `https://127.0.0.1:2999/liveclientdata/playerlist` 请求框架；
   - 改为/新增拉取 `https://127.0.0.1:2999/liveclientdata/allgamedata`（公开免鉴权接口，严守合规，不读战争迷雾外信息）：
     - `gameData`: `gameTime`（对局秒数）、`gameMode`（`CLASSIC` / `ARAM` / `CHERRY` / `KIWI`）
     - `allPlayers`: 全部 10 名玩家的 `championName`、`riotId`/`summonerName`、`team`（`ORDER`/`CHAOS`）、`position`、`level`、`isDead`、`respawnTimer`、`scores`（K/D/A/CS/wardScore）、`items`（已购装备 `itemID`/`displayName`/`price`）
     - `events.Events`: 小龙（`DragonKill`）、巢虫（`HordeKill`）、先锋（`HeraldKill`）、大龙（`BaronKill`）、防御塔（`TurretKilled`）
   - 轮询只在 `ClientPhase::InGame` 且游戏窗口在前台时按需运行（约 1~1.5s 一次，避免卡顿）。

4. **双模式功能与《英雄联盟》暗金 UI 落地**：
   - **视觉色板**：直接沿用 [src/design-system/tokens.css](src/design-system/tokens.css) 第 169–177 行的海克斯暗青暗金体系（`#061620` / `#08121d` 底 + `#c8aa6e` / `#ffda85` 金色边框与强调 + `#64e8c4` 海克斯青 + `#ff948d` 危险红 + `#f6e3b9` 暖白次级字）。可直接参考 [tab-overlay-prototype.html](C:/Users/sober/.gemini/antigravity/brain/a59f2a11-98c5-44c0-92a9-7afa8fe6ddfd/tab-overlay-prototype.html)。
   - **模式 ①：单按 `Tab` 附着条（穿透原生渲染，`WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT`）**：
     - **不重复**原生面板已有的 KDA/补刀/装备，每行在官方记分板左右外侧贴 1 条紧凑胶囊：
       - 马力档位 + 近期胜率（如 `纯大腿 61%` / `下等马 27%`）
       - 本英雄≥3场熟练度 / 连胜连败 / 开黑标签（如 `绝活65%` / `8连败` / `开黑`）
       - 关键成装/经济提示角标（如 `已出金身` / `+1.2k`）
   - **模式 ②：`Tab + Space` 详细战况展开面板（`WS_EX_NOACTIVATE` 居中/悬停顶层浮窗，不抢游戏焦点）**：
     - 新建纯函数模块（如 `src/features/prophet/liveTactics.ts` 并附 Vitest 单元测试）：
       1) **局势一言判定 + 实时胜率预测**：依据双方已花装备总经济差、平均等级差、龙/巢虫/塔资源数 + 赛前 10 人英雄/玩家胜率综合计算并给出 20%~80% 区间胜率预测条与差值拆解（诚实标注“基于公开面板与装备估值”，绝不虚构不可见视野数据）；
       2) **「接下来怎么赢」3 条实战建议**：
          - 下个中立资源节奏与兵线运营建议；
          - 敌方最高威胁核心（高胜率 + 领先装备 + 关键保命/开团装）与可抓突破口（连败/落后路）；
          - 基于敌方真实物理/法术占比与已出穿透/回复装的针对性防装/重伤/穿透提示；
       3) **五路对位横表**：按上/野/中/AD/辅或 1~5 楼对照展示双方英雄、赛前马力、实时 CS/等级、已花装备经济估算、分路经济差（`+1,400G` / `-650G`）与关键成装标签。

---

### 任务 5：收尾重构与（仅用户授权后）发版
1. 所有改动完成后，必须依次跑通：
   - `npm.cmd run verify`
   - `npm.cmd run verify:visual`
   - `cargo test --manifest-path src-tauri/Cargo.toml`
2. 运行 `powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\rebuild-release.ps1" -AllowRunning` 更新本地桌面快捷方式指向的 `src-tauri\target\release\shanghao-lol.exe`。
3. **发版说明**：不要等 GitHub Actions 自动打包（耗时 10+ 分钟且 Actions 无私钥 Secret 会报红），若用户要求发新版本，直接本机跑 `scripts/publish-release.ps1`（用本机 `makensis.exe` 与 `.keys\update-signing-key.pem` 打好包 + 签名后用 `gh release create` 直传）。
4. **可选清理项**（经用户确认再做）：
   - 清理 `cargo clippy` 目前约 20 条历史风格警告（18 条 lib + 2 条 example）；
   - 调整 `.github/workflows/release.yml` 避免无 `RIFTKIT_SIGNING_KEY` 时推 tag 跑云端打包报错；
   - 按用户要求统一桌面快捷方式与清理早期 `Documents\Codex\2026-12-12\1-2\work\` 下 8 个旧测试便携包。

---

## 三、不可触碰的硬红线（来自 AGENTS.md 与用户约定）
1. 绝对不得修改、写入或访问外部程序目录 `C:\Users\sober\sh3424-release`。
2. 不得泄露或提交 `.keys/update-signing-key.pem` 与 `host_pairing_token.txt`。
3. `DEFAULT_ACCOUNT_CONFIG.prophetConfig.autoApplyLoadout` 必须保持 `false`（有 `tests/contracts.test.ts` 守门）。
4. 未在实机或工具输出中亲眼证实的运行效果、版本号或构建结果绝不虚报。
5. **不要在电脑上再制造多余的“上号 · 峡谷工具箱”程序副本或快捷方式**：当前仅维护开发编译版 `src-tauri\target\release\shanghao-lol.exe`（桌面快捷方式）和正式安装版 `%LOCALAPPDATA%\Programs\ShangHao-RiftKit\ShangHao-RiftKit.exe`（上号软件联动），不要再另建便携目录或桌面图标。
6. **不要回退或覆盖当前工作区未提交的已完成改动**（段位对齐、海斗出门装永远置顶 + 950 守护者/直憋/自选设置），需先在现有工作区基础上继续提交与开发。
