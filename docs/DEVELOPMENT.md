# DEVELOPMENT.md — 本地开发与验证指南

## ⚠️ 先读这一节：改完前端为什么不生效

Tauri 在**编译时**把 `dist/` 内嵌进可执行文件（`src-tauri/tauri.conf.json` 的 `frontendDist: "../dist"`）。

由此得出三条硬结论：

1. `vite build` 只更新 `dist/`，**不会**改变已经存在的 `src-tauri/target/release/shanghao-lol.exe`。
2. 桌面快捷方式「上号 · 峡谷工具箱」指向的正是这个 exe，所以它跑的一直是**编译那一刻**的前端。
3. 改了界面要生效，必须重新编译。顺序不能反。

标准流程（一条命令）：

```powershell
pnpm run rebuild
# 等价于：powershell -NoProfile -ExecutionPolicy Bypass -File scripts/rebuild-release.ps1
```

`scripts/rebuild-release.ps1` 会依次完成并**逐项校验**：

1. 关闭正在运行的 `shanghao-lol.exe`（先尝试正常关闭，5 秒不退则强制结束）
2. `vite build` 生成 `dist/`
3. 在 VS 2022 DevShell 环境里 `cargo build --offline --release --features custom-protocol`
4. 校验产物：exe 修改时间必须晚于本次构建开始时间、且不早于 `dist/index.html`
   —— 任一条不满足就报错退出，不会留下「以为编好了其实还是旧文件」的状态

因为桌面快捷方式直接指向 `src-tauri\target\release\shanghao-lol.exe`，**这一步成功后不需要再同步任何东西**，双击快捷方式拿到的就是当前源码。

> 常见失败原因：应用还在运行，链接阶段写 exe 报 `os error 32`（文件被占用）。脚本已处理；若手动分步执行则必须先退出应用。

### 怎么确认正在跑的是最新版

标题栏「上号 · 峡谷工具箱」右侧有一个构建时间（如 `12-09 00:54`），它是前端产物时间；
「设置 → 关于与更新」底部「当前构建信息」还会给出**运行程序路径**与**程序文件时间**。两者对照即可判断。

日常调界面请用 `pnpm run tauri:dev`（走 devUrl，热更新，不需要反复编译）。

## 环境前置
- Windows 10/11 x64 + Microsoft Edge WebView2 Runtime
- Node.js 22+ & pnpm 10+
- Rust 1.85+ & Visual Studio 2022 Build Tools (MSVC x64)

## 常用命令
- 安装依赖：`pnpm install`
- 类型检查：`pnpm run typecheck`
- 单元测试（评分引擎/状态机/协议/Feature Registry）：`pnpm run test`
- Rust 后端单元测试：`cargo test --manifest-path src-tauri/Cargo.toml`
- 桌面开发模式（热更新）：`pnpm run tauri:dev`
- Tauri 桌面构建：`cargo build --manifest-path src-tauri/Cargo.toml --release --features custom-protocol` 或 `pnpm run tauri:build`
- 装备数据同步（Data Dragon → 静态库 + 图标）：`pnpm run sync:items`
- 界面截图校验：`node scripts/visual_verify.mjs`

## 前端调试环境的行为约定
- 浏览器里跑（非 Tauri）时，所有需要客户端的能力一律返回**明确失败**，不再返回「已模拟成功」。
- 界面不提供任何演示/样例数据；未连接客户端时保持空白状态。
