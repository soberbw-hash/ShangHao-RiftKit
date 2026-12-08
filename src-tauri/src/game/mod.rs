use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};
use sysinfo::System;
use tokio::sync::{Mutex, Semaphore};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum ClientPhase {
    NotInstalled,
    Stopped,
    Launching,
    Login,
    Lobby,
    Matchmaking,
    ReadyCheck,
    ChampSelect,
    Loading,
    InGame,
    PostGame,
    Reconnecting,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientStatusSnapshot {
    pub phase: ClientPhase,
    pub runtime_source: String,
    pub install_path: Option<String>,
    pub wegame_detected: bool,
    pub summoner_name: Option<String>,
    pub summoner_tag: Option<String>,
    pub region: String,
    pub patch: String,
    pub ranked_tier: Option<String>,
    pub ranked_lp: Option<u32>,
    pub current_champion_id: Option<i64>,
    pub current_queue_id: Option<i64>,
    pub availability: Option<String>,
    pub need_admin: bool,
    pub session_generation: u64,
    pub last_error: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FriendLiveStatus {
    pub puuid: String,
    pub name: String,
    pub availability: String,
    pub game_status: String,
    pub queue_label: String,
    pub elapsed_text: String,
    pub champion_name: Option<String>,
}

#[derive(Debug, Clone)]
pub struct LcuLockfile {
    pub process_name: String,
    pub pid: u32,
    pub port: u16,
    pub password_ephemeral: String,
    pub protocol: String,
}

pub fn parse_lockfile(content: &str) -> Result<LcuLockfile, String> {
    let parts: Vec<&str> = content.trim().split(':').collect();
    if parts.len() != 5 {
        return Err("lockfile 格式不符合 LeagueClient 标准 5 段结构".into());
    }
    let pid = parts[1].parse::<u32>().map_err(|_| "lockfile PID 无效")?;
    let port = parts[2].parse::<u16>().map_err(|_| "lockfile 端口无效")?;
    Ok(LcuLockfile {
        process_name: parts[0].to_string(),
        pid,
        port,
        password_ephemeral: parts[3].to_string(),
        protocol: parts[4].to_string(),
    })
}

/// 解析 Windows LeagueClientUx 命令行参数中的 --app-port 与 --remoting-auth-token（仅驻留内存，绝不写日志）
pub fn parse_ux_cmdline_credentials(cmdline: &str) -> Option<LcuLockfile> {
    let mut port: Option<u16> = None;
    let mut token: Option<String> = None;

    for raw_part in cmdline.split('"').flat_map(|seg| seg.split_whitespace()) {
        if let Some(p) = raw_part.strip_prefix("--app-port=") {
            port = p.trim().parse::<u16>().ok();
        } else if let Some(t) = raw_part.strip_prefix("--remoting-auth-token=") {
            let trimmed = t.trim();
            if !trimmed.is_empty() {
                token = Some(trimmed.to_string());
            }
        }
    }

    match (port, token) {
        (Some(p), Some(pw)) => Some(LcuLockfile {
            process_name: "LeagueClientUx".into(),
            pid: 0,
            port: p,
            password_ephemeral: pw,
            protocol: "https".into(),
        }),
        _ => None,
    }
}

/// 严格校验 LCU 请求目标仅限本机回环 127.0.0.1（严禁向任意外部域名开放无证书校验客户端）
pub fn build_lcu_loopback_url(port: u16, path: &str) -> Result<String, String> {
    if !path.starts_with('/') || path.starts_with("//") || path.contains("://") || path.contains('@') {
        return Err("非法 LCU 端点路径，仅允许本地相对路径".into());
    }
    Ok(format!("https://127.0.0.1:{port}{path}"))
}

fn read_valid_lockfile(dir: &Path) -> Option<LcuLockfile> {
    let lf_candidates = [
        dir.join("LeagueClient").join("lockfile"),
        dir.join("lockfile"),
    ];
    for lf in lf_candidates {
        if lf.exists() {
            if let Ok(content) = std::fs::read_to_string(&lf) {
                if !content.trim().is_empty() {
                    if let Ok(parsed) = parse_lockfile(&content) {
                        return Some(parsed);
                    }
                }
            }
        }
    }
    None
}

fn looks_like_lol_dir(dir: &Path) -> bool {
    if !dir.exists() || !dir.is_dir() {
        return false;
    }
    dir.join("LeagueClient").exists()
        || dir.join("Game").exists()
        || dir.join("TCLS").exists()
        || dir.join("LeagueClient.exe").exists()
}

#[cfg(windows)]
fn query_lol_path_from_registry() -> Option<PathBuf> {
    let reg_queries = [
        (r"HKCU\Software\Tencent\LOL", "InstallPath"),
        (r"HKCU\Software\Tencent\英雄联盟", "InstallPath"),
        (r"HKLM\SOFTWARE\WOW6432Node\Tencent\LOL", "InstallPath"),
        (r"HKLM\SOFTWARE\Tencent\LOL", "InstallPath"),
        (r"HKCU\Software\Riot Games\League of Legends", "Location"),
    ];
    for (key, value_name) in reg_queries {
        if let Ok(out) = crate::silent_command("reg")
            .args(["query", key, "/v", value_name])
            .output()
        {
            if out.status.success() {
                let text = crate::decode_console_output(&out.stdout);
                for line in text.lines() {
                    if line.contains(value_name) {
                        if let Some(idx) = line.find("REG_SZ") {
                            let val = line[idx + 6..].trim();
                            let p = PathBuf::from(val);
                            if p.exists() {
                                return Some(p);
                            }
                        }
                    }
                }
            }
        }
    }
    None
}

#[cfg(windows)]
fn query_ux_cmdline_via_cim() -> Option<LcuLockfile> {
    let out = crate::silent_command("powershell")
        .args([
            "-NoProfile",
            "-Command",
            "(Get-CimInstance Win32_Process -Filter \"Name='LeagueClientUx.exe'\" | Select-Object -First 1 -ExpandProperty CommandLine)",
        ])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = crate::decode_console_output(&out.stdout);
    parse_ux_cmdline_credentials(&text)
}

#[cfg(not(windows))]
fn query_ux_cmdline_via_cim() -> Option<LcuLockfile> {
    None
}

pub fn detect_lol_install_dir(custom_path: Option<&str>) -> Option<PathBuf> {
    if let Some(p) = custom_path {
        let trimmed = p.trim();
        if !trimmed.is_empty() {
            let pb = PathBuf::from(trimmed);
            if pb.exists() {
                return Some(pb);
            }
        }
    }

    #[cfg(windows)]
    if let Some(reg_path) = query_lol_path_from_registry() {
        return Some(reg_path);
    }

    let subdirs = [
        r"WeGameApps\英雄联盟",
        r"WeGameApps\英雄联盟(体验服)",
        r"WeGameApps\LOL",
        r"WeGameApps\League of Legends",
        r"Tencent\英雄联盟",
        r"Program Files\Tencent\英雄联盟",
        r"Program Files (x86)\Tencent\英雄联盟",
        r"英雄联盟",
        r"Riot Games\League of Legends",
    ];
    for drive in ['C', 'D', 'E', 'F', 'G'] {
        let root = format!("{drive}:\\");
        if !Path::new(&root).exists() {
            continue;
        }
        for sub in subdirs {
            let candidate = PathBuf::from(format!("{root}{sub}"));
            if looks_like_lol_dir(&candidate) {
                return Some(candidate);
            }
        }
        let wegame_apps = PathBuf::from(format!("{root}WeGameApps"));
        if let Ok(entries) = std::fs::read_dir(&wegame_apps) {
            for entry in entries.flatten() {
                let p = entry.path();
                if looks_like_lol_dir(&p) {
                    return Some(p);
                }
            }
        }
    }
    None
}

/// 会话代次隔离守卫：切换账号或重启客户端时递增代次，丢弃过期异步结果
pub struct SessionGenerationGuard {
    current_generation: u64,
    last_port: Option<u16>,
}

impl SessionGenerationGuard {
    pub fn new() -> Self {
        Self {
            current_generation: 1,
            last_port: None,
        }
    }

    pub fn advance(&mut self) -> u64 {
        self.current_generation += 1;
        self.current_generation
    }

    pub fn sync_port(&mut self, port: Option<u16>) -> u64 {
        if port != self.last_port {
            self.last_port = port;
            self.current_generation += 1;
        }
        self.current_generation
    }

    pub fn current(&self) -> u64 {
        self.current_generation
    }

    pub fn is_valid(&self, gen: u64) -> bool {
        self.current_generation == gen
    }
}

/// 专用于本地 127.0.0.1 LCU 的 HTTPS 与并发限流客户端
pub struct LcuService {
    http_local: reqwest::Client,
    scout_semaphore: Arc<Semaphore>,
    match_ttl_cache: Mutex<HashMap<String, (Instant, Vec<Value>)>>,
    generation_guard: Arc<Mutex<SessionGenerationGuard>>,
    cached_cred: Mutex<Option<LcuLockfile>>,
    last_cim_probe: Mutex<Option<Instant>>,
}

impl LcuService {
    pub fn new() -> Self {
        // 仅允许本机 127.0.0.1 LCU 端点使用自签名证书（通过 build_lcu_loopback_url 严格守卫）
        let http_local = reqwest::Client::builder()
            .danger_accept_invalid_certs(true)
            .timeout(Duration::from_secs(4))
            .build()
            .expect("构建本地 LCU 客户端失败");

        Self {
            http_local,
            scout_semaphore: Arc::new(Semaphore::new(4)),
            match_ttl_cache: Mutex::new(HashMap::new()),
            generation_guard: Arc::new(Mutex::new(SessionGenerationGuard::new())),
            cached_cred: Mutex::new(None),
            last_cim_probe: Mutex::new(None),
        }
    }

    pub fn generation_guard(&self) -> Arc<Mutex<SessionGenerationGuard>> {
        Arc::clone(&self.generation_guard)
    }

    fn scan_running_client(&self, custom_path: Option<&str>) -> (Option<PathBuf>, bool) {
        let mut sys = System::new();
        sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

        let mut process_install_dir: Option<PathBuf> = None;
        let mut ux_running = false;
        for proc_info in sys.processes().values() {
            let name = proc_info.name().to_string_lossy().to_ascii_lowercase();
            if name.contains("leagueclientux") || name == "leagueclient.exe" {
                ux_running = true;
                if let Some(exe) = proc_info.exe() {
                    process_install_dir = exe
                        .parent()
                        .and_then(|p| if p.ends_with("LeagueClient") { p.parent() } else { Some(p) })
                        .map(Path::to_path_buf);
                }
            }
        }
        (process_install_dir.or_else(|| detect_lol_install_dir(custom_path)), ux_running)
    }

    pub fn discover_credentials(&self, custom_path: Option<&str>) -> Option<(PathBuf, LcuLockfile)> {
        let (install_dir_opt, ux_running) = self.scan_running_client(custom_path);
        let install_dir = install_dir_opt?;
        if let Some(parsed) = read_valid_lockfile(&install_dir) {
            return Some((install_dir, parsed));
        }

        if ux_running {
            if let Some(cred) = query_ux_cmdline_via_cim() {
                return Some((install_dir, cred));
            }
        }

        None
    }

    /// 异步缓存凭证发现，避免高频触发 PowerShell CIM 子进程，并识别是否因 WeGame 高权限导致无法读取 LCU 凭证
    pub async fn discover_credentials_with_diag(
        &self,
        custom_path: Option<&str>,
    ) -> (Option<(PathBuf, LcuLockfile)>, bool, bool) {
        let (install_dir_opt, ux_running) = self.scan_running_client(custom_path);
        let Some(install_dir) = install_dir_opt else {
            *self.cached_cred.lock().await = None;
            return (None, false, false);
        };

        if let Some(parsed) = read_valid_lockfile(&install_dir) {
            *self.cached_cred.lock().await = Some(parsed.clone());
            return (Some((install_dir, parsed)), ux_running, false);
        }

        if !ux_running {
            *self.cached_cred.lock().await = None;
            return (None, false, false);
        }

        if let Some(cached) = self.cached_cred.lock().await.clone() {
            return (Some((install_dir, cached)), true, false);
        }

        let should_probe_cim = {
            let mut last = self.last_cim_probe.lock().await;
            match *last {
                Some(t) if t.elapsed() < Duration::from_secs(4) => false,
                _ => {
                    *last = Some(Instant::now());
                    true
                }
            }
        };

        if should_probe_cim {
            if let Some(cred) = query_ux_cmdline_via_cim() {
                *self.cached_cred.lock().await = Some(cred.clone());
                return (Some((install_dir, cred)), true, false);
            }
        }

        // 客户端在运行但既无非空 lockfile 又无权读取 LeagueClientUx 命令行 -> 属于管理员权限隔离
        (None, true, true)
    }

    fn auth_header(cred: &LcuLockfile) -> String {
        let token = B64.encode(format!("riot:{}", cred.password_ephemeral));
        format!("Basic {token}")
    }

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
            return Err(format!("LCU HTTP {}", resp.status().as_u16()));
        }
        let text = resp.text().await.unwrap_or_default();
        if text.trim().is_empty() {
            return Ok(json!({ "ok": true }));
        }
        serde_json::from_str::<Value>(&text).or_else(|_| Ok(Value::String(text)))
    }

    pub async fn probe_live_status(&self, custom_path: Option<&str>) -> ClientStatusSnapshot {
        let basic = probe_client_status(custom_path, 1);
        let (cred_opt, ux_running, need_admin) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            let mut guard = self.generation_guard.lock().await;
            let gen = guard.sync_port(None);
            return ClientStatusSnapshot {
                phase: if ux_running && need_admin {
                    ClientPhase::Login
                } else {
                    basic.phase
                },
                need_admin,
                last_error: if ux_running && need_admin {
                    Some("NEED_ADMIN: 国服客户端（WeGame）正以管理员权限运行，请点击「以管理员身份重启」以连接 LCU".into())
                } else {
                    basic.last_error
                },
                session_generation: gen,
                ..basic
            };
        };

        let gen = {
            let mut guard = self.generation_guard.lock().await;
            guard.sync_port(Some(cred.port))
        };

        let summoner_res = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-summoner/v1/current-summoner", None)
            .await;
        if summoner_res.is_err() {
            // 失效缓存，避免端口重启后一直卡住
            *self.cached_cred.lock().await = None;
        }
        let summoner = summoner_res.ok();
        let gameflow = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-gameflow/v1/gameflow-phase", None)
            .await
            .ok();
        let ranked = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-ranked/v1/current-ranked-stats", None)
            .await
            .ok();
        let patch_val = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-patch/v1/game-version", None)
            .await
            .ok();
        let chat_me = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-chat/v1/me", None)
            .await
            .ok();

        let phase = match gameflow.as_ref().and_then(|v| v.as_str()) {
            Some("None") | Some("Lobby") => ClientPhase::Lobby,
            Some("Matchmaking") => ClientPhase::Matchmaking,
            Some("ReadyCheck") => ClientPhase::ReadyCheck,
            Some("ChampSelect") => ClientPhase::ChampSelect,
            Some("GameStart") | Some("LoadingScreen") => ClientPhase::Loading,
            Some("InProgress") => ClientPhase::InGame,
            Some("PreEndOfGame") | Some("EndOfGame") => ClientPhase::PostGame,
            Some("Reconnect") => ClientPhase::Reconnecting,
            _ => if summoner.is_some() { ClientPhase::Lobby } else { ClientPhase::Login },
        };

        let summoner_name = summoner.as_ref().and_then(|s| {
            s.get("gameName")
                .or_else(|| s.get("displayName"))
                .and_then(|v| v.as_str())
                .filter(|x| !x.is_empty())
                .map(|x| x.to_string())
        });
        let summoner_tag = summoner
            .as_ref()
            .and_then(|s| s.get("tagLine").and_then(|v| v.as_str()))
            .filter(|x| !x.is_empty())
            .map(|x| x.to_string());

        let solo_entry = ranked
            .as_ref()
            .and_then(|r| r.pointer("/queueMap/RANKED_SOLO_5x5"));
        let ranked_tier = solo_entry.and_then(|q| {
            let tier = q.get("tier")?.as_str()?;
            if tier == "NONE" || tier.is_empty() {
                return None;
            }
            let div = q.get("division").and_then(|d| d.as_str()).unwrap_or("");
            Some(format!("{tier} {div}").trim().to_string())
        });
        let ranked_lp = solo_entry
            .and_then(|q| q.get("leaguePoints")?.as_u64())
            .map(|v| v as u32);
        let availability = chat_me
            .as_ref()
            .and_then(|m| m.get("availability")?.as_str())
            .map(|s| s.to_string());

        let patch = patch_val
            .as_ref()
            .and_then(|v| v.as_str())
            .map(|s| s.split('.').take(2).collect::<Vec<_>>().join("."))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "16.23".into());

        let mut current_champion_id: Option<i64> = None;
        let mut current_queue_id: Option<i64> = None;
        if matches!(
            phase,
            ClientPhase::ChampSelect | ClientPhase::Loading | ClientPhase::InGame | ClientPhase::ReadyCheck | ClientPhase::Matchmaking
        ) {
            if let Ok(gf_session) = self
                .lcu_request(&cred, reqwest::Method::GET, "/lol-gameflow/v1/session", None)
                .await
            {
                current_queue_id = gf_session.pointer("/gameData/queue/id").and_then(|v| v.as_i64());
            }
        }
        if matches!(phase, ClientPhase::ChampSelect) {
            if let Ok(cs_session) = self
                .lcu_request(&cred, reqwest::Method::GET, "/lol-champ-select/v1/session", None)
                .await
            {
                let self_cell = cs_session
                    .get("localPlayerCellId")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(-1);
                if let Some(arr) = cs_session.get("myTeam").and_then(|v| v.as_array()) {
                    if let Some(me) = arr
                        .iter()
                        .find(|m| m.get("cellId").and_then(|v| v.as_i64()) == Some(self_cell))
                    {
                        let cid = me.get("championId").and_then(|v| v.as_i64()).unwrap_or(0);
                        let intent = me
                            .get("championPickIntent")
                            .and_then(|v| v.as_i64())
                            .unwrap_or(0);
                        let resolved = if cid > 0 { cid } else { intent };
                        if resolved > 0 {
                            current_champion_id = Some(resolved);
                        }
                    }
                }
            }
        }

        ClientStatusSnapshot {
            phase,
            runtime_source: "tauri-live".into(),
            install_path: basic.install_path,
            wegame_detected: basic.wegame_detected,
            summoner_name,
            summoner_tag,
            region: basic.region,
            patch,
            ranked_tier,
            ranked_lp,
            current_champion_id,
            current_queue_id,
            availability,
            need_admin: false,
            session_generation: gen,
            last_error: None,
            updated_at: Utc::now().to_rfc3339(),
        }
    }

    pub async fn fetch_recent_matches_by_puuid(
        &self,
        cred: &LcuLockfile,
        puuid: &str,
        limit: usize,
    ) -> Vec<Value> {
        {
            let cache = self.match_ttl_cache.lock().await;
            if let Some((cached_at, items)) = cache.get(puuid) {
                if cached_at.elapsed() < Duration::from_secs(120) {
                    return items.clone();
                }
            }
        }

        let _permit = match self.scout_semaphore.acquire().await {
            Ok(p) => p,
            Err(_) => return Vec::new(),
        };

        let path = format!("/lol-match-history/v1/products/lol/{puuid}/matches?begIndex=0&endIndex={limit}");
        let Ok(data) = self
            .lcu_request(cred, reqwest::Method::GET, &path, None)
            .await
        else {
            return Vec::new();
        };

        let games = data
            .pointer("/games/games")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();

        let mut cache = self.match_ttl_cache.lock().await;
        cache.insert(puuid.to_string(), (Instant::now(), games.clone()));
        games
    }

    fn map_game_to_mode(g: &Value) -> &'static str {
        let queue_id = g.get("queueId").and_then(|v| v.as_i64()).unwrap_or(0);
        let game_mode = g.get("gameMode").and_then(|v| v.as_str()).unwrap_or("");
        if game_mode == "KIWI" || queue_id == 2400 {
            "aram_hex"
        } else if game_mode == "ARAM" || queue_id == 450 {
            "aram"
        } else if game_mode == "CHERRY" || queue_id == 1700 {
            "arena"
        } else if queue_id == 420 {
            "ranked_solo"
        } else if queue_id == 440 {
            "ranked_flex"
        } else if queue_id == 900 || queue_id == 1900 {
            "urf"
        } else {
            "normal"
        }
    }

    fn parse_lcu_match_list(
        raw_games: &[Value],
        puuid: &str,
        display_name: &str,
        fallback_role: &str,
        team_id: i64,
        limit: usize,
    ) -> Vec<Value> {
        raw_games
            .iter()
            .take(limit)
            .filter_map(|g| {
                let p = g.get("participants")?.as_array()?.first()?;
                let st = p.get("stats")?;
                let items: Vec<i64> = ["item0", "item1", "item2", "item3", "item4", "item5"]
                    .iter()
                    .filter_map(|k| st.get(*k).and_then(|v| v.as_i64()))
                    .filter(|&id| id > 0)
                    .collect();
                let sp1 = p.get("spell1Id").and_then(|v| v.as_u64()).unwrap_or(4);
                let sp2 = p.get("spell2Id").and_then(|v| v.as_u64()).unwrap_or(14);
                let keystone = st.get("perk0").and_then(|v| v.as_u64()).unwrap_or(8112);
                let champ_id = p.get("championId").and_then(|v| v.as_i64()).unwrap_or(0);
                let role = if fallback_role.is_empty() { "FLEX" } else { fallback_role };
                Some(json!({
                    "puuid": puuid,
                    "summonerName": display_name,
                    "tag": "CN",
                    "teamId": team_id,
                    "championId": champ_id,
                    "championName": format!("英雄#{champ_id}"),
                    "role": role,
                    "archetype": "fighter",
                    "mode": Self::map_game_to_mode(g),
                    "win": st.get("win").and_then(|v| v.as_bool()).unwrap_or(false),
                    "durationSec": g.get("gameDuration").and_then(|v| v.as_u64()).unwrap_or(1800),
                    "kills": st.get("kills").and_then(|v| v.as_u64()).unwrap_or(0),
                    "deaths": st.get("deaths").and_then(|v| v.as_u64()).unwrap_or(0),
                    "assists": st.get("assists").and_then(|v| v.as_u64()).unwrap_or(0),
                    "cs": st.get("totalMinionsKilled").and_then(|v| v.as_u64()).unwrap_or(0),
                    "gold": st.get("goldEarned").and_then(|v| v.as_u64()).unwrap_or(0),
                    "damageDealt": st.get("totalDamageDealtToChampions").and_then(|v| v.as_u64()).unwrap_or(0),
                    "damageTaken": st.get("totalDamageTaken").and_then(|v| v.as_u64()).unwrap_or(0),
                    "healingDone": 0,
                    "shieldDone": 0,
                    "ccScore": 0,
                    "visionScore": st.get("visionScore").and_then(|v| v.as_u64()).unwrap_or(0),
                    "teamKills": 25,
                    "teamDamage": 90000,
                    "items": items,
                    "summonerSpells": [sp1, sp2],
                    "keystoneRune": keystone,
                    "playedAt": g.get("gameCreationDate").and_then(|v| v.as_str()).unwrap_or("")
                }))
            })
            .collect()
    }

    async fn resolve_summoner_label(
        &self,
        cred: &LcuLockfile,
        puuid: &str,
        summoner_id: Option<i64>,
        fallback: String,
    ) -> String {
        if !puuid.is_empty() {
            let path = format!("/lol-summoner/v2/summoners/puuid/{puuid}");
            if let Ok(s) = self.lcu_request(cred, reqwest::Method::GET, &path, None).await {
                let gname = s
                    .get("gameName")
                    .or_else(|| s.get("displayName"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let tag = s.get("tagLine").and_then(|v| v.as_str()).unwrap_or("");
                if !gname.is_empty() {
                    return if tag.is_empty() {
                        gname.to_string()
                    } else {
                        format!("{gname}#{tag}")
                    };
                }
            }
        }
        if let Some(sid) = summoner_id {
            if sid > 0 {
                let path = format!("/lol-summoner/v1/summoners/{sid}");
                if let Ok(s) = self.lcu_request(cred, reqwest::Method::GET, &path, None).await {
                    let gname = s
                        .get("gameName")
                        .or_else(|| s.get("displayName"))
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let tag = s.get("tagLine").and_then(|v| v.as_str()).unwrap_or("");
                    if !gname.is_empty() {
                        return if tag.is_empty() {
                            gname.to_string()
                        } else {
                            format!("{gname}#{tag}")
                        };
                    }
                }
            }
        }
        fallback
    }

    async fn resolve_rank_by_puuid(&self, cred: &LcuLockfile, puuid: &str) -> String {
        if puuid.is_empty() {
            return "未定级".into();
        }
        let path = format!("/lol-ranked/v1/ranked-stats/{puuid}");
        let Ok(ranked) = self.lcu_request(cred, reqwest::Method::GET, &path, None).await else {
            return "排位活跃".into();
        };
        if let Some(q) = ranked.pointer("/queueMap/RANKED_SOLO_5x5") {
            if let Some(tier) = q.get("tier").and_then(|v| v.as_str()) {
                if tier != "NONE" && !tier.is_empty() {
                    let div = q.get("division").and_then(|v| v.as_str()).unwrap_or("");
                    return format!("{tier} {div}").trim().to_string();
                }
            }
        }
        "未定级".into()
    }

    pub async fn fetch_live_lobby_scout(&self, custom_path: Option<&str>) -> Vec<Value> {
        let (cred_opt, _, _) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            return Vec::new();
        };
        if let Ok(session) = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-champ-select/v1/session", None)
            .await
        {
            let my_team = session
                .get("myTeam")
                .and_then(|v| v.as_array())
                .cloned()
                .unwrap_or_default();

            let self_cell = session
                .get("localPlayerCellId")
                .and_then(|v| v.as_i64())
                .unwrap_or(-1);

            let mut tasks = Vec::new();
            for (idx, member) in my_team.iter().enumerate() {
                let puuid = member
                    .get("puuid")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let summoner_id = member.get("summonerId").and_then(|v| v.as_i64());
                let hidden = member
                    .get("nameVisibilityType")
                    .and_then(|v| v.as_str())
                    .map(|s| s == "HIDDEN")
                    .unwrap_or(false)
                    || puuid.is_empty();
                let picked_id = member.get("championId").and_then(|v| v.as_i64()).unwrap_or(0);
                let intent_id = member
                    .get("championPickIntent")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(0);
                let champ_id = if picked_id > 0 { picked_id } else { intent_id };
                let cell_id = member.get("cellId").and_then(|v| v.as_i64()).unwrap_or(idx as i64);
                let role = member
                    .get("assignedPosition")
                    .and_then(|v| v.as_str())
                    .unwrap_or("FLEX")
                    .to_ascii_uppercase();
                let spell1 = member.get("spell1Id").and_then(|v| v.as_u64()).unwrap_or(4);
                let spell2 = member.get("spell2Id").and_then(|v| v.as_u64()).unwrap_or(14);
                let is_self = cell_id == self_cell;

                let cred_c = cred.clone();
                tasks.push(async move {
                    let display_name = if hidden {
                        format!("召唤师 {}（匿名保护）", idx + 1)
                    } else {
                        self.resolve_summoner_label(
                            &cred_c,
                            &puuid,
                            summoner_id,
                            summoner_id
                                .map(|v| format!("召唤师 #{v}"))
                                .unwrap_or_else(|| format!("{}楼玩家", idx + 1)),
                        )
                        .await
                    };
                    let rank_tier = if hidden {
                        "隐藏".into()
                    } else {
                        self.resolve_rank_by_puuid(&cred_c, &puuid).await
                    };
                    let raw_games = if hidden {
                        Vec::new()
                    } else {
                        self.fetch_recent_matches_by_puuid(&cred_c, &puuid, 10).await
                    };
                    let parsed_matches = Self::parse_lcu_match_list(
                        &raw_games,
                        &puuid,
                        &display_name,
                        &role,
                        100,
                        10,
                    );

                    json!({
                        "slotId": format!("b{}", idx + 1),
                        "floorIndex": idx + 1,
                        "team": "blue",
                        "puuid": puuid,
                        "displayName": display_name,
                        "isAnonymous": hidden,
                        "isSelf": is_self,
                        "championId": champ_id,
                        "championName": if champ_id > 0 { format!("英雄#{champ_id}") } else { "待选英雄".into() },
                        "roleLabel": if role.is_empty() { "FLEX" } else { role.as_str() },
                        "rankTier": rank_tier,
                        "damageType": "MIXED",
                        "summonerSpells": [spell1, spell2],
                        "keystoneRune": 8112,
                        "matches": parsed_matches,
                        "noDataReason": if hidden { Some("排位选人保护：尊重匿名机制") } else { None::<&str> }
                    })
                });
            }
            return futures_util_join_all(tasks).await;
        }

        // 加载/游戏进行中：尝试从 gameflow/v1/session 读取红蓝双方 10 人公开对局队列
        let Ok(gf) = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-gameflow/v1/session", None)
            .await
        else {
            return Vec::new();
        };
        let self_summ = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-summoner/v1/current-summoner", None)
            .await
            .ok();
        let self_puuid = self_summ
            .as_ref()
            .and_then(|s| s.get("puuid").and_then(|v| v.as_str()))
            .unwrap_or("")
            .to_string();

        let mut tasks = Vec::new();
        for (team_key, team_name, team_id) in [
            ("/gameData/teamOne", "blue", 100i64),
            ("/gameData/teamTwo", "red", 200i64),
        ] {
            if let Some(arr) = gf.pointer(team_key).and_then(|v| v.as_array()) {
                for (idx, p) in arr.iter().enumerate() {
                    let puuid = p.get("puuid").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let sid = p.get("summonerId").and_then(|v| v.as_i64());
                    let champ_id = p.get("championId").and_then(|v| v.as_i64()).unwrap_or(0);
                    let raw_name = p
                        .get("summonerName")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    let is_self = !self_puuid.is_empty() && puuid == self_puuid;
                    let cred_c = cred.clone();
                    let team_str = team_name.to_string();
                    tasks.push(async move {
                        let display_name = self
                            .resolve_summoner_label(
                                &cred_c,
                                &puuid,
                                sid,
                                if raw_name.is_empty() {
                                    format!("{}楼玩家", idx + 1)
                                } else {
                                    raw_name
                                },
                            )
                            .await;
                        let rank_tier = self.resolve_rank_by_puuid(&cred_c, &puuid).await;
                        let raw_games = if puuid.is_empty() {
                            Vec::new()
                        } else {
                            self.fetch_recent_matches_by_puuid(&cred_c, &puuid, 10).await
                        };
                        let parsed_matches = Self::parse_lcu_match_list(
                            &raw_games,
                            &puuid,
                            &display_name,
                            "FLEX",
                            team_id,
                            10,
                        );
                        json!({
                            "slotId": format!("{}{}", if team_str == "blue" { "b" } else { "r" }, idx + 1),
                            "floorIndex": idx + 1,
                            "team": team_str,
                            "puuid": puuid,
                            "displayName": display_name,
                            "isAnonymous": false,
                            "isSelf": is_self,
                            "championId": champ_id,
                            "championName": if champ_id > 0 { format!("英雄#{champ_id}") } else { "待选英雄".into() },
                            "roleLabel": "FLEX",
                            "rankTier": rank_tier,
                            "damageType": "MIXED",
                            "summonerSpells": [4, 14],
                            "keystoneRune": 8112,
                            "matches": parsed_matches,
                            "noDataReason": None::<&str>
                        })
                    });
                }
            }
        }
        futures_util_join_all(tasks).await
    }

    /// 实机按召唤师名称#Tag 或当前本人查询最近 15 场对局详情
    pub async fn lookup_summoner_matches(
        &self,
        custom_path: Option<&str>,
        query: &str,
    ) -> Result<Value, String> {
        let (cred_opt, ux_running, need_admin) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if ux_running && need_admin {
                return Err("国服客户端以管理员权限运行，请点击「管理员重启连接」后查询".into());
            }
            return Err("未检测到运行中的国服客户端".into());
        };
        let trimmed = query.trim();
        let summoner = if trimmed.is_empty() {
            self.lcu_request(&cred, reqwest::Method::GET, "/lol-summoner/v1/current-summoner", None)
                .await?
        } else {
            let encoded: String = trimmed
                .bytes()
                .map(|b| match b {
                    b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                        (b as char).to_string()
                    }
                    _ => format!("%{:02X}", b),
                })
                .collect();
            let path = format!("/lol-summoner/v1/summoners?name={encoded}");
            self.lcu_request(&cred, reqwest::Method::GET, &path, None).await?
        };

        let puuid = summoner
            .get("puuid")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "未返回该召唤师的 PUUID".to_string())?
            .to_string();
        let gname = summoner
            .get("gameName")
            .or_else(|| summoner.get("displayName"))
            .and_then(|v| v.as_str())
            .unwrap_or(trimmed);
        let tag = summoner.get("tagLine").and_then(|v| v.as_str()).unwrap_or("CN");
        let display_name = if tag.is_empty() {
            gname.to_string()
        } else {
            format!("{gname}#{tag}")
        };
        let rank_tier = self.resolve_rank_by_puuid(&cred, &puuid).await;
        let raw_games = self.fetch_recent_matches_by_puuid(&cred, &puuid, 15).await;
        let parsed_matches = Self::parse_lcu_match_list(&raw_games, &puuid, &display_name, "FLEX", 100, 15);
        let first_champ = parsed_matches
            .first()
            .and_then(|m| m.get("championId").and_then(|v| v.as_i64()))
            .unwrap_or(103);

        Ok(json!({
            "slotId": format!("lookup-{puuid}"),
            "floorIndex": 1,
            "team": "blue",
            "puuid": puuid,
            "displayName": display_name,
            "isAnonymous": false,
            "isSelf": trimmed.is_empty(),
            "championId": first_champ,
            "championName": format!("英雄#{first_champ}"),
            "roleLabel": "RECENT",
            "rankTier": rank_tier,
            "damageType": "MIXED",
            "summonerSpells": [4, 14],
            "keystoneRune": 8112,
            "matches": parsed_matches,
            "noDataReason": if parsed_matches.is_empty() { Some("近期公开对局为空或受隐私设置保护") } else { None::<&str> }
        }))
    }

    pub async fn get_friends_live(&self, custom_path: Option<&str>) -> Vec<FriendLiveStatus> {
        let (cred_opt, _, _) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            return Vec::new();
        };
        let Ok(Value::Array(arr)) = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-chat/v1/friends", None)
            .await
        else {
            return Vec::new();
        };
        arr.into_iter()
            .filter_map(|f| {
                let avail = f.get("availability").and_then(|v| v.as_str()).unwrap_or("offline");
                let status = f
                    .pointer("/lol/gameStatus")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if avail == "offline" || status.is_empty() || status == "outOfGame" {
                    return None;
                }
                let queue = f
                    .pointer("/lol/gameQueueType")
                    .and_then(|v| v.as_str())
                    .unwrap_or("游戏中");
                let name = f
                    .get("gameName")
                    .or_else(|| f.get("name"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("好友")
                    .to_string();
                let puuid = f.get("puuid").and_then(|v| v.as_str()).unwrap_or("").to_string();
                Some(FriendLiveStatus {
                    puuid,
                    name,
                    availability: avail.to_string(),
                    game_status: status.to_string(),
                    queue_label: queue.to_string(),
                    elapsed_text: "对局进行中".into(),
                    champion_name: f
                        .pointer("/lol/championId")
                        .and_then(|v| v.as_str())
                        .map(|s| format!("英雄#{s}")),
                })
            })
            .collect()
    }

    pub async fn set_availability(&self, custom_path: Option<&str>, availability: &str) -> Result<String, String> {
        if !matches!(availability, "chat" | "away" | "offline") {
            return Err("不支持的在线状态".into());
        }
        let (cred_opt, ux_running, need_admin) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if ux_running && need_admin {
                return Err("国服客户端正以管理员权限运行，请点击「以管理员身份重启」后再切换状态".into());
            }
            return Err("未检测到运行中的国服客户端".into());
        };
        self.lcu_request(
            &cred,
            reqwest::Method::PUT,
            "/lol-chat/v1/me",
            Some(json!({ "availability": availability })),
        )
        .await?;
        let label = match availability {
            "chat" => "在线",
            "away" => "离开",
            _ => "离线隐身",
        };
        Ok(format!("已通过 LCU 将客户端状态切换为「{label}」"))
    }

    pub async fn set_profile_background(
        &self,
        custom_path: Option<&str>,
        skin_id: i64,
    ) -> Result<String, String> {
        let (cred_opt, ux_running, need_admin) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if ux_running && need_admin {
                return Err("国服客户端正以管理员权限运行，请点击「管理员重启连接」后再更换生涯背景".into());
            }
            return Err("未检测到运行中的国服客户端，无法设置生涯背景".into());
        };
        self.lcu_request(
            &cred,
            reqwest::Method::POST,
            "/lol-summoner/v1/current-summoner/summoner-profile",
            Some(json!({ "key": "backgroundSkinId", "value": skin_id })),
        )
        .await?;
        Ok(format!("已通过 LCU 将客户端生涯背景设置为皮肤 #{skin_id}"))
    }

    pub async fn send_champ_select_chat(&self, custom_path: Option<&str>, lines: Vec<String>) -> Result<String, String> {
        let (cred_opt, _, need_admin) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if need_admin {
                return Err("国服客户端正以管理员权限运行，请点击「以管理员身份重启」后使用".into());
            }
            return Err("未检测到运行中的国服客户端".into());
        };
        let convs = self
            .lcu_request(&cred, reqwest::Method::GET, "/lol-chat/v1/conversations", None)
            .await?;
        let Some(conv_id) = convs.as_array().and_then(|arr| {
            arr.iter()
                .find(|c| c.get("type").and_then(|t| t.as_str()) == Some("championSelect"))
                .and_then(|c| c.get("id").and_then(|id| id.as_str()))
                .map(|s| s.to_string())
        }) else {
            return Err("当前未处于选人聊天会话中".into());
        };

        let path = format!("/lol-chat/v1/conversations/{conv_id}/messages");
        for line in lines.iter().take(6) {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            let _ = self
                .lcu_request(&cred, reqwest::Method::POST, &path, Some(json!({ "body": trimmed })))
                .await;
            tokio::time::sleep(Duration::from_millis(80)).await;
        }
        Ok(format!("已发送 {} 行战力简报到选人聊天室", lines.len().min(6)))
    }
}

async fn futures_util_join_all<F: std::future::Future<Output = Value>>(tasks: Vec<F>) -> Vec<Value> {
    let mut out = Vec::with_capacity(tasks.len());
    for fut in tasks {
        out.push(fut.await);
    }
    out
}

pub fn probe_client_status(custom_path: Option<&str>, generation: u64) -> ClientStatusSnapshot {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

    let mut lcu_running = false;
    let mut game_running = false;
    let mut wegame_detected = false;
    let mut process_install_dir: Option<PathBuf> = None;

    for proc_info in sys.processes().values() {
        let name = proc_info.name().to_string_lossy().to_ascii_lowercase();
        if name.contains("leagueclientux") || name == "leagueclient.exe" {
            lcu_running = true;
            if let Some(exe) = proc_info.exe() {
                process_install_dir = exe
                    .parent()
                    .and_then(|p| if p.ends_with("LeagueClient") { p.parent() } else { Some(p) })
                    .map(Path::to_path_buf);
            }
        } else if name == "league of legends.exe" {
            game_running = true;
        } else if name.contains("wegame") {
            wegame_detected = true;
        }
    }

    let install_dir = process_install_dir.or_else(|| detect_lol_install_dir(custom_path));
    let phase = if game_running {
        ClientPhase::InGame
    } else if lcu_running {
        if let Some(ref dir) = install_dir {
            if read_valid_lockfile(dir).is_some() {
                ClientPhase::Lobby
            } else {
                ClientPhase::Login
            }
        } else {
            ClientPhase::Login
        }
    } else if install_dir.is_some() {
        ClientPhase::Stopped
    } else {
        ClientPhase::NotInstalled
    };

    ClientStatusSnapshot {
        phase,
        runtime_source: "tauri-live".into(),
        install_path: install_dir.map(|p| p.to_string_lossy().to_string()),
        wegame_detected,
        summoner_name: None,
        summoner_tag: None,
        region: "CN · 国服自动识别".into(),
        patch: "16.23".into(),
        ranked_tier: None,
        ranked_lp: None,
        current_champion_id: None,
        current_queue_id: None,
        availability: None,
        need_admin: false,
        session_generation: generation,
        last_error: None,
        updated_at: Utc::now().to_rfc3339(),
    }
}

/// 后台 LCU 事件监听与自动阶段触发器（指数退避重连 + 缓存凭证 + 高频就绪检测）
pub fn spawn_lcu_event_monitor(
    lcu: Arc<LcuService>,
    rules: Arc<tokio::sync::RwLock<crate::features::AutomationRulesConfig>>,
) {
    tauri::async_runtime::spawn(async move {
        let mut backoff_ms = 800u64;

        loop {
            let snap = lcu.probe_live_status(None).await;
            if snap.need_admin
                || matches!(
                    snap.phase,
                    ClientPhase::NotInstalled | ClientPhase::Stopped | ClientPhase::Login
                )
            {
                tokio::time::sleep(Duration::from_millis(backoff_ms.min(4000))).await;
                backoff_ms = (backoff_ms * 2).min(4000);
                continue;
            }

            backoff_ms = 700;
            let cfg = rules.read().await.clone();
            let (cred_opt, _, _) = lcu.discover_credentials_with_diag(None).await;
            if let Some((_dir, cred)) = cred_opt {
                match snap.phase {
                    ClientPhase::ReadyCheck if cfg.auto_accept => {
                        let _ = crate::features::accept_ready_check(&lcu, &cred).await;
                    }
                    ClientPhase::ChampSelect => {
                        let _ = crate::features::tick_champ_select_automation(&lcu, &cred, &cfg).await;
                    }
                    _ => {}
                }
            }
            let sleep_ms = match snap.phase {
                ClientPhase::Matchmaking | ClientPhase::ReadyCheck | ClientPhase::ChampSelect => 650,
                _ => 2200,
            };
            tokio::time::sleep(Duration::from_millis(sleep_ms)).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_lockfile() {
        let parsed = parse_lockfile("LeagueClient:12440:54321:temp_secret_xyz:https").expect("valid");
        assert_eq!(parsed.pid, 12440);
        assert_eq!(parsed.port, 54321);
        assert_eq!(parsed.protocol, "https");
    }

    #[test]
    fn parses_ux_cmdline_credentials() {
        let cmd = r#""C:\WeGameApps\英雄联盟\LeagueClient\LeagueClientUx.exe" "--app-port=59812" "--remoting-auth-token=abcXYZ_123""#;
        let parsed = parse_ux_cmdline_credentials(cmd).expect("parse ux args");
        assert_eq!(parsed.port, 59812);
        assert_eq!(parsed.password_ephemeral, "abcXYZ_123");
    }

    #[test]
    fn restricts_lcu_client_strictly_to_loopback() {
        assert!(build_lcu_loopback_url(54321, "/lol-summoner/v1/current-summoner")
            .unwrap()
            .starts_with("https://127.0.0.1:54321/"));
        assert!(build_lcu_loopback_url(54321, "https://evil.example.com").is_err());
        assert!(build_lcu_loopback_url(54321, "//evil.com").is_err());
    }

    #[test]
    fn rejects_stale_generation() {
        let mut guard = SessionGenerationGuard::new();
        let old = 1;
        let next = guard.advance();
        assert!(!guard.is_valid(old));
        assert!(guard.is_valid(next));
    }
}
