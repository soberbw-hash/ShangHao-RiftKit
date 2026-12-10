//! 安装形态相关的小逻辑：让自更新后的「添加或删除程序」版本号保持一致。
//!
//! 安装版（NSIS，每用户）把程序放在 `%LOCALAPPDATA%\Programs\ShangHao-RiftKit`，
//! 并在 `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\ShangHaoRiftKit`
//! 写入卸载项。辅助进程直接替换 exe 时不会经过安装器，所以这里在启动时
//! 把 `DisplayVersion` 同步成真实运行的版本，避免「程序是 0.6.0、卸载项写 0.5.0」。

use std::path::Path;

pub const INSTALL_DIR_NAME: &str = "ShangHao-RiftKit";
pub const UNINSTALL_KEY: &str =
    r"Software\Microsoft\Windows\CurrentVersion\Uninstall\ShangHaoRiftKit";
pub const APP_REG_KEY: &str = r"Software\ShangHao-RiftKit";

/// 当前程序是否运行在安装目录里（便携版返回 false）。
pub fn install_dir() -> Option<std::path::PathBuf> {
    std::env::var_os("LOCALAPPDATA")
        .map(std::path::PathBuf::from)
        .map(|base| base.join("Programs").join(INSTALL_DIR_NAME))
}

pub fn is_installed_copy(exe: &Path) -> bool {
    let Some(dir) = install_dir() else {
        return false;
    };
    exe.parent()
        .map(|parent| {
            parent
                .to_string_lossy()
                .eq_ignore_ascii_case(&dir.to_string_lossy())
        })
        .unwrap_or(false)
}

/// 把卸载项与安装信息的版本号同步为当前运行版本。失败只记日志，不影响启动。
pub fn sync_installed_version(exe: &Path, version: &str) {
    if !is_installed_copy(exe) {
        return;
    }
    #[cfg(windows)]
    {
        if let Err(e) = write_registry_version(version) {
            eprintln!("[install] 同步卸载项版本失败: {e}");
        }
    }
    #[cfg(not(windows))]
    {
        let _ = version;
    }
}

#[cfg(windows)]
fn write_registry_version(version: &str) -> Result<(), String> {
    use std::ptr;
    use windows_sys::Win32::Foundation::ERROR_SUCCESS;
    use windows_sys::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegSetValueExW, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_SZ,
    };

    let wide = |s: &str| -> Vec<u16> { s.encode_utf16().chain(std::iter::once(0)).collect() };
    let key_path = wide(UNINSTALL_KEY);
    let mut key: windows_sys::Win32::System::Registry::HKEY = ptr::null_mut();
    let mut disposition = 0u32;
    let rc = unsafe {
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            key_path.as_ptr(),
            0,
            ptr::null(),
            0,
            0x0004 | KEY_SET_VALUE, // REG_OPTION_NON_VOLATILE
            ptr::null(),
            &mut key,
            &mut disposition,
        )
    };
    if rc != ERROR_SUCCESS {
        return Err(format!("打开卸载项失败: {rc}"));
    }

    let name = wide("DisplayVersion");
    let data = wide(version);
    let bytes = unsafe {
        std::slice::from_raw_parts(
            data.as_ptr() as *const u8,
            data.len() * std::mem::size_of::<u16>(),
        )
    };
    let rc = unsafe {
        RegSetValueExW(
            key,
            name.as_ptr(),
            0,
            REG_SZ,
            bytes.as_ptr(),
            bytes.len() as u32,
        )
    };
    unsafe {
        RegCloseKey(key);
    }
    if rc != ERROR_SUCCESS {
        return Err(format!("写入 DisplayVersion 失败: {rc}"));
    }
    Ok(())
}
