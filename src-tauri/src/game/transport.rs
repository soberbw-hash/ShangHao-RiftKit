//! LCU 传输层：统一构造回环 URL、注入本地认证、限制超时与响应体积。

use super::*;

impl LcuService {
    pub async fn lcu_request(
        &self,
        cred: &LcuLockfile,
        method: reqwest::Method,
        path: &str,
        body: Option<Value>,
    ) -> Result<Value, String> {
        let url = build_lcu_loopback_url(cred.port, path)?;
        let mut req = self
            .http_local
            .request(method, &url)
            .header("Authorization", Self::auth_header(cred));
        if let Some(json_body) = body {
            req = req.json(&json_body);
        }
        let resp = req.send().await.map_err(|e| format!("LCU 请求失败: {e}"))?;
        if !resp.status().is_success() {
            // 带上响应体片段，便于判断是权限、参数还是阶段限制导致的失败
            let status = resp.status().as_u16();
            let body = resp.text().await.unwrap_or_default();
            let snippet: String = body.chars().take(200).collect();
            return Err(if snippet.trim().is_empty() {
                format!("LCU HTTP {status}")
            } else {
                format!("LCU HTTP {status}: {snippet}")
            });
        }
        let text = resp.text().await.unwrap_or_default();
        if text.trim().is_empty() {
            return Ok(json!({ "ok": true }));
        }
        serde_json::from_str::<Value>(&text).or_else(|_| Ok(Value::String(text)))
    }
}
