pub mod core;
pub mod database;
pub mod features;
pub mod game;
pub mod host;
pub mod performance;
pub mod security;
pub mod updater;

use crate::core::resolve_app_paths;
use crate::database::{AppDatabase, OptimizationTxRow};
use crate::game::{probe_client_status, ClientStatusSnapshot};
use crate::host::HostRoomContext;
use crate::performance::{
    apply_reversible_optimization, restore_all_pending_optimizations, sample_system_performance,
    PerformanceSnapshot,
};
use crate::security::save_dpapi_secret;
use serde::Serialize;
use std::process::Command;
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
    if let Ok(utf8) = std::str::from_utf8(bytes) {
        return utf8.to_string();
    }
    #[cfg(windows)]
    {
        #[link(name = "kernel32")]
        extern "system" {
            fn MultiByteToWideChar(
                code_page: u32,
                dw_flags: u32,
                lp_multi_byte_str: *const u8,
                cb_multi_byte: i32,
                lp_wide_char_str: *mut u16,
                cch_wide_char: i32,
            ) -> i32;
        }
        const CP_ACP: u32 = 0;
        const CP_OEMCP: u32 = 1;
        for cp in [CP_OEMCP, CP_ACP] {
            let len = unsafe {
                MultiByteToWideChar(cp, 0, bytes.as_ptr(), bytes.len() as i32, std::ptr::null_mut(), 0)
            };
            if len > 0 {
                let mut wide = vec![0u16; len as usize];
                let written = unsafe {
                    MultiByteToWideChar(
                        cp,
                        0,
                        bytes.as_ptr(),
                        bytes.len() as i32,
                        wide.as_mut_ptr(),
                        len,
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

#[tauri::command]
fn get_client_status(custom_path: Option<String>) -> ClientStatusSnapshot {
    probe_client_status(custom_path.as_deref(), 1)
}

#[tauri::command]
fn get_cached_matches() -> Vec<serde_json::Value> {
    Vec::new()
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

    // 异常退出恢复检查：启动时自动清理上次遗留的临时优化
    let _ = restore_all_pending_optimizations(&db);

    let runtime = AppRuntime {
        db: Arc::clone(&db),
        vault_dir: paths.vault_dir.clone(),
    };

    let db_on_exit = Arc::clone(&db);

    tauri::Builder::default()
        .manage(runtime)
        .invoke_handler(tauri::generate_handler![
            get_client_status,
            get_cached_matches,
            sample_performance,
            apply_optimization,
            restore_optimization,
            save_ai_key_secure,
            get_host_room_context,
            window_control
        ])
        .setup(|app| {
            let show_i = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "彻底退出并恢复系统设置", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &quit_i])?;

            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("上号 · 峡谷工具箱 (ShangHao RiftKit)")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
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
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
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
