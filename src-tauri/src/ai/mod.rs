use std::time::Duration;

const SYSTEM_PROMPT: &str = "你是英雄联盟国服对局复盘助手。\
只能依据用户给出的本机统计事实作答，不得编造事实里没有的数据。\
输出严格 JSON，不要代码块标记，不要任何额外说明文字，格式为：\
{\"inferences\":[\"...\"],\"uncertainties\":[\"...\"],\"drills\":[\"...\"]}。\
每个数组 2-4 条，每条一句中文，不超过 40 字。\
inferences 是基于事实的合理推断，uncertainties 是数据不足导致无法判断的边界，drills 是可落地的训练建议。";

/// 校验 Endpoint：只允许 https，或指向本机的 http（本地 Ollama 等）。
/// 明文 HTTP 一律拒绝，避免把 API Key 通过明文链路发到公网。
/// 校验并规范化模型服务地址。
///
/// 用真实 URL 解析代替前缀字符串比较：后者会放过 `http://127.0.0.1@evil.com`
/// 这类地址，也无法识别不合法的端口/用户信息。这里同时禁止 URL 内嵌凭据，
/// 避免把 API Key 发到与预期不同的主机。
pub fn validate_endpoint(endpoint: &str) -> Result<String, String> {
    let trimmed = endpoint.trim();
    if trimmed.is_empty() {
        return Err("请先填写 API Endpoint".into());
    }
    let url = reqwest::Url::parse(trimmed).map_err(|e| format!("Endpoint 不是合法 URL：{e}"))?;
    match url.scheme() {
        "https" => {}
        "http" => {
            let host = url.host_str().unwrap_or("");
            let is_loopback =
                host == "127.0.0.1" || host == "localhost" || host == "[::1]" || host == "::1";
            if !is_loopback {
                return Err(
                    "http:// 仅允许本机地址（127.0.0.1 / localhost）；远程服务必须使用 https://"
                        .into(),
                );
            }
        }
        other => return Err(format!("不支持的协议 {other}：只允许 http / https")),
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("Endpoint 不允许内嵌用户名或密码，请改用请求头携带密钥".into());
    }
    if url.fragment().is_some() {
        return Err("Endpoint 不应包含 # 片段".into());
    }
    if url.host_str().is_none() {
        return Err("Endpoint 缺少主机名".into());
    }
    Ok(url.to_string())
}

/// 地址的「来源」（协议 + 主机 + 端口），用于判断密钥是否会被发往新的服务
pub fn endpoint_origin(endpoint: &str) -> Option<String> {
    let url = reqwest::Url::parse(endpoint.trim()).ok()?;
    let host = url.host_str()?;
    let port = url.port_or_known_default()?;
    Some(format!("{}://{}:{}", url.scheme(), host, port))
}

fn truncate(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text.to_string();
    }
    text.chars().take(limit).collect::<String>() + "…"
}

/// 调用用户自配的 OpenAI 兼容接口，返回模型原始文本
pub async fn analyze(
    endpoint: &str,
    model: &str,
    api_key: Option<&str>,
    facts: &str,
) -> Result<String, String> {
    let url = validate_endpoint(endpoint)?;
    let model_name = model.trim();
    if model_name.is_empty() {
        return Err("请先填写模型名称".into());
    }
    if facts.trim().is_empty() {
        return Err("没有可分析的本地统计事实".into());
    }

    let body = serde_json::json!({
        "model": model_name,
        "temperature": 0.3,
        "messages": [
            { "role": "system", "content": SYSTEM_PROMPT },
            { "role": "user", "content": facts }
        ]
    });

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {e}"))?;

    let mut request = client.post(&url).json(&body);
    if let Some(key) = api_key {
        if !key.trim().is_empty() {
            request = request.bearer_auth(key.trim());
        }
    }

    let response = request
        .send()
        .await
        .map_err(|e| format!("请求模型服务失败: {e}"))?;
    let status = response.status();
    let text = response
        .text()
        .await
        .map_err(|e| format!("读取模型响应失败: {e}"))?;

    if !status.is_success() {
        return Err(format!(
            "模型服务返回 HTTP {}：{}",
            status.as_u16(),
            truncate(&text, 300)
        ));
    }

    let parsed: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("模型响应不是合法 JSON: {e}"))?;
    let content = parsed
        .pointer("/choices/0/message/content")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "模型响应缺少 choices[0].message.content 字段".to_string())?;
    let trimmed_content = content.trim();
    if trimmed_content.is_empty() {
        return Err("模型返回了空内容".into());
    }
    Ok(trimmed_content.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_https_and_local_http_only() {
        assert!(validate_endpoint("https://api.example.com/v1/chat/completions").is_ok());
        assert!(validate_endpoint("http://127.0.0.1:11434/v1/chat/completions").is_ok());
        assert!(validate_endpoint("http://localhost:11434/v1/chat/completions").is_ok());
        assert!(validate_endpoint("  https://x.dev/v1  ").is_ok());
    }

    #[test]
    fn rejects_plaintext_remote_and_garbage() {
        assert!(validate_endpoint("http://api.example.com/v1").is_err());
        assert!(validate_endpoint("ftp://example.com").is_err());
        assert!(validate_endpoint("").is_err());
        assert!(validate_endpoint("api.example.com").is_err());
    }

    #[test]
    fn rejects_userinfo_and_fragment_in_endpoint() {
        // 带用户信息的地址会把凭据带进请求，必须拒绝
        assert!(validate_endpoint("https://user:pass@api.example.com/v1").is_err());
        assert!(validate_endpoint("https://api.example.com/v1#frag").is_err());
        // 域名伪装成 loopback 也要拒绝
        assert!(validate_endpoint("http://127.0.0.1.evil.com/v1").is_err());
    }

    #[test]
    fn endpoint_origin_normalizes_default_ports() {
        assert_eq!(
            endpoint_origin("https://api.example.com/v1/chat").as_deref(),
            Some("https://api.example.com:443")
        );
        assert_eq!(
            endpoint_origin("http://127.0.0.1:11434/v1").as_deref(),
            Some("http://127.0.0.1:11434")
        );
    }
}
