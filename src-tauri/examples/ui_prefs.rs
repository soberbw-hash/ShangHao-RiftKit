//! 打印从本机 LOL 配置解析出的 HUD 设置（GlobalScale / 镜像 / 计分板键）。
fn main() {
    let dir = std::path::Path::new(r"C:/WeGameApps/英雄联盟（含经典模式）");
    let p = shanghao_lol_lib::game_ui::load_prefs_from_dir(dir);
    println!("global_scale={} mirrored={} scoreboard_key={:?} vk=0x{:X}", p.global_scale, p.mirrored, p.scoreboard_key, p.scoreboard_vk());
}
