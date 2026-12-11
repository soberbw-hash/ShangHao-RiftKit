//! 游戏状态中心（Game State Service）
//!
//! 全应用唯一的客户端状态真源。主窗口、悬浮窗、后台自动化都只读这里，
//! 不再各自调用 LCU 探测。
//!
//! 对外提供：
//! - `snapshot()`：读取内存中的最新快照（不触发 IO）
//! - `refresh_once()`：单飞探测一次，状态变化时递增版本号并广播事件
//! - `spawn_loop()`：自适应轮询 + 自动化调度
//! - Tauri 事件 `riftkit://game-state`：带 `version` 与 `sessionId` 的增量通知

use crate::features::{self, AutomationRulesConfig};
use crate::game::{ClientPhase, ClientStatusSnapshot, LcuService};
use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex as AsyncMutex;

/// 同一份快照在这个时间内可被复用：多个调用者同时到达时只真正探测一次。
const PROBE_MIN_INTERVAL: Duration = Duration::from_millis(350);

/// 状态变化事件名。前端订阅它，不再轮询。
pub const EVENT_GAME_STATE: &str = "riftkit://game-state";
/// 选人/对局双方阵容变化事件：主窗口与悬浮窗订阅同一份数据。
pub const EVENT_LOBBY_SLOTS: &str = "riftkit://lobby-slots";

/// 选人阶段阵容探测间隔：队友换英雄不会改变 gameflow 阶段，
/// 只能靠这条集中式轮询发现变化；3.5 秒足够快，也不至于把 LCU 刷爆。
const LOBBY_SCOUT_INTERVAL: Duration = Duration::from_millis(3500);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameStateSnapshot {
    /// 会话代次：客户端重启 / 换号 / 换区都会变。旧代次的异步结果一律丢弃。
    pub session_id: u64,
    /// 单调递增的状态版本号，用于解决「订阅前拿到旧快照」的竞争。
    pub version: u64,
    pub status: ClientStatusSnapshot,
}

pub struct GameStateService {
    lcu: Arc<LcuService>,
    /// 用户自定义客户端路径（设置里配置，持久化在前端配置里）
    custom_path: RwLock<Option<String>>,
    snapshot: RwLock<GameStateSnapshot>,
    version: AtomicU64,
    /// 串行化探测（保证同一时刻只有一次 IO）
    probing: AsyncMutex<()>,
    /// 单飞：每个调用者进门先取一个序号，探测开始时记下已覆盖到的序号，
    /// 之后进来的调用者若发现「已有探测覆盖到我的序号」，直接复用结果，不再排队重跑。
    request_seq: AtomicU64,
    covered_seq: AtomicU64,
    last_probe_at: RwLock<Option<Instant>>,
    /// 用户点「重新探测」时 bypass 最小间隔
    force_next: AtomicBool,
    /// 双方阵容快照：主窗口与悬浮窗都从这里取，避免各自查一遍
    lobby_slots: RwLock<Vec<serde_json::Value>>,
    lobby_fingerprint: RwLock<String>,
    lobby_session_id: RwLock<Option<String>>,
    lobby_version: AtomicU64,
    started: AtomicBool,
    /// 退出流程会先置位：后台循环在下一轮醒来时干净退出，而不是被强杀
    stopped: AtomicBool,
    /// 供宿主协议等模块订阅状态变化（与 WebView 事件同一份数据）
    broadcaster: std::sync::OnceLock<tokio::sync::broadcast::Sender<GameStateSnapshot>>,
}

fn initial_snapshot() -> GameStateSnapshot {
    GameStateSnapshot {
        session_id: 0,
        version: 0,
        status: ClientStatusSnapshot {
            phase: ClientPhase::Stopped,
            runtime_source: "riftkit-state-service".into(),
            install_path: None,
            wegame_detected: false,
            summoner_name: None,
            summoner_tag: None,
            puuid: None,
            region: "CN".into(),
            patch: String::new(),
            ranked_tier: None,
            ranked_lp: None,
            current_champion_id: None,
            current_queue_id: None,
            availability: None,
            need_admin: false,
            session_generation: 0,
            client_session_id: None,
            account_session_id: None,
            lobby_session_id: None,
            match_session_id: None,
            last_error: None,
            updated_at: chrono::Utc::now().to_rfc3339(),
        },
    }
}

/// 只比较「有意义的字段」来决定是否需要通知前端，避免 updated_at 导致每轮都推送。
fn fingerprint(status: &ClientStatusSnapshot) -> String {
    format!(
        "{}|{}|{}|{}|{:?}|{:?}|{:?}|{}|{}|{}|{}|{:?}|{}",
        status.phase as u8,
        status.session_generation,
        status.install_path.as_deref().unwrap_or(""),
        status.need_admin,
        status.summoner_name,
        status.summoner_tag,
        status.ranked_lp,
        status.ranked_tier.as_deref().unwrap_or(""),
        status.current_champion_id.unwrap_or(0),
        status.current_queue_id.unwrap_or(0),
        status.patch,
        status.availability,
        status.last_error.as_deref().unwrap_or(""),
    )
}

/// 自适应轮询间隔：越活跃的阶段越快，静止时尽量安静。
fn poll_interval(status: &ClientStatusSnapshot) -> Duration {
    let ms = match status.phase {
        ClientPhase::ChampSelect => 700,
        ClientPhase::ReadyCheck | ClientPhase::Matchmaking => 900,
        ClientPhase::Lobby => 1500,
        ClientPhase::Loading | ClientPhase::InGame => 5000,
        ClientPhase::PostGame | ClientPhase::Reconnecting => 2000,
        ClientPhase::Login | ClientPhase::Launching => 2000,
        ClientPhase::Stopped | ClientPhase::NotInstalled => 3000,
    };
    Duration::from_millis(ms)
}

impl GameStateService {
    pub fn new(lcu: Arc<LcuService>) -> Arc<Self> {
        Arc::new(Self {
            lcu,
            custom_path: RwLock::new(None),
            snapshot: RwLock::new(initial_snapshot()),
            version: AtomicU64::new(0),
            probing: AsyncMutex::new(()),
            request_seq: AtomicU64::new(0),
            covered_seq: AtomicU64::new(0),
            last_probe_at: RwLock::new(None),
            force_next: AtomicBool::new(false),
            lobby_slots: RwLock::new(Vec::new()),
            lobby_fingerprint: RwLock::new(String::new()),
            lobby_session_id: RwLock::new(None),
            lobby_version: AtomicU64::new(0),
            started: AtomicBool::new(false),
            stopped: AtomicBool::new(false),
            broadcaster: std::sync::OnceLock::new(),
        })
    }

    /// 接入广播通道：宿主协议用它把状态变化推给已订阅的宿主
    pub fn attach_broadcaster(&self, tx: tokio::sync::broadcast::Sender<GameStateSnapshot>) {
        let _ = self.broadcaster.set(tx);
    }

    fn publish(&self, snapshot: &GameStateSnapshot) {
        if let Some(tx) = self.broadcaster.get() {
            // 无订阅者时 send 会返回 Err，属于正常情况
            let _ = tx.send(snapshot.clone());
        }
    }

    pub fn set_custom_path(&self, path: Option<String>) {
        if let Ok(mut guard) = self.custom_path.write() {
            *guard = path.filter(|p| !p.trim().is_empty());
        }
    }

    fn custom_path(&self) -> Option<String> {
        self.custom_path.read().ok().and_then(|g| g.clone())
    }

    /// 读取内存快照，不做任何 IO。前端初始化与事件恢复都用它。
    pub fn snapshot(&self) -> GameStateSnapshot {
        self.snapshot
            .read()
            .map(|s| s.clone())
            .unwrap_or_else(|_| initial_snapshot())
    }

    /// 请求停止后台循环（退出流程第一步）
    pub fn stop(&self) {
        self.stopped.store(true, Ordering::SeqCst);
    }

    pub fn is_stopped(&self) -> bool {
        self.stopped.load(Ordering::SeqCst)
    }

    /// 强制下一次探测：用户主动刷新时不想被最小间隔挡住。
    pub fn request_force_refresh(&self) {
        self.force_next.store(true, Ordering::SeqCst);
    }

    /// 单飞刷新。
    ///
    /// 旧实现只用一把异步锁把并发调用「排队」，三个调用者会依次跑三次完全相同的
    /// 探测。现在改成请求合并：
    /// 1. 每个调用者进门先领一个递增序号；
    /// 2. 抢到锁的那位把「本次探测覆盖到的最新序号」记下来后再去做 IO；
    /// 3. 后续调用者拿到锁时，如果发现覆盖序号已经 >= 自己的序号，说明别人的探测
    ///    已经包含了我的请求，直接复用结果；
    /// 4. 另外若距上次探测不足 `PROBE_MIN_INTERVAL`，也直接复用，避免抖动式刷接口。
    pub async fn refresh_once(&self, app: Option<&AppHandle>) -> GameStateSnapshot {
        let my_seq = self.request_seq.fetch_add(1, Ordering::SeqCst) + 1;

        let force = self.force_next.swap(false, Ordering::SeqCst);
        if !force && self.probe_is_fresh() {
            return self.snapshot();
        }

        let _guard = self.probing.lock().await;

        // 等锁期间别人可能已经跑完一次，覆盖到了我的请求
        if !force && self.covered_seq.load(Ordering::SeqCst) >= my_seq {
            return self.snapshot();
        }
        if !force && self.probe_is_fresh() {
            return self.snapshot();
        }

        // 本次探测覆盖到「此刻为止所有已到达的请求」
        let covered = self.request_seq.load(Ordering::SeqCst);
        self.covered_seq.store(covered, Ordering::SeqCst);

        let path = self.custom_path();
        let status = self.lcu.probe_live_status(path.as_deref()).await;
        if let Ok(mut guard) = self.last_probe_at.write() {
            *guard = Some(Instant::now());
        }

        let previous = self.snapshot();
        let changed = fingerprint(&previous.status) != fingerprint(&status);
        if !changed {
            // 状态没变：只更新内存里的 updated_at，不递增版本、不广播，避免无意义渲染
            if let Ok(mut guard) = self.snapshot.write() {
                guard.status.updated_at = status.updated_at.clone();
            }
            return self.snapshot();
        }

        let version = self.version.fetch_add(1, Ordering::SeqCst) + 1;
        let next = GameStateSnapshot {
            session_id: status.session_generation,
            version,
            status,
        };
        if let Ok(mut guard) = self.snapshot.write() {
            *guard = next.clone();
        }
        if let Some(app) = app {
            let _ = app.emit(EVENT_GAME_STATE, next.clone());
        }
        // 同一份快照同时推给宿主订阅者，避免宿主另开一条探测链路
        self.publish(&next);
        next
    }

    /// 当前缓存的双方阵容（不触发 IO）
    pub fn lobby_slots(&self) -> Vec<serde_json::Value> {
        self.lobby_slots
            .read()
            .map(|s| s.clone())
            .unwrap_or_default()
    }

    pub fn lobby_session_id(&self) -> Option<String> {
        self.lobby_session_id.read().ok().and_then(|g| g.clone())
    }

    /// 写入新阵容；内容确实变化才广播，避免同一份数据反复触发渲染。
    fn update_lobby_slots(
        &self,
        slots: Vec<serde_json::Value>,
        session_id: Option<String>,
        app: Option<&AppHandle>,
    ) {
        let mut keys: Vec<String> = slots
            .iter()
            .map(|s| {
                format!(
                    "{}|{}|{}|{}",
                    s.get("team").and_then(|v| v.as_str()).unwrap_or(""),
                    s.get("puuid").and_then(|v| v.as_str()).unwrap_or(""),
                    s.get("championId").and_then(|v| v.as_i64()).unwrap_or(0),
                    s.get("displayName").and_then(|v| v.as_str()).unwrap_or(""),
                )
            })
            .collect();
        keys.sort();
        let fingerprint = format!(
            "{}::{}",
            session_id.clone().unwrap_or_default(),
            keys.join(",")
        );

        let unchanged = self
            .lobby_fingerprint
            .read()
            .map(|f| *f == fingerprint)
            .unwrap_or(false);
        if unchanged {
            return;
        }
        if let Ok(mut guard) = self.lobby_fingerprint.write() {
            *guard = fingerprint;
        }
        if let Ok(mut guard) = self.lobby_slots.write() {
            *guard = slots.clone();
        }
        if let Ok(mut guard) = self.lobby_session_id.write() {
            *guard = session_id.clone();
        }
        let version = self.lobby_version.fetch_add(1, Ordering::SeqCst) + 1;
        if let Some(app) = app {
            let _ = app.emit(
                EVENT_LOBBY_SLOTS,
                serde_json::json!({
                    "version": version,
                    "sessionId": session_id,
                    "slots": slots,
                }),
            );
        }
    }

    /// 清空阵容（离开选人且不在对局中）
    pub fn clear_lobby_slots(&self, app: Option<&AppHandle>) {
        let already_empty = self
            .lobby_slots
            .read()
            .map(|s| s.is_empty())
            .unwrap_or(true);
        self.update_lobby_slots(Vec::new(), None, app);
        let _ = already_empty;
    }

    fn probe_is_fresh(&self) -> bool {
        self.last_probe_at
            .read()
            .ok()
            .and_then(|g| *g)
            .map(|at| at.elapsed() < PROBE_MIN_INTERVAL)
            .unwrap_or(false)
    }

    /// 后台循环：自适应轮询 + 在就绪/选人阶段驱动自动化。
    /// 只会被启动一次（`started` 保证幂等）。
    pub fn spawn_loop(
        self: Arc<Self>,
        app: AppHandle,
        rules: Arc<tokio::sync::RwLock<AutomationRulesConfig>>,
        broadcast: Arc<tokio::sync::RwLock<Vec<String>>>,
    ) {
        if self.started.swap(true, Ordering::SeqCst) {
            return;
        }
        tauri::async_runtime::spawn(async move {
            let mut last_lobby_scout = Instant::now() - LOBBY_SCOUT_INTERVAL;
            loop {
                // 已请求退出：不再发起新的 LCU 请求
                if self.stopped.load(Ordering::SeqCst) {
                    break;
                }
                let snap = self.refresh_once(Some(&app)).await;
                let phase = snap.status.phase.clone();

                if !matches!(
                    phase,
                    ClientPhase::NotInstalled | ClientPhase::Stopped | ClientPhase::Login
                ) && !snap.status.need_admin
                {
                    let cfg = rules.read().await.clone();
                    if cfg.auto_accept
                        || cfg.auto_pick
                        || cfg.auto_ban
                        || cfg.aram_auto_grab
                        || cfg.auto_chat_enabled
                    {
                        let (cred_opt, _, _) = self.lcu.discover_credentials_with_diag(None).await;
                        if let Some((_dir, cred)) = cred_opt {
                            match phase {
                                ClientPhase::ReadyCheck if cfg.auto_accept => {
                                    let _ = features::accept_ready_check(&self.lcu, &cred).await;
                                }
                                ClientPhase::ChampSelect => {
                                    let lines = broadcast.read().await.clone();
                                    let _ = features::tick_champ_select_automation(
                                        &self.lcu, &cred, &cfg, &lines,
                                    )
                                    .await;
                                }
                                _ => {}
                            }
                        }
                    }
                }

                // 选人阶段集中探测双方阵容：阶段不变但队友会换英雄，
                // 只在 Rust 这一处查，主窗口与悬浮窗共享同一份结果
                if phase == ClientPhase::ChampSelect {
                    if last_lobby_scout.elapsed() >= LOBBY_SCOUT_INTERVAL {
                        last_lobby_scout = Instant::now();
                        let scout_rank = rules.read().await.scout_rank_lookup;
                        let slots = self.lcu.fetch_live_lobby_scout(None, scout_rank).await;
                        if !slots.is_empty() {
                            self.update_lobby_slots(
                                slots,
                                snap.status.lobby_session_id.clone(),
                                Some(&app),
                            );
                        }
                    }
                } else if matches!(
                    phase,
                    ClientPhase::Lobby
                        | ClientPhase::Stopped
                        | ClientPhase::Login
                        | ClientPhase::NotInstalled
                ) {
                    self.clear_lobby_slots(Some(&app));
                }

                tokio::time::sleep(poll_interval(&snap.status)).await;
            }
        });
    }
}
