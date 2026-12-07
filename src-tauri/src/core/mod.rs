use std::path::PathBuf;

pub struct AppPaths {
    pub data_dir: PathBuf,
    pub db_path: PathBuf,
    pub vault_dir: PathBuf,
    pub backup_dir: PathBuf,
    pub logs_dir: PathBuf,
}

pub fn resolve_app_paths() -> AppPaths {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("ShangHao-LoL");

    AppPaths {
        db_path: base.join("data").join("shanghao_lol.db"),
        vault_dir: base.join("vault"),
        backup_dir: base.join("backups"),
        logs_dir: base.join("logs"),
        data_dir: base,
    }
}
