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

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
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
    /// 真实账号标识：本地战绩/缓存一律按它隔离，昵称不作为主键
    pub puuid: Option<String>,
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
    if !path.starts_with('/')
        || path.starts_with("//")
        || path.contains("://")
        || path.contains('@')
    {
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
        let scan = cached_process_scan();
        (
            scan.process_install_dir
                .or_else(|| detect_lol_install_dir(custom_path)),
            scan.lcu_running,
        )
    }

    pub fn discover_credentials(
        &self,
        custom_path: Option<&str>,
    ) -> Option<(PathBuf, LcuLockfile)> {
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

    pub async fn probe_live_status(&self, custom_path: Option<&str>) -> ClientStatusSnapshot {
        let basic = probe_client_status(custom_path, 1);
        let (cred_opt, ux_running, need_admin) =
            self.discover_credentials_with_diag(custom_path).await;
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
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-summoner/v1/current-summoner",
                None,
            )
            .await;
        if summoner_res.is_err() {
            // 失效缓存，避免端口重启后一直卡住
            *self.cached_cred.lock().await = None;
        }
        let summoner = summoner_res.ok();
        let gameflow = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-gameflow/v1/gameflow-phase",
                None,
            )
            .await
            .ok();
        let ranked = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-ranked/v1/current-ranked-stats",
                None,
            )
            .await
            .ok();
        let patch_val = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-patch/v1/game-version",
                None,
            )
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
            _ => {
                if summoner.is_some() {
                    ClientPhase::Lobby
                } else {
                    ClientPhase::Login
                }
            }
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
        let puuid = summoner
            .as_ref()
            .and_then(|s| s.get("puuid").and_then(|v| v.as_str()))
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
            ClientPhase::ChampSelect
                | ClientPhase::Loading
                | ClientPhase::InGame
                | ClientPhase::ReadyCheck
                | ClientPhase::Matchmaking
        ) {
            if let Ok(gf_session) = self
                .lcu_request(
                    &cred,
                    reqwest::Method::GET,
                    "/lol-gameflow/v1/session",
                    None,
                )
                .await
            {
                current_queue_id = gf_session
                    .pointer("/gameData/queue/id")
                    .and_then(|v| v.as_i64());
            }
        }
        if matches!(phase, ClientPhase::ChampSelect) {
            if let Ok(cs_session) = self
                .lcu_request(
                    &cred,
                    reqwest::Method::GET,
                    "/lol-champ-select/v1/session",
                    None,
                )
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
            puuid,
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

    /// 拉取某个账号的近期对局。
    ///
    /// 缓存键必须带查询范围：只按 puuid 做键会让「最近 10 场」的结果被当成
    /// 「最近 30 场」的完整答案返回。失败时返回 Err，便于上层区分「真的没有对局」
    /// 与「网络/权限失败」。
    pub async fn fetch_recent_matches_by_puuid(
        &self,
        cred: &LcuLockfile,
        puuid: &str,
        limit: usize,
    ) -> Result<Vec<Value>, String> {
        let cache_key = format!("{puuid}#{limit}");
        {
            let cache = self.match_ttl_cache.lock().await;
            if let Some((cached_at, items)) = cache.get(&cache_key) {
                if cached_at.elapsed() < Duration::from_secs(120) {
                    return Ok(items.clone());
                }
            }
        }

        let _permit = match self.scout_semaphore.acquire().await {
            Ok(p) => p,
            Err(_) => return Err("并发请求过多，稍后重试".into()),
        };

        let path = format!(
            "/lol-match-history/v1/products/lol/{puuid}/matches?begIndex=0&endIndex={limit}"
        );
        let data = self
            .lcu_request(cred, reqwest::Method::GET, &path, None)
            .await
            .map_err(|e| format!("拉取战绩失败: {e}"))?;

        let games = data
            .pointer("/games/games")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();

        let mut cache = self.match_ttl_cache.lock().await;
        cache.insert(cache_key, (Instant::now(), games.clone()));
        Ok(games)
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

    /// 把 LCU 的 assignedPosition 归一到前端评分引擎认识的 LaneRole
    /// （LCU 返回 top/jungle/middle/bottom/utility，直接大写会变成 MIDDLE/BOTTOM/UTILITY，
    ///  评分表查不到会算出 NaN 并被 clamp 成最低分）
    fn normalize_lane_role(raw: &str) -> &'static str {
        match raw.trim().to_ascii_uppercase().as_str() {
            "TOP" => "TOP",
            "JUNGLE" => "JUNGLE",
            "MID" | "MIDDLE" => "MID",
            "ADC" | "BOTTOM" | "BOT" => "ADC",
            "SUPPORT" | "UTILITY" => "SUPPORT",
            _ => "FLEX",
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
                let participants = g.get("participants")?.as_array()?;

                // 关键：必须按 participantIdentities 里的 puuid 定位目标玩家。
                // participants 是整局 10 人的数组，用 .first() 拿到的是别人。
                let target_pid = g
                    .get("participantIdentities")
                    .and_then(|v| v.as_array())
                    .and_then(|ids| {
                        ids.iter()
                            .find(|ident| {
                                ident
                                    .pointer("/player/puuid")
                                    .and_then(|v| v.as_str())
                                    .map(|p| p == puuid)
                                    .unwrap_or(false)
                            })
                            .and_then(|ident| ident.get("participantId").and_then(|v| v.as_i64()))
                    });

                let p = match target_pid {
                    Some(pid) => participants
                        .iter()
                        .find(|x| x.get("participantId").and_then(|v| v.as_i64()) == Some(pid))?,
                    // 只有单人参战数组才是无歧义的；其余情况宁可不展示，也不拿别人的数据顶替
                    None if participants.len() == 1 => &participants[0],
                    None => return None,
                };
                let st = p.get("stats")?;

                // 真实队内统计：按同一胜负分组聚合，只有 5v5 形态才采信，
                // 否则返回 0 让评分引擎走「缺字段降权」而不是吃假常数
                let target_win = st.get("win").and_then(|v| v.as_bool());
                let (team_kills, team_damage) = match target_win {
                    Some(w) => {
                        let mut kills = 0u64;
                        let mut dmg = 0u64;
                        let mut mates = 0usize;
                        for other in participants {
                            let Some(ost) = other.get("stats") else { continue };
                            if ost.get("win").and_then(|v| v.as_bool()) != Some(w) {
                                continue;
                            }
                            mates += 1;
                            kills += ost.get("kills").and_then(|v| v.as_u64()).unwrap_or(0);
                            dmg += ost
                                .get("totalDamageDealtToChampions")
                                .and_then(|v| v.as_u64())
                                .unwrap_or(0);
                        }
                        if mates == 5 {
                            (kills, dmg)
                        } else {
                            (0, 0)
                        }
                    }
                    None => (0, 0),
                };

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
                    // 功能类字段用 Option 输出：字段缺失时为 null，让评分引擎走降权，
                    // 而不是把「取不到」当成「真的是 0」把辅助/坦克判成零贡献。
                    "healingDone": st.get("totalHeal").and_then(|v| v.as_u64()),
                    "shieldDone": st.get("totalDamageShieldedOnTeammates").and_then(|v| v.as_u64()),
                    "ccScore": st.get("timeCCingOthers").and_then(|v| v.as_u64()),
                    "visionScore": st.get("visionScore").and_then(|v| v.as_u64()).unwrap_or(0),
                    "teamKills": team_kills,
                    "teamDamage": team_damage,
                    "firstBlood": st.get("firstBloodKill").and_then(|v| v.as_bool()).unwrap_or(false),
                    "multiKillMax": st.get("largestMultiKill").and_then(|v| v.as_u64()).unwrap_or(0),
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
            if let Ok(s) = self
                .lcu_request(cred, reqwest::Method::GET, &path, None)
                .await
            {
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
                if let Ok(s) = self
                    .lcu_request(cred, reqwest::Method::GET, &path, None)
                    .await
                {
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
        let Ok(ranked) = self
            .lcu_request(cred, reqwest::Method::GET, &path, None)
            .await
        else {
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

    /// 构建单个席位快照。`rank_lookup` 为 false 时绝不请求 `/lol-ranked/v1/ranked-stats`。
    /// `self_team` 表示该席位所属队伍是否就是玩家自己所在的队伍——只有自己队伍里的席位才可能被判定为「我」。
    #[allow(clippy::too_many_arguments)]
    async fn build_scout_slot(
        self: &Arc<Self>,
        cred: &LcuLockfile,
        member: &Value,
        idx: usize,
        team_name: &str,
        team_id: i64,
        prefix: &str,
        self_cell: Option<i64>,
        self_puuid: &str,
        self_team: bool,
        rank_lookup: bool,
    ) -> Value {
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
        let picked_id = member
            .get("championId")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let intent_id = member
            .get("championPickIntent")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let champ_id = if picked_id > 0 { picked_id } else { intent_id };
        let cell_id = member.get("cellId").and_then(|v| v.as_i64());
        let role = Self::normalize_lane_role(
            member
                .get("assignedPosition")
                .and_then(|v| v.as_str())
                .unwrap_or("FLEX"),
        );
        let spell1 = member.get("spell1Id").and_then(|v| v.as_u64()).unwrap_or(4);
        let spell2 = member
            .get("spell2Id")
            .and_then(|v| v.as_u64())
            .unwrap_or(14);
        let raw_name = member
            .get("summonerName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        // 关键：cellId 只在各自队伍内编号，敌方同号席位会撞上本人 cellId，
        // 因此必须限定「只有自己队伍里的席位才可能是自己」。
        let is_self = if !self_team {
            false
        } else {
            match self_cell {
                Some(cell) if cell >= 0 => cell_id.map(|c| c == cell).unwrap_or(false),
                _ => !self_puuid.is_empty() && puuid == self_puuid,
            }
        };

        let display_name = if hidden {
            format!("召唤师 {}（匿名保护）", idx + 1)
        } else {
            self.resolve_summoner_label(
                cred,
                &puuid,
                summoner_id,
                if !raw_name.is_empty() {
                    raw_name
                } else if let Some(sid) = summoner_id {
                    format!("召唤师 #{sid}")
                } else {
                    format!("{}楼玩家", idx + 1)
                },
            )
            .await
        };

        // 段位查询受开关控制：未开启时不发任何 ranked-stats 请求
        let rank_tier = if hidden {
            "隐藏".to_string()
        } else if !rank_lookup {
            "未查询".to_string()
        } else {
            self.resolve_rank_by_puuid(cred, &puuid).await
        };

        let raw_games = if hidden || puuid.is_empty() {
            Vec::new()
        } else {
            self.fetch_recent_matches_by_puuid(cred, &puuid, 10)
                .await
                .unwrap_or_else(|e| {
                    eprintln!("[scout] 拉取战绩失败 puuid={puuid}: {e}");
                    Vec::new()
                })
        };
        let parsed_matches =
            Self::parse_lcu_match_list(&raw_games, &puuid, &display_name, role, team_id, 10);

        json!({
            "slotId": format!("{}{}", prefix, idx + 1),
            "floorIndex": idx + 1,
            "team": team_name,
            "puuid": puuid,
            "displayName": display_name,
            "isAnonymous": hidden,
            "isSelf": is_self,
            "championId": champ_id,
            "championName": if champ_id > 0 { format!("英雄#{champ_id}") } else { "待选英雄".into() },
            "roleLabel": role,
            "rankTier": rank_tier,
            "rankQueried": rank_lookup && !hidden,
            "damageType": "MIXED",
            "summonerSpells": [spell1, spell2],
            "keystoneRune": 8112,
            "matches": parsed_matches,
            "noDataReason": if hidden {
                Some("排位选人保护：尊重匿名机制")
            } else if !rank_lookup {
                Some("段位查询开关未开启")
            } else {
                None::<&str>
            }
        })
    }

    pub async fn fetch_live_lobby_scout(
        self: &Arc<Self>,
        custom_path: Option<&str>,
        rank_lookup: bool,
    ) -> Vec<Value> {
        let (cred_opt, _, _) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            return Vec::new();
        };
        if let Ok(session) = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-champ-select/v1/session",
                None,
            )
            .await
        {
            let self_cell = session
                .get("localPlayerCellId")
                .and_then(|v| v.as_i64())
                .unwrap_or(-1);

            // 先确定玩家自己落在哪一队。不能假设 myTeam 一定等于己方：
            // 某些模式（如大乱斗）LCU 的队伍归属与直觉不一致，硬映射会把玩家放进敌方栏。
            let team_keys = ["myTeam", "theirTeam"];
            let mut self_team_key: Option<&str> = None;
            for key in team_keys {
                let Some(arr) = session.get(key).and_then(|v| v.as_array()) else {
                    continue;
                };
                let hit = arr.iter().any(|m| {
                    self_cell >= 0 && m.get("cellId").and_then(|v| v.as_i64()) == Some(self_cell)
                });
                if hit {
                    self_team_key = Some(key);
                    break;
                }
            }

            // cellId 匹配不到时，退回用当前召唤师 puuid 判断
            let mut self_puuid = String::new();
            if self_team_key.is_none() {
                if let Ok(summ) = self
                    .lcu_request(
                        &cred,
                        reqwest::Method::GET,
                        "/lol-summoner/v1/current-summoner",
                        None,
                    )
                    .await
                {
                    self_puuid = summ
                        .get("puuid")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                }
                if !self_puuid.is_empty() {
                    for key in team_keys {
                        let Some(arr) = session.get(key).and_then(|v| v.as_array()) else {
                            continue;
                        };
                        let hit = arr.iter().any(|m| {
                            m.get("puuid").and_then(|v| v.as_str()) == Some(self_puuid.as_str())
                        });
                        if hit {
                            self_team_key = Some(key);
                            break;
                        }
                    }
                }
            }
            let self_team_key = self_team_key.unwrap_or("myTeam");

            let mut set = tokio::task::JoinSet::new();
            for key in team_keys {
                let Some(arr) = session.get(key).and_then(|v| v.as_array()) else {
                    continue;
                };
                let is_self_team = key == self_team_key;
                let team_name = if is_self_team { "blue" } else { "red" };
                let team_id = if is_self_team { 100i64 } else { 200i64 };
                let prefix = if is_self_team { "b" } else { "r" };

                for (idx, member) in arr.iter().enumerate() {
                    let svc = Arc::clone(self);
                    let cred_c = cred.clone();
                    let member_c = member.clone();
                    let team_str = team_name.to_string();
                    let self_puuid_c = self_puuid.clone();
                    set.spawn(async move {
                        svc.build_scout_slot(
                            &cred_c,
                            &member_c,
                            idx,
                            &team_str,
                            team_id,
                            prefix,
                            Some(self_cell),
                            &self_puuid_c,
                            is_self_team,
                            rank_lookup,
                        )
                        .await
                    });
                }
            }

            let mut out = Vec::new();
            while let Some(res) = set.join_next().await {
                if let Ok(v) = res {
                    out.push(v);
                }
            }
            out.sort_by(|a, b| {
                let ka = (
                    a.get("team")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string(),
                    a.get("floorIndex").and_then(|v| v.as_i64()).unwrap_or(0),
                );
                let kb = (
                    b.get("team")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string(),
                    b.get("floorIndex").and_then(|v| v.as_i64()).unwrap_or(0),
                );
                ka.cmp(&kb)
            });
            return out;
        }

        // 加载/游戏进行中：尝试从 gameflow/v1/session 读取红蓝双方 10 人公开对局队列
        let Ok(gf) = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-gameflow/v1/session",
                None,
            )
            .await
        else {
            return Vec::new();
        };
        let self_summ = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-summoner/v1/current-summoner",
                None,
            )
            .await
            .ok();
        let self_puuid = self_summ
            .as_ref()
            .and_then(|s| s.get("puuid").and_then(|v| v.as_str()))
            .unwrap_or("")
            .to_string();

        let mut set = tokio::task::JoinSet::new();
        let gf_keys = ["/gameData/teamOne", "/gameData/teamTwo"];
        // 同样以「玩家在哪一队」为准决定己方阵营，而不是写死 teamOne=己方
        let mut gf_self_key: Option<&str> = None;
        for key in gf_keys {
            let Some(arr) = gf.pointer(key).and_then(|v| v.as_array()) else {
                continue;
            };
            let hit = !self_puuid.is_empty()
                && arr
                    .iter()
                    .any(|p| p.get("puuid").and_then(|v| v.as_str()) == Some(self_puuid.as_str()));
            if hit {
                gf_self_key = Some(key);
                break;
            }
        }
        let gf_self_key = gf_self_key.unwrap_or("/gameData/teamOne");

        for key in gf_keys {
            let Some(arr) = gf.pointer(key).and_then(|v| v.as_array()) else {
                continue;
            };
            let is_self_team = key == gf_self_key;
            let team_name = if is_self_team { "blue" } else { "red" };
            let team_id = if is_self_team { 100i64 } else { 200i64 };
            let prefix = if is_self_team { "b" } else { "r" };

            for (idx, p) in arr.iter().enumerate() {
                let svc = Arc::clone(self);
                let cred_c = cred.clone();
                let member_c = p.clone();
                let team_str = team_name.to_string();
                let self_puuid_c = self_puuid.clone();
                set.spawn(async move {
                    svc.build_scout_slot(
                        &cred_c,
                        &member_c,
                        idx,
                        &team_str,
                        team_id,
                        prefix,
                        None,
                        &self_puuid_c,
                        is_self_team,
                        rank_lookup,
                    )
                    .await
                });
            }
        }

        let mut out = Vec::new();
        while let Some(res) = set.join_next().await {
            if let Ok(v) = res {
                out.push(v);
            }
        }
        out.sort_by(|a, b| {
            let ka = (
                a.get("team")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                a.get("floorIndex").and_then(|v| v.as_i64()).unwrap_or(0),
            );
            let kb = (
                b.get("team")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string(),
                b.get("floorIndex").and_then(|v| v.as_i64()).unwrap_or(0),
            );
            ka.cmp(&kb)
        });
        out
    }

    /// 实机按召唤师名称#Tag 或当前本人查询最近 15 场对局详情
    pub async fn lookup_summoner_matches(
        self: &Arc<Self>,
        custom_path: Option<&str>,
        query: &str,
        rank_lookup: bool,
    ) -> Result<Value, String> {
        let (cred_opt, ux_running, need_admin) =
            self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if ux_running && need_admin {
                return Err("国服客户端以管理员权限运行，请点击「管理员重启连接」后查询".into());
            }
            return Err("未检测到运行中的国服客户端".into());
        };
        let trimmed = query.trim();
        let summoner = if trimmed.is_empty() {
            self.lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-summoner/v1/current-summoner",
                None,
            )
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
            self.lcu_request(&cred, reqwest::Method::GET, &path, None)
                .await?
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
        let tag = summoner
            .get("tagLine")
            .and_then(|v| v.as_str())
            .unwrap_or("CN");
        let display_name = if tag.is_empty() {
            gname.to_string()
        } else {
            format!("{gname}#{tag}")
        };
        let rank_tier = if rank_lookup {
            self.resolve_rank_by_puuid(&cred, &puuid).await
        } else {
            "未查询".to_string()
        };
        let raw_games = self
            .fetch_recent_matches_by_puuid(&cred, &puuid, 15)
            .await
            .map_err(|e| format!("查询失败：{e}"))?;
        let parsed_matches =
            Self::parse_lcu_match_list(&raw_games, &puuid, &display_name, "FLEX", 100, 15);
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
            "rankQueried": rank_lookup,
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
                let avail = f
                    .get("availability")
                    .and_then(|v| v.as_str())
                    .unwrap_or("offline");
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
                let puuid = f
                    .get("puuid")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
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

    pub async fn set_availability(
        &self,
        custom_path: Option<&str>,
        availability: &str,
    ) -> Result<String, String> {
        if !matches!(availability, "chat" | "away" | "offline") {
            return Err("不支持的在线状态".into());
        }
        let (cred_opt, ux_running, need_admin) =
            self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if ux_running && need_admin {
                return Err(
                    "国服客户端正以管理员权限运行，请点击「以管理员身份重启」后再切换状态".into(),
                );
            }
            return Err("未检测到运行中的国服客户端".into());
        };

        const ME_PATH: &str = "/lol-chat/v1/me";
        let mut attempts: Vec<String> = Vec::new();

        // 先做局部 PATCH（多数客户端版本支持），失败再回退为「取回完整对象后整体 PUT」
        match self
            .lcu_request(
                &cred,
                reqwest::Method::PATCH,
                ME_PATH,
                Some(json!({ "availability": availability })),
            )
            .await
        {
            Ok(_) => attempts.push("PATCH 已受理".to_string()),
            Err(patch_err) => {
                attempts.push(format!("PATCH 失败：{patch_err}"));
                let current = self
                    .lcu_request(&cred, reqwest::Method::GET, ME_PATH, None)
                    .await?;
                let mut body = current
                    .as_object()
                    .cloned()
                    .ok_or_else(|| "客户端返回的账号信息格式异常".to_string())?;
                body.insert("availability".to_string(), json!(availability));
                match self
                    .lcu_request(
                        &cred,
                        reqwest::Method::PUT,
                        ME_PATH,
                        Some(Value::Object(body)),
                    )
                    .await
                {
                    Ok(_) => attempts.push("PUT 已受理".to_string()),
                    Err(put_err) => {
                        attempts.push(format!("PUT 失败：{put_err}"));
                        return Err(format!(
                            "客户端拒绝了在线状态修改（{}）",
                            attempts.join("；")
                        ));
                    }
                }
            }
        }

        // 回读确认：只有客户端真的报出目标状态才算成功
        let me = self
            .lcu_request(&cred, reqwest::Method::GET, ME_PATH, None)
            .await?;
        let actual = me
            .get("availability")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let label = match availability {
            "chat" => "在线",
            "away" => "离开",
            _ => "隐身",
        };
        if actual == availability {
            return Ok(format!("已将客户端状态切换为「{label}」"));
        }
        Err(format!(
            "请求已受理，但客户端当前状态仍是「{actual}」，未能切换为「{label}」（{}）",
            attempts.join("；")
        ))
    }

    pub async fn set_profile_background(
        &self,
        custom_path: Option<&str>,
        skin_id: i64,
    ) -> Result<String, String> {
        let (cred_opt, ux_running, need_admin) =
            self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if ux_running && need_admin {
                return Err(
                    "国服客户端正以管理员权限运行，请点击「管理员重启连接」后再更换生涯背景".into(),
                );
            }
            return Err("未检测到运行中的国服客户端，无法设置生涯背景".into());
        };

        const PROFILE_PATH: &str = "/lol-summoner/v1/current-summoner/summoner-profile";
        let payload = json!({ "key": "backgroundSkinId", "value": skin_id });

        // 不同客户端版本对这个端点的动词不一致，POST 不行就回退 PUT
        let mut attempts: Vec<String> = Vec::new();
        let mut accepted = false;
        for method in [reqwest::Method::POST, reqwest::Method::PUT] {
            let verb = method.as_str().to_string();
            match self
                .lcu_request(&cred, method, PROFILE_PATH, Some(payload.clone()))
                .await
            {
                Ok(_) => {
                    accepted = true;
                    attempts.push(format!("{verb} 已受理"));
                    break;
                }
                Err(err) => attempts.push(format!("{verb} 失败：{err}")),
            }
        }
        if !accepted {
            return Err(format!(
                "客户端拒绝了生涯背景修改（{}）",
                attempts.join("；")
            ));
        }

        // 关键：回读确认是否真的生效，绝不把「请求被受理」当成「已经改好」
        let profile = self
            .lcu_request(&cred, reqwest::Method::GET, PROFILE_PATH, None)
            .await?;
        let actual = profile.get("backgroundSkinId").and_then(|v| v.as_i64());

        match actual {
            Some(v) if v == skin_id => Ok(format!("已将客户端生涯背景设置为皮肤 #{skin_id}")),
            Some(v) => Err(format!(
                "请求已受理，但客户端读回的背景仍为 #{v}。可能是该皮肤未拥有、或客户端在登录/对局中拒绝改背景（{}）",
                attempts.join("；")
            )),
            None => Err(format!(
                "请求已受理，但没能从客户端读回 backgroundSkinId 以确认结果（{}）",
                attempts.join("；")
            )),
        }
    }

    pub async fn send_champ_select_chat(
        &self,
        custom_path: Option<&str>,
        lines: Vec<String>,
    ) -> Result<String, String> {
        let (cred_opt, _, need_admin) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            if need_admin {
                return Err(
                    "国服客户端正以管理员权限运行，请点击「以管理员身份重启」后使用".into(),
                );
            }
            return Err("未检测到运行中的国服客户端".into());
        };
        let convs = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-chat/v1/conversations",
                None,
            )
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
                .lcu_request(
                    &cred,
                    reqwest::Method::POST,
                    &path,
                    Some(json!({ "body": trimmed })),
                )
                .await;
            tokio::time::sleep(Duration::from_millis(80)).await;
        }
        Ok(format!(
            "已发送 {} 行战力简报到选人聊天室",
            lines.len().min(6)
        ))
    }

    /// 拉取本人近期对局并返回可直接落库的记录（matchId / queueId / playedAt / 解析后的统计）
    pub async fn fetch_self_matches_for_cache(
        &self,
        custom_path: Option<&str>,
        limit: usize,
    ) -> Result<Vec<(String, i64, String, Value)>, String> {
        let (cred_opt, _, _) = self.discover_credentials_with_diag(custom_path).await;
        let Some((_dir, cred)) = cred_opt else {
            return Err("未检测到运行中的客户端".into());
        };
        let Ok(summoner) = self
            .lcu_request(
                &cred,
                reqwest::Method::GET,
                "/lol-summoner/v1/current-summoner",
                None,
            )
            .await
        else {
            return Err("读取当前召唤师失败，客户端可能尚未登录".into());
        };
        let Some(puuid) = summoner.get("puuid").and_then(|v| v.as_str()) else {
            return Err("当前账号缺少 puuid，无法定位战绩".into());
        };
        let gname = summoner
            .get("gameName")
            .or_else(|| summoner.get("displayName"))
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let tag = summoner
            .get("tagLine")
            .and_then(|v| v.as_str())
            .unwrap_or("CN");
        let display_name = if tag.is_empty() {
            gname.to_string()
        } else {
            format!("{gname}#{tag}")
        };

        let raw_games = self
            .fetch_recent_matches_by_puuid(&cred, puuid, limit)
            .await
            .map_err(|e| format!("同步战绩失败：{e}"))?;
        let mut out = Vec::new();
        for g in raw_games.iter().take(limit) {
            let match_id = g
                .get("gameId")
                .and_then(|v| v.as_i64())
                .map(|v| v.to_string())
                .or_else(|| {
                    g.get("gameId")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                });
            let Some(match_id) = match_id else { continue };
            let queue_id = g.get("queueId").and_then(|v| v.as_i64()).unwrap_or(0);
            let played_at = g
                .get("gameCreationDate")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .or_else(|| {
                    g.get("gameCreation").and_then(|v| v.as_i64()).map(|ms| {
                        chrono::DateTime::from_timestamp_millis(ms)
                            .map(|dt| dt.to_rfc3339())
                            .unwrap_or_default()
                    })
                })
                .unwrap_or_default();
            if played_at.is_empty() {
                continue;
            }
            let parsed = Self::parse_lcu_match_list(
                std::slice::from_ref(g),
                puuid,
                &display_name,
                "FLEX",
                100,
                1,
            );
            if let Some(first) = parsed.into_iter().next() {
                out.push((match_id, queue_id, played_at, first));
            }
        }
        Ok(out)
    }
}

/// 进程枚举结果快照。全系统进程扫描很贵，而状态探测一次会触发 2~3 次，
/// 后台监听器又以 650ms 周期运行，因此统一走带 TTL 的缓存。
#[derive(Clone, Debug, Default)]
struct ProcessScan {
    lcu_running: bool,
    game_running: bool,
    wegame_detected: bool,
    process_install_dir: Option<PathBuf>,
}

const PROCESS_SCAN_TTL_MS: u64 = 800;

static PROCESS_SCAN_CACHE: std::sync::LazyLock<std::sync::Mutex<Option<(Instant, ProcessScan)>>> =
    std::sync::LazyLock::new(|| std::sync::Mutex::new(None));

fn cached_process_scan() -> ProcessScan {
    if let Ok(guard) = PROCESS_SCAN_CACHE.lock() {
        if let Some((at, scan)) = guard.as_ref() {
            if at.elapsed() < Duration::from_millis(PROCESS_SCAN_TTL_MS) {
                return scan.clone();
            }
        }
    }
    let scan = perform_process_scan();
    if let Ok(mut guard) = PROCESS_SCAN_CACHE.lock() {
        *guard = Some((Instant::now(), scan.clone()));
    }
    scan
}

fn perform_process_scan() -> ProcessScan {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

    let mut scan = ProcessScan::default();
    for proc_info in sys.processes().values() {
        let name = proc_info.name().to_string_lossy().to_ascii_lowercase();
        if name.contains("leagueclientux") || name == "leagueclient.exe" {
            scan.lcu_running = true;
            if let Some(exe) = proc_info.exe() {
                scan.process_install_dir = exe
                    .parent()
                    .and_then(|p| {
                        if p.ends_with("LeagueClient") {
                            p.parent()
                        } else {
                            Some(p)
                        }
                    })
                    .map(Path::to_path_buf);
            }
        } else if name == "league of legends.exe" {
            scan.game_running = true;
        } else if name.contains("wegame") {
            scan.wegame_detected = true;
        }
    }
    scan
}

pub fn probe_client_status(custom_path: Option<&str>, generation: u64) -> ClientStatusSnapshot {
    let scan = cached_process_scan();
    let lcu_running = scan.lcu_running;
    let game_running = scan.game_running;
    let wegame_detected = scan.wegame_detected;
    let process_install_dir = scan.process_install_dir;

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
        puuid: None,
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_lockfile() {
        let parsed =
            parse_lockfile("LeagueClient:12440:54321:temp_secret_xyz:https").expect("valid");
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
        assert!(
            build_lcu_loopback_url(54321, "/lol-summoner/v1/current-summoner")
                .unwrap()
                .starts_with("https://127.0.0.1:54321/")
        );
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
