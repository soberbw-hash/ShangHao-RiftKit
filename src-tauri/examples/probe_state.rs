//! 模拟状态服务的一次 refresh_once，验证 UI 拿到的快照。
use shanghao_lol_lib::game::LcuService;
use shanghao_lol_lib::state::GameStateService;
use std::sync::Arc;

fn main() {
    let rt = tokio::runtime::Runtime::new().expect("runtime");
    rt.block_on(async {
        let lcu = Arc::new(LcuService::new());
        let svc = GameStateService::new(lcu);
        println!(
            "初始快照: phase={:?} install={:?}",
            svc.snapshot().status.phase,
            svc.snapshot().status.install_path
        );
        let snap = svc.refresh_once(None).await;
        println!(
            "探测后:   phase={:?} install={:?} summoner={:?}",
            snap.status.phase, snap.status.install_path, snap.status.summoner_name
        );
    });
}
