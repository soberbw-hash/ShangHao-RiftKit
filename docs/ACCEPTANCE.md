# ACCEPTANCE.md — 验收标准与分级记录

验证级别严格区分：
- `verified-local`：在本地环境通过单元/集成/无头浏览器/桌面可执行编译与运行验证。
- `verified-cn-live`：在真实腾讯国服英雄联盟客户端及真实上号主程序环境中通过联调验证。
- `blocked`：因缺少国服实机客户端、真实发布证书或真实宿主二进制修改授权而暂未实机闭环。

具体逐条功能验收证据见 [docs/FEATURE_MATRIX.md](FEATURE_MATRIX.md) 与 `artifacts/verification/`。
