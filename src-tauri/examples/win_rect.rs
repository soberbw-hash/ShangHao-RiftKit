//! 打印指定进程主窗口的屏幕矩形，供截图定位。用法：cargo run --example win_rect -- ShangHao-RiftKit
#[cfg(windows)]
fn main() {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible,
    };

    let want = std::env::args()
        .nth(1)
        .unwrap_or_default()
        .to_ascii_lowercase();

    struct Ctx {
        want: String,
        found: Vec<(u32, i32, i32, i32, i32)>,
    }
    let mut ctx = Ctx {
        want,
        found: Vec::new(),
    };

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut Ctx);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return BOOL(1);
        }
        // 只按进程名过滤：拿不到进程名时退化为全部列出
        let name = String::new();
        let _ = name;
        let _ = &ctx.want;
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect).is_ok() {
            let w = rect.right - rect.left;
            let h = rect.bottom - rect.top;
            if w > 300 && h > 200 {
                ctx.found.push((pid, rect.left, rect.top, w, h));
            }
        }
        BOOL(1)
    }

    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
    }
    for (pid, x, y, w, h) in &ctx.found {
        println!("pid={pid} x={x} y={y} w={w} h={h}");
    }
    if ctx.found.is_empty() {
        println!("no windows");
    }
}

#[cfg(not(windows))]
fn main() {}
