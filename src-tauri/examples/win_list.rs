//! 列出所有可见顶层窗口及其进程名，用来确认大厅窗口到底属于谁。
#[cfg(windows)]
fn main() {
    use std::collections::HashMap;
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible,
    };

    let names: HashMap<u32, String> = shanghao_lol_lib::game::probe_win32_processes()
        .into_iter()
        .collect();

    struct Ctx {
        rows: Vec<(u32, i32, i32, i32, i32)>,
    }
    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut Ctx);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect).is_ok() {
            let w = rect.right - rect.left;
            let h = rect.bottom - rect.top;
            if w > 200 && h > 150 {
                ctx.rows.push((pid, rect.left, rect.top, w, h));
            }
        }
        BOOL(1)
    }
    let mut ctx = Ctx { rows: Vec::new() };
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
    }
    for (pid, x, y, w, h) in ctx.rows {
        let name = names.get(&pid).cloned().unwrap_or_else(|| "?".into());
        println!("pid={pid:<7} {name:<28} x={x:<5} y={y:<5} {w}x{h}");
    }
}

#[cfg(not(windows))]
fn main() {}
