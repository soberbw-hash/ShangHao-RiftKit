use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptimizationTxRow {
    pub id: String,
    pub target: String,
    pub original_value: String,
    pub target_value: String,
    pub applied_at: String,
    pub restore_condition: String,
    pub status: String,
    pub note: String,
}

pub struct AppDatabase {
    pub db_path: PathBuf,
    conn: Mutex<Connection>,
}

const CURRENT_SCHEMA_VERSION: i64 = 1;

impl AppDatabase {
    pub fn open(db_path: PathBuf) -> Result<Self, String> {
        if let Some(parent) = db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("创建数据目录失败: {e}"))?;
        }
        let conn = Connection::open(&db_path).map_err(|e| format!("打开 SQLite 失败: {e}"))?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;")
            .map_err(|e| format!("配置 SQLite WAL 失败: {e}"))?;

        let db = Self {
            db_path,
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        Ok(db)
    }

    fn migrate(&self) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at TEXT NOT NULL
            );",
        )
        .map_err(|e| format!("初始化迁移表失败: {e}"))?;

        let applied_version: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
                [],
                |row| row.get(0),
            )
            .unwrap_or(0);

        if applied_version > CURRENT_SCHEMA_VERSION {
            return Err(format!(
                "数据库版本 ({applied_version}) 高于当前程序支持版本 ({CURRENT_SCHEMA_VERSION})，禁止降级读取以防损坏数据"
            ));
        }

        if applied_version < 1 {
            let tx = conn.transaction().map_err(|e| e.to_string())?;
            tx.execute_batch(
                "
                CREATE TABLE IF NOT EXISTS account_configs (
                    account_key TEXT PRIMARY KEY,
                    region TEXT NOT NULL,
                    config_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS match_cache (
                    match_id TEXT NOT NULL,
                    region TEXT NOT NULL,
                    queue_id INTEGER NOT NULL,
                    puuid TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    played_at TEXT NOT NULL,
                    cached_at TEXT NOT NULL,
                    PRIMARY KEY (match_id, region, puuid)
                );
                CREATE INDEX IF NOT EXISTS idx_match_cache_puuid ON match_cache (puuid, played_at DESC);
                CREATE TABLE IF NOT EXISTS optimization_transactions (
                    id TEXT PRIMARY KEY,
                    target TEXT NOT NULL,
                    original_value TEXT NOT NULL,
                    target_value TEXT NOT NULL,
                    applied_at TEXT NOT NULL,
                    restore_condition TEXT NOT NULL,
                    status TEXT NOT NULL,
                    note TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS training_records (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    mode TEXT NOT NULL,
                    score REAL NOT NULL,
                    reaction_ms REAL,
                    recorded_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS ai_reviews (
                    id TEXT PRIMARY KEY,
                    match_id TEXT,
                    model_name TEXT NOT NULL,
                    report_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                ",
            )
            .map_err(|e| format!("执行 v1 迁移失败: {e}"))?;

            tx.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                params![1i64, Utc::now().to_rfc3339()],
            )
            .map_err(|e| e.to_string())?;
            tx.commit().map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn insert_optimization_tx(&self, row: &OptimizationTxRow) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        conn.execute(
            "INSERT OR REPLACE INTO optimization_transactions
             (id, target, original_value, target_value, applied_at, restore_condition, status, note)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                row.id,
                row.target,
                row.original_value,
                row.target_value,
                row.applied_at,
                row.restore_condition,
                row.status,
                row.note
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_pending_optimizations(&self) -> Result<Vec<OptimizationTxRow>, String> {
        let conn = self.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        let mut stmt = conn
            .prepare(
                "SELECT id, target, original_value, target_value, applied_at, restore_condition, status, note
                 FROM optimization_transactions WHERE status = 'applied' ORDER BY applied_at DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |r| {
                Ok(OptimizationTxRow {
                    id: r.get(0)?,
                    target: r.get(1)?,
                    original_value: r.get(2)?,
                    target_value: r.get(3)?,
                    applied_at: r.get(4)?,
                    restore_condition: r.get(5)?,
                    status: r.get(6)?,
                    note: r.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for item in rows {
            out.push(item.map_err(|e| e.to_string())?);
        }
        Ok(out)
    }

    pub fn mark_optimization_restored(&self, id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        conn.execute(
            "UPDATE optimization_transactions SET status = 'restored' WHERE id = ?1",
            params![id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn backup_to(&self, backup_dir: &Path, label: &str) -> Result<PathBuf, String> {
        std::fs::create_dir_all(backup_dir).map_err(|e| e.to_string())?;
        let target = backup_dir.join(format!("shanghao-lol-{label}.db"));
        let conn = self.conn.lock().map_err(|_| "数据库锁异常".to_string())?;
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .map_err(|e| e.to_string())?;
        drop(conn);
        std::fs::copy(&self.db_path, &target).map_err(|e| format!("备份 SQLite 失败: {e}"))?;
        Ok(target)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sqlite_migration_and_tx_roundtrip() {
        let tmp = std::env::temp_dir().join(format!("sh_lol_test_{}.db", rand::random::<u32>()));
        let db = AppDatabase::open(tmp.clone()).expect("open db");
        let tx = OptimizationTxRow {
            id: "tx-1".into(),
            target: "power_plan".into(),
            original_value: "381b4222-f694-41f0-9685-ff5bb260df2e".into(),
            target_value: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c".into(),
            applied_at: Utc::now().to_rfc3339(),
            restore_condition: "on_exit".into(),
            status: "applied".into(),
            note: "test".into(),
        };
        db.insert_optimization_tx(&tx).expect("insert");
        let pending = db.list_pending_optimizations().expect("list");
        assert_eq!(pending.len(), 1);
        db.mark_optimization_restored("tx-1").expect("restore");
        assert!(db.list_pending_optimizations().expect("list").is_empty());
        let _ = std::fs::remove_file(tmp);
    }
}
