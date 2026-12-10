## 0. v0.5.0 设计基线（当前实现）

- 一级导航：对局 / 战绩 / 攻略 / 自动化 + 设置（设置固定在侧栏底部）。
- 深色画布 #141518、侧栏 #191A1E、内容面 #1E2025、浮层 #272930、悬停 #292C33、边框 #303239。
- 深色文字 #E8E9ED / #A0A3AD；品牌色 #76ACFF；选中态使用低饱和蓝。
- 浅色画布 #F5F6F8、侧栏 #EFF0F3、内容面 #FFFFFF、边框 #E0E3E8、文字 #20232B / #606672，品牌色 #3B7BE0。
- 层级靠背景差、留白与字重建立；只有浮层使用阴影，内容不再用玻璃模糊。
- 自定义壁纸、强调色、玻璃透明度、粒子与流光已移除；品牌色由 Token 统一管理。

# DESIGN_SYSTEM.md — 上号视觉语言与 Design Tokens

> 来源核验：只读提取自上号主程序 `C:\Users\sober\sh3424-release`（`package.json` 版本 `3.4.25`）：
> - `packages/ui/src/tokens/theme.ts`
> - `packages/ui/src/motion/presets.ts`
> - `packages/shared/src/constants/motion.ts`
> - `apps/desktop/src/renderer/src/styles/parts/00-base.css`
> - `apps/desktop/src/renderer/src/styles/parts/30-glass-pages.css`
> - `apps/desktop/src/renderer/src/styles/fonts.css`
> - `apps/desktop/src/renderer/src/components/layout/{WindowFrame,TopStatusBar,SectionCard}.tsx`
> - `apps/desktop/src/renderer/src/components/settings/{SettingsNavigation,SettingsItemRow}.tsx`
> - `packages/ui/src/components/{Button,Switch,Tooltip}.tsx`

## 1. 设计核心气质
**上号「冰蓝液态玻璃（Ice-Blue Liquid Glass）」**：浅色通透基底（`#f3f7fc` → `#eaf1f8`）、柔和的径向天青/薄荷光晕、微高光顶部内描边（`inset 0 1px 0 rgba(255,255,255,0.88)`）、细腻的冷蓝描边（`rgba(187, 205, 226, 0.58)`）、克制的品牌天蓝（`#4DA3FF` / `#2F6FCC`），以及明确支持**浅色（默认）/ 跟随系统 / 深色夜航模式 / 跟随上号宿主主题**。

## 2. 色彩 Tokens（Light 基准 + Dark 适配）

| Token | Light（上号真值） | Dark（夜航适配，待宿主同步校验） | 用途 |
| --- | --- | --- | --- |
| `--sg-bg-0` | `#f3f7fc` | `#0f1520` | 主画布底色 |
| `--sg-bg-1` | `#eaf1f8` | `#151e2c` | 次级底色 |
| `--sg-ink-0` | `#172235` | `#eef4fc` | 一级标题/核心文本 |
| `--sg-ink-1` | `#42536a` | `#b8c7dc` | 二级文本/描述 |
| `--sg-ink-2` | `#78879a` | `#7d90a9` | 辅助文本/角标 |
| `--sg-blue` | `#4da3ff` | `#5cadff` | 品牌主强调色 |
| `--sg-blue-deep` | `#2f6fcc` | `#8ec5ff` | 激活态文字/深蓝强调 |
| `--sg-blue-soft` | `rgba(77, 163, 255, 0.16)` | `rgba(92, 173, 255, 0.18)` | 选中胶囊底色 |
| `--sg-success` | `#18b66a` | `#24c979` | 成功/在线/胜率正态 |
| `--sg-warning` | `#f59e0b` | `#fbbf24` | 警告/等待/降级 |
| `--sg-danger` | `#ff5a5a` | `#ff6b6b` | 危险/错误/连败/封禁提示 |
| `--sg-glass-bg` | `rgba(252, 254, 255, 0.76)` | `rgba(22, 31, 46, 0.78)` | 常规玻璃面 |
| `--sg-glass-bg-strong` | `rgba(255, 255, 255, 0.90)` | `rgba(26, 37, 55, 0.92)` | 浮层/Popover/菜单 |
| `--sg-glass-border` | `rgba(255, 255, 255, 0.84)` | `rgba(255, 255, 255, 0.14)` | 外高亮边 |
| `--sg-glass-stroke` | `rgba(187, 205, 226, 0.58)` | `rgba(128, 156, 194, 0.22)` | 玻璃结构边框 |

## 3. 排版与字体
- Font Family：`--sg-font-family: "HarmonyOS Sans SC", "Noto Sans SC Variable", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;`（内置开源 `@fontsource-variable/noto-sans-sc` 兜底，保证跨 Windows 机器无缺字）。
- **字号阶梯（只有这 7 级，不允许出现半档）**：`10 / 11 / 12 / 13 / 14 / 16 / 20`。
  - `10`：极小的角标、楼层号、时间戳
  - `11`：辅助信息、标签、胶囊、列头
  - `12`：次要正文（说明、KDA 明细、表格副行）
  - `13`：正文与设置行（`<html>` 默认 13px）
  - `14`：卡片标题、英雄名、品牌名
  - `16`：评分等强调数字
  - `20`：页面级大数字
  - 数字统一加 `tabular-nums`，避免跳动。
- 段落统一加 `.sg-pretty`（`text-wrap: pretty`），避免中文最后一行只剩一个字。
- 说明文字一律走 `ClampText`：默认单行（空态两行），超长才可悬停查看全文；**不要**再把长解释直接铺在卡片里。

## 4. 圆角、阴影与玻璃层级
- `--sg-radius-sm`: `12px`（按钮、输入框、小型图标按钮）
- `--sg-radius-md`: `16px`（内部子卡、Popover）
- `--sg-radius-lg`: `22px`（左侧导航容器、主区块卡片 `SectionCard`）
- `--sg-radius-xl`: `30px`（大型独立浮层/大面板）
- `--sg-radius-pill`: `999px`（胶囊标签、状态点、Switch）
- `--sg-shadow-glass`: `0 16px 44px rgba(63, 92, 132, 0.1), 0 2px 8px rgba(63, 92, 132, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.88), inset 0 -1px 0 rgba(120, 150, 190, 0.07)`
- `--sg-shadow-control`: `0 6px 20px rgba(63, 102, 160, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.84)`
- 原则：**禁止卡片套卡片的冗余阴影堆叠**；内部列表行采用轻量半透底 + 细分割线，避免整页重模糊（大面积近似不透明 Popover 关闭 `backdrop-filter` 以降低 GPU 合成开销）。

## 5. 动效规范（对齐 `APPLE_MOTION_*`）
- 曲线：`--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`、`--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`、`--ease-in-out: cubic-bezier(0.4, 0, 0.2, 1)`
- 时长：`--duration-instant: 100ms`、`--duration-fast: 150ms`、`--duration-compact: 200ms`、`--duration-normal: 280ms`、`--duration-relaxed: 360ms`
- 按钮微交互：`whileHover: scale(1.006), y: -1`，`whileTap: scale(0.985)`，弹簧 `stiffness: 300, damping: 30, mass: 0.72`。
- 节流与无障碍：支持 `prefers-reduced-motion: reduce`；窗口失焦或游戏进行中自动暂停非必要循环动画（对齐 `00-base.css` 规则）。

## 6. 窗口外壳与布局结构
- 初始逻辑尺寸：`1120 × 760`（最小 `940 × 620`），自绘无边框标题栏（左侧：`BrandMark` + `SHANGHAO` / `上号 · 英雄联盟助手` + 客户端阶段胶囊；右侧：宿主联动状态、快捷搜索/置顶、最小化/最大化/关闭）。
- 左侧可收纳玻璃导航栏（`SettingsNavigation` 风格，`rounded-[22px] p-2` + 滑动选中胶囊），分组：
  - **常用**：概览、对局先知、战绩中心
  - **游戏助手**：便捷自动化、英雄攻略、特殊模式、实用工具
  - **扩展**：性能中心、个性化、收藏资讯、AI 教练、娱乐训练、开黑档案
  - **系统**：功能管理、设置、关于与更新
- 功能行结构：图标 + 名称 + 状态点/徽章 + 可选配置展开按钮 + `Switch`（48×28px 圆角渐变开关），悬停名称/说明区 `350ms` 延迟弹出结构化详情 Tooltip/Popover（支持键盘 focus、自动边界定位、不遮挡开关）。
