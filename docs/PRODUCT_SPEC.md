# 产品意图与不做的事

> 只保留「代码无法表达」的部分：产品取舍、红线、以及为什么这样选。
> 具体行为以 `src/features/registry/featureRegistry.ts` 为唯一真源，
> 页面映射见 `src/features/registry/pageRoutes.ts`，二者都有测试守着。

## 是什么

Windows x64 桌面应用：读国服《英雄联盟》客户端本地接口（LCU），给出对局前的双方战力、
对局后的本地统计与复盘。**独立安装、独立运行、独立更新**；上号宿主只是可选的发现入口，
未装宿主也能用，装了宿主也不重复安装第二套程序。

技术栈：Tauri 2 + Rust + React/TypeScript + SQLite + WebView2，本地 IPC 走命名管道。

## 取舍顺序

安全与合规 > 不影响宿主 > 数据正确 > 视觉与体验 > 性能 > 功能数量 > 开发便利。

冲突时按左优先。比如：拿不到可信的队伍字段，就不写同队档案（宁缺勿假）。

## 明确不做

- 录像 / 回放 / 高光 / 视频剪辑；不碰宿主语音录音与离线 ASR
- 读内存、注入 DLL、改封包、绕反作弊、自动走位连招、无 CD 换英雄
- 还原匿名身份、强查隐藏战绩、伪造对外段位、解锁未拥有皮肤
- 收集密码、关闭系统安全、安装来路不明驱动、不可恢复的系统优化
- 用空白页 / 假开关 / 假数据 / TODO 冒充完成

## 数据从哪来

只用三类来源，且都能追溯到具体接口或文件：

1. LCU 本地接口（`lockfile` 拿端口与令牌，仅回环）
2. 本机 SQLite（自己攒的战绩、同队记录、复盘报告）
3. 内置静态资料（英雄 / 装备 / 符文 / 海克斯，版本号见「设置 → 数据」）

没有可靠来源的字段一律留空并说明原因，不做推断填充。

## 验证状态怎么标

`planned` / `implemented-unverified` / `verified-local` / `verified-cn-live` / `blocked` / `excluded`。
模拟数据与浏览器预览只能算 `verified-local`；真实国服客户端跑通才算 `verified-cn-live`。
这条规则由注册表测试强制（`tests/contracts.test.ts`）。

## 已知边界

见 `docs/KNOWN_LIMITATIONS.md`。核心一句：本机没有真实国服客户端时，
选人记录、自动播报、结算同步都只能是 `implemented-unverified`。
