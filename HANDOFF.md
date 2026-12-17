# 交接文档 · 上号 · 峡谷工具箱（ShangHao RiftKit）

> 写给接手的人 / AI：只讲「现在是什么状态、哪些已验证、下一步做什么、哪些不能碰」。
> 最后更新：2026-12-17 23:00 · 基线 v0.8.14（`fded294`）· 当前开发 v0.8.15

## 1. 项目与运行

英雄联盟国服辅助工具箱。Tauri 2 + React 18 + TypeScript + Rust + SQLite。

- 仓库：`https://github.com/soberbw-hash/ShangHao-RiftKit`，分支 `main`。
- 产物：`src-tauri/target/release/shanghao-lol.exe`。桌面「上号 · 峡谷工具箱」快捷方式直接指向它
  （用 `scripts/rebuild-release.ps1 -AllowRunning` 重建；**用户在对局中不要执行，会弹窗抢焦点**）。
- 数据与日志：`%LOCALAPPDATA%\ShangHao-LoL\`（`logs/auto-broadcast.log`、`logs/auto-pick.log`、`logs/host-pipe.log`）。

```bash
npm.cmd run verify        # typecheck + lint + test + build（改动后必须全绿）
npm.cmd run verify:visual # 视觉截图校验
cargo test --manifest-path src-tauri/Cargo.toml
```

发版不要等 GitHub Actions：本机 `scripts/publish-release.ps1` 打包签名后 `gh release create`。

## 2. 硬红线（AGENTS.md + 用户约定）

1. 不读写外部目录 `C:\Users\sober\sh3424-release`；不泄露 `.keys/update-signing-key.pem`、`host_pairing_token.txt`。
2. 不改软件名称（用户明确「名字你就先别动」）；不多建程序副本 / 快捷方式。
3. `DEFAULT_ACCOUNT_CONFIG.prophetConfig.autoApplyLoadout` 必须保持 `false`（`tests/contracts.test.ts` 守门）。
4. 不做内存读取 / DLL 注入 / 模拟键鼠；自动化只走 LCU 官方接口与公开的 `127.0.0.1:2999`。
5. 波浪键 `~` 与 WeGame 冲突，**禁用**；局内切换键用 `Tab + Space`。
6. 未亲眼证实的效果不写进文档、不虚报验证等级。

## 3. 已完成（不要重做）

- 战局洞察 5v5 段位整列对齐（`PlayerScoutCard.tsx` 固定列宽）。
- 商店出门装永远置顶 + 海斗独立出门装体系（`shop.ts` / `SeaLab` / `SeaStarterPicker.tsx`，`seaStarterMode` 四模式）。
- v0.8.15 已修：
  - 选人 3 选 1 卡片下方徽章过宽（`hudBadge.ts` `CARD_BADGE_RATIO = 0.82`，补多分辨率单测）。
  - 选人战绩条右侧统一为 `KDA X.X`，仅本英雄样本 ≥3 场才换成 `本 N 场 X%`（`hudText.ts` 纯函数 + 单测）。

## 4. 待开发任务（按推荐顺序）

1. **备战席胜率徽章**（中）：选人顶部「可用」10 个头像下方挂小药丸。
   `parse_draft_snapshot` 已解析 `bench`；要把 bench 同步进 `hud.rs` 的 `Frame`
   （或 `riftkit://draft-bench`），`Frame::accepts` 放宽并校验 `y <= height*0.18`，
   `hudBadge.ts` 加 `benchBox(frame,index)` + 1080p/2K/4K 不重叠断言。海斗/大乱斗用 `mayhem(heroId)` 胜率，
   色阶沿用 `--hud-aqua / --hud-muted / --hud-danger`，**不得压住倒计时条和换人点击区**。
2. **局内 `Tab` 面板**（大，拆 4 步）：
   - ① 读配置：`<install>\Game\Config\game.cfg` 的 `[HUD]` 段 `GlobalScale`、`MirroredScoreboard`
     （本机实测 `GlobalScale=0.5000`、`MirroredScoreboard=1`）；计分板按键在
     `PersistedSettings.json` 的 `Input.ini → HUDEvents → evtHoldShowScoreBoard`（本机 `"[Tab]"`）。
   - ② 数据：`https://127.0.0.1:2999/liveclientdata/allgamedata`（`gameTime`、`allPlayers`、`events`），
     只在 `InGame` 且游戏窗口前台时 1~1.5s 轮询；纯函数模块 `liveTactics.ts` 配单测（胜率预测、3 条建议、五路经济差表）。
   - ③ 模式 ①：单按 Tab，官方计分板左右外侧附着胶囊（马力档位+胜率 / 本英雄熟练度 / 关键成装），
     `WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT` 穿透绘制，不重复 KDA/补刀/装备。
   - ④ 模式 ②：按住 Tab 后点 Space 切到详细战况面板（`WS_EX_NOACTIVATE` 顶层浮窗，不抢焦点）。
     视觉用海克斯暗金（`tokens.css` 169–177 行：`#061620/#08121d` + `#c8aa6e/#ffda85` + `#64e8c4` + `#f6e3b9`），
     参考 `brain/a59f2a11-.../tab-overlay-prototype.html`。**原型里的 `~ + Tab` 文案已作废，按 `Tab + Space` 实现。**
   - 已知副作用：Space 默认是回中镜头，按住 Tab 点空格会顺带把镜头拉回自己一次（不能注入拦截）。
     设置里备选副键：`Ctrl` / `CapsLock` / 鼠标侧键。右上角留 ±15% 微调滑块（按分辨率记忆）。
3. **收尾**：`verify` + `verify:visual` + `cargo test` 全绿，重建，用户授权后再发版。

## 5. 踩过的坑（别踩回去）

- LCU 回环校验**不要重新拒绝 `@`**：聊天室 id 本身就是 `xxx@champ-select.pvp.net`，加了 `@` 判定会让战报发送全挂。
- WebView2 沙箱：本机需 `--no-sandbox`（两次启动探针自动判定，flag 在 `%LOCALAPPDATA%\ShangHao-LoL\webview-nosandbox.flag`）。
- 透明窗口（`transparent(true)`）别用，会白屏/卡死主线程；运行时新建 WebView2 会阻塞，窗口要启动时预创建。
- `grid` 内不要放条件渲染的提示语，会顶乱后面所有格子。
- 文档预算：`docs/*.md` + `AGENTS.md` ≤ 12000 token（`tests/contracts.test.ts`），交接类文档放根目录。
- 死导出预算只减不增（`npm run audit:dead`）。
