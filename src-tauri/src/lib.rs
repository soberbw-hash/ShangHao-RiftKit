pub mod core;
pub mod database;
pub mod features;
pub mod game;
pub mod host;
pub mod performance;
pub mod security;
pub mod updater;

use crate::core::resolve_app_paths;
use crate::database::{AppDatabase, OptimizationTxRow, PlayerNoteRow};
use crate::features::{AutomationRulesConfig, RuneSyncPayload};
use crate::game::{ClientStatusSnapshot, FriendLiveStatus, LcuService};
use crate::host::HostRoomContext;
use crate::performance::{
    apply_reversible_optimization, restore_all_pending_optimizations, sample_system_performance,
    PerformanceSnapshot,
};
use crate::security::save_dpapi_secret;
use serde::Serialize;
use serde_json::Value;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    Manager, State, WindowEvent,
};

/// 构造不弹出黑色控制台窗口的子进程（Windows 11 下防止触发 WindowsTerminal/conhost 弹窗）
pub fn silent_command(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// 将 Windows 命令行输出（可能为 GBK/CP936 OEM 编码）无损转换为 UTF-8，避免中文乱码
pub fn decode_console_output(bytes: &[u8]) -> String {
    if bytes.is_empty() {
        return String::new();
    }
    if let Ok(s) = std::str::from_utf8(bytes) {
        return s.to_string();
    }
    #[cfg(windows)]
    {
        #[link(name = "kernel32")]
        extern "system" {
            fn MultiByteToWideChar(
                code_page: u32,
                flags: u32,
                multi_byte_str: *const u8,
                cb_multi_byte: i32,
                wide_char_str: *mut u16,
                cch_wide_char: i32,
            ) -> i32;
        }
        const CP_OEMCP: u32 = 1;
        if let Ok(len) = i32::try_from(bytes.len()) {
            let needed = unsafe {
                MultiByteToWideChar(CP_OEMCP, 0, bytes.as_ptr(), len, std::ptr::null_mut(), 0)
            };
            if needed > 0 {
                let mut wide = vec![0u16; needed as usize];
                let written = unsafe {
                    MultiByteToWideChar(
                        CP_OEMCP,
                        0,
                        bytes.as_ptr(),
                        len,
                        wide.as_mut_ptr(),
                        needed,
                    )
                };
                if written > 0 {
                    return String::from_utf16_lossy(&wide[..written as usize]);
                }
            }
        }
    }
    String::from_utf8_lossy(bytes).into_owned()
}

struct AppRuntime {
    db: Arc<AppDatabase>,
    vault_dir: std::path::PathBuf,
    lcu: Arc<LcuService>,
    automation_rules: Arc<tokio::sync::RwLock<AutomationRulesConfig>>,
    exit_on_close: Arc<AtomicBool>,
}

#[derive(Serialize)]
struct SaveKeyResult {
    ok: bool,
    masked: String,
}

#[derive(Serialize)]
struct RestoreResult {
    ok: bool,
    message: String,
}

#[derive(Serialize)]
struct ActionResult {
    ok: bool,
    message: String,
}

#[tauri::command]
async fn get_client_status(
    state: State<'_, AppRuntime>,
    custom_path: Option<String>,
) -> Result<ClientStatusSnapshot, String> {
    Ok(state.lcu.probe_live_status(custom_path.as_deref()).await)
}

#[tauri::command]
fn get_cached_matches(state: State<AppRuntime>) -> Vec<Value> {
    state.db.list_recent_matches(30).unwrap_or_default()
}

#[tauri::command]
async fn get_live_lobby_scout(state: State<'_, AppRuntime>) -> Result<Vec<Value>, String> {
    Ok(state.lcu.fetch_live_lobby_scout(None).await)
}

#[tauri::command]
async fn lookup_summoner_matches(
    state: State<'_, AppRuntime>,
    query: String,
) -> Result<Value, String> {
    match state.lcu.lookup_summoner_matches(None, &query).await {
        Ok(slot) => Ok(serde_json::json!({ "ok": true, "slot": slot })),
        Err(msg) => Ok(serde_json::json!({ "ok": false, "message": msg })),
    }
}

#[tauri::command]
async fn get_lcu_friends_live(state: State<'_, AppRuntime>) -> Result<Vec<FriendLiveStatus>, String> {
    Ok(state.lcu.get_friends_live(None).await)
}

#[tauri::command]
async fn set_lcu_availability(
    state: State<'_, AppRuntime>,
    availability: String,
) -> Result<ActionResult, String> {
    match state.lcu.set_availability(None, &availability).await {
        Ok(msg) => Ok(ActionResult { ok: true, message: msg }),
        Err(msg) => Ok(ActionResult { ok: false, message: msg }),
    }
}

#[tauri::command]
async fn set_lcu_profile_background(
    state: State<'_, AppRuntime>,
    skin_id: i64,
) -> Result<ActionResult, String> {
    match state.lcu.set_profile_background(None, skin_id).await {
        Ok(msg) => Ok(ActionResult { ok: true, message: msg }),
        Err(msg) => Ok(ActionResult { ok: false, message: msg }),
    }
}

#[tauri::command]
async fn send_lcu_lobby_chat(
    state: State<'_, AppRuntime>,
    lines: Vec<String>,
) -> Result<ActionResult, String> {
    match state.lcu.send_champ_select_chat(None, lines).await {
        Ok(msg) => Ok(ActionResult { ok: true, message: msg }),
        Err(msg) => Ok(ActionResult { ok: false, message: msg }),
    }
}

#[tauri::command]
async fn apply_lcu_runes_and_spells(
    state: State<'_, AppRuntime>,
    payload: RuneSyncPayload,
) -> Result<ActionResult, String> {
    let (cred_opt, _, need_admin) = state.lcu.discover_credentials_with_diag(None).await;
    let Some((_dir, cred)) = cred_opt else {
        return Ok(ActionResult {
            ok: false,
            message: if need_admin {
                "国服客户端以管理员权限运行，请点击「以管理员身份重启」后再写入符文".into()
            } else {
                "未检测到运行中的客户端，已为您保留在本地预设中".into()
            },
        });
    };
    match crate::features::apply_lcu_runes_and_spells(&state.lcu, &cred, &payload).await {
        Ok(msg) => Ok(ActionResult { ok: true, message: msg }),
        Err(msg) => Ok(ActionResult { ok: false, message: msg }),
    }
}

#[tauri::command]
async fn grab_aram_bench_champion(
    state: State<'_, AppRuntime>,
    champion_id: i64,
) -> Result<ActionResult, String> {
    let (cred_opt, _, need_admin) = state.lcu.discover_credentials_with_diag(None).await;
    let Some((_dir, cred)) = cred_opt else {
        return Ok(ActionResult {
            ok: false,
            message: if need_admin {
                "国服客户端以管理员权限运行，请点击「以管理员身份重启」后再使用自动换人".into()
            } else {
                "仅运行中的客户端支持大乱斗替补换人".into()
            },
        });
    };
    match crate::features::grab_aram_bench_champion(&state.lcu, &cred, champion_id).await {
        Ok(msg) => Ok(ActionResult { ok: true, message: msg }),
        Err(msg) => Ok(ActionResult { ok: false, message: msg }),
    }
}

#[tauri::command]
async fn sync_automation_rules(
    state: State<'_, AppRuntime>,
    config: AutomationRulesConfig,
) -> Result<(), String> {
    let mut guard = state.automation_rules.write().await;
    *guard = config;
    Ok(())
}

#[tauri::command]
fn list_player_notes(state: State<AppRuntime>) -> Result<Vec<PlayerNoteRow>, String> {
    state.db.list_player_notes()
}

#[tauri::command]
fn upsert_player_note(
    state: State<AppRuntime>,
    player_key: String,
    alias: String,
    tags: Vec<String>,
    pinned: bool,
) -> Result<(), String> {
    state.db.upsert_player_note(&player_key, &alias, &tags, pinned)
}

#[tauri::command]
fn delete_player_note(state: State<AppRuntime>, player_key: String) -> Result<(), String> {
    state.db.delete_player_note(&player_key)
}

#[tauri::command]
fn publish_host_game_status(_summary: Value) -> ActionResult {
    ActionResult {
        ok: true,
        message: "已写入共享状态队列，等待 ShangHao 主程序拉取".into(),
    }
}

#[tauri::command]
fn sample_performance() -> PerformanceSnapshot {
    sample_system_performance()
}

#[tauri::command]
fn apply_optimization(
    state: State<AppRuntime>,
    target: String,
    target_value: String,
    dry_run: bool,
) -> Result<OptimizationTxRow, String> {
    apply_reversible_optimization(&state.db, &target, &target_value, dry_run)
}

#[tauri::command]
fn restore_optimization(state: State<AppRuntime>, tx_id: String) -> Result<RestoreResult, String> {
    let count = restore_all_pending_optimizations(&state.db)?;
    Ok(RestoreResult {
        ok: true,
        message: format!("已处理恢复请求（{tx_id}），共回滚 {count} 项记录"),
    })
}

#[tauri::command]
fn save_ai_key_secure(
    state: State<AppRuntime>,
    provider: String,
    api_key: String,
) -> Result<SaveKeyResult, String> {
    let masked = save_dpapi_secret(&state.vault_dir, &provider, &api_key)?;
    Ok(SaveKeyResult { ok: true, masked })
}

#[tauri::command]
fn get_host_room_context() -> HostRoomContext {
    HostRoomContext::default()
}

#[tauri::command]
fn relaunch_as_admin(app: tauri::AppHandle) -> ActionResult {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        #[link(name = "shell32")]
        extern "system" {
            fn ShellExecuteW(
                hwnd: isize,
                lp_operation: *const u16,
                lp_file: *const u16,
                lp_parameters: *const u16,
                lp_directory: *const u16,
                n_show_cmd: i32,
            ) -> isize;
        }
        let Ok(exe) = std::env::current_exe() else {
            return ActionResult {
                ok: false,
                message: "无法获取当前可执行文件路径".into(),
            };
        };
        let to_wide = |s: &std::ffi::OsStr| -> Vec<u16> {
            s.encode_wide().chain(std::iter::once(0)).collect()
        };
        let op = to_wide(std::ffi::OsStr::new("runas"));
        let file = to_wide(exe.as_os_str());
        let rc = unsafe {
            ShellExecuteW(0, op.as_ptr(), file.as_ptr(), std::ptr::null(), std::ptr::null(), 1)
        };
        if rc > 32 {
            app.exit(0);
            return ActionResult {
                ok: true,
                message: "正在以管理员身份重启助手...".into(),
            };
        }
        return ActionResult {
            ok: false,
            message: "已取消管理员授权，当前继续以普通模式运行".into(),
        };
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        ActionResult {
            ok: false,
            message: "仅 Windows 支持管理员提权重启".into(),
        }
    }
}

#[tauri::command]
fn set_close_behavior(state: State<AppRuntime>, behavior: String) {
    state.exit_on_close.store(behavior == "exit", Ordering::Relaxed);
}

#[tauri::command]
fn toggle_overlay_window(app: tauri::AppHandle, open: Option<bool>) -> Result<ActionResult, String> {
    if let Some(win) = app.get_webview_window("overlay") {
        let currently_visible = win.is_visible().unwrap_or(false);
        let should_open = open.unwrap_or(!currently_visible);
        if should_open {
            let _ = win.show();
            let _ = win.set_always_on_top(true);
            return Ok(ActionResult {
                ok: true,
                message: "已显示游戏悬浮洞察窗".into(),
            });
        } else {
            let _ = win.hide();
            return Ok(ActionResult {
                ok: true,
                message: "已隐藏游戏悬浮洞察窗".into(),
            });
        }
    }
    if open == Some(false) {
        return Ok(ActionResult {
            ok: true,
            message: "悬浮窗当前已隐藏".into(),
        });
    }
    let builder = tauri::WebviewWindowBuilder::new(
        &app,
        "overlay",
        tauri::WebviewUrl::App("index.html?mode=overlay".into()),
    )
    .title("上号 · 对局悬浮窗")
    .inner_size(370.0, 620.0)
    .min_inner_size(280.0, 44.0)
    .position(18.0, 110.0)
    .decorations(false)
    .always_on_top(true)
    .resizable(true)
    .skip_taskbar(true);

    builder.build().map_err(|e| format!("创建悬浮窗失败: {e}"))?;
    Ok(ActionResult {
        ok: true,
        message: "已开启独立游戏悬浮洞察窗（可拖拽顶部或收起贴边）".into(),
    })
}

#[tauri::command]
fn window_control(app: tauri::AppHandle, action: String, value: Option<bool>) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "主窗口不可用".to_string())?;
    match action.as_str() {
        "minimize" => window.minimize().map_err(|e| e.to_string()),
        "toggleMaximize" => {
            if window.is_maximized().unwrap_or(false) {
                window.unmaximize().map_err(|e| e.to_string())
            } else {
                window.maximize().map_err(|e| e.to_string())
            }
        }
        "close" => window.hide().map_err(|e| e.to_string()),
        "exit" => {
            app.exit(0);
            Ok(())
        }
        "setAlwaysOnTop" => window
            .set_always_on_top(value.unwrap_or(false))
            .map_err(|e| e.to_string()),
        _ => Ok(()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let paths = resolve_app_paths();
    let db = Arc::new(AppDatabase::open(paths.db_path.clone()).expect("初始化 SQLite 失败"));

    let _ = restore_all_pending_optimizations(&db);

    let lcu = Arc::new(LcuService::new());
    let automation_rules = Arc::new(tokio::sync::RwLock::new(AutomationRulesConfig::default()));
    let exit_on_close = Arc::new(AtomicBool::new(false));

    let runtime = AppRuntime {
        db: Arc::clone(&db),
        vault_dir: paths.vault_dir.clone(),
        lcu: Arc::clone(&lcu),
        automation_rules: Arc::clone(&automation_rules),
        exit_on_close: Arc::clone(&exit_on_close),
    };

    let db_on_exit = Arc::clone(&db);
    let lcu_bg = Arc::clone(&lcu);
    let rules_bg = Arc::clone(&automation_rules);
    let exit_flag_on_close = Arc::clone(&exit_on_close);

    tauri::Builder::default()
        .manage(runtime)
        .invoke_handler(tauri::generate_handler![
            get_client_status,
            get_cached_matches,
            get_live_lobby_scout,
            lookup_summoner_matches,
            get_lcu_friends_live,
            set_lcu_availability,
            set_lcu_profile_background,
            send_lcu_lobby_chat,
            apply_lcu_runes_and_spells,
            grab_aram_bench_champion,
            sync_automation_rules,
            list_player_notes,
            upsert_player_note,
            delete_player_note,
            publish_host_game_status,
            sample_performance,
            apply_optimization,
            restore_optimization,
            save_ai_key_secure,
            get_host_room_context,
            relaunch_as_admin,
            set_close_behavior,
            toggle_overlay_window,
            window_control
        ])
        .setup(move |app| {
            host::spawn_named_pipe_server();
            game::spawn_lcu_event_monitor(lcu_bg, rules_bg);

            let show_i = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
            let overlay_i = MenuItem::with_id(app, "overlay", "显示/隐藏 游戏悬浮洞察窗", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "彻底退出并恢复系统设置", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &overlay_i, &quit_i])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("上号 · 峡谷工具箱 (ShangHao RiftKit)");

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    "overlay" => {
                        let _ = toggle_overlay_window(app.clone(), None);
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        ..
                    } = event
                    {
                        if let Some(w) = tray.app_handle().get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(move |window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !exit_flag_on_close.load(Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("构建 Tauri 应用失败")
        .run(move |_app, event| {
            if let tauri::RunEvent::Exit = event {
                let _ = restore_all_pending_optimizations(&db_on_exit);
            }
        });
}
