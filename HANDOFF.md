# 交接文档 · 上号 · 峡谷工具箱（ShangHao RiftKit）

> 写给接手的人 / AI：只讲「现在是什么状态、哪些已验证、下一步做什么、哪些不能碰」。
> 最后更新：2026-12-17 23:10 · 基线 v0.8.14（`fded294`）· 当前开发 v0.8.15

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

### 已实现、待实机确认（v0.8.15 本轮完成）

1. **备战席胜率徽章**：`hudBadge.ts::benchBox`（10 格、y≈0.148H、h≤0.018H，1080p~4K 单测不重叠/不压倒计时）；
   `GameHud.tsx` 选人期轮询 `getDraftSnapshot()` 取 bench，海斗/大乱斗（queue 2400/450）显示 `mayhem` 胜率药丸；
   `hud.rs::Frame::accepts("team")` 允许 1..15 个标签，新增顶部安全带校验（y+h ≤ 0.18H、w ≤ W/10）。
   **待实机校准**：`benchBox` 的横向范围 `.16~.84`、y `.148` 是估算，进一局大乱斗看是否对准「可用」头像下沿。
2. **局内 Tab 面板**：全部已接通，待实机验证与微调。
   - 配置：`src-tauri/src/game_ui.rs` 读 `game.cfg [HUD]`（GlobalScale / MirroredScoreboard）与
     `PersistedSettings.json` 的 `evtHoldShowScoreBoard`，2 秒缓存；有单测。
   - 数据：命令 `live_game_data` → `LcuService::live_all_game_data()`（2999 allgamedata，只读）。
   - 按键：`hud.rs::track` 局内 28ms 轮询计分板键 + Space，变化时 `emit_to("augment-overlay", "riftkit://tab-state", {held,detail,scale,mirrored,key})`，
     并 `place_tactics` 显示/隐藏 `tactics-overlay` 窗口（居中，宽 56% / 高 74%，上限 1180×860）。
   - 模式 ①：`hudBadge.ts::tabBoxes`（基准：1080p/scale1 面板宽 1000、行距 48，按分辨率与 GlobalScale 等比；
     `mirrored` 交换左右队伍）；`GameHud.tsx` 按住时拉 `liveGameData()` 生成胶囊（我方：马力档位+胜率 / 本英雄样本或 KDA，阵亡显示复活倒计时；
     无选人数据时用 `mayhem` 胜率兜底）。`Frame::accepts("tab")` 新增。
   - 模式 ②：`src/pages/TacticsOverlay.tsx`（`?mode=tactics-overlay`）+ `liveTactics.ts` 纯函数
     （`parseLiveGame` / `estimateWinOdds` 20~80% / `buildAdvice` / `matchupRows`），`tests/liveTactics.test.ts` 覆盖。
   - **待实机校准**：`tabBoxes` 的面板宽度/行距是估算基准，进一局按住 Tab 对照真实计分板位置调整常量；
     副键目前固定 Space，设置里的 `Ctrl/CapsLock/侧键` 备选与 ±15% 微调滑块尚未做 UI。
3. **收尾**：本轮 `npm run verify`（typecheck/lint/test 188 通过/build 通过）、`verify:visual`、`cargo test`（86 通过）均已跑，
   `scripts/rebuild-release.ps1 -AllowRunning` 已产出 2026-12-17 23:07 的 exe。未发版。

## 5. 踩过的坑（别踩回去）

- LCU 回环校验**不要重新拒绝 `@`**：聊天室 id 本身就是 `xxx@champ-select.pvp.net`，加了 `@` 判定会让战报发送全挂。
- WebView2 沙箱：本机需 `--no-sandbox`（两次启动探针自动判定，flag 在 `%LOCALAPPDATA%\ShangHao-LoL\webview-nosandbox.flag`）。
- 透明窗口（`transparent(true)`）别用，会白屏/卡死主线程；运行时新建 WebView2 会阻塞，窗口要启动时预创建。
- `grid` 内不要放条件渲染的提示语，会顶乱后面所有格子。
- 文档预算：`docs/*.md` + `AGENTS.md` ≤ 12000 token（`tests/contracts.test.ts`），交接类文档放根目录。
- 死导出预算只减不增（`npm run audit:dead`）。
