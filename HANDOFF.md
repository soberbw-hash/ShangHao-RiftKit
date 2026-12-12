# 交接文档 · 上号 · 峡谷工具箱（ShangHao-RiftKit）

> 写给接手的人 / AI：这份文档只讲「现在是什么状态、哪些已验证、哪些还没验证、下一步该干什么」。
> 代码里的设计取舍写在对应文件的注释里，不在这里重复。

最后更新：2026-12-12 15:30 · 版本 v0.8.5 · 分支 `main`

---

## 1. 项目是什么

英雄联盟国服辅助工具箱，Tauri 2 + React 18 + TypeScript + Rust + SQLite。

- 进程名：`ShangHao-RiftKit.exe`（构建产物 `shanghao-lol.exe`）
- 数据/日志：`%LOCALAPPDATA%\ShangHao-LoL\`
- **部署位置（重点）**：`%LOCALAPPDATA%\Programs\ShangHao-RiftKit\ShangHao-RiftKit.exe`
  桌面快捷方式指向这里，**不是** `src-tauri\target\release\`。

## 2. 构建与验证

```bash
npm run typecheck        # tsc --noEmit
npm run lint
npm run test             # vitest，110 个用例
npm run audit:dead       # 死导出预算 28，只减不增（超了 CI 会红）
cargo test --lib --manifest-path src-tauri/Cargo.toml   # 60 个用例
npm run rebuild          # = scripts/rebuild-release.ps1：前端 build + cargo release + 复制部署
```

`npm run rebuild` 会杀掉正在运行的实例再复制 exe，**用户正在打游戏时不要执行**（会弹窗抢焦点）。

### 调试手段

- 起进程时设 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9229`，
  然后用 CDP 连 `http://127.0.0.1:9229/json/list` 读 DOM / 截图，不用弹窗。
- `src-tauri/examples/` 里有一批一次性工具：`win_list`（可见窗口 + 所属进程）、
  `win_rect`、`grab_screen`、`activate_win`、`dump_friends`（打印 LCU 好友原始 JSON）、
  `win_anchor_probe`（悬浮窗贴边目标诊断）。
- 日志：`logs/auto-broadcast.log`（播报）、`logs/auto-pick.log`（自动选人）、`logs/host-pipe.log`。

## 3. 这一轮改了什么（已提交并推送）

| 主题 | 关键文件 | 状态 |
|---|---|---|
| 战报发送被路径校验误杀 | `src-tauri/src/game/discovery.rs` `build_lcu_loopback_url` | ✅ 已修，有回归测试 |
| 自动选人/禁人候选为空时静默 | `src/app/App.tsx` | ⚠️ 已修，**未实测** |
| 选人自动化无日志 | `src-tauri/src/features/mod.rs` | ✅ 新增 `auto-pick.log` |
| 攻略面板 5 标签 → 3 | `EncyclopediaWorkspace.tsx`、删除 `HaidouGuidePage.tsx` | ✅ 已实测 |
| 海斗数据并入英雄详情 | `GuidesPage.tsx`、`haidouData.ts` | ✅ 已实测 |
| 海斗图标全白 | `src-tauri/tauri.conf.json` CSP | ✅ 已修（缺 `fileserver.cdn.huya.com`） |
| 悬浮窗一屏展示 + 默认标签 | `OverlayWindow.tsx`、`lib.rs` | ✅ 已实测（尺寸/标签），⚠️ 贴边未验证 |
| 白屏（WebView2 沙箱） | `lib.rs` `setup_webview_compat` | ✅ 已实测自愈 |
| 开关导致网格重排 | `AutomationConfigPage.tsx` | ✅ 已实测零位移 |
| 好友状态条 | `ProphetPage.tsx`、`game/mod.rs` | ✅ 已实测 |

### 3.1 发送失败的真实原因（别再改回去）

`build_lcu_loopback_url` 早前为了防 SSRF，拒绝任何含 `@` 的路径。但 LCU 聊天室
conversation id 本身就是 `xxx@champ-select.pvp.net`，而 URL 前缀固定 `https://127.0.0.1:{port}`，
`@` 出现在 host 之后，改不了目标主机。这条误判让**手动发送和自动播报同时失效**。

现在的规则：只拒绝「不以 `/` 开头」「`//` 开头」「含 `://`」「含 `\`」「含控制字符」。
**不要为了"更安全"把 `@` 加回来。**

### 3.2 海斗数据的两个坑

1. 组合玩法的英雄名单在 `combinations[].heros`（拼写就是 `heros`），顶层 `heroes` 只列主推英雄。
   只查顶层会漏掉一半英雄；只取"第一套带装备的分支"会把阿狸配成「穿甲刺客流」。
   正确入口：`haidouData.ts::getHaidouComboForHero()`。
2. 虎牙 CDN 图片必须在 CSP `img-src` 白名单里，否则 `fetch` 返回 200 但 `<img>` 一律白块。

## 4. 待办（按优先级）

### P0 — 需要人工实测确认，我没有验证环境

1. **自动选人 / 禁人**
   - 已做：前端把 `autoPickPriorityIds` 与旧字段 `autoPickChampionId` 合并；
     Rust 侧写入 `logs/auto-pick.log`。
   - 要做：进一局选人，观察日志。按日志分支处理：
     - `读取选人会话失败` → LCU 会话接口/权限问题；
     - `没轮到：self_cell=…` → `localPlayerCellId` 与 `myTeam[].cellId` 对不上；
     - `没有可用目标` → 看日志里打印的候选 / 已占用 / 队友预选，是配置问题还是评估函数过严。
   - 相关代码：`features/mod.rs::tick_champ_select_automation`、`evaluate_safe_pick_target`。

2. **悬浮窗贴边**
   - 已做：`lib.rs::anchor_overlay_to_client`，按进程名前缀找窗口
     （`leagueclientux*` / `league of legends` / `riotclient*`），右侧放不下换左侧，否则贴屏幕右边。
   - 未验证：写代码时用户正在对局，大厅窗口不可见，只测到"贴屏幕右边缘"。
   - 注意：**大厅窗口属于 `LeagueClientUxRender.exe`，不是 `LeagueClientUx.exe`**，
     按后者找窗口一个都找不到。
   - 验收：大厅状态下开悬浮窗，应贴在客户端右侧 8px，顶部对齐；关掉大厅只剩全屏游戏时应落在屏幕右边缘。

3. **海克斯三选一评级浮层（OCR）**
   - 代码在 `src-tauri/src/ocr/mod.rs` + `src/features/augments/AugmentOverlay.tsx`。
   - 窗口改为启动时预创建（隐藏）+ 不透明面板（透明合成在该机器上会白屏/卡死）。
   - 未验证：真实三选一画面的识别准确率。需要游戏里实际抓一局。

### P1 — 用户明确提过、还没做

4. 攻略页「字号/密度」调节（设置里一根滑杆，全站生效）。
5. 长列表分页 + 排序状态栏（现在海斗英雄一次铺满）。
6. 图片懒加载 + 骨架占位（部分已有 `loading="lazy"`，未统一）。
7. 窄窗口自适应列数。

### P2 — 已知但影响小

- `ProphetPage` 里「海斗 T1」药丸和英雄列表的「T1」档位是两套口径（海斗胜率 vs 内置参考档位），
  同屏出现容易误读，考虑改文案区分。
- 攻略页「海斗」出装行只显示图标，靠 hover 看名字；窄屏下信息密度偏高。

## 5. 硬约束（踩过坑，别违反）

1. **不要反复重启用户正在用的程序。** 构建可以，部署会弹窗；确认对方不在对局再执行。
2. **WebView2 沙箱**：这台机器上渲染进程起不来会整窗纯白。`lib.rs` 里有两次启动探针，
   必要时自动加 `--no-sandbox`（flag 文件 `%LOCALAPPDATA%\ShangHao-LoL\webview-nosandbox.flag`，
   删掉即回默认）。新加窗口/新环境遇到"白屏只剩标题"，先怀疑这个。
3. **`grid` 里不要放条件渲染的提示语**，会让后面所有格子重排。提示要么放网格外，要么固定占位。
4. **死导出预算 28**，`npm run audit:dead` 超了就红。删函数记得连带清理 import。
5. **不要给透明窗口做透明合成**（`transparent(true)`）——这台机器上会白屏或卡死主线程。
6. 运行时新建 WebView2 会卡住主线程（实测 invoke 阻塞 >60s），窗口一律启动时预创建、之后只 show/hide。

## 6. 数据来源与合规边界

- 英雄/装备/符文：Data Dragon + 本地生成文件（`src/data/generated*.ts`）。
- 海斗数据：虎牙公开页面抓取（`scripts/fetch_haidou_data.py`），robots `Allow: /`。
- **不做**：注入游戏进程、读内存、模拟键鼠。所有自动化只走 LCU 官方接口。
  OCR 浮层只是屏幕识别，不碰游戏内存。
