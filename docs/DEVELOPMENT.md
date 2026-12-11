# 本地开发

## 改完前端为什么不生效

桌面版跑的是**内嵌在 exe 里的 dist**，不是 dev server。改完必须重新构建并替换：

```bash
npm run verify        # 类型 + lint + 测试 + 前端构建
npm run rebuild       # 重建 exe 并刷新桌面快捷方式（推荐）
```

`npm run dev` 只看布局，不能验证窗口/IPC/安装器。

手搓 `cargo build` 必须加 `--features custom-protocol`，否则 exe 会去连 dev server（白屏）。

## 确认跑的是最新版

标题栏右侧显示本轮前端构建时间，和 `dist` 的生成时间对得上才算真的换掉了。

## 常用命令

| 命令 | 作用 |
|---|---|
| `npm run verify` | 全量门禁，提交前必须绿 |
| `npm run verify:visual` | 无头浏览器截图检查 |
| `npm run test` | 单元 + 属性 + 契约测试 |
| `npm run lint` | ESLint（含设计 Token 与导入规则） |
| `npm run bench` | 计分/画像热路径基准 |
| `node scripts/dead-code.mjs` | 死导出扫描 |
| `node scripts/context-audit.mjs` | 文档 token 账本 |
| `node scripts/export-game-data.mjs` + `gh release ...` | 发资料包（tag `data-latest`） |

## 浏览器预览的边界

`?demoLobby=1` 只注入演示数据看布局；`isTauriRuntime()` 为 false 时不伪造客户端状态。
