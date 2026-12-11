//! 会话身份：把「客户端 / 账号 / 选人 / 比赛」拆成四种互不混用的会话。
//!
//! 之前只有 `session_generation`，且只在 LCU 端口变化时递增。结果是：
//! 同一次客户端连续打十场，十场共用同一个代次，开黑档案因此只记录第一场；
//! 换号不换端口时，旧账号的异步结果还能覆盖新账号。
//!
//! 这里不再用「一个数字代表一切」：
//! - `client_session_id`：端口 + 客户端进程号派生的字符串，可通过 `None` 表示未知；
//! - `account_session_id`：真实 puuid（没有就 `None`，绝不用 0 冒充）；
//! - `lobby_session_id`：选人会话标识（优先取 gameflow 的 gameId）；
//! - `match_session_id`：比赛标识（gameId），只有真正进入比赛才有值；
//! - `session_generation`：给前端做「旧结果作废」判断的单调代次，
//!   客户端重启**或**账号切换都会推进。

use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};

/// 一次探测得到的原始会话线索。
#[derive(Debug, Clone, Default)]
pub struct SessionHints {
    /// 客户端进程号 + LCU 端口
    pub client_key: Option<(u32, u16)>,
    pub puuid: Option<String>,
    /// gameflow 的 gameData.gameId（选人与比赛共用同一个值）
    pub game_id: Option<i64>,
}

#[derive(Debug, Clone, Default)]
pub struct SessionIds {
    pub client_session_id: Option<String>,
    pub account_session_id: Option<String>,
    pub lobby_session_id: Option<String>,
    pub match_session_id: Option<String>,
    pub generation: u64,
}

/// 会话代次追踪器：只在「身份真的变了」时推进代次。
pub struct SessionTracker {
    generation: u64,
    last_client: Option<u64>,
    last_account: Option<String>,
    /// 选人阶段进入次数：没有 gameId 时用它给出「这一次选人」的唯一令牌
    lobby_epoch: u64,
    last_phase_in_champ_select: bool,
    last_lobby_token: Option<String>,
}

impl Default for SessionTracker {
    fn default() -> Self {
        Self::new()
    }
}

impl SessionTracker {
    pub fn new() -> Self {
        Self {
            generation: 1,
            last_client: None,
            last_account: None,
            lobby_epoch: 0,
            last_phase_in_champ_select: false,
            last_lobby_token: None,
        }
    }

    pub fn current(&self) -> u64 {
        self.generation
    }

    /// 进入探测：`in_champ_select` 用于在缺少 gameId 时切出新的选人令牌。
    pub fn update(&mut self, hints: SessionHints, in_champ_select: bool) -> SessionIds {
        let client_hash = hints.client_key.map(|(pid, port)| {
            let mut hasher = DefaultHasher::new();
            pid.hash(&mut hasher);
            port.hash(&mut hasher);
            hasher.finish()
        });
        let client_session_id = hints
            .client_key
            .map(|(pid, port)| format!("{pid:x}-{port}"));

        // 客户端身份变化（重启 / LCU 重开）→ 新代次
        if client_hash != self.last_client {
            if self.last_client.is_some() {
                self.generation += 1;
            }
            self.last_client = client_hash;
        }
        // 账号身份变化（换号 / 登出）→ 新代次
        if hints.puuid != self.last_account {
            if self.last_account.is_some() {
                self.generation += 1;
            }
            self.last_account = hints.puuid.clone();
        }

        // 选人令牌：优先用 gameId；没有就按「进入选人」的边沿切一次
        let mut lobby_session_id = hints.game_id.map(|id| format!("game-{id}"));
        if in_champ_select && !self.last_phase_in_champ_select {
            self.lobby_epoch += 1;
            self.last_lobby_token = Some(format!(
                "cs-{}-{}-{}",
                self.lobby_epoch,
                hints.client_key.map(|(_, p)| p).unwrap_or(0),
                self.generation
            ));
        }
        if lobby_session_id.is_none() && in_champ_select {
            lobby_session_id = self.last_lobby_token.clone();
        }
        if !in_champ_select {
            self.last_lobby_token = None;
        }
        self.last_phase_in_champ_select = in_champ_select;

        SessionIds {
            client_session_id,
            account_session_id: hints.puuid,
            lobby_session_id,
            // 只有真正进入比赛（加载/对局/结算）才算比赛会话
            match_session_id: hints.game_id.map(|id| format!("game-{id}")),
            generation: self.generation,
        }
    }

    pub fn is_valid(&self, generation: u64) -> bool {
        self.generation == generation
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    /// 任意一组探测线索
    fn arb_hints() -> impl Strategy<Value = SessionHints> {
        (
            prop::option::of((1u32..100_000, 1u16..65535)),
            prop::option::of("[a-zA-Z0-9-]{0,24}"),
            prop::option::of(1i64..9_000_000_000),
        )
            .prop_map(|(client_key, puuid, game_id)| SessionHints {
                client_key,
                puuid: puuid.filter(|p| !p.is_empty()),
                game_id,
            })
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(400))]

        /// 不变量：代次只会前进，不会回退（回退会让旧结果被判成有效）
        #[test]
        fn generation_never_decreases(seq in prop::collection::vec((arb_hints(), any::<bool>()), 1..12)) {
            let mut tracker = SessionTracker::new();
            let mut last = tracker.current();
            for (hints, in_cs) in seq {
                let ids = tracker.update(hints, in_cs);
                prop_assert!(ids.generation >= last);
                last = ids.generation;
            }
        }

        /// 不变量：客户端与账号都没变时，代次必须保持不变
        #[test]
        fn stable_identity_keeps_generation(
            hints in arb_hints(),
            in_cs in any::<bool>(),
            repeat in 2usize..6,
        ) {
            let mut tracker = SessionTracker::new();
            let first = tracker.update(hints.clone(), in_cs).generation;
            for _ in 0..repeat {
                let again = tracker.update(hints.clone(), in_cs).generation;
                prop_assert_eq!(again, first);
            }
        }

        /// 不变量：空线索下所有会话标识为 None，绝不用 0 冒充身份
        #[test]
        fn unknown_hints_never_fabricate_ids(in_cs in any::<bool>()) {
            let mut tracker = SessionTracker::new();
            let ids = tracker.update(SessionHints::default(), in_cs);
            prop_assert!(ids.client_session_id.is_none());
            prop_assert!(ids.account_session_id.is_none());
            prop_assert!(ids.match_session_id.is_none());
        }

        /// 不变量：换账号必然推进代次（否则旧账号结果会覆盖新账号）
        #[test]
        fn account_switch_always_advances(
            client in (1u32..9999, 1u16..65535),
            a in "[a-z]{1,8}",
            b in "[a-z]{1,8}",
        ) {
            prop_assume!(a != b);
            let mut tracker = SessionTracker::new();
            let first = tracker.update(SessionHints { client_key: Some(client), puuid: Some(a), game_id: None }, false).generation;
            let second = tracker.update(SessionHints { client_key: Some(client), puuid: Some(b), game_id: None }, false).generation;
            prop_assert!(second > first);
        }
    }

    fn hints(pid: u32, port: u16, puuid: &str, game: Option<i64>) -> SessionHints {
        SessionHints {
            client_key: Some((pid, port)),
            puuid: Some(puuid.to_string()),
            game_id: game,
        }
    }

    #[test]
    fn same_client_keeps_generation_across_matches() {
        let mut tracker = SessionTracker::new();
        let first = tracker.update(hints(100, 5000, "p1", Some(1)), true);
        let second = tracker.update(hints(100, 5000, "p1", Some(2)), true);
        assert_eq!(first.generation, second.generation, "同一客户端不应换代次");
        assert_ne!(
            first.lobby_session_id, second.lobby_session_id,
            "两场选人必须是不同会话"
        );
    }

    #[test]
    fn account_switch_advances_generation() {
        let mut tracker = SessionTracker::new();
        let a = tracker.update(hints(100, 5000, "p1", None), false);
        let b = tracker.update(hints(100, 5000, "p2", None), false);
        assert!(b.generation > a.generation);
        assert_eq!(b.account_session_id.as_deref(), Some("p2"));
    }

    #[test]
    fn missing_ids_stay_unknown() {
        let mut tracker = SessionTracker::new();
        let ids = tracker.update(SessionHints::default(), false);
        assert!(ids.client_session_id.is_none());
        assert!(ids.account_session_id.is_none());
        assert!(ids.match_session_id.is_none());
    }

    #[test]
    fn champ_select_without_game_id_still_gets_unique_token() {
        let mut tracker = SessionTracker::new();
        let a = tracker.update(hints(1, 2, "p", None), true);
        // 退出再进入选人
        tracker.update(hints(1, 2, "p", None), false);
        let b = tracker.update(hints(1, 2, "p", None), true);
        assert!(a.lobby_session_id.is_some());
        assert_ne!(a.lobby_session_id, b.lobby_session_id);
    }
}
