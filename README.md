# 上号 · 峡谷工具箱 (ShangHao RiftKit)

> **你的英雄联盟国服对局工具箱**

![Brand Icon](assets/brand/riftkit-icon-1024.png)

## 品牌定位
一款独立、模块化、可持续迭代的英雄联盟国服桌面工具。

- **产品关键词**：`简洁` · `实用` · `自由配置` · `独立更新`
- **架构特点**：Tauri 2 (Windows WebView2) + Rust 原生后端 + React 19 + Tailwind CSS + SQLite 本地存储

## 核心模块（原创独立架构）
- **战局洞察 & BP 与智能协同**：选人/加载阶段 5v5 对称展示、段位羽冠、近期战绩缩略卡片、自定义 6 档战力标签与秒排桌面提醒。
- **战绩档案 & AI 战术复盘 & 五黑荣誉簿**：历史战绩出装/符文/召唤师技能全景回看、CSV/JSON 导出、自配 AI 教练分析与好友开黑统计。
- **出装宝典 & 乱斗实验室 & 藏品与速递**：英雄技能图鉴、核心出装图标路径、克制/搭档头像推荐与棱彩/金色/银色海克斯强化图鉴。
- **键位保险箱 & 性能仪表盘 & 惩戒试炼场**：游戏路径自动探测、PersistedSettings 备份与恢复、CPU/内存/Windows 电源计划切换与自动还原。
- **ShangHao 联动中心**：基于 `ShangHao Toolbox Protocol v1` 的可选命名管道联动，断开时所有核心功能独立可用。

## 本地开发与构建
```powershell
pnpm install
pnpm run typecheck
pnpm test
pnpm run build
cargo test --offline --manifest-path src-tauri/Cargo.toml
cargo build --offline --release --features custom-protocol --manifest-path src-tauri/Cargo.toml
```
