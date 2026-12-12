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
        #[cfg(test)]
        if let Some(handler) = &self.fixture {
            return handler(method, path, body);
        }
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
            let body = read_limited(resp, 8 * 1024).await;
            let snippet: String = body.chars().take(200).collect();
            return Err(if snippet.trim().is_empty() {
                format!("LCU HTTP {status}")
            } else {
                format!("LCU HTTP {status}: {snippet}")
            });
        }
        let text = read_limited(resp, MAX_LCU_BODY_BYTES).await;
        if text.trim().is_empty() {
            return Ok(json!({ "ok": true }));
        }
        serde_json::from_str::<Value>(&text).or_else(|_| Ok(Value::String(text)))
    }
}

/// LCU 响应上限。以前是「先 text() 读完整包再截断错误片段」——
/// 那只是把显示截短，内存早就吃满了。这里改成边读边计数，超过上限立刻停止。
const MAX_LCU_BODY_BYTES: usize = 8 * 1024 * 1024;

pub(super) async fn read_limited(mut resp: reqwest::Response, limit: usize) -> String {
    let mut buf: Vec<u8> = Vec::new();
    loop {
        match resp.chunk().await {
            Ok(Some(chunk)) => {
                if buf.len() + chunk.len() > limit {
                    // 只保留前 limit 字节：LCU 的接口不会需要超过这个量的数据
                    let remain = limit.saturating_sub(buf.len());
                    buf.extend_from_slice(&chunk[..remain.min(chunk.len())]);
                    break;
                }
                buf.extend_from_slice(&chunk);
            }
            Ok(None) => break,
            Err(_) => break,
        }
    }
    String::from_utf8_lossy(&buf).to_string()
}
