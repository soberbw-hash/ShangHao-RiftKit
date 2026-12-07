# 上号主程序工具箱最小接入说明（独立参考）

> 注意：本文档仅供后续在独立授权任务中接入上号主程序参考，严禁跨仓直接修改或共享数据库。

## 1. 工具发现与可信校验
- 通过固定受信任清单 `integration/manifest/toolbox-manifest.json` 校验 `id: "com.shanghao.lol-assistant"` 与安装路径。
- 已安装时通过单实例唤醒或连接 Named Pipe `\\.\pipe\ShangHao.Toolbox.LoL.v1`。
- 未安装时下载经 Ed25519 + SHA-256 验签的 NSIS 安装包并静默/引导安装至 `%LOCALAPPDATA%\Programs\ShangHao-LoL`。

## 2. 上号工具栏按钮规范
- 位置：上号 `TopStatusBar` 右上角延迟胶囊与邀请按钮附近新增线性工具箱入口按钮。
- 状态映射：
  - 未安装 -> 「安装」
  - 下载中 -> 真实百分比进度与「取消」
  - 已安装未运行 -> 「打开」
  - 已运行 -> 「激活窗口」（调用 `focusWindow`）
  - 有更新 -> 「升级」（调用 `requestUpdate`，仅更新助手，不重启上号）
