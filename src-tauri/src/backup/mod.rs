use crate::security::sha256_hex;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

/// 对外返回的备份条目（不含原始文件内容）
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigBackupEntry {
    pub id: String,
    pub label: String,
    pub created_at: String,
    pub game_patch: String,
    pub byte_size: u64,
    pub sha256: String,
}

/// 落盘的备份文件结构：直接保存原始文本，恢复时原样写回
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredBackup {
    entry: ConfigBackupEntry,
    settings_raw: String,
}

fn presets_dir(backup_dir: &Path) -> PathBuf {
    backup_dir.join("presets")
}

/// 定位客户端的 PersistedSettings.json
pub fn resolve_settings_file(install_dir: Option<&Path>) -> Result<PathBuf, String> {
    let Some(dir) = install_dir else {
        return Err("未识别游戏安装目录，无法定位 Config/PersistedSettings.json".into());
    };
    let candidate = dir.join("Config").join("PersistedSettings.json");
    if candidate.is_file() {
        return Ok(candidate);
    }
    Err(format!(
        "在 {} 下没有找到 Config/PersistedSettings.json，请确认该目录是英雄联盟安装目录",
        dir.display()
    ))
}

pub fn list_backups(backup_dir: &Path) -> Result<Vec<ConfigBackupEntry>, String> {
    let dir = presets_dir(backup_dir);
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut out = Vec::new();
    for item in std::fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let Ok(item) = item else { continue };
        let path = item.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let Ok(raw) = std::fs::read_to_string(&path) else {
            continue;
        };
        let Ok(stored) = serde_json::from_str::<StoredBackup>(&raw) else {
            continue;
        };
        out.push(stored.entry);
    }
    out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(out)
}

pub fn create_backup(
    backup_dir: &Path,
    install_dir: Option<&Path>,
    label: &str,
    game_patch: &str,
) -> Result<ConfigBackupEntry, String> {
    let settings_file = resolve_settings_file(install_dir)?;
    let bytes = std::fs::read(&settings_file).map_err(|e| format!("读取客户端设置失败: {e}"))?;
    if bytes.is_empty() {
        return Err("客户端设置为空文件，已取消备份".into());
    }
    let settings_raw = String::from_utf8(bytes.clone())
        .map_err(|_| "客户端设置文件不是 UTF-8 文本，无法安全备份".to_string())?;

    let now = Utc::now();
    let id = format!("cfg-{}", now.timestamp_millis());
    let entry = ConfigBackupEntry {
        id: id.clone(),
        label: if label.trim().is_empty() {
            "未命名配置存档".to_string()
        } else {
            label.trim().to_string()
        },
        created_at: now.format("%Y-%m-%d %H:%M:%S").to_string(),
        game_patch: game_patch.to_string(),
        byte_size: bytes.len() as u64,
        sha256: sha256_hex(&bytes),
    };

    let dir = presets_dir(backup_dir);
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建备份目录失败: {e}"))?;
    let stored = StoredBackup {
        entry: entry.clone(),
        settings_raw,
    };
    let json = serde_json::to_string_pretty(&stored).map_err(|e| e.to_string())?;
    std::fs::write(dir.join(format!("{id}.json")), json)
        .map_err(|e| format!("写入备份失败: {e}"))?;
    Ok(entry)
}

pub fn restore_backup(
    backup_dir: &Path,
    install_dir: Option<&Path>,
    backup_id: &str,
) -> Result<String, String> {
    // 只允许读取 presets 目录下的形如 cfg-<digits> 的文件名，避免路径穿越
    if !backup_id.starts_with("cfg-") || !backup_id[4..].chars().all(|c| c.is_ascii_digit()) {
        return Err("备份 ID 非法".into());
    }
    let dir = presets_dir(backup_dir);
    let file = dir.join(format!("{backup_id}.json"));
    let raw = std::fs::read_to_string(&file).map_err(|_| "找不到该备份文件".to_string())?;
    let stored: StoredBackup =
        serde_json::from_str(&raw).map_err(|e| format!("备份文件损坏: {e}"))?;

    // 校验内容完整性，避免恢复一个被篡改或损坏的快照
    let actual = sha256_hex(stored.settings_raw.as_bytes());
    if actual != stored.entry.sha256 {
        return Err("备份内容校验失败（SHA-256 不匹配），已取消恢复".into());
    }

    let settings_file = resolve_settings_file(install_dir)?;

    // 覆盖前先给当前状态留一份回滚点
    let safety = create_backup(
        backup_dir,
        install_dir,
        &format!("恢复前自动快照 {}", stored.entry.label),
        &stored.entry.game_patch,
    )?;

    std::fs::write(&settings_file, stored.settings_raw.as_bytes())
        .map_err(|e| format!("写入客户端设置失败: {e}"))?;

    Ok(format!(
        "已恢复「{}」，覆盖前已自动留存回滚点 {}",
        stored.entry.label, safety.id
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dirs() -> (PathBuf, PathBuf) {
        let stamp = rand::random::<u64>();
        let install = std::env::temp_dir().join(format!("sh_lol_install_{stamp}"));
        let backup = std::env::temp_dir().join(format!("sh_lol_backup_{stamp}"));
        std::fs::create_dir_all(install.join("Config")).expect("create install");
        std::fs::write(
            install.join("Config").join("PersistedSettings.json"),
            r#"{"files":[{"name":"game"}]}"#,
        )
        .expect("write settings");
        (install, backup)
    }

    #[test]
    fn backup_list_and_restore_roundtrip() {
        let (install, backup) = temp_dirs();
        let entry = create_backup(&backup, Some(&install), "测试存档", "16.23").expect("create");
        assert!(entry.sha256.len() == 64);

        let listed = list_backups(&backup).expect("list");
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].label, "测试存档");

        // 篡改原始设置后恢复，应回到备份内容
        std::fs::write(
            install.join("Config").join("PersistedSettings.json"),
            r#"{"files":[]}"#,
        )
        .expect("overwrite");
        let msg = restore_backup(&backup, Some(&install), &entry.id).expect("restore");
        assert!(msg.contains("已恢复"));

        let restored =
            std::fs::read_to_string(install.join("Config").join("PersistedSettings.json"))
                .expect("read");
        assert!(restored.contains("game"));

        // 恢复前自动快照会多出一条记录
        assert_eq!(list_backups(&backup).expect("list2").len(), 2);

        let _ = std::fs::remove_dir_all(&install);
        let _ = std::fs::remove_dir_all(&backup);
    }

    #[test]
    fn rejects_missing_dir_and_illegal_id() {
        let (install, backup) = temp_dirs();
        assert!(create_backup(&backup, None, "x", "1").is_err());
        assert!(restore_backup(&backup, Some(&install), "../evil").is_err());
        assert!(restore_backup(&backup, Some(&install), "cfg-abc").is_err());
        let _ = std::fs::remove_dir_all(&install);
        let _ = std::fs::remove_dir_all(&backup);
    }

    #[test]
    fn detects_tampered_backup() {
        let (install, backup) = temp_dirs();
        let entry = create_backup(&backup, Some(&install), "篡改测试", "16.23").expect("create");
        let file = presets_dir(&backup).join(format!("{}.json", entry.id));
        let raw = std::fs::read_to_string(&file).expect("read");
        let tampered = raw.replace("game", "hacked");
        std::fs::write(&file, tampered).expect("write");
        assert!(restore_backup(&backup, Some(&install), &entry.id).is_err());
        let _ = std::fs::remove_dir_all(&install);
        let _ = std::fs::remove_dir_all(&backup);
    }
}
