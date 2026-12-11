# AGENTS.md — 只写红线

可执行的规范已经变成检查，不在这里复述：

| 约定 | 落地位置 |
|---|---|
| 功能必须有稳定 id / 验证等级 / 映射到真实页面 | `tests/contracts.test.ts` |
| 页面不得内联颜色、`--sg-*` 必须已声明 | `eslint.config.mjs` + 同上 |
| 深相对导入、`any`、裸 `console.log` | `eslint` |
| 死导出只减不增 | `tests/contracts.test.ts` + `scripts/dead-code.mjs` |
| 文档总量有预算，旧文档不得复活 | 同上 |
| 评分/会话/去重/更新器的不变量 | `tests/properties.test.ts` + Rust `proptest` |

## 一、隔离红线（不可协商）

1. **绝不**修改、写入、删除或安装依赖到上号主程序目录（`C:\Users\sober\sh3424-release` 等本仓库之外的路径）。
2. 不建 submodule、不共享主程序数据库、不从主程序源码目录动态加载代码。
3. 宿主联动只走 `docs/HOST_PROTOCOL.md` 的 v1 协议与受控命名管道。

## 二、合规红线（不可协商）

1. 不做：录像/回放/高光、内存读取/DLL 注入/封包篡改、反作弊绕过、匿名身份还原、
   自动走位连招、无 CD 换英雄、解锁未拥有皮肤、密码收集、关闭系统安全、不可恢复的系统优化。
2. 自动化默认关闭；未取得合规依据前只提供提醒与本地预设，不模拟键鼠。
3. 密钥只进系统安全存储（Credential Manager / DPAPI），不写 JSON、不进日志、不进仓库。

## 三、验证纪律

改动后必须全绿：`npm run verify`（类型 + lint + 测试 + 构建）。
视觉改动另需 `npm run verify:visual` 截图；截图不算实机验证，真实客户端行为单独标注。
真实国服行为未验证的功能，验证等级不得写成 `verified-cn-live`。

## 四、出问题先看哪里

- 会话 / 数据串味 → `docs/SESSIONS.md`
- 自动化边界 → `docs/AUTOMATION.md`
- 外部契约 → `docs/HOST_PROTOCOL.md`、`docs/UPDATE_PROTOCOL.md`
- 做不了的事 → `docs/KNOWN_LIMITATIONS.md`
