//! 复用预建的 WebView。只显示队伍条和卡片标签的并集，窗口其余部分由系统裁掉。
use crate::{features::AutomationRulesConfig, game::ClientPhase, state::GameStateService};
use std::{sync::Arc, time::Duration};
use tauri::{Emitter, Manager, WebviewWindow};
use windows::Win32::{
    Foundation::{POINT, RECT},
    Graphics::Gdi::{
        ClientToScreen, CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, SetWindowRgn,
        RGN_OR,
    },
    UI::WindowsAndMessaging::{
        GetClientRect, GetCursorPos, GetForegroundWindow, GetWindowThreadProcessId, SetWindowPos,
        HWND_TOPMOST, SWP_NOACTIVATE, SWP_SHOWWINDOW,
    },
};

#[derive(Clone, Copy, PartialEq, serde::Serialize)]
pub struct Frame {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    team: bool,
    scan: bool,
    draft: bool,
    champion: Option<i64>,
    generation: u64,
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

pub fn track(
    app: tauri::AppHandle,
    service: Arc<GameStateService>,
    rules: Arc<tokio::sync::RwLock<AutomationRulesConfig>>,
) {
    tauri::async_runtime::spawn(async move {
        let mut last: Option<Frame> = None;
        let mut pressed = false;
        let mut client = 0usize;
        let mut active = false;
        let mut ticks = 0;
        while !service.is_stopped() {
            if let Some(f) = last.filter(|f| f.draft && f.team) {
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
                tokio::time::sleep(Duration::from_millis(if active { 240 } else { 800 })).await;
            }
            let snapshot = service.snapshot();
            let state = snapshot.status;
            let draft = state.phase == ClientPhase::ChampSelect;
            let playing = draft || matches!(state.phase, ClientPhase::InGame);
            if !playing && !active {
                continue;
            }
            let Some(win) = app.get_webview_window("augment-overlay") else {
                continue;
            };
            let cfg = rules.read().await;
            let team = draft && cfg.team_hud;
            let scan = cfg.haidou_hud
                && (draft || state.phase == ClientPhase::InGame)
                && state.current_queue_id == Some(2400);
            drop(cfg);
            client = unsafe { GetForegroundWindow().0 as usize };
            let frame = if playing && (team || scan) {
                foreground(draft).map(|[x, y, width, height]| Frame {
                    x,
                    y,
                    width,
                    height,
                    team,
                    scan,
                    draft,
                    champion: state.current_champion_id,
                    generation: snapshot.session_id,
                })
            } else {
                None
            };
            if frame != last || active != playing {
                let _ = win.hide();
                if !playing {
                    let _ = win.set_focusable(true);
                    let _ = win.set_ignore_cursor_events(false);
                    let _ = win.set_size(tauri::LogicalSize::new(380.0, 245.0));
                    let _ = win.set_position(tauri::LogicalPosition::new(20.0, 160.0));
                    if let Ok(hwnd) = win.hwnd() {
                        unsafe {
                            SetWindowRgn(hwnd, None, false);
                        }
                    }
                }
                ticks = 0;
            }
            if ticks == 0 || frame != last || active != playing {
                let _ = win.emit_to("augment-overlay", "riftkit://hud-frame", frame);
            }
            ticks = (ticks + 1) % 5;
            active = playing;
            last = frame;
        }
    });
}

pub fn present(
    win: &WebviewWindow,
    draft: bool,
    bounds: [i32; 4],
    boxes: Vec<[i32; 4]>,
) -> Result<(), String> {
    if win.label() != "augment-overlay" || foreground(draft) != Some(bounds) {
        return Ok(());
    }
    let [x, y, width, height] = bounds;
    // HWND 本身只能与提示一样大。即使 WebView2/DWM 后续重置裁剪，也没有全屏表面。
    win.hide().map_err(|e| e.to_string())?;
    let Some([left, top, w, h]) = hud_extent(width, height, &boxes, draft) else {
        return Ok(());
    };
    let interactive = draft
        && (left + w <= width / 4
            || boxes.len() == 1 && left >= width / 5 && left + w <= width - width / 5 && h > 90);
    let local = boxes
        .into_iter()
        .map(|[l, t, r, b]| [l - left, t - top, r - left, b - top])
        .collect();
    win.set_focusable(false).map_err(|e| e.to_string())?;
    win.set_ignore_cursor_events(!interactive)
        .map_err(|e| e.to_string())?;
    let hwnd = win.hwnd().map_err(|e| e.to_string())?;
    unsafe {
        use windows::Win32::UI::WindowsAndMessaging::{GetWindowRect, SWP_NOMOVE, SWP_NOSIZE};
        SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            x + left,
            y + top,
            w,
            h,
            SWP_NOACTIVATE,
        )
        .map_err(|e| e.to_string())?;
        let mut rect = RECT::default();
        GetWindowRect(hwnd, &mut rect).map_err(|e| e.to_string())?;
        if (rect.right - rect.left, rect.bottom - rect.top) != (w, h) {
            return Err("提示窗口尺寸异常，已隐藏".into());
        }
        let region = make_region(w, h, local)?;
        if SetWindowRgn(hwnd, Some(region), true) == 0 {
            let _ = DeleteObject(region.into());
            return Err("无法裁剪局内提示".into());
        }
        if foreground(draft) != Some(bounds) {
            return Ok(());
        }
        SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOSIZE | SWP_NOMOVE,
        )
        .map_err(|e| e.to_string())
    }
}

fn hud_extent(width: i32, height: i32, boxes: &[[i32; 4]], draft: bool) -> Option<[i32; 4]> {
    if boxes.is_empty() || boxes.len() > 5 {
        return None;
    }
    let (mut l, mut t, mut r, mut b) = (width, height, 0, 0);
    for &[x, y, right, bottom] in boxes {
        if x < 0 || y < 0 || right > width || bottom > height || x >= right || y >= bottom {
            return None;
        }
        l = l.min(x);
        t = t.min(y);
        r = r.max(right);
        b = b.max(bottom);
    }
    let (w, h) = (r - l, b - t);
    // 选人时只允许左侧窄条或单个居中的详情面板。局内沿用原面积上限。
    if draft
        && boxes.len() == 1
        && l >= width / 5
        && r <= width - width / 5
        && t >= height / 8
        && b <= height - height / 8
    {
        return Some([l, t, w, h]);
    }
    let small = if draft && r <= width / 4 && w <= width / 5 {
        h <= height * 3 / 5
    } else if boxes.len() == 1 {
        w <= width / 3 && h <= height / 2
    } else {
        h <= height / 6 && w < width
    };
    (small && i64::from(w) * i64::from(h) * 6 <= i64::from(width) * i64::from(height))
        .then_some([l, t, w, h])
}

#[test]
fn bounded_even_if_windows_drops_clipping() {
    assert_eq!(
        hud_extent(1920, 1080, &[[10, 90, 294, 290]], false),
        Some([10, 90, 284, 200])
    );
    assert_eq!(
        hud_extent(
            1920,
            1080,
            &[[440, 420, 610, 452], [1310, 420, 1480, 452]],
            false
        ),
        Some([440, 420, 1040, 32])
    );
    let panel = [[410, 180, 1510, 900]];
    assert!(hud_extent(1920, 1080, &panel, true).is_some());
    assert!(hud_extent(1920, 1080, &panel, false).is_none());
    let rows: Vec<_> = (0..5)
        .map(|i| [80, 230 + i * 115, 430, 255 + i * 115])
        .collect();
    assert!(hud_extent(1920, 1080, &rows, true).is_some());
    assert!(hud_extent(1920, 1080, &rows, false).is_none());
    for bad in [
        vec![[0, 0, 1920, 1080]],
        vec![[1, 1, 80, 60], [1200, 900, 1420, 950]],
        vec![[-1, 20, 100, 200]],
        vec![],
    ] {
        assert!(
            hud_extent(1920, 1080, &bad, false).is_none()
                && hud_extent(1920, 1080, &bad, true).is_none()
        );
    }
}

fn make_region(
    width: i32,
    height: i32,
    boxes: Vec<[i32; 4]>,
) -> Result<windows::Win32::Graphics::Gdi::HRGN, String> {
    unsafe {
        let region = CreateRectRgn(0, 0, 0, 0);
        if region.is_invalid() {
            return Err("无法创建局内显示区域".into());
        }
        for [left, top, right, bottom] in boxes {
            if left < 0
                || top < 0
                || right > width
                || bottom > height
                || right <= left
                || bottom <= top
            {
                continue;
            }
            let part = CreateRoundRectRgn(left, top, right + 1, bottom + 1, 12, 12);
            if !part.is_invalid() {
                CombineRgn(Some(region), Some(region), Some(part), RGN_OR);
                let _ = DeleteObject(part.into());
            }
        }
        Ok(region)
    }
}

#[test]
fn hud_only_covers_labels() {
    use windows::Win32::Graphics::Gdi::PtInRegion;
    let r = make_region(
        1920,
        1080,
        vec![
            [440, 420, 610, 452],
            [875, 420, 1045, 452],
            [1310, 420, 1480, 452],
            [-1, 0, 1920, 1080],
        ],
    )
    .unwrap();
    unsafe {
        assert!(PtInRegion(r, 500, 436).as_bool());
        assert!(PtInRegion(r, 950, 436).as_bool());
        assert!(PtInRegion(r, 1380, 436).as_bool());
        assert!(!PtInRegion(r, 700, 436).as_bool());
        assert!(!PtInRegion(r, 950, 540).as_bool());
        assert!(DeleteObject(r.into()).as_bool());
    }
}
