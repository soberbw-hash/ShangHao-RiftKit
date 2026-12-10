use crate::game::{LcuLockfile, LcuService};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{LazyLock, Mutex};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AutomationRulesConfig {
    pub auto_accept: bool,
    pub auto_pick: bool,
    pub auto_ban: bool,
    pub pick_candidates: Vec<i64>,
    pub ban_candidates: Vec<i64>,
    pub aram_wishlist: Vec<i64>,
    /// 大乱斗替补席自动换人总开关；为 false 时即使 wishlist 非空也绝不换人
    pub aram_auto_grab: bool,
    pub aram_swap_delay_ms: u64,
    /// 进入选人后自动发一条话术（只走 LCU 聊天，不模拟键鼠）
    #[serde(default)]
    pub auto_chat_enabled: bool,
    #[serde(default)]
    pub auto_chat_message: String,
}

/// 自动化最近一次真实执行结果。界面直接展示它，避免「开关开了但什么都没发生」。
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AutomationReport {
    pub at: Option<String>,
    pub phase: String,
    pub rules_active: bool,
    pub action: Option<String>,
    pub reason: String,
}

static LAST_REPORT: LazyLock<Mutex<AutomationReport>> = LazyLock::new(|| {
    Mutex::new(AutomationReport {
        at: None,
        phase: "unknown".into(),
        rules_active: false,
        action: None,
        reason: "尚未进入选人阶段".into(),
    })
});

/// 已经处理过的回合，键为 `sessionId:actionId`，防止每秒重复 PATCH。
static HANDLED_ACTIONS: LazyLock<Mutex<Vec<String>>> = LazyLock::new(|| Mutex::new(Vec::new()));
/// 已经自动发过话术的对局，避免重复刷屏。
static CHAT_SENT_SESSIONS: LazyLock<Mutex<Vec<i64>>> = LazyLock::new(|| Mutex::new(Vec::new()));

pub fn last_report() -> AutomationReport {
    LAST_REPORT.lock().map(|g| g.clone()).unwrap_or_default()
}

fn record_report(
    phase: &str,
    rules_active: bool,
    action: Option<String>,
    reason: impl Into<String>,
) {
    if let Ok(mut guard) = LAST_REPORT.lock() {
        *guard = AutomationReport {
            at: Some(chrono::Utc::now().to_rfc3339()),
            phase: phase.to_string(),
            rules_active,
            action,
            reason: reason.into(),
        };
    }
}

/// 调度器在无法进入自动化时留下原因（例如缺少管理员权限），界面据此说明为什么没动作。
pub fn record_external_note(reason: impl Into<String>) {
    record_report("paused", false, None, reason);
}

fn mark_handled(key: &str) -> bool {
    let Ok(mut guard) = HANDLED_ACTIONS.lock() else {
        return false;
    };
    if guard.iter().any(|k| k == key) {
        return false;
    }
    guard.push(key.to_string());
    // 只保留最近的记录，长期运行不会无限增长
    if guard.len() > 64 {
        let drain = guard.len() - 64;
        guard.drain(0..drain);
    }
    true
}

pub fn feature_backend_version() -> &'static str {
    "0.2.0-lcu"
}

/// 纯函数：安全禁选决策（严格避让所有队友预选英雄，绝不误 Ban）
pub fn evaluate_safe_ban_target(
    ban_candidates: &[i64],
    ally_hovers: &[i64],
    unavailable: &[i64],
) -> Option<i64> {
    for &cid in ban_candidates {
        if cid <= 0 {
            continue;
        }
        if ally_hovers.contains(&cid) || unavailable.contains(&cid) {
            continue;
        }
        return Some(cid);
    }
    None
}

/// 纯函数：1～3 顺位候选英雄选择
pub fn evaluate_safe_pick_target(pick_candidates: &[i64], unavailable: &[i64]) -> Option<i64> {
    for &cid in pick_candidates {
        if cid > 0 && !unavailable.contains(&cid) {
            return Some(cid);
        }
    }
    None
}

/// D/F 闪现自适应：返回 (spell1_id, spell2_id)
pub async fn accept_ready_check(lcu: &LcuService, cred: &LcuLockfile) -> Result<(), String> {
    if let Ok(state) = lcu
        .lcu_request(
            cred,
            reqwest::Method::GET,
            "/lol-matchmaking/v1/ready-check",
            None,
        )
        .await
    {
        let resp = state
            .get("playerResponse")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        if resp == "Accepted" {
            return Ok(());
        }
    }
    lcu.lcu_request(
        cred,
        reqwest::Method::POST,
        "/lol-matchmaking/v1/ready-check/accept",
        None,
    )
    .await?;
    Ok(())
}

pub async fn grab_aram_bench_champion(
    lcu: &LcuService,
    cred: &LcuLockfile,
    champion_id: i64,
) -> Result<String, String> {
    let path = format!("/lol-champ-select/v1/session/bench/swap/{champion_id}");
    lcu.lcu_request(cred, reqwest::Method::POST, &path, None)
        .await?;
    Ok(format!("已尝试从替补席换入英雄 #{champion_id}"))
}

/// 符文页结构校验：任何无法确认合法的载荷一律拒绝写入，避免覆盖用户真实符文页。
/// LCU `/lol-perks/v1/pages` 需要 9 个 perk：基石 + 3 主系 + 2 副系 + 3 属性碎片。
/// 仅同步 D/F 闪现与技能栏，绝不触碰符文页。
/// 用于本地静态库缺少完整符文数据时，仍能安全完成闪现键位设置。
pub async fn tick_champ_select_automation(
    lcu: &LcuService,
    cred: &LcuLockfile,
    cfg: &AutomationRulesConfig,
) -> Result<(), String> {
    let rules_active = cfg.auto_ban || cfg.auto_pick;
    let session = match lcu
        .lcu_request(
            cred,
            reqwest::Method::GET,
            "/lol-champ-select/v1/session",
            None,
        )
        .await
    {
        Ok(v) => v,
        Err(e) => {
            record_report(
                "champ-select",
                rules_active,
                None,
                format!("读取选人会话失败：{e}"),
            );
            return Err(e);
        }
    };

    // 选人会话用 gameId 作为唯一标识；取不到时退化为 0（只影响去重粒度）
    let session_id = session.get("gameId").and_then(|v| v.as_i64()).unwrap_or(0);

    // 自动话术：每个对局只发一次，只走官方聊天接口，不模拟键盘
    if cfg.auto_chat_enabled {
        let message = cfg.auto_chat_message.trim();
        if !message.is_empty() {
            let already_sent = CHAT_SENT_SESSIONS
                .lock()
                .map(|g| g.contains(&session_id))
                .unwrap_or(true);
            if !already_sent {
                if let Ok(mut guard) = CHAT_SENT_SESSIONS.lock() {
                    guard.push(session_id);
                    if guard.len() > 32 {
                        guard.remove(0);
                    }
                }
                let _ = lcu
                    .send_champ_select_chat(None, vec![message.to_string()])
                    .await;
            }
        }
    }

    let self_cell = session
        .get("localPlayerCellId")
        .and_then(|v| v.as_i64())
        .unwrap_or(-1);

    // 大乱斗替补席自动换人（必须显式开启总开关，wishlist 非空本身不构成授权）
    if cfg.aram_auto_grab && !cfg.aram_wishlist.is_empty() {
        if let Some(bench) = session.get("benchChampions").and_then(|v| v.as_array()) {
            let bench_ids: Vec<i64> = bench
                .iter()
                .filter_map(|c| c.get("championId").and_then(|v| v.as_i64()))
                .collect();
            for &wanted in &cfg.aram_wishlist {
                if bench_ids.contains(&wanted) {
                    if cfg.aram_swap_delay_ms > 0 {
                        tokio::time::sleep(std::time::Duration::from_millis(
                            cfg.aram_swap_delay_ms.min(1500),
                        ))
                        .await;
                    }
                    let _ = grab_aram_bench_champion(lcu, cred, wanted).await;
                    break;
                }
            }
        }
    }

    if !rules_active {
        record_report("champ-select", false, None, "自动选人与自动禁用都未开启");
        return Ok(());
    }

    let ally_hovers: Vec<i64> = session
        .get("myTeam")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|m| m.get("championPickIntent").and_then(|v| v.as_i64()))
                .filter(|&id| id > 0)
                .collect()
        })
        .unwrap_or_default();

    let mut unavailable: Vec<i64> = Vec::new();
    let actions_groups = session
        .get("actions")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    for group in &actions_groups {
        if let Some(actions) = group.as_array() {
            for act in actions {
                if act
                    .get("completed")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false)
                {
                    if let Some(cid) = act.get("championId").and_then(|v| v.as_i64()) {
                        if cid > 0 {
                            unavailable.push(cid);
                        }
                    }
                }
            }
        }
    }

    // 找到「现在轮到我自己」的那一个动作；没有就如实说明，而不是静默空转
    let mut current: Option<&Value> = None;
    for group in &actions_groups {
        if let Some(actions) = group.as_array() {
            for act in actions {
                let actor = act
                    .get("actorCellId")
                    .and_then(|v| v.as_i64())
                    .unwrap_or(-1);
                let in_progress = act
                    .get("isInProgress")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let completed = act
                    .get("completed")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if actor == self_cell && in_progress && !completed {
                    current = Some(act);
                }
            }
        }
    }

    let Some(act) = current else {
        record_report(
            "champ-select",
            true,
            None,
            "当前不是你的选人/禁用回合，等待轮到你",
        );
        return Ok(());
    };

    let action_id = act.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
    let act_type = act.get("type").and_then(|v| v.as_str()).unwrap_or("");

    let target = match act_type {
        "ban" if cfg.auto_ban => {
            evaluate_safe_ban_target(&cfg.ban_candidates, &ally_hovers, &unavailable)
        }
        "pick" if cfg.auto_pick => evaluate_safe_pick_target(&cfg.pick_candidates, &unavailable),
        _ => None,
    };
    let Some(target) = target else {
        record_report(
            "champ-select",
            true,
            None,
            match act_type {
                "ban" => "禁用的候选英雄都已被队友预选或被禁用，本次不操作",
                "pick" => "选人的候选英雄都已被占用，本次不操作",
                _ => "当前动作不是选人/禁用",
            },
        );
        return Ok(());
    };

    // 同一个动作只执行一次：LCU 在每次 PATCH 后会推进状态，
    // 每秒重复提交会触发限流，表现为「看起来没生效」。
    let key = format!("{session_id}:{action_id}:{act_type}");
    if !mark_handled(&key) {
        record_report(
            "champ-select",
            true,
            None,
            "该回合已经提交过，等待客户端推进",
        );
        return Ok(());
    }

    let label = if act_type == "ban" {
        "禁用"
    } else {
        "锁定"
    };

    // 先悬停再确认：部分客户端版本要求 my-selection 先有英雄才接受 completed
    let _ = lcu
        .lcu_request(
            cred,
            reqwest::Method::PATCH,
            "/lol-champ-select/v1/session/my-selection",
            Some(json!({ "championId": target })),
        )
        .await;
    tokio::time::sleep(std::time::Duration::from_millis(250)).await;

    match lcu
        .lcu_request(
            cred,
            reqwest::Method::PATCH,
            &format!("/lol-champ-select/v1/session/actions/{action_id}"),
            Some(json!({ "championId": target, "completed": true })),
        )
        .await
    {
        Ok(_) => {
            record_report(
                "champ-select",
                true,
                Some(format!("已{label} {target}")),
                "客户端已接受本次操作",
            );
            Ok(())
        }
        Err(e) => {
            record_report(
                "champ-select",
                true,
                Some(format!("尝试{label} {target}")),
                format!("客户端拒绝执行：{e}"),
            );
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skips_ally_hovered_champions_on_ban() {
        assert_eq!(
            evaluate_safe_ban_target(&[777, 157, 238], &[777], &[157]),
            Some(238)
        );
        assert_eq!(evaluate_safe_ban_target(&[777], &[777], &[]), None);
    }

    #[test]
    fn picks_priority_candidate_avoiding_taken() {
        assert_eq!(
            evaluate_safe_pick_target(&[103, 777, 145], &[103]),
            Some(777)
        );
    }

}

