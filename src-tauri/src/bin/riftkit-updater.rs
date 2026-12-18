//! riftkit-updater.exe — 峡谷工具箱的独立更新辅助进程。
//!
//! 主程序无法覆盖正在运行的自身文件，所以：
//! 1. 主程序把校验过的包暂存到 `%LOCALAPPDATA%\ShangHao-LoL\updates\`
//! 2. 主程序启动本进程，然后退出
//! 3. 本进程等待主进程结束后替换 exe、再次校验、必要时回滚，最后按需重启
//!
//! 参数：
//!   --parent-pid <pid>   等待该进程退出
//!   --source <path>      已签名的暂存安装包（原始 exe）
//!   --target <path>      要替换的可执行文件
//!   --sha256 <hex>       暂存包的摘要，替换前后都要校验
//!   --version <semver>   仅用于日志
//!   --restart            替换成功后启动新程序
//!   --silent             配合 --restart：新程序带 --silent 启动，只驻留托盘
//!   --log <path>         追加日志文件
//!
//! 退出码：0 成功（含「已经是最新，无需替换」）；1 失败（已尽力回滚）。

use sha2::{Digest, Sha256};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

const MAX_WAIT: Duration = Duration::from_secs(120);

struct Args {
    parent_pid: Option<u32>,
    source: PathBuf,
    target: PathBuf,
    sha256: String,
    version: String,
    /// pending-update.json：里面带着通过签名校验的清单原文
    marker: Option<PathBuf>,
    restart: bool,
    silent: bool,
    log: Option<PathBuf>,
}

fn parse_args() -> Result<Args, String> {
    let mut parent_pid = None;
    let mut source = None;
    let mut target = None;
    let mut sha256 = None;
    let mut version = String::new();
    let mut marker = None;
    let mut restart = false;
    let mut silent = false;
    let mut log = None;

    let mut iter = std::env::args().skip(1);
    while let Some(flag) = iter.next() {
        let mut take = |name: &str| iter.next().ok_or_else(|| format!("{name} 缺少参数值"));
        match flag.as_str() {
            "--parent-pid" => {
                parent_pid = Some(
                    take("--parent-pid")?
                        .parse::<u32>()
                        .map_err(|_| "--parent-pid 必须是数字".to_string())?,
                )
            }
            "--source" => source = Some(PathBuf::from(take("--source")?)),
            "--target" => target = Some(PathBuf::from(take("--target")?)),
            "--sha256" => sha256 = Some(take("--sha256")?),
            "--version" => version = take("--version")?,
            "--marker" => marker = Some(PathBuf::from(take("--marker")?)),
            "--log" => log = Some(PathBuf::from(take("--log")?)),
            "--restart" => restart = true,
            "--silent" => silent = true,
            other => return Err(format!("未知参数: {other}")),
        }
    }

    Ok(Args {
        parent_pid,
        source: source.ok_or("缺少 --source")?,
        target: target.ok_or("缺少 --target")?,
        sha256: sha256.ok_or("缺少 --sha256")?.to_ascii_lowercase(),
        version,
        marker,
        restart,
        silent,
        log,
    })
}

struct Logger {
    path: Option<PathBuf>,
}

impl Logger {
    fn new(path: Option<PathBuf>) -> Self {
        if let Some(p) = &path {
            if let Some(dir) = p.parent() {
                let _ = fs::create_dir_all(dir);
            }
        }
        Self { path }
    }

    fn write(&self, message: &str) {
        let stamp = SystemTime::now()
            .duration_since(SystemTime::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let line = format!("[{stamp}] {message}\n");
        eprintln!("{}", line.trim_end());
        if let Some(path) = &self.path {
            if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true).open(path) {
                let _ = file.write_all(line.as_bytes());
            }
        }
    }
}

fn sha256_of(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("读取 {} 失败: {e}", path.display()))?;
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    Ok(hex::encode(hasher.finalize()))
}

#[cfg(windows)]
fn wait_for_parent(pid: u32, logger: &Logger) -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
    use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject};

    const SYNCHRONIZE: u32 = 0x0010_0000;
    const WAIT_TIMEOUT_CODE: u32 = 258;

    // 先按 1 秒步进等：父进程退出后句柄会立即变为已信号
    let started = Instant::now();
    loop {
        let handle = unsafe { OpenProcess(SYNCHRONIZE, 0, pid) };
        if handle.is_null() {
            // 打不开通常意味着进程已经退出
            return true;
        }
        let rc = unsafe { WaitForSingleObject(handle, 1000) };
        unsafe {
            CloseHandle(handle);
        }
        if rc == WAIT_OBJECT_0 {
            return true;
        }
        if rc != WAIT_TIMEOUT_CODE {
            // 句柄无效等情况，无法再可靠等待
            logger.write("等待父进程时遇到异常，继续执行替换");
            return true;
        }
        if started.elapsed() > MAX_WAIT {
            logger.write("等待父进程退出超时，放弃本次更新");
            return false;
        }
    }
}

#[cfg(not(windows))]
fn wait_for_parent(_pid: u32, _logger: &Logger) -> bool {
    true
}

fn marker_path() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .map(|base| base.join("ShangHao-LoL").join("pending-update.json"))
}

/// 只允许替换 RiftKit 自己的主程序，且暂存包必须来自本应用的 updates 目录。
///
/// `pending-update.json` 是本地可改文件，所以不能只信里面的路径：
/// 这里对目标名、目标目录（必须与辅助进程同目录）、暂存目录再做一次约束，
/// 避免被当成任意文件替换器。具体规则在库里统一实现，便于单测覆盖。
fn validate_paths(args: &Args, logger: &Logger) -> bool {
    let helper = match std::env::current_exe() {
        Ok(path) => path,
        Err(e) => {
            logger.write(&format!("无法确定辅助进程自身路径: {e}"));
            return false;
        }
    };
    match shanghao_lol_lib::updater::validate_update_paths(&helper, &args.target, &args.source) {
        Ok(()) => true,
        Err(e) => {
            logger.write(&e);
            false
        }
    }
}

/// 从 pending-update.json 取出清单原文，用内置公钥重新验签。
///
/// 标记文件可以被本地改写，所以「摘要一致」只证明文件没被替换成别的内容；
/// 必须再确认这份清单本身是发布者签过的，才允许替换 exe。
fn verify_marker(args: &Args, logger: &Logger) -> bool {
    let Some(marker) = &args.marker else {
        logger.write("缺少 --marker，无法复核发布者签名，拒绝替换");
        return false;
    };
    let raw = match fs::read(marker) {
        Ok(v) => v,
        Err(e) => {
            logger.write(&format!("读取更新标记失败: {e}"));
            return false;
        }
    };
    let parsed: serde_json::Value = match serde_json::from_slice(&raw) {
        Ok(v) => v,
        Err(e) => {
            logger.write(&format!("更新标记格式错误: {e}"));
            return false;
        }
    };
    let Some(manifest_json) = parsed.get("manifestJson").and_then(|v| v.as_str()) else {
        logger.write("更新标记里没有清单原文，拒绝替换");
        return false;
    };
    let key = match shanghao_lol_lib::updater::default_public_key_bytes() {
        Ok(v) => v,
        Err(e) => {
            logger.write(&format!("内置公钥不可用: {e}"));
            return false;
        }
    };
    match shanghao_lol_lib::updater::verify_pending_manifest(
        manifest_json,
        &args.version,
        &args.sha256,
        &key,
    ) {
        Ok(m) => {
            logger.write(&format!(
                "清单签名复核通过：{}（{} 字节产物 {}）",
                m.version,
                m.artifact_name.len(),
                m.artifact_name
            ));
            true
        }
        Err(e) => {
            logger.write(&format!("清单签名复核失败，拒绝替换：{e}"));
            false
        }
    }
}

fn finish(args: &Args, logger: &Logger) -> i32 {
    if args.sha256.len() != 64 || !args.sha256.chars().all(|c| c.is_ascii_hexdigit()) {
        logger.write("摘要格式非法，拒绝替换");
        return 1;
    }
    // 0. 先做路径约束：不允许替换任意文件
    if !validate_paths(args, logger) {
        return 1;
    }
    // 0.1 复核发布者签名：本地标记文件不可信
    if !verify_marker(args, logger) {
        return 1;
    }

    // 1. 等旧进程真正退出，否则文件仍被映射
    if let Some(pid) = args.parent_pid {
        logger.write(&format!("等待主进程 {pid} 退出"));
        if !wait_for_parent(pid, logger) {
            return 1;
        }
    }

    // 2. 校验暂存包；不一致就什么都不动
    let source_hash = match sha256_of(&args.source) {
        Ok(v) => v,
        Err(e) => {
            logger.write(&e);
            return 1;
        }
    };
    if source_hash != args.sha256 {
        logger.write("暂存包摘要与清单不一致，取消更新（原程序保持不变）");
        return 1;
    }

    // 3. 已经是同一版本（重复触发）：清理暂存后直接成功
    if let Ok(current) = sha256_of(&args.target) {
        if current == args.sha256 {
            logger.write("目标程序已是新版本，跳过替换");
            let _ = fs::remove_file(&args.source);
            if let Some(marker) = marker_path() {
                let _ = fs::remove_file(marker);
            }
            return 0;
        }
    }

    // 4. 备份 → 复制 → 校验；任一步失败都回滚
    let backup = args.target.with_extension("exe.old");
    let _ = fs::remove_file(&backup);
    if let Err(e) = fs::rename(&args.target, &backup) {
        logger.write(&format!("无法让出旧程序: {e}"));
        return 1;
    }
    logger.write(&format!("旧程序已备份到 {}", backup.display()));

    let copy_result = fs::copy(&args.source, &args.target);
    if let Err(e) = copy_result {
        logger.write(&format!("写入新程序失败: {e}，开始回滚"));
        let _ = fs::rename(&backup, &args.target);
        return 1;
    }

    let written = sha256_of(&args.target).unwrap_or_default();
    if written != args.sha256 {
        logger.write("新程序校验失败，回滚到旧版本");
        let _ = fs::remove_file(&args.target);
        let _ = fs::rename(&backup, &args.target);
        return 1;
    }

    logger.write(&format!(
        "已替换为 {}（{}），摘要校验通过",
        args.version,
        args.target.display()
    ));

    // 5. 清理暂存与标记，避免下次启动重复应用
    let _ = fs::remove_file(&args.source);
    if let Some(marker) = marker_path() {
        let _ = fs::remove_file(marker);
    }

    // 6. 按需重启（只有工具箱自己）；静默模式下新进程只驻留托盘
    if args.restart {
        let mut command = std::process::Command::new(&args.target);
        if args.silent {
            command.arg("--silent");
        }
        if let Some(dir) = args.target.parent() {
            command.current_dir(dir);
        }
        let mut result = command.spawn();
        if result.is_err() {
            // 杀软扫描刚写下去的新文件时可能短暂占用，稍等再试一次
            std::thread::sleep(Duration::from_millis(600));
            result = command.spawn();
        }
        match result {
            Ok(child) => logger.write(&format!(
                "已重启峡谷工具箱（pid {}，{}）",
                child.id(),
                if args.silent {
                    "静默到托盘"
                } else {
                    "显示主窗口"
                }
            )),
            Err(e) => logger.write(&format!("重启失败，可手动打开: {e}")),
        }
    }
    0
}

fn main() {
    let args = match parse_args() {
        Ok(v) => v,
        Err(e) => {
            eprintln!("riftkit-updater: {e}");
            std::process::exit(1);
        }
    };
    let logger = Logger::new(args.log.clone());
    logger.write(&format!(
        "开始应用更新 {}：{} → {}",
        args.version,
        args.source.display(),
        args.target.display()
    ));
    std::process::exit(finish(&args, &logger));
}
