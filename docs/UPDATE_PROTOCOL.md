# UPDATE_PROTOCOL.md — 独立安装与安全更新规范

1. **安装边界**：唯一产品 ID `com.shanghao.lol-assistant`，Windows x64 NSIS 安装包（当前用户目录 `%LOCALAPPDATA%\Programs\ShangHao-LoL` 优先，无需常驻管理员权限），数据目录分离于 `%LOCALAPPDATA%\ShangHao-LoL\data`。
2. **双层校验**：
   - 更新清单（`manifest.json`）必须携带发布版本号（SemVer）、最低兼容客户端/数据库版本、`arch: "x86_64"`、安装包 URL（HTTPS）、`sha256` 摘要及 **Ed25519 签名**。
   - **HTTPS 不替代签名；SHA-256 不替代发布者签名**。客户端内置可信公钥（测试公钥与生产公钥严格分离，禁止将测试密钥带入正式 Release）。
3. **防攻击保护**：
   - 拒绝版本号回退（防无授权降级）。
   - 安装包文件名与解压路径严格校验，拒绝 `..` 路径穿越与非法绝对路径。
   - 下载限额与互斥锁（`update.lock`），支持随时取消、断点或重试。
4. **更新前安全停机**：
   - 自动停止性能采集任务、释放 LCU 连接与 Named Pipe。
   - **执行可逆优化事务自动回滚**，恢复游戏前临时更改的 Windows 设置。
   - 备份当前 SQLite 数据库至 `backups/pre-update-<version>.db`。
   - 仅关闭助手自身进程，绝不重启或干扰上号宿主。
