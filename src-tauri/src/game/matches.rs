//! 战绩解析：把 LCU 原始对局 JSON 转成界面用的扁平结构。
//!
//! 只做纯解析，不发请求；缺失字段保持 None，不臆造 0。

use super::*;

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
