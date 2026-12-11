//! 客户端安装发现与凭证解析。
//!
//! 只做「在哪里、能不能读到」，不发起任何网络请求。

use super::LcuLockfile;
use std::path::{Path, PathBuf};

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

/// 读 lockfile 的四种结果。
///
/// 之前只返回 Option，把「文件不存在 / 文件是空的 / 没权限读」混成一种，
/// 于是客户端只是还没登录就被告知「需要管理员重启」——这是误判，也是多余的操作。
pub(crate) enum LockfileState {
    Ok(LcuLockfile),
    /// 文件在但内容为空或解析失败：客户端正在启动 / 还没登录
    Empty,
    /// 没有文件
    Missing,
    /// 文件在但读不了：才是真正的权限隔离
    Denied,
}

pub(crate) fn read_lockfile_state(dir: &Path) -> LockfileState {
    let lf_candidates = [
        dir.join("LeagueClient").join("lockfile"),
        dir.join("lockfile"),
    ];
    let mut saw_file = false;
    let mut denied = false;
    for lf in lf_candidates {
        match std::fs::read_to_string(&lf) {
            Ok(content) => {
                saw_file = true;
                if content.trim().is_empty() {
                    continue;
                }
                if let Ok(parsed) = parse_lockfile(&content) {
                    return LockfileState::Ok(parsed);
                }
            }
            Err(err) => {
                if lf.exists() {
                    saw_file = true;
                    if err.kind() == std::io::ErrorKind::PermissionDenied {
                        denied = true;
                    }
                }
            }
        }
    }
    if denied {
        LockfileState::Denied
    } else if saw_file {
        LockfileState::Empty
    } else {
        LockfileState::Missing
    }
}

pub(crate) fn read_valid_lockfile(dir: &Path) -> Option<LcuLockfile> {
    match read_lockfile_state(dir) {
        LockfileState::Ok(parsed) => Some(parsed),
        _ => None,
    }
}

pub(crate) fn looks_like_lol_dir(dir: &Path) -> bool {
    if !dir.exists() || !dir.is_dir() {
        return false;
    }
    dir.join("LeagueClient").exists()
        || dir.join("Game").exists()
        || dir.join("TCLS").exists()
        || dir.join("LeagueClient.exe").exists()
}

#[cfg(windows)]
pub(crate) fn query_lol_path_from_registry() -> Option<PathBuf> {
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
pub(crate) fn query_ux_cmdline_via_cim() -> Option<LcuLockfile> {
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
pub(crate) fn query_ux_cmdline_via_cim() -> Option<LcuLockfile> {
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
