//! 静态游戏数据包（运行时可替换）。
//!
//! 目录：`%LOCALAPPDATA%\ShangHao-LoL\game-data\`
//!
//! ```text
//! game-data/
//!   manifest.json      { schemaVersion, version, patch, source, generatedAt, files: { name: {sha256, count} } }
//!   champions.json     数组
//!   items.json         数组
//!   runes.json         数组
//!   augments.json      数组
//!   skins.json         对象（championId -> bundle）
//! ```
//!
//! 每个文件都必须与 manifest 里的 SHA-256 与条目数一致，否则整包拒绝加载，
//! 应用继续使用内置数据。这样「换数据」不会把界面换成半截数据。

use crate::security::sha256_hex;
use serde_json::{json, Map, Value};
use std::path::{Path, PathBuf};

pub const SCHEMA_VERSION: u64 = 1;
/// 单个数据文件体积上限：32 MiB（当前最大约 2 MB）
const MAX_FILE_BYTES: u64 = 32 * 1024 * 1024;
/// 数组型数据集
const ARRAY_DATASETS: [&str; 4] = ["champions", "items", "runes", "augments"];
/// 对象型数据集
const OBJECT_DATASETS: [&str; 1] = ["skins"];

pub fn package_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("game-data")
}

/// 读取并校验外部数据包。没有包时返回 `Ok(None)`，表示用内置数据。
pub fn load_package(data_dir: &Path) -> Result<Option<Value>, String> {
    let dir = package_dir(data_dir);
    let manifest_path = dir.join("manifest.json");
    if !manifest_path.exists() {
        return Ok(None);
    }

    let manifest_raw =
        std::fs::read_to_string(&manifest_path).map_err(|e| format!("读取数据包清单失败: {e}"))?;
    let manifest: Value =
        serde_json::from_str(&manifest_raw).map_err(|e| format!("数据包清单不是合法 JSON: {e}"))?;

    let schema = manifest
        .get("schemaVersion")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    if schema != SCHEMA_VERSION {
        return Err(format!(
            "数据包 Schema 版本不支持：{schema}（当前仅支持 {SCHEMA_VERSION}）"
        ));
    }

    let files = manifest
        .get("files")
        .and_then(|v| v.as_object())
        .ok_or_else(|| "数据包清单缺少 files 字段".to_string())?;

    let mut datasets = Map::new();

    for name in ARRAY_DATASETS {
        let value = load_dataset(&dir, files, name)?;
        let expected_count = file_meta(files, name)?.1 as usize;
        let array = value
            .as_array()
            .ok_or_else(|| format!("{name}.json 必须是数组"))?;
        if array.len() != expected_count {
            return Err(format!(
                "{name}.json 条目数不符：清单 {expected_count}，实际 {}",
                array.len()
            ));
        }
        // 每条必须有可用标识与名称：英雄/装备/符文是数字 id，
        // 海克斯强化用的是字符串 id（aug-2087），不能一刀切要求数字
        if let Some(bad) = array.iter().position(|item| !has_valid_entry(item)) {
            return Err(format!("{name}.json 第 {bad} 条缺少有效 id 或 name"));
        }
        datasets.insert(name.to_string(), value);
    }

    for name in OBJECT_DATASETS {
        let value = load_dataset(&dir, files, name)?;
        let (_, expected_count) = file_meta(files, name)?;
        let object = value
            .as_object()
            .ok_or_else(|| format!("{name}.json 必须是对象"))?;
        if object.len() != expected_count as usize {
            return Err(format!(
                "{name}.json 条目数不符：清单 {expected_count}，实际 {}",
                object.len()
            ));
        }
        datasets.insert(name.to_string(), value);
    }

    Ok(Some(json!({ "manifest": manifest, "datasets": datasets })))
}

/// 条目至少要有 id（数字或非空字符串）与 name
fn has_valid_entry(item: &Value) -> bool {
    let id_ok = item
        .get("id")
        .map(|v| v.as_i64().is_some() || v.as_str().map(|s| !s.trim().is_empty()).unwrap_or(false))
        .unwrap_or(false);
    let name_ok = item
        .get("name")
        .and_then(|v| v.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    id_ok && name_ok
}

fn file_meta(files: &Map<String, Value>, name: &str) -> Result<(String, u64), String> {
    let entry = files
        .get(name)
        .ok_or_else(|| format!("数据包清单缺少 {name} 的描述"))?;
    let sha256 = entry
        .get("sha256")
        .and_then(|v| v.as_str())
        .filter(|s| s.len() == 64)
        .ok_or_else(|| format!("{name} 缺少合法的 sha256"))?
        .to_ascii_lowercase();
    let count = entry
        .get("count")
        .and_then(|v| v.as_u64())
        .ok_or_else(|| format!("{name} 缺少条目数"))?;
    Ok((sha256, count))
}

fn load_dataset(dir: &Path, files: &Map<String, Value>, name: &str) -> Result<Value, String> {
    let (expected_sha, _) = file_meta(files, name)?;
    let path = dir.join(format!("{name}.json"));
    let meta = std::fs::metadata(&path).map_err(|e| format!("缺少 {name}.json: {e}"))?;
    if meta.len() > MAX_FILE_BYTES {
        return Err(format!("{name}.json 体积异常（{} 字节）", meta.len()));
    }
    let bytes = std::fs::read(&path).map_err(|e| format!("读取 {name}.json 失败: {e}"))?;
    let actual = sha256_hex(&bytes);
    if actual != expected_sha {
        return Err(format!(
            "{name}.json 摘要校验失败：清单 {expected_sha}，实际 {actual}"
        ));
    }
    serde_json::from_slice(&bytes).map_err(|e| format!("{name}.json 不是合法 JSON: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn remote_manifest_parsing_rejects_incomplete() {
        // 正常清单
        let ok = serde_json::json!({
            "schemaVersion": 1, "version": "3", "patch": "16.24",
            "generatedAt": "2026-12-11T00:00:00Z",
            "files": { "champions": { "sha256": "a".repeat(64), "count": 173 } }
        });
        let (_, info) = parse_manifest(serde_json::to_vec(&ok).unwrap().as_slice()).unwrap();
        assert_eq!(info.patch, "16.24");
        assert_eq!(info.files, vec![("champions".to_string(), 173)]);

        // 缺 patch -> 拒绝，避免拿不到版本还去覆盖本地资料
        let no_patch = serde_json::json!({ "version": "3", "files": { "champions": { "sha256": "a".repeat(64), "count": 1 } } });
        assert!(parse_manifest(serde_json::to_vec(&no_patch).unwrap().as_slice()).is_err());

        // files 为空 -> 拒绝，防止用空包清掉现有资料
        let empty = serde_json::json!({ "version": "3", "patch": "16.24", "files": {} });
        assert!(parse_manifest(serde_json::to_vec(&empty).unwrap().as_slice()).is_err());

        // sha 长度不对 -> 拒绝
        let bad_sha = serde_json::json!({ "version": "3", "patch": "16.24", "files": { "runes": { "sha256": "zz", "count": 1 } } });
        assert!(parse_manifest(serde_json::to_vec(&bad_sha).unwrap().as_slice()).is_err());
    }

    fn write_pkg(dir: &Path, tamper: Option<&str>) {
        let pkg = dir.join("game-data");
        std::fs::create_dir_all(&pkg).unwrap();

        let champions = b"[{\"id\":1,\"name\":\"A\"}]".to_vec();
        let items = b"[{\"id\":1001,\"name\":\"B\"}]".to_vec();
        let runes = b"[{\"id\":8000,\"name\":\"C\"}]".to_vec();
        let augments = b"[{\"id\":900,\"name\":\"D\"}]".to_vec();
        let skins = b"{\"1\":{\"name\":\"A\",\"skins\":[]}}".to_vec();

        let mut files = serde_json::Map::new();
        for (name, bytes, count) in [
            ("champions", &champions, 1u64),
            ("items", &items, 1),
            ("runes", &runes, 1),
            ("augments", &augments, 1),
            ("skins", &skins, 1),
        ] {
            let mut payload = bytes.clone();
            if tamper == Some(name) {
                payload.push(b' ');
            }
            std::fs::write(pkg.join(format!("{name}.json")), &payload).unwrap();
            files.insert(
                name.to_string(),
                json!({ "sha256": sha256_hex(bytes), "count": count }),
            );
        }

        let manifest = json!({
            "schemaVersion": SCHEMA_VERSION,
            "version": "1",
            "patch": "16.23",
            "source": "test",
            "generatedAt": "2026-12-10T00:00:00Z",
            "files": files
        });
        std::fs::write(pkg.join("manifest.json"), manifest.to_string()).unwrap();
    }

    #[test]
    fn no_package_means_bundled_data() {
        let dir = std::env::temp_dir().join(format!("sh_gd_none_{}", rand::random::<u32>()));
        std::fs::create_dir_all(&dir).unwrap();
        assert!(load_package(&dir).unwrap().is_none());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn valid_package_loads_all_datasets() {
        let dir = std::env::temp_dir().join(format!("sh_gd_ok_{}", rand::random::<u32>()));
        std::fs::create_dir_all(&dir).unwrap();
        write_pkg(&dir, None);
        let loaded = load_package(&dir).unwrap().expect("package");
        assert_eq!(loaded["manifest"]["schemaVersion"], 1);
        assert_eq!(loaded["datasets"]["champions"].as_array().unwrap().len(), 1);
        assert!(loaded["datasets"]["skins"].is_object());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn tampered_file_is_rejected() {
        let dir = std::env::temp_dir().join(format!("sh_gd_bad_{}", rand::random::<u32>()));
        std::fs::create_dir_all(&dir).unwrap();
        write_pkg(&dir, Some("items"));
        let err = load_package(&dir).unwrap_err();
        assert!(err.contains("摘要校验失败"), "实际错误: {err}");
        let _ = std::fs::remove_dir_all(dir);
    }

    /// 本地导出的真实数据包（scripts/export-game-data.mjs 的产物）必须能通过校验。
    /// 产物不存在时跳过，保证 CI 里不会因为缺少生成物而失败。
    #[test]
    fn exported_release_package_is_valid() {
        let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("release")
            .join("game-data");
        if !dir.join("manifest.json").exists() {
            return;
        }
        // load_package 期望的是「父目录 + game-data」，这里把 release 当父目录
        let parent = dir.parent().expect("parent");
        let loaded = load_package(parent).expect("真实数据包应通过校验");
        assert!(loaded.is_some());
        let value = loaded.unwrap();
        assert_eq!(
            value["datasets"]["champions"].as_array().unwrap().len(),
            173
        );
        assert!(value["datasets"]["augments"].as_array().unwrap().len() > 300);
    }
}

// ---------------------------------------------------------------------------
// 远程资料包
//
// 本地包的存在只解决「怎么装」，不解决「从哪拿」。这里接一个真实的来源：
// 项目自己的 release 资产（tag `data-latest`），清单与数据文件同源，
// 逐个文件校验 SHA-256 与条目数后才落盘，全部通过才替换。
// ---------------------------------------------------------------------------

/// 请求超时：资料包是几个百 KB 的文件，15 秒足够，也避免界面卡住
const REMOTE_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(15);
const MAX_REMOTE_FILE_BYTES: u64 = 24 * 1024 * 1024;

/// 默认来源：与程序更新用的是同一个仓库，避免多一个可信域
pub const DEFAULT_DATA_MANIFEST_URL: &str =
    "https://github.com/soberbw-hash/ShangHao-RiftKit/releases/download/data-latest/manifest.json";

#[derive(serde::Serialize, Clone, Debug, PartialEq)]
pub struct RemoteDataInfo {
    pub version: String,
    pub patch: String,
    pub generated_at: String,
    pub files: Vec<(String, u64)>,
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(REMOTE_TIMEOUT)
        .build()
        .map_err(|e| format!("初始化网络客户端失败：{e}"))
}

/// 统一解析清单：远端和本地包用同一套字段
pub fn parse_manifest(bytes: &[u8]) -> Result<(Value, RemoteDataInfo), String> {
    let manifest: Value =
        serde_json::from_slice(bytes).map_err(|e| format!("清单不是合法 JSON：{e}"))?;
    let version = manifest
        .get("version")
        .and_then(|v| v.as_str())
        .ok_or("清单缺少 version")?
        .to_string();
    let patch = manifest
        .get("patch")
        .and_then(|v| v.as_str())
        .ok_or("清单缺少 patch")?
        .to_string();
    let generated_at = manifest
        .get("generatedAt")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let files = manifest
        .get("files")
        .and_then(|v| v.as_object())
        .ok_or("清单缺少 files")?;
    if files.is_empty() {
        return Err("清单 files 为空".into());
    }
    let mut list = Vec::new();
    for (name, _) in files.iter() {
        let (_, count) = file_meta(files, name)?;
        list.push((name.clone(), count));
    }
    Ok((
        manifest,
        RemoteDataInfo {
            version,
            patch,
            generated_at,
            files: list,
        },
    ))
}

pub async fn fetch_remote_manifest(url: &str) -> Result<(Value, RemoteDataInfo), String> {
    let client = http_client()?;
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("下载清单失败：{e}"))?;
    if !resp.status().is_success() {
        return Err(format!("下载清单失败：HTTP {}", resp.status()));
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("读取清单失败：{e}"))?;
    parse_manifest(&bytes)
}

/// 把远端包落到 `data_dir/game-data`：先写临时目录，全部校验通过后整体替换。
pub async fn install_remote_package(url: &str, data_dir: &Path) -> Result<RemoteDataInfo, String> {
    let (manifest, info) = fetch_remote_manifest(url).await?;
    let base = url
        .rsplit_once('/')
        .map(|(p, _)| p.to_string())
        .ok_or("清单地址不合法")?;
    let client = http_client()?;

    let target = package_dir(data_dir);
    let staging = data_dir.join("game-data.staging");
    let _ = std::fs::remove_dir_all(&staging);
    std::fs::create_dir_all(&staging).map_err(|e| format!("创建临时目录失败：{e}"))?;

    let files = manifest
        .get("files")
        .and_then(|v| v.as_object())
        .cloned()
        .ok_or("清单缺少 files")?;

    for name in files.keys() {
        let (expected_sha, expected_count) = file_meta(&files, name)?;
        let file_url = format!("{base}/{name}.json");
        let resp = client
            .get(&file_url)
            .send()
            .await
            .map_err(|e| format!("下载 {name}.json 失败：{e}"))?;
        if !resp.status().is_success() {
            let _ = std::fs::remove_dir_all(&staging);
            return Err(format!("下载 {name}.json 失败：HTTP {}", resp.status()));
        }
        if let Some(len) = resp.content_length() {
            if len > MAX_REMOTE_FILE_BYTES {
                let _ = std::fs::remove_dir_all(&staging);
                return Err(format!("{name}.json 体积异常（{len} 字节）"));
            }
        }
        let bytes = resp
            .bytes()
            .await
            .map_err(|e| format!("读取 {name}.json 失败：{e}"))?;
        if sha256_hex(&bytes) != expected_sha {
            let _ = std::fs::remove_dir_all(&staging);
            return Err(format!("{name}.json 摘要校验失败，已放弃安装"));
        }
        let parsed: Value = serde_json::from_slice(&bytes)
            .map_err(|e| format!("{name}.json 不是合法 JSON：{e}"))?;
        let actual_count = parsed
            .as_array()
            .map(|a| a.len())
            .or_else(|| parsed.as_object().map(|o| o.len()))
            .unwrap_or(0) as u64;
        if actual_count != expected_count {
            let _ = std::fs::remove_dir_all(&staging);
            return Err(format!(
                "{name}.json 条目数不符：清单 {expected_count}，实际 {actual_count}"
            ));
        }
        std::fs::write(staging.join(format!("{name}.json")), &bytes)
            .map_err(|e| format!("写入 {name}.json 失败：{e}"))?;
    }

    std::fs::write(
        staging.join("manifest.json"),
        serde_json::to_vec_pretty(&manifest).map_err(|e| format!("序列化清单失败：{e}"))?,
    )
    .map_err(|e| format!("写入清单失败：{e}"))?;

    // 落盘后再整体替换，避免中途失败留下半个包
    if target.exists() {
        let _ = std::fs::remove_dir_all(&target);
    }
    std::fs::rename(&staging, &target).map_err(|e| format!("替换资料包失败：{e}"))?;
    // 立刻按本地加载流程自检一遍，坏包不留给下次启动
    if load_package(data_dir)?.is_none() {
        return Err("安装后自检失败：资料包未能加载".into());
    }
    Ok(info)
}
