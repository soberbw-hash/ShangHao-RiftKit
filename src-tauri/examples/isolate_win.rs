//! 把除目标 PID 外的大窗口最小化，便于截图验证。用法：cargo run --example isolate_win -- <keep_pid>
#[cfg(windows)]
fn main() {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible, ShowWindow,
        SW_MINIMIZE, SW_RESTORE,
    };

    let keep: u32 = std::env::args()
        .nth(1)
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);

    struct Ctx {
        keep: u32,
        minimized: usize,
    }
    let mut ctx = Ctx { keep, minimized: 0 };

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut Ctx);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == ctx.keep {
            return BOOL(1);
        }
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect).is_ok() {
            let w = rect.right - rect.left;
            let h = rect.bottom - rect.top;
            // 只最小化覆盖型大窗口，避免把托盘小窗也收掉
            if w > 800 && h > 500 {
                let _ = ShowWindow(hwnd, SW_MINIMIZE);
                ctx.minimized += 1;
            }
        }
        BOOL(1)
    }

    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
        println!("minimized {} windows, keeping pid {keep}", ctx.minimized);
    }
}

#[cfg(not(windows))]
fn main() {}
