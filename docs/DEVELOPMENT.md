# DEVELOPMENT.md — 本地开发与验证指南

## 环境前置
- Windows 10/11 x64 + Microsoft Edge WebView2 Runtime
- Node.js 22+ & pnpm 10+
- Rust 1.85+ & Visual Studio 2022 Build Tools (MSVC x64)

## 常用命令
- 安装依赖：`pnpm install`
- 类型检查：`pnpm run typecheck`
- 单元测试（评分引擎/状态机/协议/Feature Registry）：`pnpm run test`
- Rust 后端单元测试：`cargo test --manifest-path src-tauri/Cargo.toml`
- Vite 独立界面预览：`pnpm run dev`（浏览器打开后会自动标明 `[预览沙盒模式]`）
- Tauri 桌面构建：`cargo build --manifest-path src-tauri/Cargo.toml --release` 或 `pnpm run tauri:build`
