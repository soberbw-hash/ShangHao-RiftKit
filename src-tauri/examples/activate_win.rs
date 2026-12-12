//! 按 PID 激活窗口到前台。用法：cargo run --example activate_win -- <pid>
#[cfg(windows)]
fn main() {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsWindowVisible, SetForegroundWindow, ShowWindow,
        SW_RESTORE,
    };

    let want_pid: u32 = std::env::args()
        .nth(1)
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);

    struct Ctx {
        want: u32,
        hit: Option<HWND>,
    }
    let mut ctx = Ctx {
        want: want_pid,
        hit: None,
    };

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut Ctx);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == ctx.want {
            ctx.hit = Some(hwnd);
            return BOOL(0); // 停止枚举
        }
        BOOL(1)
    }

    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
        if let Some(hwnd) = ctx.hit {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let ok = SetForegroundWindow(hwnd);
            // 置顶：SetForegroundWindow 常被前台锁定挡住，置顶能确保截图时在最前
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowPos, HWND_TOPMOST, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW,
            };
            let top = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
            println!(
                "activated hwnd={:?} foreground={} topmost={}",
                hwnd,
                ok.as_bool(),
                top.is_ok()
            );
        } else {
            println!("window not found for pid {want_pid}");
        }
    }
}

#[cfg(not(windows))]
fn main() {}
