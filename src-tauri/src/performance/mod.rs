use crate::database::{AppDatabase, OptimizationTxRow};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sysinfo::System;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PerformanceSnapshot {
    pub sampled_at: String,
    pub source: String,
    pub cpu_usage_pct: f32,
    pub memory_used_mb: u64,
    pub memory_total_mb: u64,
    pub game_process_cpu_pct: Option<f32>,
    pub game_process_mem_mb: Option<u64>,
    pub shanghao_process_mem_mb: Option<u64>,
    pub gpu_name: String,
    pub gpu_temp_c: Option<f32>,
    pub cpu_temp_c: Option<f32>,
    pub fps_estimate_note: String,
    pub network_adapter: String,
    pub gateway_ping_ms: Option<f32>,
    pub public_ping_ms: Option<f32>,
    pub jitter_ms: Option<f32>,
    pub packet_loss_pct: Option<f32>,
    pub network_disclaimer: String,
    pub game_mode_enabled: Option<bool>,
    pub active_power_plan: String,
}

pub fn read_active_power_plan() -> String {
    #[cfg(windows)]
    {
        if let Ok(out) = crate::silent_command("powercfg")
            .arg("/getactivescheme")
            .output()
        {
            let text = crate::decode_console_output(&out.stdout).trim().to_string();
            if let Some(guid) = extract_guid(&text) {
                let known_label = match guid.to_ascii_lowercase().as_str() {
                    "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c" => Some("高性能"),
                    "381b4222-f694-41f0-9685-ff5bb260df2e" => Some("平衡"),
                    "a1841308-3541-4fab-bc81-f71556f20b4a" => Some("节能"),
                    "e9a42b02-d5df-448d-aa00-03f14749eb61" => Some("卓越性能"),
                    _ => None,
                };
                let parsed_name = text
                    .rsplit('(')
                    .next()
                    .and_then(|s| s.strip_suffix(')'))
                    .map(|s| s.trim())
                    .filter(|s| !s.is_empty());
                let label = known_label.or(parsed_name).unwrap_or("自定义电源方案");
                return format!("{label} ({guid})");
            }
            if !text.is_empty() {
                return text;
            }
        }
    }
    "未读取到电源方案".into()
}

pub fn extract_guid(powercfg_output: &str) -> Option<String> {
    for token in powercfg_output.split_whitespace() {
        let clean = token.trim_matches(|c| c == '(' || c == ')');
        if clean.len() == 36 && clean.chars().filter(|c| *c == '-').count() == 4 {
            return Some(clean.to_string());
        }
    }
    None
}

pub fn sample_system_performance() -> PerformanceSnapshot {
    let mut sys = System::new_all();
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

    let cpu_usage_pct = (sys.global_cpu_usage() * 10.0).round() / 10.0;
    let memory_used_mb = sys.used_memory() / (1024 * 1024);
    let memory_total_mb = sys.total_memory() / (1024 * 1024);

    let mut game_cpu: Option<f32> = None;
    let mut game_mem: Option<u64> = None;
    let mut shanghao_mem: Option<u64> = None;

    for p in sys.processes().values() {
        let name = p.name().to_string_lossy().to_ascii_lowercase();
        if name.contains("league of legends") || name.contains("leagueclient") {
            let m = p.memory() / (1024 * 1024);
            game_mem = Some(game_mem.unwrap_or(0) + m);
            game_cpu = Some(game_cpu.unwrap_or(0.0) + p.cpu_usage());
        } else if name.contains("shanghao") && !name.contains("lol") {
            let m = p.memory() / (1024 * 1024);
            shanghao_mem = Some(shanghao_mem.unwrap_or(0) + m);
        }
    }

    PerformanceSnapshot {
        sampled_at: Utc::now().format("%H:%M:%S").to_string(),
        source: "Windows 官方 sysinfo & powercfg API".into(),
        cpu_usage_pct,
        memory_used_mb,
        memory_total_mb,
        game_process_cpu_pct: game_cpu,
        game_process_mem_mb: game_mem,
        shanghao_process_mem_mb: shanghao_mem,
        gpu_name: "默认显示适配器（需 DXGI/PresentMon 进一步采集帧时间）".into(),
        gpu_temp_c: None, // 普通权限不伪造传感器温度
        cpu_temp_c: None,
        fps_estimate_note: "不将桌面 DWM 合成帧率冒充游戏帧率；未连接 PresentMon 时标注 N/A".into(),
        network_adapter: "默认系统活动网卡".into(),
        gateway_ping_ms: None,
        public_ping_ms: None,
        jitter_ms: None,
        packet_loss_pct: None,
        network_disclaimer: "普通公网 ping 仅作本地网络波动参考，不代表腾讯游戏服真实延迟。".into(),
        game_mode_enabled: None,
        active_power_plan: read_active_power_plan(),
    }
}

pub fn apply_reversible_optimization(
    db: &AppDatabase,
    target: &str,
    target_value: &str,
    dry_run: bool,
) -> Result<OptimizationTxRow, String> {
    let original_raw = read_active_power_plan();
    let original_guid = extract_guid(&original_raw).unwrap_or(original_raw.clone());

    let tx = OptimizationTxRow {
        id: format!("tx-{}", Utc::now().timestamp_millis()),
        target: target.to_string(),
        original_value: original_guid,
        target_value: target_value.to_string(),
        applied_at: Utc::now().to_rfc3339(),
        restore_condition: "退出游戏 / 关闭功能 / 退出助手 / 更新前自动恢复".into(),
        status: if dry_run {
            "dry-run".into()
        } else {
            "applied".into()
        },
        note: if dry_run {
            "演练模式：已校验当前原值并模拟写入事务日志，未修改系统".into()
        } else {
            "先持久化事务日志后应用；退出自动回滚".into()
        },
    };

    db.insert_optimization_tx(&tx)?;

    if !dry_run && target == "power_plan_high_perf" {
        #[cfg(windows)]
        {
            // 仅切换为 Windows 内置高性能方案（8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c），如果存在
            let _ = crate::silent_command("powercfg")
                .args(["/setactive", "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"])
                .output();
        }
    }

    Ok(tx)
}

fn restore_single_tx(db: &AppDatabase, tx: &OptimizationTxRow) -> Result<(), String> {
    if tx.target == "power_plan_high_perf" && tx.original_value.len() == 36 {
        #[cfg(windows)]
        {
            let _ = crate::silent_command("powercfg")
                .args(["/setactive", &tx.original_value])
                .output();
        }
    }
    db.mark_optimization_restored(&tx.id)
}

/// 按事务 ID 精确回滚单条记录（不牵连其他仍在生效的事务）
pub fn restore_optimization_by_id(db: &AppDatabase, tx_id: &str) -> Result<usize, String> {
    let pending = db.list_pending_optimizations()?;
    let mut restored = 0usize;
    for tx in pending {
        if tx.id != tx_id {
            continue;
        }
        restore_single_tx(db, &tx)?;
        restored += 1;
    }
    Ok(restored)
}

pub fn restore_all_pending_optimizations(db: &AppDatabase) -> Result<usize, String> {
    let pending = db.list_pending_optimizations()?;
    let mut restored = 0usize;
    for tx in pending {
        restore_single_tx(db, &tx)?;
        restored += 1;
    }
    Ok(restored)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_powercfg_guid() {
        let sample = "Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)";
        assert_eq!(
            extract_guid(sample).as_deref(),
            Some("381b4222-f694-41f0-9685-ff5bb260df2e")
        );
    }
}
