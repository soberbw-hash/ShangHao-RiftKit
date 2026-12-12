use crate::game::{LcuLockfile, LcuService};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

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
    /// 进入选人后自动把战力速览发到队伍聊天（只走 LCU 聊天，不模拟键鼠）
    #[serde(default)]
    pub auto_chat_enabled: bool,
    /// 选人阶段是否拉取队友段位/战绩（由前端的查询开关与播报开关合成）
    #[serde(default)]
    pub scout_rank_lookup: bool,
}

/// 已经处理过的回合，键为 `sessionId:actionId`，防止每秒重复 PATCH。
static HANDLED_ACTIONS: LazyLock<Mutex<Vec<String>>> = LazyLock::new(|| Mutex::new(Vec::new()));
/// 已经自动发过话术的对局，避免重复刷屏。
static CHAT_SENT_SESSIONS: LazyLock<Mutex<Vec<i64>>> = LazyLock::new(|| Mutex::new(Vec::new()));
/// 发送失败后的节流：同一局至少间隔 6 秒再试，既不刷接口也不至于错过选人阶段。
static CHAT_ATTEMPTS: LazyLock<Mutex<Vec<(i64, Instant)>>> =
    LazyLock::new(|| Mutex::new(Vec::new()));

/// 播报只留文件日志（不占界面）：出问题时能看出是没数据、没登录还是接口拒绝。
fn broadcast_log(message: &str) {
    use std::io::Write;
    let dir = crate::core::resolve_app_paths().logs_dir;
    let _ = std::fs::create_dir_all(&dir);
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("auto-broadcast.log"))
    {
        let _ = writeln!(file, "[{}] {message}", chrono::Utc::now().to_rfc3339());
    }
}

/// 选人自动化诊断日志。
///
/// 自动选人/ban 出问题时界面没有任何反馈（不像播报会弹 toast），只能靠日志：
/// 是没轮到、没动作、还是候选为空。用 `pick_log_once` 按事件去重，避免每秒刷屏。
fn pick_log(message: &str) {
    use std::io::Write;
    let dir = crate::core::resolve_app_paths().logs_dir;
    let _ = std::fs::create_dir_all(&dir);
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("auto-pick.log"))
    {
        let _ = writeln!(file, "[{}] {message}", chrono::Utc::now().to_rfc3339());
    }
}

/// 同一个事件只记一次（键用 session:action:原因），避免轮询把日志写爆。
fn pick_log_once(key: &str, message: &str) {
    static SEEN: LazyLock<Mutex<Vec<String>>> = LazyLock::new(|| Mutex::new(Vec::new()));
    let Ok(mut guard) = SEEN.lock() else {
        return;
    };
    if guard.iter().any(|k| k == key) {
        return;
    }
    guard.push(key.to_string());
    if guard.len() > 128 {
        guard.remove(0);
    }
    drop(guard);
    pick_log(message);
}

fn chat_retry_allowed(session_id: i64) -> bool {
    let Ok(guard) = CHAT_ATTEMPTS.lock() else {
        return true;
    };
    match guard.iter().find(|(id, _)| *id == session_id) {
        Some((_, at)) => at.elapsed() >= Duration::from_secs(6),
        None => true,
    }
}

fn note_chat_attempt(session_id: i64) {
    if let Ok(mut guard) = CHAT_ATTEMPTS.lock() {
        if let Some(entry) = guard.iter_mut().find(|(id, _)| *id == session_id) {
            entry.1 = Instant::now();
        } else {
            guard.push((session_id, Instant::now()));
            if guard.len() > 32 {
                guard.remove(0);
            }
        }
    }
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
/// 选人阶段的自动化调度：自动播报、大乱斗替补席换人、自动选人/禁用。
pub async fn tick_champ_select_automation(
    lcu: &LcuService,
    cred: &LcuLockfile,
    cfg: &AutomationRulesConfig,
    broadcast: &[String],
) -> Result<(), String> {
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
            pick_log_once("session-error", &format!("读取选人会话失败：{e}"));
            return Err(e);
        }
    };

    // 选人会话唯一标识：优先 gameId，取不到时退化为聊天房名/0
    let session_id = session
        .get("gameId")
        .and_then(|v| v.as_i64())
        .filter(|v| *v > 0)
        .or_else(|| {
            session
                .get("chatDetails")
                .and_then(|c| c.get("chatRoomName"))
                .and_then(|v| v.as_str())
                .map(|name| {
                    use std::hash::{Hash, Hasher};
                    let mut hasher = std::collections::hash_map::DefaultHasher::new();
                    name.hash(&mut hasher);
                    hasher.finish() as i64
                })
        })
        .unwrap_or(0);

    // 自动播报：每个对局只发一次；发送失败保留重试（15 秒节流）
    if cfg.auto_chat_enabled && !broadcast.is_empty() {
        let already_sent = CHAT_SENT_SESSIONS
            .lock()
            .map(|g| g.contains(&session_id))
            .unwrap_or(true);
        if !already_sent && chat_retry_allowed(session_id) {
            match lcu.send_champ_select_chat(None, broadcast.to_vec()).await {
                Ok(msg) => {
                    broadcast_log(&format!("已发送（{session_id}）：{msg}"));
                    if let Ok(mut guard) = CHAT_SENT_SESSIONS.lock() {
                        guard.push(session_id);
                        if guard.len() > 32 {
                            guard.remove(0);
                        }
                    }
                }
                Err(e) => {
                    broadcast_log(&format!("发送失败（{session_id}）：{e}"));
                    note_chat_attempt(session_id);
                }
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

    if !cfg.auto_ban && !cfg.auto_pick {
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
        pick_log_once(
            &format!("{session_id}:idle"),
            &format!("没轮到：self_cell={self_cell}，没有进行中的选人动作"),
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
        pick_log_once(
            &format!("{session_id}:{action_id}:{act_type}:none"),
            &format!(
                "动作 {act_type} 没有可用目标：autoPick={} autoBan={} 候选pick={:?} 候选ban={:?} 已被占={:?} 队友预选={:?}",
                cfg.auto_pick,
                cfg.auto_ban,
                cfg.pick_candidates,
                cfg.ban_candidates,
                unavailable,
                ally_hovers
            ),
        );
        return Ok(());
    };

    // 同一个动作只执行一次：LCU 在每次 PATCH 后会推进状态，
    // 每秒重复提交会触发限流，表现为「看起来没生效」。
    let key = format!("{session_id}:{action_id}:{act_type}");
    if !mark_handled(&key) {
        return Ok(());
    }

    let _ = lcu
        .lcu_request(
            cred,
            reqwest::Method::PATCH,
            "/lol-champ-select/v1/session/my-selection",
            Some(json!({ "championId": target })),
        )
        .await;
    tokio::time::sleep(std::time::Duration::from_millis(250)).await;

    let result = lcu
        .lcu_request(
            cred,
            reqwest::Method::PATCH,
            &format!("/lol-champ-select/v1/session/actions/{action_id}"),
            Some(json!({ "championId": target, "completed": true })),
        )
        .await;
    match &result {
        Ok(_) => pick_log(&format!("{act_type} 已提交：英雄 {target}（action {action_id}）")),
        Err(e) => pick_log(&format!("{act_type} 提交失败：英雄 {target} → {e}")),
    }
    result.map(|_| ())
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
