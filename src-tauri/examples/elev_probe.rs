//! 检查自己与英雄联盟各进程是否以管理员（高完整性）运行，以及前台窗口归属。
#[cfg(windows)]
fn main() {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION};

    unsafe fn elevated(handle: windows_sys::Win32::Foundation::HANDLE) -> Option<u32> {
        let mut token = std::ptr::null_mut();
        if OpenProcessToken(handle, TOKEN_QUERY, &mut token) == 0 {
            return None;
        }
        let mut elev = TOKEN_ELEVATION { TokenIsElevated: 0 };
        let mut len = 0u32;
        let ok = GetTokenInformation(token, TokenElevation, &mut elev as *mut _ as *mut _, std::mem::size_of::<TOKEN_ELEVATION>() as u32, &mut len);
        CloseHandle(token);
        if ok == 0 { None } else { Some(elev.TokenIsElevated) }
    }

    unsafe {
        println!("self elevated = {:?}", elevated(GetCurrentProcess()));
    }
    for (pid, name) in shanghao_lol_lib::game::probe_win32_processes() {
        let n = name.to_ascii_lowercase();
        if n.contains("league of legends") || n.contains("leagueclientux.exe") || n.contains("shanghao") {
            unsafe {
                let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
                if h.is_null() || h == INVALID_HANDLE_VALUE {
                    println!("pid={pid} {name}: OpenProcess failed");
                } else {
                    println!("pid={pid} {name}: elevated={:?}", elevated(h));
                    CloseHandle(h);
                }
            }
        }
    }
}
#[cfg(not(windows))]
fn main() {}
