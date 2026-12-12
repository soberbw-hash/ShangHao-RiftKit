//! 诊断：悬浮窗贴边会选中哪个窗口、算出什么坐标。
#[cfg(windows)]
fn main() {
    use windows::core::BOOL;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible,
    };

    struct Ctx {
        pid: u32,
        best: Option<(i32, i32, i32, i32)>,
        best_area: i64,
    }

    unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut Ctx);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut wpid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut wpid));
        if wpid != ctx.pid {
            return BOOL(1);
        }
        let mut rect = RECT::default();
        if GetWindowRect(hwnd, &mut rect).is_ok() {
            let w = rect.right - rect.left;
            let h = rect.bottom - rect.top;
            let area = i64::from(w) * i64::from(h);
            if w > 400 && h > 300 && area > ctx.best_area {
                ctx.best_area = area;
                ctx.best = Some((rect.left, rect.top, w, h));
            }
        }
        BOOL(1)
    }

    let procs = shanghao_lol_lib::game::probe_win32_processes();
    println!("进程总数 {}", procs.len());
    let wanted: Vec<(u32, String)> = procs
        .into_iter()
        .filter(|(_, name)| {
            let n = name.to_ascii_lowercase();
            // 大厅窗口其实属于 LeagueClientUxRender.exe，只认 LeagueClientUx.exe 会一个窗口都找不到
                n.contains("leagueclientux")
                    || n.contains("league of legends")
                    || n.contains("riotclient")
        })
        .collect();
    println!("命中进程: {:?}", wanted);

    for (pid, name) in &wanted {
        let mut ctx = Ctx {
            pid: *pid,
            best: None,
            best_area: 0,
        };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
        }
        println!("  pid={pid} name={name} rect={:?}", ctx.best);
    }
}

#[cfg(not(windows))]
fn main() {}
