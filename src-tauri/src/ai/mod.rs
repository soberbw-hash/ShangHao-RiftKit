use std::time::Duration;

const SYSTEM_PROMPT: &str = "你是英雄联盟国服对局复盘助手。\
只能依据用户给出的本机统计事实作答，不得编造事实里没有的数据。\
输出严格 JSON，不要代码块标记，不要任何额外说明文字，格式为：\
{\"inferences\":[\"...\"],\"uncertainties\":[\"...\"],\"drills\":[\"...\"]}。\
每个数组 2-4 条，每条一句中文，不超过 40 字。\
inferences 是基于事实的合理推断，uncertainties 是数据不足导致无法判断的边界，drills 是可落地的训练建议。";

/// 校验 Endpoint：只允许 https，或指向本机的 http（本地 Ollama 等）。
/// 明文 HTTP 一律拒绝，避免把 API Key 通过明文链路发到公网。
pub fn validate_endpoint(endpoint: &str) -> Result<String, String> {
    let trimmed = endpoint.trim();
    if trimmed.is_empty() {
        return Err("请先填写 API Endpoint".into());
    }
    let lower = trimmed.to_ascii_lowercase();
    let https = lower.starts_with("https://");
    let http = lower.starts_with("http://");
    if !https && !http {
        return Err("Endpoint 必须以 http:// 或 https:// 开头".into());
    }
    if http {
        let host = lower["http://".len()..].split('/').next().unwrap_or("");
        let host_no_port = host.split(':').next().unwrap_or("");
        let is_loopback =
            host_no_port == "127.0.0.1" || host_no_port == "localhost" || host_no_port == "[::1]";
        if !is_loopback {
            return Err(
                "http:// 仅允许 127.0.0.1 / localhost（本地模型）；远程服务必须使用 https://".into(),
            );
        }
    }
    Ok(trimmed.to_string())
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
}
