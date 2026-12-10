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
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex as AsyncMutex;

/// 状态变化事件名。前端订阅它，不再轮询。
pub const EVENT_GAME_STATE: &str = "riftkit://game-state";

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
    /// 单飞：并发调用 refresh 时只真正探测一次
    probing: AsyncMutex<()>,
    started: AtomicBool,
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
            started: AtomicBool::new(false),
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

    /// 单飞刷新：并发调用会被串行化，只有一次真正探测。
    pub async fn refresh_once(&self, app: Option<&AppHandle>) -> GameStateSnapshot {
        let _guard = self.probing.lock().await;

        let path = self.custom_path();
        let status = self.lcu.probe_live_status(path.as_deref()).await;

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
            loop {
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
                                        &self.lcu,
                                        &cred,
                                        &cfg,
                                        &lines,
                                    )
                                    .await;
                                }
                                _ => {}
                            }
                        }
                    }
                }

                tokio::time::sleep(poll_interval(&snap.status)).await;
            }
        });
    }
}
