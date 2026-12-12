//! 实机客户端探测：直接跑真实链路，判断「客户端开着却检测不到」到底断在哪。
//!
//! 用法：cargo run --example probe_live --manifest-path src-tauri/Cargo.toml
//! 输出：Win32 进程枚举、命令行凭证、锁文件、最终 phase。

use shanghao_lol_lib::game::probe_client_status;

fn main() {
    println!("=== 实机客户端探测 ===");

    // Win32 直读凭证（对局先知同款路径）
    #[cfg(windows)]
    {
        println!("\n[1] Win32 进程枚举 + 命令行凭证");
        match shanghao_lol_lib::game::probe_win32_cmdline() {
            Some(cred) => println!(
                "    ✓ 读到凭证：port={} token_len={} process={}",
                cred.port,
                cred.password_ephemeral.len(),
                cred.process_name
            ),
            None => println!("    ✗ Win32 直读没拿到凭证"),
        }

        println!("\n[2] 进程枚举（League 相关）");
        for (pid, name) in shanghao_lol_lib::game::probe_win32_processes() {
            if name.to_ascii_lowercase().contains("league") {
                println!("    PID {pid}: {name}");
            }
        }
    }

    println!("\n[3] probe_client_status（基础阶段判定）");
    let status = probe_client_status(None, 1);
    println!("    phase        = {:?}", status.phase);
    println!("    runtime      = {}", status.runtime_source);
    println!("    install_path = {:?}", status.install_path);
    println!("    wegame       = {}", status.wegame_detected);
    println!("    need_admin   = {}", status.need_admin);

    println!("\n[4] probe_live_status（完整链路：凭证 + 5 接口 + gameflow）");
    let rt = tokio::runtime::Runtime::new().expect("tokio runtime");
    rt.block_on(async {
        let lcu = shanghao_lol_lib::game::LcuService::new();
        let live = lcu.probe_live_status(None).await;
        println!("    phase        = {:?}", live.phase);
        println!("    summoner     = {:?}", live.summoner_name);
        println!("    puuid        = {:?}", live.puuid);
        println!("    ranked       = {:?}", live.ranked_tier);
        println!("    patch        = {}", live.patch);
        println!("    need_admin   = {}", live.need_admin);
        println!("    last_error   = {:?}", live.last_error);
    });
}
