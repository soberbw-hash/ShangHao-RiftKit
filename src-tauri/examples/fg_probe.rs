//! 打印当前前台窗口、其进程与客户区矩形，并连续采样 Tab/Space 异步键状态，供局内排障。
#[cfg(windows)]
fn main() {
    use windows::Win32::Foundation::{POINT, RECT};
    use windows::Win32::Graphics::Gdi::{ClientToScreen, GetDC, ReleaseDC};
    use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetClientRect, GetWindowThreadProcessId, GetWindowTextW};

    let names: std::collections::HashMap<u32, String> = shanghao_lol_lib::game::probe_win32_processes().into_iter().collect();
    for i in 0..40 {
        let hwnd = unsafe { GetForegroundWindow() };
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)); }
        let mut title = [0u16; 128];
        let n = unsafe { GetWindowTextW(hwnd, &mut title) };
        let t = String::from_utf16_lossy(&title[..n as usize]);
        let mut rect = RECT::default();
        unsafe { GetClientRect(hwnd, &mut rect).ok(); }
        let mut origin = POINT::default();
        unsafe { ClientToScreen(hwnd, &mut origin).as_bool(); }
        let tab = unsafe { GetAsyncKeyState(0x09) };
        let space = unsafe { GetAsyncKeyState(0x20) };
        println!("[{i}] hwnd={:?} pid={pid} name={} title={t:?} client=({},{},{},{}) tab={tab} space={space}",
            hwnd.0 as usize, names.get(&pid).map(String::as_str).unwrap_or("?"),
            origin.x, origin.y, rect.right, rect.bottom);
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
}
#[cfg(not(windows))]
fn main() {}
