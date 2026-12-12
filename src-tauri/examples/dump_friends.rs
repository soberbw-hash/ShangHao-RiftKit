//! 打印一个「正在游戏」的好友的完整 LCU 字段，判断能否算时长 / 取段位。
use shanghao_lol_lib::game::LcuService;

fn main() {
    let rt = tokio::runtime::Runtime::new().expect("runtime");
    rt.block_on(async {
        let svc = LcuService::new();
        let (cred_opt, _, _) = svc.discover_credentials_with_diag(None).await;
        let Some((_dir, cred)) = cred_opt else {
            println!("拿不到凭证");
            return;
        };
        match svc
            .lcu_request(&cred, reqwest::Method::GET, "/lol-chat/v1/friends", None)
            .await
        {
            Ok(serde_json::Value::Array(arr)) => {
                println!("好友总数: {}", arr.len());
                let mut shown = 0;
                for f in arr {
                    let status = f
                        .pointer("/lol/gameStatus")
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    if status != "inGame" && status != "championSelect" {
                        continue;
                    }
                    println!("\n--- 一局中的好友 ---");
                    println!("{}", serde_json::to_string_pretty(&f).unwrap_or_default());
                    shown += 1;
                    if shown >= 2 {
                        break;
                    }
                }
                if shown == 0 {
                    println!("当前没有在游戏/选人中的好友");
                }
            }
            other => println!("请求失败或非数组: {:?}", other.map(|v| v.to_string())),
        }
    });
}
