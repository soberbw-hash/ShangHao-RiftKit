//! 战绩条和卡片各占一个独立、穿透的小窗口。隐藏的 WebView 仅在点头像查看详情时显示。
use crate::{
    features::AutomationRulesConfig,
    game::{ClientPhase, LcuService},
    state::GameStateService,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use std::{cell::RefCell, sync::Mutex, time::Instant};
use std::{sync::Arc, time::Duration};
use tauri::{Emitter, Manager, WebviewWindow};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::{
    Foundation::{COLORREF, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM},
    Graphics::Gdi::{
        ClientToScreen, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, SelectObject,
        AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO, BITMAPINFOHEADER, BLENDFUNCTION, DIB_RGB_COLORS,
    },
    UI::WindowsAndMessaging::*,
};

static ACTIVE: Mutex<Option<Frame>> = Mutex::new(None);
static CARDS_AT: Mutex<Option<Instant>> = Mutex::new(None);
thread_local! {static BADGES: RefCell<Vec<HWND>> = const { RefCell::new(Vec::new()) };}

// 详情由 SetWindowPos(SWP_SHOWWINDOW) 打开，Tao 的可见标志仍可能是 false。
// 同一 UI 线程直接收起 HWND，不依赖框架的窗口状态缓存。
fn hide_hwnd(hwnd: HWND) {
    unsafe {
        let _ = ShowWindow(hwnd, SW_HIDE);
    }
}

fn hide_history(win: &WebviewWindow) {
    if let Ok(hwnd) = win.hwnd() {
        hide_hwnd(hwnd);
    }
}

fn dismiss(app: &tauri::AppHandle) {
    let panel = app.get_webview_window("augment-overlay");
    let _ = app.run_on_main_thread(move || {
        clear_badges();
        if let Some(win) = panel {
            hide_history(&win);
        }
    });
}

fn clear_badges() {
    BADGES.with(|windows| {
        for hwnd in windows.take() {
            unsafe {
                let _ = DestroyWindow(hwnd);
            }
        }
    });
}

#[derive(Clone, PartialEq, serde::Serialize)]
pub struct Frame {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    team: bool,
    scan: bool,
    draft: bool,
    /// 局内 Tab 附着条：进入 InGame 即为 true（是否显示由玩家是否按住计分板键决定）
    tab: bool,
    champion: Option<i64>,
    generation: u64,
    epoch: u64,
    lobby: Option<String>,
    match_id: Option<String>,
}

// ---- 低级键盘钩子：游戏以管理员运行时，普通权限进程的 GetAsyncKeyState 读不到它的按键（UIPI 拦截） ----
// 低级钩子由 win32k 直接投递到钩子线程消息队列，不受目标窗口完整性级别影响，所以用它判断计分板键是否按住。
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};

static HOOK_VK: AtomicI32 = AtomicI32::new(0x09);
static HOOK_TAB_DOWN: AtomicBool = AtomicBool::new(false);
static HOOK_SPACE_DOWN: AtomicBool = AtomicBool::new(false);
static HOOK_STARTED: AtomicBool = AtomicBool::new(false);
/// F8：呼出/收起「出装跟随」浮窗（边沿触发，消费一次置回 false）
static HOOK_BUILD_TOGGLE: AtomicBool = AtomicBool::new(false);
static HOOK_F8_DOWN: AtomicBool = AtomicBool::new(false);
/// 商店开关（evtOpenShop，默认 P）：按下沿触发，用来让出装面板跟着商店一起出现/收起
static HOOK_SHOP_VK: AtomicI32 = AtomicI32::new(0x50);
static HOOK_SHOP_TOGGLE: AtomicBool = AtomicBool::new(false);
static HOOK_SHOP_DOWN: AtomicBool = AtomicBool::new(false);
/// Esc：商店被 Esc 关掉时同步收起出装面板
static HOOK_BUILD_CLOSE: AtomicBool = AtomicBool::new(false);
static HOOK_ESC_DOWN: AtomicBool = AtomicBool::new(false);
/// 当前对局窗口句柄（由主循环在确认进入局内后写入；0 表示当前不在对局）
static GAME_HWND: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
/// 详细战况框（Tab+Space）当前是否可见；前端轮询用，避免隐藏 WebView 漏事件后停在白屏
static TACTICS_VISIBLE: AtomicBool = AtomicBool::new(false);
/// 出装跟随浮窗是否可见；前端轮询用，避免隐藏 WebView 漏事件后停在「同步中」
static BUILD_VISIBLE: AtomicBool = AtomicBool::new(false);

/// 供前端轮询：详细战况框当前是否应显示（只读原子量，不碰窗口）
pub fn tactics_visible() -> bool {
    TACTICS_VISIBLE.load(Ordering::Relaxed)
}

/// 供前端轮询：出装跟随浮窗当前是否可见
pub fn build_visible() -> bool {
    BUILD_VISIBLE.load(Ordering::Relaxed)
}

fn game_in_foreground() -> bool {
    let game = GAME_HWND.load(Ordering::Relaxed);
    game != 0 && unsafe { GetForegroundWindow().0 as usize == game }
}

// 用户在软件里配置的键位。总开关关掉后钩子直接放行，不读取任何状态。
static HOTKEYS_ENABLED: AtomicBool = AtomicBool::new(true);
/// 0 = 跟随游戏内计分板键（默认 Tab），>0 = 用户指定的 VK
static USER_SCOREBOARD_VK: AtomicI32 = AtomicI32::new(0);
static USER_DETAIL_VK: AtomicI32 = AtomicI32::new(0x20);
static USER_BUILD_VK: AtomicI32 = AtomicI32::new(0x77);

/// 由前端设置页调用。只改原子状态，不注入按键、不改游戏配置。
pub fn set_hotkeys(enabled: bool, scoreboard_vk: i32, detail_vk: i32, build_vk: i32) {
    HOTKEYS_ENABLED.store(enabled, Ordering::Relaxed);
    USER_SCOREBOARD_VK.store(scoreboard_vk.clamp(0, 255), Ordering::Relaxed);
    USER_DETAIL_VK.store(detail_vk.clamp(1, 255), Ordering::Relaxed);
    USER_BUILD_VK.store(build_vk.clamp(1, 255), Ordering::Relaxed);
    // 改键时清掉按住状态，避免上一次的 Tab / Space 残留到新键位上
    HOOK_TAB_DOWN.store(false, Ordering::Relaxed);
    HOOK_SPACE_DOWN.store(false, Ordering::Relaxed);
    HOOK_F8_DOWN.store(false, Ordering::Relaxed);
    HOOK_SHOP_DOWN.store(false, Ordering::Relaxed);
    HOOK_ESC_DOWN.store(false, Ordering::Relaxed);
    HOOK_BUILD_TOGGLE.store(false, Ordering::Relaxed);
    HOOK_SHOP_TOGGLE.store(false, Ordering::Relaxed);
    HOOK_BUILD_CLOSE.store(false, Ordering::Relaxed);
    crate::game_ui::diag(
        "keys",
        &format!(
            "hotkeys updated enabled={enabled} scoreboard=0x{:X} detail=0x{:X} build=0x{:X}",
            USER_SCOREBOARD_VK.load(Ordering::Relaxed),
            USER_DETAIL_VK.load(Ordering::Relaxed),
            USER_BUILD_VK.load(Ordering::Relaxed)
        ),
    );
}

/// 关闭快捷键或离开对局时，把两个局内面板直接收掉
pub fn hide_panels(app: &tauri::AppHandle) {
    TACTICS_VISIBLE.store(false, Ordering::Relaxed);
    BUILD_VISIBLE.store(false, Ordering::Relaxed);
    push_tab_state(app, &crate::game_ui::GameUiPrefs::default(), false, false);
    let app2 = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Some(win) = app2.get_webview_window("tactics-overlay") {
            if let Ok(hwnd) = win.hwnd() {
                hide_hwnd(hwnd);
            }
            let _ = app2.emit_to(
                "tactics-overlay",
                "riftkit://tactics-show",
                serde_json::json!({ "show": false, "detail": false }),
            );
        }
        if let Some(win) = app2.get_webview_window("build-overlay") {
            if let Ok(hwnd) = win.hwnd() {
                hide_hwnd(hwnd);
            }
            let _ = app2.emit_to("build-overlay", "riftkit://build-show", serde_json::json!({ "show": false }));
        }
    });
}

unsafe extern "system" fn keyboard_hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && !HOTKEYS_ENABLED.load(Ordering::Relaxed) {
        return CallNextHookEx(None, code, wparam, lparam);
    }
    if code >= 0 {
        let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
        let vk = kb.vkCode as i32;
        let msg = wparam.0 as u32;
        let down = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
        let up = msg == WM_KEYUP || msg == WM_SYSKEYUP;
        if vk == HOOK_VK.load(Ordering::Relaxed) {
            if down {
                HOOK_TAB_DOWN.store(true, Ordering::Relaxed);
            } else if up {
                HOOK_TAB_DOWN.store(false, Ordering::Relaxed);
            }
        } else if vk == USER_DETAIL_VK.load(Ordering::Relaxed) {
            if down {
                HOOK_SPACE_DOWN.store(true, Ordering::Relaxed);
            } else if up {
                HOOK_SPACE_DOWN.store(false, Ordering::Relaxed);
            }
        } else if vk == USER_BUILD_VK.load(Ordering::Relaxed) {
            // 出装跟随面板开关。长按的自动重复不能反复切换，所以只在按下沿记一次
            if down {
                if !HOOK_F8_DOWN.swap(true, Ordering::Relaxed) {
                    HOOK_BUILD_TOGGLE.store(true, Ordering::Relaxed);
                }
            } else if up {
                HOOK_F8_DOWN.store(false, Ordering::Relaxed);
            }
        } else if vk == HOOK_SHOP_VK.load(Ordering::Relaxed) {
            // 商店开关（默认 P）：按一下开商店/关商店，出装面板同步出现/收起
            if down {
                if !HOOK_SHOP_DOWN.swap(true, Ordering::Relaxed) {
                    HOOK_SHOP_TOGGLE.store(true, Ordering::Relaxed);
                }
            } else if up {
                HOOK_SHOP_DOWN.store(false, Ordering::Relaxed);
            }
        } else if vk == 0x1B {
            // Esc 关闭商店时，出装面板跟着收起
            if down {
                if !HOOK_ESC_DOWN.swap(true, Ordering::Relaxed) {
                    HOOK_BUILD_CLOSE.store(true, Ordering::Relaxed);
                }
            } else if up {
                HOOK_ESC_DOWN.store(false, Ordering::Relaxed);
            }
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

fn ensure_key_hook() {
    if HOOK_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    let spawned = std::thread::Builder::new()
        .name("hud-key-hook".into())
        .spawn(|| unsafe {
            // 先强制创建本线程的消息队列：低级钩子要靠它接收按键消息
            let mut boot = MSG::default();
            let _ = PeekMessageW(&mut boot, None, 0, 0, PM_NOREMOVE);
            let hmod = GetModuleHandleW(None).ok().map(|m| windows::Win32::Foundation::HINSTANCE(m.0));
            let hook = match SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_hook), hmod, 0) {
                Ok(h) => h,
                Err(e) => {
                    crate::game_ui::diag("hook", &format!("SetWindowsHookExW failed: {e}"));
                    HOOK_STARTED.store(false, Ordering::SeqCst);
                    return;
                }
            };
            crate::game_ui::diag("hook", "WH_KEYBOARD_LL installed");
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {}
            let _ = UnhookWindowsHookEx(hook);
        });
    if spawned.is_err() {
        HOOK_STARTED.store(false, Ordering::SeqCst);
    }
}

/// Tab+Space 的「战况分析」长框：紧贴官方计分板下沿、与计分板同宽，像计分板的下半截。
/// 按住 Tab 的轻量文字注释不由窗口渲染，而是原生分层文字（present_hud kind="tab"）。
fn place_tactics(app: &tauri::AppHandle, f: &Frame, visible: bool, detail: bool) {
    let app2 = app.clone();
    let (x, y, w, h) = (f.x, f.y, f.width, f.height);
    let _ = app.run_on_main_thread(move || {
        let Some(win) = app2.get_webview_window("tactics-overlay") else {
            return;
        };
        let Ok(hwnd) = win.hwnd() else {
            return;
        };
        if !visible || !detail {
            TACTICS_VISIBLE.store(false, Ordering::Relaxed);
            hide_hwnd(hwnd);
            let _ = app2.emit_to(
                "tactics-overlay",
                "riftkit://tactics-show",
                serde_json::json!({ "show": false, "detail": false }),
            );
            return;
        }
        TACTICS_VISIBLE.store(true, Ordering::Relaxed);
        // 紧贴官方计分板下沿、比计分板略窄（0.965H），高度收到 0.21H，落在底部英雄/技能栏上方
        let hh = h as f64;
        let pw = (hh * 0.965).round() as i32;
        let px = x + (w - pw) / 2;
        let py = y + (hh * 0.645).round() as i32 - 2;
        let ph = (hh * 0.21).max(220.0).round() as i32;
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                px,
                py,
                pw,
                ph,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
        let _ = app2.emit_to(
            "tactics-overlay",
            "riftkit://tactics-show",
            serde_json::json!({ "show": true, "detail": true }),
        );
    });
}

/// 把 Tab 状态（按住/详细/计分板镜像）推给常驻的 augment-overlay 窗口：
/// 它负责画 Tab 文字注释，不依赖弹出窗口。
fn push_tab_state(app: &tauri::AppHandle, prefs: &crate::game_ui::GameUiPrefs, held: bool, detail: bool) {
    let _ = app.emit_to(
        "augment-overlay",
        "riftkit://tab-state",
        serde_json::json!({
            "held": held,
            "detail": detail,
            "scale": prefs.clamped_scale(),
            "mirrored": prefs.mirrored,
        }),
    );
}

/// 出装跟随浮窗：摆在计分板正上方的空区（水平居中、顶部时间条下方），
/// 不压英雄/技能栏、不压小地图，也不和商店面板抢位置；尺寸按系统缩放保证可读。
fn place_build_panel(app: &tauri::AppHandle, f: &Frame, visible: bool) {
    let app2 = app.clone();
    let (x, y, w, h) = (f.x, f.y, f.width, f.height);
    let _ = app.run_on_main_thread(move || {
        let Some(win) = app2.get_webview_window("build-overlay") else {
            return;
        };
        let Ok(hwnd) = win.hwnd() else {
            return;
        };
        if !visible {
            BUILD_VISIBLE.store(false, Ordering::Relaxed);
            hide_hwnd(hwnd);
            let _ = app2.emit_to(
                "build-overlay",
                "riftkit://build-show",
                serde_json::json!({ "show": false }),
            );
            return;
        }
        let scale = win.scale_factor().unwrap_or(1.0);
        // 设计稿 320×136；按对局窗口宽度的 13.5% 取宽，最小 300 逻辑像素
        let pw = ((w as f64) * 0.135).max(300.0 * scale).round() as i32;
        let ph = ((pw as f64) * (136.0 / 320.0)).round() as i32;
        let px = x + (w - pw) / 2;
        let py = y + ((h as f64) * 0.066).round() as i32;
        BUILD_VISIBLE.store(true, Ordering::Relaxed);
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                px,
                py,
                pw,
                ph,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
        let _ = app2.emit_to(
            "build-overlay",
            "riftkit://build-show",
            serde_json::json!({ "show": true }),
        );
    });
}

pub fn foreground(draft: bool) -> Option<[i32; 4]> {
    unsafe {
        let hwnd = GetForegroundWindow();
        let mut pid = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0
            || !crate::game::probe_win32_processes()
                .iter()
                .any(|(id, name)| {
                    *id == pid
                        && if draft {
                            name.eq_ignore_ascii_case("LeagueClientUx.exe")
                                || name.eq_ignore_ascii_case("LeagueClientUxRender.exe")
                        } else {
                            name.eq_ignore_ascii_case("League of Legends.exe")
                        }
                })
        {
            return None;
        }
        let mut rect = RECT::default();
        let mut origin = POINT::default();
        GetClientRect(hwnd, &mut rect).ok()?;
        if !ClientToScreen(hwnd, &mut origin).as_bool() || rect.right < 640 || rect.bottom < 400 {
            return None;
        }
        Some([origin.x, origin.y, rect.right, rect.bottom])
    }
}

// 仅对选人客户端可见的五个头像做命中测试，不接管原生点击。
fn portrait_at([x, y, w, h]: [i32; 4], point: POINT) -> Option<u8> {
    let px = (point.x - x) as f64 / w as f64;
    let py = (point.y - y) as f64 / h as f64;
    (0..5)
        .find(|i| {
            let dy = py - (0.192 + f64::from(*i) * 0.108);
            ((px - 0.064) * w as f64 / h as f64).powi(2) + dy.powi(2) <= 0.036_f64.powi(2)
        })
        .map(|i| i + 1)
}

#[test]
fn only_hit_visible_portraits() {
    let bounds = [490, 373, 2400, 1350];
    assert_eq!(portrait_at(bounds, POINT { x: 645, y: 632 }), Some(1));
    assert_eq!(portrait_at(bounds, POINT { x: 645, y: 1219 }), Some(5));
    assert_eq!(portrait_at(bounds, POINT { x: 645, y: 1393 }), None);
    assert_eq!(portrait_at(bounds, POINT { x: 550, y: 632 }), None);
}

/// 独立的局内热键轮询任务（约 16ms 一次）。
///
/// 之前热键轮询塞在主循环里，被每 1.1 秒一次的 live-game 网络请求阻塞，且只在
/// 短暂的 224ms 窗口里读键；按住 Tab 很容易正好落在请求等待里而完全没反应。
/// 现在独立成任务：读键不再依赖网络请求，也不再用上一轮的窗口句柄做前台校验。
fn spawn_hotkey_task(app: tauri::AppHandle, service: Arc<GameStateService>) {
    tauri::async_runtime::spawn(async move {
        use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
        let mut tab_held = false;
        let mut tab_detail = false;
        let mut prev_space = false;
        let mut build_open = false;
        let mut prev_build_down = false;
        let mut prev_shop_down = false;
        let mut prev_esc_down = false;
        let mut last_frame: Option<Frame> = None;
        let mut poll_logged: u64 = 0;

        while !service.is_stopped() {
            tokio::time::sleep(Duration::from_millis(16)).await;
            let current = ACTIVE.lock().ok().and_then(|g| g.clone());
            let Some(f) = current.filter(|f| f.tab && !f.draft && game_in_foreground()) else {
                if tab_held || tab_detail {
                    tab_held = false;
                    tab_detail = false;
                    prev_space = false;
                    push_tab_state(&app, &crate::game_ui::GameUiPrefs::default(), false, false);
                    if let Some(lf) = last_frame.as_ref() {
                        place_tactics(&app, lf, false, false);
                    }
                }
                if build_open {
                    build_open = false;
                    if let Some(lf) = last_frame.as_ref() {
                        place_build_panel(&app, lf, false);
                    }
                }
                last_frame = None;
                // 失焦/离开对局时清掉按住状态，避免切回来时卡在按下
                HOOK_TAB_DOWN.store(false, Ordering::Relaxed);
                HOOK_SPACE_DOWN.store(false, Ordering::Relaxed);
                HOOK_F8_DOWN.store(false, Ordering::Relaxed);
                HOOK_SHOP_DOWN.store(false, Ordering::Relaxed);
                HOOK_ESC_DOWN.store(false, Ordering::Relaxed);
                prev_build_down = false;
                prev_shop_down = false;
                prev_esc_down = false;
                poll_logged = 0;
                continue;
            };

            let prefs = service
                .snapshot()
                .status
                .install_path
                .as_deref()
                .map(|p| crate::game_ui::load_prefs_cached(std::path::Path::new(p)))
                .unwrap_or_default();
            // 自定义键优先；默认 0 表示继续跟随玩家自己的游戏计分板键
            let custom = USER_SCOREBOARD_VK.load(Ordering::Relaxed);
            let vk = if custom > 0 { custom } else { prefs.scoreboard_vk() };
            let shop_vk = prefs.shop_vk();
            let detail_vk = USER_DETAIL_VK.load(Ordering::Relaxed);
            let build_vk = USER_BUILD_VK.load(Ordering::Relaxed);
            HOOK_VK.store(vk, Ordering::Relaxed);
            HOOK_SHOP_VK.store(shop_vk, Ordering::Relaxed);
            if poll_logged != f.epoch {
                poll_logged = f.epoch;
                crate::game_ui::diag(
                    "keys",
                    &format!(
                        "polling epoch={} vk=0x{vk:X} detail=0x{detail_vk:X} build=0x{build_vk:X} client={}",
                        f.epoch,
                        GAME_HWND.load(Ordering::Relaxed)
                    ),
                );
            }

            // 低级钩子为主，GetAsyncKeyState 兜底（游戏非管理员时也能读）
            let held = HOOK_TAB_DOWN.load(Ordering::Relaxed) || unsafe { GetAsyncKeyState(vk) < 0 };
            let space = HOOK_SPACE_DOWN.load(Ordering::Relaxed) || unsafe { GetAsyncKeyState(detail_vk) < 0 };
            let mut changed = false;
            if held != tab_held {
                tab_held = held;
                if !held {
                    tab_detail = false;
                }
                changed = true;
            }
            if tab_held && space && !prev_space {
                tab_detail = !tab_detail;
                changed = true;
            }
            prev_space = space;
            if changed {
                crate::game_ui::diag(
                    "keys",
                    &format!("held={tab_held} detail={tab_detail} vk=0x{vk:X}"),
                );
                push_tab_state(&app, &prefs, tab_held, tab_detail);
                // 只有 Tab+Space 才显示长框；按住 Tab 只画文字注释（不弹窗口）
                place_tactics(&app, &f, tab_held && tab_detail, tab_detail);
            }

            // F8 出装跟随开关
            let build_down = HOOK_F8_DOWN.load(Ordering::Relaxed) || unsafe { GetAsyncKeyState(build_vk) < 0 };
            if build_down && !prev_build_down {
                build_open = !build_open;
                crate::game_ui::diag("keys", &format!("build panel toggled open={build_open}"));
                place_build_panel(&app, &f, build_open);
            }
            prev_build_down = build_down;

            // 商店开关：开商店弹出出装跟随，再按一次收起
            let shop_down = HOOK_SHOP_DOWN.load(Ordering::Relaxed) || unsafe { GetAsyncKeyState(shop_vk) < 0 };
            if shop_down && !prev_shop_down {
                build_open = !build_open;
                crate::game_ui::diag("keys", &format!("shop toggled -> build panel open={build_open}"));
                place_build_panel(&app, &f, build_open);
            }
            prev_shop_down = shop_down;

            // Esc 收起出装跟随
            let esc_down = HOOK_ESC_DOWN.load(Ordering::Relaxed) || unsafe { GetAsyncKeyState(0x1B) < 0 };
            if esc_down && !prev_esc_down && build_open {
                build_open = false;
                crate::game_ui::diag("keys", "esc -> build panel closed");
                place_build_panel(&app, &f, false);
            }
            prev_esc_down = esc_down;

            HOOK_BUILD_TOGGLE.store(false, Ordering::Relaxed);
            HOOK_SHOP_TOGGLE.store(false, Ordering::Relaxed);
            HOOK_BUILD_CLOSE.store(false, Ordering::Relaxed);
            last_frame = Some(f);
        }
    });
}

pub fn track(
    app: tauri::AppHandle,
    service: Arc<GameStateService>,
    rules: Arc<tokio::sync::RwLock<AutomationRulesConfig>>,
    lcu: Arc<LcuService>,
) {
    tauri::async_runtime::spawn(async move {
        let mut last: Option<Frame> = None;
        let mut pressed = false;
        let mut client = 0usize;
        let mut active = false;
        let mut ticks = 0;
        let mut epoch = 0;
        crate::game_ui::diag("track", "hud track started");
        ensure_key_hook();
        spawn_hotkey_task(app.clone(), service.clone());
        let mut live_at: Option<Instant> = None;
        while !service.is_stopped() {
            if let Some(f) = last.as_ref().filter(|f| f.draft && f.team) {
                use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
                for _ in 0..10 {
                    tokio::time::sleep(Duration::from_millis(22)).await;
                    unsafe {
                        if GetForegroundWindow().0 as usize != client {
                            break;
                        }
                        let mut pos = POINT::default();
                        if GetCursorPos(&mut pos).is_err() {
                            continue;
                        }
                        let Some(floor) = portrait_at([f.x, f.y, f.width, f.height], pos) else {
                            pressed = false;
                            continue;
                        };
                        let down = GetAsyncKeyState(i32::from(VK_LBUTTON.0)) < 0;
                        if down
                            && !pressed
                            && service.snapshot().status.phase == ClientPhase::ChampSelect
                            && foreground(true) == Some([f.x, f.y, f.width, f.height])
                        {
                            let _ = app.emit_to("augment-overlay", "riftkit://portrait", floor);
                        }
                        pressed = down;
                    }
                }
            } else {
                pressed = false;
                tokio::time::sleep(Duration::from_millis(if active { 120 } else { 400 })).await;
            }
            let snapshot = service.snapshot();
            let state = snapshot.status;
            let draft = state.phase == ClientPhase::ChampSelect;
            let playing = draft || matches!(state.phase, ClientPhase::InGame);
            if !playing && !active {
                continue;
            }
            let Some(win) = app.get_webview_window("augment-overlay") else {
                if last.take().is_some() {
                    *ACTIVE.lock().unwrap() = None;
                    dismiss(&app);
                }
                continue;
            };
            let cfg = rules.read().await;
            let team = draft && cfg.team_hud;
            let in_game = matches!(state.phase, ClientPhase::InGame);
            let scan = cfg.haidou_hud
                && (draft || in_game)
                && state.current_queue_id == Some(2400);
            drop(cfg);
            client = unsafe { GetForegroundWindow().0 as usize };
            let mut frame = if playing && (team || scan || in_game) {
                foreground(draft).map(|[x, y, width, height]| Frame {
                    x,
                    y,
                    width,
                    height,
                    team,
                    scan,
                    draft,
                    tab: in_game,
                    champion: state.current_champion_id,
                    generation: snapshot.session_id,
                    lobby: state.lobby_session_id,
                    match_id: state.match_session_id,
                    epoch,
                })
            } else {
                None
            };
            if frame.as_ref().is_some_and(|f| f.tab && !f.draft) {
                GAME_HWND.store(client, Ordering::Relaxed);
            } else {
                GAME_HWND.store(0, Ordering::Relaxed);
            }

            if frame != last || active != playing {
                crate::game_ui::diag(
                    "frame",
                    &format!(
                        "epoch={} -> {:?}",
                        epoch + 1,
                        frame.as_ref().map(|f| (f.draft, f.tab, f.scan, f.x, f.y, f.width, f.height))
                    ),
                );
                epoch += 1;
                if let Some(f) = &mut frame {
                    f.epoch = epoch;
                }
                *ACTIVE.lock().unwrap() = frame.clone();
                *CARDS_AT.lock().unwrap() = None;
                dismiss(&app);
                ticks = 0;
            }
            // OCR 超时、WebView 挂起也不让上一轮评级一直覆盖游戏。
            let expired = {
                let mut stamp = CARDS_AT.lock().unwrap();
                if stamp.is_some_and(|t| t.elapsed() > Duration::from_millis(2200)) {
                    *stamp = None;
                    true
                } else {
                    false
                }
            };
            if expired {
                let _ = app.run_on_main_thread(clear_badges);
            }
            // 预加载对局公开数据：进对局后就开始拉，面板一打开就是现成的，不出现「加载中」
            if in_game && frame.is_some() {
                let due = live_at.map(|t| t.elapsed() >= Duration::from_millis(1100)).unwrap_or(true);
                if due {
                    live_at = Some(Instant::now());
                    match lcu.live_all_game_data().await {
                        Ok(data) => {
                            let _ = app.emit_to("tactics-overlay", "riftkit://live-game", &data);
                            let _ = app.emit_to("build-overlay", "riftkit://live-game", &data);
                        }
                        Err(e) => crate::game_ui::diag("live", &format!("preload err: {e}")),
                    }
                }
            } else if !in_game {
                live_at = None;
            }
            if ticks == 0 {
                let _ = win.emit_to("augment-overlay", "riftkit://hud-frame", &frame);
            }
            ticks = (ticks + 1) % if scan { 3 } else { 5 };
            active = playing;
            last = frame;
        }
        *ACTIVE.lock().unwrap() = None;
        dismiss(&app);
    });
}

#[derive(serde::Deserialize)]
pub struct Label {
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    pixels: String,
}

impl Frame {
    fn accepts(&self, kind: &str, labels: &[Label]) -> bool {
        match kind {
            "clear" => return labels.is_empty(),
            "history" => return self.draft && self.team && labels.is_empty(),
            // team：左侧 5 行队友战绩条 + 顶部备战席每个头像的「档位角标 + 小胜率」两个 label（最多 10×2=20），合计上限 25
            "team" if self.draft && self.team && (1..=25).contains(&labels.len()) => {}
            "cards" if self.scan && (2..=3).contains(&labels.len()) => {}
            // tab：局内按住计分板键时，贴在官方计分板左右外侧的胶囊
            "tab" if !self.draft && self.tab && (1..=10).contains(&labels.len()) => {}
            _ => return false,
        }
        labels.iter().all(|l| {
            let base = l.w > 0
                && l.h > 0
                && l.w <= 1100
                && l.h <= 108
                && l.x >= 0
                && l.y >= 0
                && l.x <= self.width - l.w
                && l.y <= self.height - l.h
                && l.pixels.len() <= 4 * (l.w * l.h * 4 + 2) as usize / 3;
            if !base {
                return false;
            }
            match kind {
                "team" => {
                    let team_ok = l.x >= self.width / 16
                        && l.x + l.w <= self.width * 3 / 8
                        && l.h <= self.height / 20
                        && l.y >= self.height / 6
                        && l.y + l.h <= self.height * 7 / 10;
                    let bench_ok = l.y + l.h <= self.height * 18 / 100
                        && l.x >= self.width / 8
                        && l.x + l.w <= self.width * 7 / 8
                        && l.w <= self.width / 10
                        && l.h <= self.height / 20;
                    team_ok || bench_ok
                }
                "tab" => {
                    l.y >= self.height / 6
                        && l.y + l.h <= self.height * 5 / 6
                        && l.h <= self.height / 16
                        && l.w <= self.height / 2
                }
                _ => l.w <= self.width / 4 && l.h <= self.height / 10 && l.y >= self.height / 4,
            }
        })
    }
}

// 使用独立小位图，既没有跨行的矩形底板，也不依赖 WebView 透明合成或窗口裁剪。
fn bitmap_window(frame: &Frame, l: &Label) -> windows::core::Result<HWND> {
    let mut data = STANDARD
        .decode(&l.pixels)
        .map_err(|_| windows::core::Error::from(windows::Win32::Foundation::E_INVALIDARG))?;
    if data.len() != (l.w * l.h * 4) as usize {
        return Err(windows::Win32::Foundation::E_INVALIDARG.into());
    }
    for px in data.chunks_exact_mut(4) {
        px.swap(0, 2);
        let alpha = px[3] as u16;
        for ch in &mut px[..3] {
            *ch = ((*ch as u16 * alpha + 127) / 255) as u8;
        }
    }
    let info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: l.w,
            biHeight: -l.h,
            biPlanes: 1,
            biBitCount: 32,
            ..Default::default()
        },
        ..Default::default()
    };
    let size = SIZE { cx: l.w, cy: l.h };
    let pos = POINT {
        x: frame.x + l.x,
        y: frame.y + l.y,
    };
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        SourceConstantAlpha: 255,
        AlphaFormat: AC_SRC_ALPHA as u8,
    };
    unsafe {
        let mut bits = std::ptr::null_mut();
        let bitmap = CreateDIBSection(None, &info, DIB_RGB_COLORS, &mut bits, None, 0)?;
        let dc = CreateCompatibleDC(None);
        if dc.is_invalid() || bits.is_null() {
            let _ = DeleteObject(bitmap.into());
            if !dc.is_invalid() {
                let _ = DeleteDC(dc);
            }
            return Err(windows::core::Error::from_thread());
        }
        std::ptr::copy_nonoverlapping(data.as_ptr(), bits.cast(), data.len());
        let prev = SelectObject(dc, bitmap.into());
        let result = CreateWindowExW(
            WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW,
            windows::core::w!("STATIC"),
            windows::core::w!("RiftKit HUD"),
            WS_POPUP,
            pos.x,
            pos.y,
            l.w,
            l.h,
            None,
            None,
            None,
            None,
        )
        .and_then(|hwnd| {
            let drawn = UpdateLayeredWindow(
                hwnd,
                None,
                Some(&pos),
                Some(&size),
                Some(dc),
                Some(&POINT::default()),
                COLORREF(0),
                Some(&blend),
                ULW_ALPHA,
            );
            if drawn.is_err() {
                let _ = DestroyWindow(hwnd);
            }
            drawn.map(|_| hwnd)
        });
        SelectObject(dc, prev);
        let _ = DeleteObject(bitmap.into());
        let _ = DeleteDC(dc);
        result
    }
}

pub fn present(
    win: WebviewWindow,
    epoch: u64,
    kind: String,
    labels: Vec<Label>,
) -> Result<(), String> {
    if win.label() != "augment-overlay" {
        return Ok(());
    }
    let app = win.app_handle().clone();
    app.run_on_main_thread(move || {
        let Some(f) = ACTIVE.lock().unwrap().clone().filter(|f| f.epoch == epoch) else {
            return;
        };
        let snapshot = win.state::<crate::AppRuntime>().state.snapshot();
        let expected = if f.draft {
            ClientPhase::ChampSelect
        } else {
            ClientPhase::InGame
        };
        let bounds = [f.x, f.y, f.width, f.height];
        let reject = if snapshot.session_id != f.generation {
            Some("session")
        } else if snapshot.status.phase != expected {
            Some("phase")
        } else if foreground(f.draft) != Some(bounds) {
            Some("foreground")
        } else if kind == "cards" && snapshot.status.current_queue_id != Some(2400) {
            Some("queue")
        } else {
            None
        };
        if let Some(reason) = reject {
            crate::game_ui::diag(
                "present",
                &format!("reject kind={kind} epoch={epoch} reason={reason} draft={} tab={}", f.draft, f.tab),
            );
            clear_badges();
            hide_history(&win);
            return;
        }
        if kind == "renew" && f.scan {
            let mut stamp = CARDS_AT.lock().unwrap();
            if stamp.is_some() {
                *stamp = Some(Instant::now());
            }
            return;
        }
        *CARDS_AT.lock().unwrap() = None;
        clear_badges();
        hide_history(&win);
        let accepted = f.accepts(&kind, &labels);
        crate::game_ui::diag(
            "present",
            &format!(
                "kind={kind} n={} accepted={accepted} draft={} tab={} scan={}",
                labels.len(),
                f.draft,
                f.tab,
                f.scan
            ),
        );
        if !accepted {
            return;
        }
        if kind == "history" {
            if let Ok(hwnd) = win.hwnd() {
                let w = (f.width * 58 / 100).min(1500);
                let h = (f.height * 70 / 100).min(1050);
                unsafe {
                    let _ = SetWindowPos(
                        hwnd,
                        Some(HWND_TOPMOST),
                        f.x + (f.width - w) / 2,
                        f.y + (f.height - h) / 2,
                        w,
                        h,
                        SWP_NOACTIVATE | SWP_SHOWWINDOW,
                    );
                }
            }
            return;
        }
        for label in labels {
            let Ok(hwnd) = bitmap_window(&f, &label) else {
                clear_badges();
                return;
            };
            BADGES.with(|v| v.borrow_mut().push(hwnd));
            if unsafe {
                SetWindowPos(
                    hwnd,
                    Some(HWND_TOPMOST),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
                )
            }
            .is_err()
            {
                clear_badges();
                return;
            }
        }
        if kind == "cards" {
            *CARDS_AT.lock().unwrap() = Some(Instant::now());
        }
    })
    .map_err(|e| e.to_string())
}

#[test]
fn no_draft_badges_in_game() {
    let mut f = Frame {
        x: 0,
        y: 0,
        width: 2400,
        height: 1350,
        team: true,
        draft: true,
        scan: false,
        tab: false,
        champion: None,
        epoch: 1,
        generation: 1,
        lobby: None,
        match_id: None,
    };
    let mut rows: Vec<_> = (0..5)
        .map(|i| Label {
            x: 243,
            y: 296 + i * 146,
            w: 310,
            h: 29,
            pixels: String::new(),
        })
        .collect();
    assert!(f.accepts("team", &rows));
    assert!(f.accepts("history", &[]));
    assert!(!f.accepts("team", &[]));
    rows[0].h = 622;
    assert!(!f.accepts("team", &rows));
    rows[0].h = 29;
    f.draft = false;
    assert!(!f.accepts("team", &rows));
    assert!(!f.accepts("history", &[]));
    assert!(!f.accepts("cards", &rows[..2]));
    f.scan = true;
    assert!(!f.accepts("cards", &rows[..1]));
    assert!(f.accepts("cards", &rows[1..3]));
}

/// 备战席药丸：顶部安全带内放行，超出 y<=0.18H 或过宽都拒绝
#[test]
fn accepts_bench_badges_only_in_top_band() {
    let mut f = Frame {
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        team: true,
        draft: true,
        scan: false,
        tab: false,
        champion: None,
        epoch: 1,
        generation: 1,
        lobby: None,
        match_id: None,
    };
    let mut bench: Vec<_> = (0..10)
        .map(|i| Label {
            x: 320 + i * 130,
            y: 160,
            w: 120,
            h: 20,
            pixels: String::new(),
        })
        .collect();
    assert!(f.accepts("team", &bench));
    // 压到倒计时条（y+h 超过 0.18H）就拒绝。用靠右的第 6 格，避免落进左侧队友栏区域
    bench[5].y = 190;
    assert!(!f.accepts("team", &bench));
    bench[5].y = 160;
    // 药丸太宽（超过 1/10 屏宽）拒绝
    bench[0].w = 200;
    assert!(!f.accepts("team", &bench));
    bench[0].w = 120;
    // 混合「左侧 5 行战绩条 + 顶部备战席 10 个胜率」共 15 个仍放行
    let mut mixed: Vec<_> = (0..5)
        .map(|i| Label {
            x: 200,
            y: 220 + i * 120,
            w: 250,
            h: 24,
            pixels: String::new(),
        })
        .collect();
    mixed.extend(bench);
    assert!(f.accepts("team", &mixed));
    // 每个备战席头像再加一枚左上角角标（10 个）：共 25 个放行
    let corners: Vec<_> = (0..10)
        .map(|i| Label {
            x: 320 + i * 130,
            y: 82,
            w: 24,
            h: 24,
            pixels: String::new(),
        })
        .collect();
    mixed.extend(corners);
    assert!(f.accepts("team", &mixed));
    // 超过 25 个拒绝
    mixed.push(Label {
        x: 200,
        y: 400,
        w: 250,
        h: 24,
        pixels: String::new(),
    });
    assert!(!f.accepts("team", &mixed));
    // 选人帧不允许 tab 类型
    assert!(!f.accepts("tab", &[Label { x: 100, y: 500, w: 240, h: 26, pixels: String::new() }]));
    // 局内帧：tab 类型放行，但必须落在中段安全带内
    f.draft = false;
    f.team = false;
    f.tab = true;
    let ok: Vec<_> = (0..5)
        .map(|i| Label {
            x: 80,
            y: 300 + i * 62,
            w: 240,
            h: 26,
            pixels: String::new(),
        })
        .collect();
    assert!(f.accepts("tab", &ok));
    let bad = vec![Label { x: 80, y: 20, w: 240, h: 26, pixels: String::new() }];
    assert!(!f.accepts("tab", &bad));
    assert!(!f.accepts("tab", &[]));
}

#[test]
fn native_badge_has_only_its_own_bounds() {
    let f = Frame {
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        team: true,
        draft: true,
        scan: false,
        tab: false,
        champion: None,
        epoch: 1,
        generation: 1,
        lobby: None,
        match_id: None,
    };
    let label = Label {
        x: 200,
        y: 235,
        w: 264,
        h: 24,
        pixels: STANDARD.encode(vec![122u8; 264 * 24 * 4]),
    };
    let hwnd = bitmap_window(&f, &label).unwrap();
    unsafe {
        let mut rect = RECT::default();
        GetWindowRect(hwnd, &mut rect).unwrap();
        assert!(!IsWindowVisible(hwnd).as_bool());
        assert_eq!(
            (rect.left, rect.top, rect.right, rect.bottom),
            (200, 235, 464, 259)
        );
        DestroyWindow(hwnd).unwrap();
    }
}

#[test]
fn native_history_cannot_outlive_draft() {
    unsafe {
        let hwnd = CreateWindowExW(
            WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW,
            windows::core::w!("STATIC"),
            windows::core::w!("RiftKit offscreen test"),
            WS_POPUP,
            -32000,
            -32000,
            1,
            1,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        SetWindowPos(
            hwnd,
            None,
            -32000,
            -32000,
            1,
            1,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        )
        .unwrap();
        assert!(IsWindowVisible(hwnd).as_bool());
        hide_hwnd(hwnd);
        assert!(!IsWindowVisible(hwnd).as_bool());
        DestroyWindow(hwnd).unwrap();
    }
}
