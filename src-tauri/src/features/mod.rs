use crate::game::{LcuLockfile, LcuService};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AutomationRulesConfig {
    pub auto_accept: bool,
    pub auto_pick: bool,
    pub auto_ban: bool,
    pub pick_candidates: Vec<i64>,
    pub ban_candidates: Vec<i64>,
    pub aram_wishlist: Vec<i64>,
    pub aram_swap_delay_ms: u64,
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
    let sec = secondary_spell.filter(|&id| id > 0 && id != FLASH).unwrap_or(14);
    if flash_key.eq_ignore_ascii_case("D") {
        (FLASH, sec)
    } else {
        (sec, FLASH)
    }
}

pub async fn accept_ready_check(lcu: &LcuService, cred: &LcuLockfile) -> Result<(), String> {
    if let Ok(state) = lcu
        .lcu_request(cred, reqwest::Method::GET, "/lol-matchmaking/v1/ready-check", None)
        .await
    {
        let resp = state.get("playerResponse").and_then(|v| v.as_str()).unwrap_or("");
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
    lcu.lcu_request(cred, reqwest::Method::POST, &path, None).await?;
    Ok(format!("已尝试从替补席换入英雄 #{champion_id}"))
}

pub async fn apply_lcu_runes_and_spells(
    lcu: &LcuService,
    cred: &LcuLockfile,
    payload: &RuneSyncPayload,
) -> Result<String, String> {
    if let Ok(Value::Array(pages)) = lcu
        .lcu_request(cred, reqwest::Method::GET, "/lol-perks/v1/pages", None)
        .await
    {
        for p in pages {
            let name = p.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let is_deletable = p.get("isDeletable").and_then(|v| v.as_bool()).unwrap_or(false);
            if is_deletable && name.starts_with("RiftKit") {
                if let Some(id) = p.get("id").and_then(|v| v.as_i64()) {
                    let _ = lcu
                        .lcu_request(cred, reqwest::Method::DELETE, &format!("/lol-perks/v1/pages/{id}"), None)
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
    lcu.lcu_request(cred, reqwest::Method::POST, "/lol-perks/v1/pages", Some(body))
        .await?;

    let (spell1, spell2) = resolve_adaptive_spell_ids(&payload.flash_key, payload.secondary_spell_id);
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

pub async fn tick_champ_select_automation(
    lcu: &LcuService,
    cred: &LcuLockfile,
    cfg: &AutomationRulesConfig,
) -> Result<(), String> {
    let session = lcu
        .lcu_request(cred, reqwest::Method::GET, "/lol-champ-select/v1/session", None)
        .await?;

    let self_cell = session.get("localPlayerCellId").and_then(|v| v.as_i64()).unwrap_or(-1);

    // 大乱斗替补席自动换人
    if !cfg.aram_wishlist.is_empty() {
        if let Some(bench) = session.get("benchChampions").and_then(|v| v.as_array()) {
            let bench_ids: Vec<i64> = bench
                .iter()
                .filter_map(|c| c.get("championId").and_then(|v| v.as_i64()))
                .collect();
            for &wanted in &cfg.aram_wishlist {
                if bench_ids.contains(&wanted) {
                    if cfg.aram_swap_delay_ms > 0 {
                        tokio::time::sleep(std::time::Duration::from_millis(cfg.aram_swap_delay_ms.min(1500))).await;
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
    if let Some(actions_groups) = session.get("actions").and_then(|v| v.as_array()) {
        for group in actions_groups {
            if let Some(actions) = group.as_array() {
                for act in actions {
                    let completed = act.get("completed").and_then(|v| v.as_bool()).unwrap_or(false);
                    if completed {
                        if let Some(cid) = act.get("championId").and_then(|v| v.as_i64()) {
                            if cid > 0 {
                                unavailable.push(cid);
                            }
                        }
                    }
                }
            }
        }
        for group in actions_groups {
            if let Some(actions) = group.as_array() {
                for act in actions {
                    let actor = act.get("actorCellId").and_then(|v| v.as_i64()).unwrap_or(-1);
                    let in_progress = act.get("isInProgress").and_then(|v| v.as_bool()).unwrap_or(false);
                    let completed = act.get("completed").and_then(|v| v.as_bool()).unwrap_or(false);
                    if actor != self_cell || !in_progress || completed {
                        continue;
                    }
                    let action_id = act.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
                    let act_type = act.get("type").and_then(|v| v.as_str()).unwrap_or("");
                    if act_type == "ban" && cfg.auto_ban {
                        if let Some(target) = evaluate_safe_ban_target(&cfg.ban_candidates, &ally_hovers, &unavailable) {
                            let _ = lcu
                                .lcu_request(
                                    cred,
                                    reqwest::Method::PATCH,
                                    &format!("/lol-champ-select/v1/session/actions/{action_id}"),
                                    Some(json!({ "championId": target, "completed": true })),
                                )
                                .await;
                        }
                    } else if act_type == "pick" && cfg.auto_pick {
                        if let Some(target) = evaluate_safe_pick_target(&cfg.pick_candidates, &unavailable) {
                            let _ = lcu
                                .lcu_request(
                                    cred,
                                    reqwest::Method::PATCH,
                                    &format!("/lol-champ-select/v1/session/actions/{action_id}"),
                                    Some(json!({ "championId": target, "completed": true })),
                                )
                                .await;
                        }
                    }
                }
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn skips_ally_hovered_champions_on_ban() {
        assert_eq!(evaluate_safe_ban_target(&[777, 157, 238], &[777], &[157]), Some(238));
        assert_eq!(evaluate_safe_ban_target(&[777], &[777], &[]), None);
    }

    #[test]
    fn picks_priority_candidate_avoiding_taken() {
        assert_eq!(evaluate_safe_pick_target(&[103, 777, 145], &[103]), Some(777));
    }

    #[test]
    fn maps_adaptive_flash_key() {
        assert_eq!(resolve_adaptive_spell_ids("D", Some(12)), (4, 12));
        assert_eq!(resolve_adaptive_spell_ids("F", Some(12)), (12, 4));
    }
}
