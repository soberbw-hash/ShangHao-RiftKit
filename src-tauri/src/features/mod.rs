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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuneSyncPayload {
    pub champion_id: i64,
    pub page_name: String,
    pub primary_style_id: i64,
    pub sub_style_id: i64,
    pub selected_perk_ids: Vec<i64>,
    pub flash_key: String,
    pub secondary_spell_id: Option<i64>,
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
pub fn resolve_adaptive_spell_ids(flash_key: &str, secondary_spell: Option<i64>) -> (i64, i64) {
    const FLASH: i64 = 4;
    let sec = secondary_spell
        .filter(|&id| id > 0 && id != FLASH)
        .unwrap_or(14);
    if flash_key.eq_ignore_ascii_case("D") {
        (FLASH, sec)
    } else {
        (sec, FLASH)
    }
}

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
pub fn validate_rune_payload(payload: &RuneSyncPayload) -> Result<(), String> {
    const STYLE_IDS: [i64; 5] = [8000, 8100, 8200, 8300, 8400];

    if !STYLE_IDS.contains(&payload.primary_style_id) {
        return Err(format!("主系符文树 ID 非法: {}", payload.primary_style_id));
    }
    if !STYLE_IDS.contains(&payload.sub_style_id) {
        return Err(format!("副系符文树 ID 非法: {}", payload.sub_style_id));
    }
    if payload.sub_style_id == payload.primary_style_id {
        return Err("主系与副系不能是同一棵符文树".into());
    }
    if payload.selected_perk_ids.len() != 9 {
        return Err(format!(
            "符文页必须正好 9 个符文（基石+3主系+2副系+3碎片），当前 {} 个",
            payload.selected_perk_ids.len()
        ));
    }
    for (idx, &perk) in payload.selected_perk_ids.iter().enumerate() {
        let is_shard_slot = idx >= 6;
        if is_shard_slot {
            if !(5001..=5008).contains(&perk) {
                return Err(format!("第 {} 个属性碎片 ID 非法: {}", idx + 1, perk));
            }
        } else if !(8000..=8999).contains(&perk) {
            return Err(format!("第 {} 个符文 ID 非法: {}", idx + 1, perk));
        }
    }
    if payload.page_name.trim().is_empty() {
        return Err("符文页名称不能为空".into());
    }
    Ok(())
}

pub async fn apply_lcu_runes_and_spells(
    lcu: &LcuService,
    cred: &LcuLockfile,
    payload: &RuneSyncPayload,
) -> Result<String, String> {
    // 先校验再动客户端：校验不过绝不删除或创建任何符文页
    validate_rune_payload(payload)?;

    if let Ok(Value::Array(pages)) = lcu
        .lcu_request(cred, reqwest::Method::GET, "/lol-perks/v1/pages", None)
        .await
    {
        for p in pages {
            let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let is_deletable = p
                .get("isDeletable")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if is_deletable && name.starts_with("RiftKit") {
                if let Some(id) = p.get("id").and_then(|v| v.as_i64()) {
                    let _ = lcu
                        .lcu_request(
                            cred,
                            reqwest::Method::DELETE,
                            &format!("/lol-perks/v1/pages/{id}"),
                            None,
                        )
                        .await;
                }
            }
        }
    }

    let body = json!({
        "name": payload.page_name,
        "primaryStyleId": payload.primary_style_id,
        "subStyleId": payload.sub_style_id,
        "selectedPerkIds": payload.selected_perk_ids,
        "current": true
    });
    lcu.lcu_request(
        cred,
        reqwest::Method::POST,
        "/lol-perks/v1/pages",
        Some(body),
    )
    .await?;

    let (spell1, spell2) =
        resolve_adaptive_spell_ids(&payload.flash_key, payload.secondary_spell_id);
    let _ = lcu
        .lcu_request(
            cred,
            reqwest::Method::PATCH,
            "/lol-champ-select/v1/session/my-selection",
            Some(json!({ "spell1Id": spell1, "spell2Id": spell2 })),
        )
        .await;

    Ok(format!(
        "已写入符文页「{}」并同步 {} 闪现",
        payload.page_name, payload.flash_key
    ))
}

/// 仅同步 D/F 闪现与技能栏，绝不触碰符文页。
/// 用于本地静态库缺少完整符文数据时，仍能安全完成闪现键位设置。
pub async fn apply_lcu_spells_only(
    lcu: &LcuService,
    cred: &LcuLockfile,
    flash_key: &str,
    secondary_spell: Option<i64>,
) -> Result<String, String> {
    let (spell1, spell2) = resolve_adaptive_spell_ids(flash_key, secondary_spell);
    lcu.lcu_request(
        cred,
        reqwest::Method::PATCH,
        "/lol-champ-select/v1/session/my-selection",
        Some(json!({ "spell1Id": spell1, "spell2Id": spell2 })),
    )
    .await?;
    Ok(format!(
        "已同步 {} 闪现与技能栏（未改动符文页）",
        flash_key.to_ascii_uppercase()
    ))
}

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

    #[test]
    fn maps_adaptive_flash_key() {
        assert_eq!(resolve_adaptive_spell_ids("D", Some(12)), (4, 12));
        assert_eq!(resolve_adaptive_spell_ids("F", Some(12)), (12, 4));
    }

    fn sample_rune_payload() -> RuneSyncPayload {
        RuneSyncPayload {
            champion_id: 103,
            page_name: "RiftKit · 阿狸".into(),
            primary_style_id: 8100,
            sub_style_id: 8200,
            selected_perk_ids: vec![8112, 8139, 8138, 8106, 8226, 8210, 5008, 5008, 5001],
            flash_key: "F".into(),
            secondary_spell_id: Some(14),
        }
    }

    #[test]
    fn accepts_well_formed_rune_page() {
        assert!(validate_rune_payload(&sample_rune_payload()).is_ok());
    }

    #[test]
    fn rejects_incomplete_or_illegal_rune_page() {
        let mut short = sample_rune_payload();
        short.selected_perk_ids.truncate(6);
        assert!(validate_rune_payload(&short).is_err());

        let mut bad_shard = sample_rune_payload();
        bad_shard.selected_perk_ids[8] = 9999;
        assert!(validate_rune_payload(&bad_shard).is_err());

        let mut bad_perk = sample_rune_payload();
        bad_perk.selected_perk_ids[0] = 1234;
        assert!(validate_rune_payload(&bad_perk).is_err());

        let mut same_tree = sample_rune_payload();
        same_tree.sub_style_id = same_tree.primary_style_id;
        assert!(validate_rune_payload(&same_tree).is_err());

        let mut bad_style = sample_rune_payload();
        bad_style.primary_style_id = 7000;
        assert!(validate_rune_payload(&bad_style).is_err());
    }
}
