use crate::{game::ClientPhase, AppRuntime};
use reqwest::Method;
use serde_json::{json, Value};
const NAME: &str = "RiftKit · 赛前配置";
const PAGES: &str = "/lol-perks/v1/pages";

fn managed_page(pages: &Value) -> Result<Option<i64>, String> {
    let pages = pages.as_array().ok_or("无法读取已有符文页")?;
    let mut own = pages.iter().filter(|p| p["name"] == NAME);
    let Some(page) = own.next() else {
        return Ok(None);
    };
    if own.next().is_some() || page["isEditable"] != true {
        return Err("专用页重名或不可编辑，请在客户端检查".into());
    }
    Ok(Some(
        page["id"]
            .as_i64()
            .filter(|x| *x > 0)
            .ok_or("专用页 ID 异常")?,
    ))
}

#[tauri::command]
pub(crate) async fn apply_runes(
    state: tauri::State<'_, AppRuntime>,
    champion_id: i64,
    primary: i64,
    secondary: i64,
    perks: Vec<i64>,
    allow_outside_champ_select: Option<bool>,
) -> Result<(), String> {
    static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    let _guard = LOCK.lock().await;
    let trees = [8000, 8100, 8200, 8300, 8400];
    if primary == secondary
        || !trees.contains(&primary)
        || !trees.contains(&secondary)
        || perks.len() != 9
        || !perks[..6].iter().all(|v| (8000..10000).contains(v))
        || perks[..6]
            .iter()
            .collect::<std::collections::HashSet<_>>()
            .len()
            != 6
        || !matches!(perks[6], 5005 | 5007 | 5008)
        || !matches!(perks[7], 5008 | 5001)
        || !matches!(perks[8], 5011 | 5001)
    {
        return Err("符文配置不完整".into());
    }
    let status = state.state.snapshot().status;
    let outside_ok = allow_outside_champ_select.unwrap_or(false);
    if outside_ok {
        if matches!(
            status.phase,
            ClientPhase::NotInstalled
                | ClientPhase::Stopped
                | ClientPhase::InGame
                | ClientPhase::Loading
        ) {
            return Err("请先连接客户端（对局中无法修改符文）".into());
        }
    } else if status.phase != ClientPhase::ChampSelect
        || champion_id <= 0
        || status.current_champion_id != Some(champion_id)
    {
        return Err("请在选人阶段选中对应英雄".into());
    }
    let lcu = &state.lcu;
    let (_, cred) = lcu
        .discover_credentials_with_diag(state.state.custom_path().as_deref())
        .await
        .0
        .ok_or("客户端未连接")?;
    let pages = lcu.lcu_request(&cred, Method::GET, PAGES, None).await?;
    let id = managed_page(&pages)?;
    if !outside_ok {
        let session = lcu
            .lcu_request(&cred, Method::GET, "/lol-champ-select/v1/session", None)
            .await?;
        let cell = session["localPlayerCellId"]
            .as_i64()
            .filter(|x| *x >= 0)
            .ok_or("选人位置不可用")?;
        if !session["myTeam"].as_array().is_some_and(|team| {
            team.iter().any(|m| {
                m["cellId"] == cell
                    && (m["championId"] == champion_id || m["championPickIntent"] == champion_id)
            })
        }) {
            return Err("当前英雄已变更，未改符文".into());
        }
    }
    let mut page = json!({"name":NAME,"primaryStyleId":primary,"subStyleId":secondary,"selectedPerkIds":perks,"current":true});
    if let Some(id) = id {
        page["id"] = json!(id);
        lcu.lcu_request(&cred, Method::PUT, &format!("{PAGES}/{id}"), Some(page))
            .await?;
    } else {
        lcu.lcu_request(&cred, Method::POST, PAGES, Some(page))
            .await
            .map_err(|_| "无法新建专用页，请检查空位。保留了已有符文页")?;
    }
    let current = lcu
        .lcu_request(&cred, Method::GET, "/lol-perks/v1/currentpage", None)
        .await?;
    if current["name"] != NAME
        || current["primaryStyleId"] != primary
        || current["subStyleId"] != secondary
        || current["selectedPerkIds"] != json!(perks)
    {
        return Err("客户端未确认当前符文，请检查符文页".into());
    }
    Ok(())
}
#[test]
fn never_repurpose_a_user_page() {
    assert_eq!(
        managed_page(&json!([{"name":"自定义","id":1,"isEditable":true}])).unwrap(),
        None
    );
    let page = json!({"name":NAME,"id":5,"isEditable":true});
    assert_eq!(managed_page(&json!([page])).unwrap(), Some(5));
    assert!(managed_page(&json!([page, page])).is_err());
    assert!(managed_page(&json!([{"name":NAME,"id":5,"isEditable":false}])).is_err());
}
