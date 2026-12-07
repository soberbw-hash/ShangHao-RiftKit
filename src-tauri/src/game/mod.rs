use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use sysinfo::System;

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
    pub session_generation: u64,
    pub last_error: Option<String>,
    pub updated_at: String,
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
        if let Ok(out) = crate::silent_command("reg").args(["query", key, "/v", value_name]).output() {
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

    // 扫描常见盘符下的国服/国际服安装目录（含 WeGameApps 子目录自动识别）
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
        // 检查 <Drive>:\WeGameApps 下是否包含任意含 TCLS/LeagueClient 的文件夹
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

/// 会话代次隔离守卫：切换账号或重启客户端时，递增代次以丢弃迟到异步结果
pub struct SessionGenerationGuard {
    current_generation: u64,
}

impl SessionGenerationGuard {
    pub fn new() -> Self {
        Self { current_generation: 1 }
    }

    pub fn advance(&mut self) -> u64 {
        self.current_generation += 1;
        self.current_generation
    }

    pub fn is_valid(&self, gen: u64) -> bool {
        self.current_generation == gen
    }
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
                // LeagueClient\LeagueClientUx.exe -> 上一级即游戏根目录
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
            let lf = dir.join("LeagueClient").join("lockfile");
            if lf.exists() {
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
        patch: "15.23".into(),
        ranked_tier: None,
        ranked_lp: None,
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
        let parsed = parse_lockfile("LeagueClient:12440:54321:temp_secret_xyz:https").expect("valid");
        assert_eq!(parsed.pid, 12440);
        assert_eq!(parsed.port, 54321);
        assert_eq!(parsed.protocol, "https");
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
