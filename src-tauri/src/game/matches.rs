//! 战绩解析：把 LCU 原始对局 JSON 转成界面用的扁平结构。
//!
//! 只做纯解析，不发请求；缺失字段保持 None，不臆造 0。

use super::*;

/// 单名参战者的综合表现分（只用于同一队内比较谁是本局最佳，不是官方 MVP 数据）。
/// 权重：KDA（封顶 8）为主，叠加输出、经济、视野与承伤/治疗/控制等团队贡献。
fn participant_performance(st: &Value) -> f64 {
    let num = |key: &str| st.get(key).and_then(|v| v.as_f64()).unwrap_or(0.0);
    let kills = num("kills");
    let deaths = num("deaths").max(1.0);
    let assists = num("assists");
    let kda = ((kills + assists) / deaths).min(8.0);
    let damage = num("totalDamageDealtToChampions") / 1000.0;
    let gold = num("goldEarned") / 1000.0;
    let vision = num("visionScore");
    let cc = num("timeCCingOthers");
    let heal = num("totalHeal");
    let shield = num("totalDamageShieldedOnTeammates");
    let util = ((cc + heal * 0.35 + shield * 0.6) / 1000.0).min(30.0);
    kda * 12.0 + damage * 1.4 + gold * 0.6 + vision * 0.35 + util
}

impl LcuService {
    pub(crate) fn parse_lcu_match_list(
        raw_games: &[Value],
        puuid: &str,
        display_name: &str,
        fallback_role: &str,
        team_id: i64,
        limit: usize,
    ) -> Vec<Value> {
        raw_games
            .iter()
            .take(limit)
            .filter_map(|g| {
                let participants = g.get("participants")?.as_array()?;

                // 关键：必须按 participantIdentities 里的 puuid 定位目标玩家。
                // participants 是整局 10 人的数组，用 .first() 拿到的是别人。
                let target_pid = g
                    .get("participantIdentities")
                    .and_then(|v| v.as_array())
                    .and_then(|ids| {
                        ids.iter()
                            .find(|ident| {
                                ident
                                    .pointer("/player/puuid")
                                    .and_then(|v| v.as_str())
                                    .map(|p| p == puuid)
                                    .unwrap_or(false)
                            })
                            .and_then(|ident| ident.get("participantId").and_then(|v| v.as_i64()))
                    });

                let p = match target_pid {
                    Some(pid) => participants
                        .iter()
                        .find(|x| x.get("participantId").and_then(|v| v.as_i64()) == Some(pid))?,
                    // 只有单人参战数组才是无歧义的；其余情况宁可不展示，也不拿别人的数据顶替
                    None if participants.len() == 1 => &participants[0],
                    None => return None,
                };
                let st = p.get("stats")?;

                // 真实队内统计：按同一胜负分组聚合，只有 5v5 形态才采信，
                // 否则返回 0 让评分引擎走「缺字段降权」而不是吃假常数
                let target_win = st.get("win").and_then(|v| v.as_bool());
                // 本局队内最佳：胜方 MVP / 败方 SVP；只在完整的 10 人局里比较，避免小模式/残局误标。
                // 数据缺失或并列第一时不打标，宁可不标也不乱标。
                let (mvp, svp) = match target_win {
                    Some(won) if participants.len() >= 10 => {
                        let mine = participant_performance(st);
                        let mut best_other = f64::NEG_INFINITY;
                        let mut peers = 0usize;
                        for other in participants {
                            if std::ptr::eq(other, p) {
                                continue;
                            }
                            let Some(ost) = other.get("stats") else { continue };
                            if ost.get("win").and_then(|v| v.as_bool()) != Some(won) {
                                continue;
                            }
                            peers += 1;
                            best_other = best_other.max(participant_performance(ost));
                        }
                        if peers >= 4 && mine > best_other + 1e-6 {
                            (won, !won)
                        } else {
                            (false, false)
                        }
                    }
                    _ => (false, false),
                };
                let (team_kills, team_damage) = match target_win {
                    Some(w) => {
                        let mut kills = 0u64;
                        let mut dmg = 0u64;
                        let mut mates = 0usize;
                        for other in participants {
                            let Some(ost) = other.get("stats") else { continue };
                            if ost.get("win").and_then(|v| v.as_bool()) != Some(w) {
                                continue;
                            }
                            mates += 1;
                            kills += ost.get("kills").and_then(|v| v.as_u64()).unwrap_or(0);
                            dmg += ost
                                .get("totalDamageDealtToChampions")
                                .and_then(|v| v.as_u64())
                                .unwrap_or(0);
                        }
                        if mates == 5 {
                            (kills, dmg)
                        } else {
                            (0, 0)
                        }
                    }
                    None => (0, 0),
                };

                let items: Vec<i64> = ["item0", "item1", "item2", "item3", "item4", "item5"]
                    .iter()
                    .filter_map(|k| st.get(*k).and_then(|v| v.as_i64()))
                    .filter(|&id| id > 0)
                    .collect();
                let sp1 = p.get("spell1Id").and_then(|v| v.as_u64()).unwrap_or(0);
                let sp2 = p.get("spell2Id").and_then(|v| v.as_u64()).unwrap_or(0);
                let keystone = st.get("perk0").and_then(|v| v.as_u64()).unwrap_or(8112);
                let champ_id = p.get("championId").and_then(|v| v.as_i64()).unwrap_or(0);
                let mode = Self::map_game_to_mode(g);
                // 仅召唤师峡谷分路模式解析/兜底分路；大乱斗/海斗/斗魂/无限火力统一为 FLEX（无分路）
                let role = if matches!(mode, "ranked_solo" | "ranked_flex" | "normal") {
                    let timeline_lane = p
                        .pointer("/timeline/lane")
                        .and_then(|v| v.as_str())
                        .or_else(|| p.get("teamPosition").and_then(|v| v.as_str()))
                        .unwrap_or("")
                        .trim()
                        .to_ascii_uppercase();
                    let timeline_role = p
                        .pointer("/timeline/role")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_ascii_uppercase();
                    match timeline_lane.as_str() {
                        "TOP" => "TOP",
                        "JUNGLE" => "JUNGLE",
                        "MID" | "MIDDLE" => "MID",
                        "BOTTOM" | "BOT" => {
                            if timeline_role == "DUO_SUPPORT" || timeline_role == "SUPPORT" {
                                "SUPPORT"
                            } else {
                                "ADC"
                            }
                        }
                        "SUPPORT" | "UTILITY" => "SUPPORT",
                        _ => {
                            if fallback_role.is_empty() {
                                "FLEX"
                            } else {
                                fallback_role
                            }
                        }
                    }
                } else {
                    "FLEX"
                };
                Some(json!({
                    "matchId": g.get("gameId").map(|id|id.to_string().trim_matches('"').to_owned()).unwrap_or_default(),
                    "puuid": puuid,
                    "summonerName": display_name,
                    "tag": "CN",
                    "teamId": team_id,
                    "championId": champ_id,
                    "championName": format!("英雄#{champ_id}"),
                    "role": role,
                    "archetype": "fighter",
                    "mode": mode,
                    "win": target_win?,
                    "durationSec": g.get("gameDuration").and_then(|v| v.as_u64()).unwrap_or(1800),
                    "kills": st.get("kills").and_then(|v| v.as_u64()).unwrap_or(0),
                    "deaths": st.get("deaths").and_then(|v| v.as_u64()).unwrap_or(0),
                    "assists": st.get("assists").and_then(|v| v.as_u64()).unwrap_or(0),
                    "cs": st.get("totalMinionsKilled").and_then(|v| v.as_u64()).unwrap_or(0),
                    "gold": st.get("goldEarned").and_then(|v| v.as_u64()).unwrap_or(0),
                    "damageDealt": st.get("totalDamageDealtToChampions").and_then(|v| v.as_u64()).unwrap_or(0),
                    "damageTaken": st.get("totalDamageTaken").and_then(|v| v.as_u64()).unwrap_or(0),
                    // 功能类字段用 Option 输出：字段缺失时为 null，让评分引擎走降权，
                    // 而不是把「取不到」当成「真的是 0」把辅助/坦克判成零贡献。
                    "healingDone": st.get("totalHeal").and_then(|v| v.as_u64()),
                    "shieldDone": st.get("totalDamageShieldedOnTeammates").and_then(|v| v.as_u64()),
                    "ccScore": st.get("timeCCingOthers").and_then(|v| v.as_u64()),
                    "visionScore": st.get("visionScore").and_then(|v| v.as_u64()).unwrap_or(0),
                    "teamKills": team_kills,
                    "teamDamage": team_damage,
                    "firstBlood": st.get("firstBloodKill").and_then(|v| v.as_bool()).unwrap_or(false),
                    "multiKillMax": st.get("largestMultiKill").and_then(|v| v.as_u64()).unwrap_or(0),
                    // 最长连续击杀（不死亡连杀）：≥8 即达成「超神」
                    "killingSpreeMax": st.get("largestKillingSpree").and_then(|v| v.as_u64()),
                    "mvp": mvp,
                    "svp": svp,
                    "items": items,
                    "summonerSpells": [sp1, sp2],
                    "keystoneRune": keystone,
                    "playedAt": g.get("gameCreationDate").and_then(Value::as_str).filter(|s| !s.is_empty()).map(str::to_owned)
                        .or_else(|| g.get("gameCreation").and_then(Value::as_i64).and_then(chrono::DateTime::from_timestamp_millis).map(|t|t.to_rfc3339()))
                        .unwrap_or_default()
                }))
            })
            .collect()
    }
}

#[cfg(test)]
mod performance_tag_tests {
    use super::*;
    use serde_json::json;

    fn game_with_target_stats(target_stats: Value, win: bool) -> Value {
        let mut participants = Vec::new();
        let mut identities = Vec::new();
        for pid in 1..=10i64 {
            let is_target = pid == 1;
            let (kills, deaths, assists, dmg) = if is_target {
                (0, 0, 0, 0)
            } else {
                // 其余人固定弱于目标；同队/敌方各 4 人
                (2, 5, 2, 8000)
            };
            let stats = if is_target {
                target_stats.clone()
            } else {
                json!({
                    "win": if pid <= 5 { win } else { !win },
                    "kills": kills, "deaths": deaths, "assists": assists,
                    "totalDamageDealtToChampions": dmg, "goldEarned": 8000,
                    "visionScore": 8, "timeCCingOthers": 0, "totalHeal": 0,
                    "totalDamageShieldedOnTeammates": 0
                })
            };
            participants.push(json!({
                "participantId": pid,
                "championId": 103,
                "spell1Id": 4, "spell2Id": 14,
                "stats": stats
            }));
            identities.push(json!({
                "participantId": pid,
                "player": { "puuid": if is_target { "me".to_string() } else { format!("p{pid}") } }
            }));
        }
        json!({
            "gameId": 4242, "queueId": 420, "gameMode": "CLASSIC", "gameDuration": 1800,
            "participantIdentities": identities, "participants": participants
        })
    }

    #[test]
    fn reads_killing_spree_and_multi_kill_from_stats() {
        let game = game_with_target_stats(
            json!({
                "win": true, "kills": 12, "deaths": 1, "assists": 8,
                "totalDamageDealtToChampions": 32000, "goldEarned": 16000,
                "visionScore": 24, "largestKillingSpree": 9, "largestMultiKill": 4
            }),
            true,
        );
        let parsed = LcuService::parse_lcu_match_list(&[game], "me", "Me", "MID", 100, 10);
        assert_eq!(parsed[0]["multiKillMax"], 4);
        assert_eq!(parsed[0]["killingSpreeMax"], 9);
        // 缺字段时输出 null，而不是臆造 0
        let no_spree = game_with_target_stats(
            json!({
                "win": true, "kills": 2, "deaths": 2, "assists": 3
            }),
            true,
        );
        let parsed = LcuService::parse_lcu_match_list(&[no_spree], "me", "Me", "MID", 100, 10);
        assert!(parsed[0]["killingSpreeMax"].is_null());
    }

    #[test]
    fn marks_team_best_mvp_and_svp_but_not_for_weak_games() {
        let mvp_game = game_with_target_stats(
            json!({
                "win": true, "kills": 12, "deaths": 1, "assists": 8,
                "totalDamageDealtToChampions": 32000, "goldEarned": 16000,
                "visionScore": 24
            }),
            true,
        );
        let parsed = LcuService::parse_lcu_match_list(&[mvp_game], "me", "Me", "MID", 100, 10);
        assert_eq!(parsed[0]["mvp"], true);
        assert_eq!(parsed[0]["svp"], false);

        let svp_game = game_with_target_stats(
            json!({
                "win": false, "kills": 9, "deaths": 4, "assists": 6,
                "totalDamageDealtToChampions": 28000, "goldEarned": 14000,
                "visionScore": 18
            }),
            false,
        );
        let parsed = LcuService::parse_lcu_match_list(&[svp_game], "me", "Me", "MID", 100, 10);
        assert_eq!(parsed[0]["mvp"], false);
        assert_eq!(parsed[0]["svp"], true);

        let weak_game = game_with_target_stats(
            json!({
                "win": true, "kills": 0, "deaths": 9, "assists": 1,
                "totalDamageDealtToChampions": 3000, "goldEarned": 5000,
                "visionScore": 3
            }),
            true,
        );
        let parsed = LcuService::parse_lcu_match_list(&[weak_game], "me", "Me", "MID", 100, 10);
        assert_eq!(parsed[0]["mvp"], false);
        assert_eq!(parsed[0]["svp"], false);
    }
}
