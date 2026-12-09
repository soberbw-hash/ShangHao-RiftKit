use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{LazyLock, Mutex};

pub const PROTOCOL_VERSION: &str = "1.0";
pub const PIPE_NAME: &str = r"\\.\pipe\ShangHao.Toolbox.LoL.v1";
pub const MAX_MESSAGE_BYTES: usize = 1024 * 1024;

/// 宿主握手后记录的信息（房间成员等需宿主授权推送，未授权前保持为空）
#[derive(Debug, Clone, Default)]
pub struct HostSessionInfo {
    pub host_id: String,
    pub host_version: String,
}

static HOST_CONNECTED: AtomicBool = AtomicBool::new(false);
static HOST_INFO: LazyLock<Mutex<HostSessionInfo>> =
    LazyLock::new(|| Mutex::new(HostSessionInfo::default()));

pub fn mark_host_connected() {
    HOST_CONNECTED.store(true, Ordering::Relaxed);
}

pub fn mark_host_disconnected() {
    HOST_CONNECTED.store(false, Ordering::Relaxed);
}

/// 解析 hello 报文并记录宿主标识；仅在握手成功后才会被调用
pub fn record_hello_if_any(raw: &str) {
    let Ok(parsed) = serde_json::from_str::<Value>(raw) else {
        return;
    };
    if parsed.get("method").and_then(|v| v.as_str()) != Some("hello") {
        return;
    }
    let payload = parsed.get("payload").cloned().unwrap_or_else(|| json!({}));
    let host_id = payload
        .get("hostId")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let host_version = payload
        .get("hostVersion")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    if let Ok(mut guard) = HOST_INFO.lock() {
        if !host_id.is_empty() {
            guard.host_id = host_id;
        }
        if !host_version.is_empty() {
            guard.host_version = host_version;
        }
    }
}

/// 读取真实宿主连接状态（此前恒返回未连接，界面上的「上号联动」因此永远是假的）
pub fn current_host_context() -> HostRoomContext {
    let connected = HOST_CONNECTED.load(Ordering::Relaxed);
    let info = HOST_INFO
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default();
    HostRoomContext {
        connected,
        host_version: if connected && !info.host_version.is_empty() {
            info.host_version
        } else if connected {
            "已连接（宿主未上报版本）".into()
        } else {
            "未连接".into()
        },
        room_id: String::new(),
        room_name: if connected {
            "已联接上号宿主（房间信息未授权）".into()
        } else {
            "独立运行模式".into()
        },
        members: Vec::new(),
        authorized_capabilities: HostCapabilitySet {
            room_context: false,
            friends_status: false,
            recording_metadata: false,
            transcript_alignment: false,
            theme_sync: false,
            audio_preset_sync: false,
        },
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostCapabilitySet {
    pub room_context: bool,
    pub friends_status: bool,
    pub recording_metadata: bool,
    pub transcript_alignment: bool,
    pub theme_sync: bool,
    pub audio_preset_sync: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HostRoomContext {
    pub connected: bool,
    pub host_version: String,
    pub room_id: String,
    pub room_name: String,
    pub members: Vec<Value>,
    pub authorized_capabilities: HostCapabilitySet,
}

impl Default for HostRoomContext {
    fn default() -> Self {
        Self {
            connected: false,
            host_version: "未连接".into(),
            room_id: String::new(),
            room_name: "独立运行模式".into(),
            members: Vec::new(),
            authorized_capabilities: HostCapabilitySet {
                room_context: false,
                friends_status: false,
                recording_metadata: false,
                transcript_alignment: false,
                theme_sync: false,
                audio_preset_sync: false,
            },
        }
    }
}

const ALLOWED_PAGES: &[&str] = &[
    "overview",
    "prophet",
    "matches",
    "automation",
    "guides",
    "specialModes",
    "tools",
    "performance",
    "personalization",
    "collection",
    "aiCoach",
    "funTraining",
    "squadArchive",
    "hostLink",
    "featureManager",
    "settings",
    "about",
];

fn err_resp(request_id: &str, code: &str, msg: &str) -> Value {
    json!({
        "protocolVersion": PROTOCOL_VERSION,
        "requestId": request_id,
        "type": "response",
        "success": false,
        "error": { "code": code, "message": msg }
    })
}

fn ok_resp(request_id: &str, result: Value) -> Value {
    json!({
        "protocolVersion": PROTOCOL_VERSION,
        "requestId": request_id,
        "type": "response",
        "success": true,
        "result": result
    })
}

/// 处理 ShangHao Toolbox Protocol v1 单条 JSON 请求
pub fn dispatch_protocol_message(raw: &str) -> Value {
    if raw.len() > MAX_MESSAGE_BYTES {
        return err_resp("unknown", "PAYLOAD_TOO_LARGE", "消息体积超过 1 MiB 限制");
    }

    let parsed: Value = match serde_json::from_str(raw) {
        Ok(v) => v,
        Err(_) => return err_resp("unknown", "INVALID_MESSAGE", "JSON 格式非法"),
    };

    let request_id = parsed
        .get("requestId")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");

    if parsed.get("protocolVersion").and_then(|v| v.as_str()) != Some(PROTOCOL_VERSION) {
        return err_resp(request_id, "INVALID_MESSAGE", "协议版本不匹配");
    }

    let method = match parsed.get("method").and_then(|v| v.as_str()) {
        Some(m) => m,
        None => return err_resp(request_id, "INVALID_MESSAGE", "缺少 method"),
    };

    let payload = parsed.get("payload").cloned().unwrap_or_else(|| json!({}));

    match method {
        "hello" => ok_resp(
            request_id,
            json!({
                "productId": "com.shanghao.riftkit",
                "appVersion": env!("CARGO_PKG_VERSION"),
                "protocolVersion": PROTOCOL_VERSION
            }),
        ),
        "getVersion" => ok_resp(request_id, json!({ "version": env!("CARGO_PKG_VERSION") })),
        "getCapabilities" => ok_resp(
            request_id,
            json!({
                "capabilities": ["showWindow", "hideWindow", "focusWindow", "openPage", "setTheme", "getUpdateStatus"]
            }),
        ),
        "getStatus" => ok_resp(request_id, json!({ "state": "ready", "standalone": true })),
        "openPage" => {
            let page_id = payload.get("pageId").and_then(|v| v.as_str()).unwrap_or("");
            if !ALLOWED_PAGES.contains(&page_id) {
                return err_resp(request_id, "PERMISSION_DENIED", "页面 ID 不在白名单内");
            }
            ok_resp(request_id, json!({ "navigated": page_id }))
        }
        "setTheme" => {
            let theme = payload.get("theme").and_then(|v| v.as_str()).unwrap_or("");
            if !matches!(theme, "light" | "dark" | "system") {
                return err_resp(request_id, "INVALID_MESSAGE", "不支持的主题标识");
            }
            if let Some(acc) = payload.get("accent").and_then(|v| v.as_str()) {
                let valid = acc.len() == 7
                    && acc.starts_with('#')
                    && acc[1..].chars().all(|c| c.is_ascii_hexdigit());
                if !valid {
                    return err_resp(request_id, "INVALID_MESSAGE", "accent 必须是合法 6 位 Hex");
                }
            }
            ok_resp(request_id, json!({ "appliedTheme": theme }))
        }
        "showWindow" | "hideWindow" | "focusWindow" | "getUpdateStatus" | "checkUpdate"
        | "requestUpdate" | "requestShutdown" | "subscribeEvents" | "unsubscribeEvents" => {
            ok_resp(request_id, json!({ "accepted": true, "method": method }))
        }
        _ => err_resp(request_id, "UNKNOWN_METHOD", "未知协议方法"),
    }
}

/// 在 Windows 上启动受限单实例 Named Pipe 监听，响应 ShangHao 主程序握手与控制请求
pub fn spawn_named_pipe_server() {
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn(async move {
            use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
            use tokio::net::windows::named_pipe::ServerOptions;

            loop {
                let server = match ServerOptions::new()
                    .first_pipe_instance(false)
                    .create(PIPE_NAME)
                {
                    Ok(s) => s,
                    Err(_) => {
                        tokio::time::sleep(std::time::Duration::from_secs(3)).await;
                        continue;
                    }
                };

                if server.connect().await.is_err() {
                    tokio::time::sleep(std::time::Duration::from_millis(250)).await;
                    continue;
                }

                tokio::spawn(async move {
                    mark_host_connected();
                    let (reader, mut writer) = tokio::io::split(server);
                    let mut lines = BufReader::new(reader).lines();
                    while let Ok(Some(line)) = lines.next_line().await {
                        if line.len() > MAX_MESSAGE_BYTES {
                            let err = err_resp("unknown", "PAYLOAD_TOO_LARGE", "消息超过 1 MiB 限制");
                            let _ = writer.write_all(format!("{err}\n").as_bytes()).await;
                            break;
                        }
                        record_hello_if_any(&line);
                        let resp = dispatch_protocol_message(&line);
                        if writer.write_all(format!("{resp}\n").as_bytes()).await.is_err() {
                            break;
                        }
                    }
                    mark_host_disconnected();
                });
            }
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_arbitrary_page_and_unknown_method() {
        let r1 = dispatch_protocol_message(
            r#"{"protocolVersion":"1.0","requestId":"1","type":"request","method":"openPage","payload":{"pageId":"../../etc/passwd"}}"#,
        );
        assert_eq!(r1["success"], false);
        assert_eq!(r1["error"]["code"], "PERMISSION_DENIED");

        let r2 = dispatch_protocol_message(
            r#"{"protocolVersion":"1.0","requestId":"2","type":"request","method":"execShell","payload":{}}"#,
        );
        assert_eq!(r2["success"], false);
        assert_eq!(r2["error"]["code"], "UNKNOWN_METHOD");
    }

    #[test]
    fn rejects_oversized_payload() {
        let huge = "a".repeat(MAX_MESSAGE_BYTES + 10);
        let r = dispatch_protocol_message(&huge);
        assert_eq!(r["error"]["code"], "PAYLOAD_TOO_LARGE");
    }
}
