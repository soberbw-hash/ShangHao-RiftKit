pub mod service;

use crate::database::AppDatabase;
use crate::performance::restore_all_pending_optimizations;
use crate::security::{sha256_hex, validate_safe_relative_path};
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::path::Path;

/// 产品身份：清单里必须声明同一个 ID，避免把别的工具的安装包装进来
pub const PRODUCT_ID: &str = "com.shanghao.riftkit";

/// 当前支持的清单格式。1 = 旧版四字段签名；2 = 增加 productId。
pub const MANIFEST_SCHEMA_VERSION: u32 = 2;

/// 允许的下载来源。GitHub Releases 会 302 到 `objects.githubusercontent.com`，
/// 因此两个都必须在白名单里；自建分发域名预留 `releases.shanghao.com`。
const ALLOWED_DOWNLOAD_HOSTS: &[&str] = &[
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "releases.shanghao.com",
];

fn default_schema_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateManifest {
    /// 缺省按 v1 处理：旧清单没有这个字段，不能因此拒绝解析
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    /// v2 起必填；v1 清单没有该字段
    #[serde(default)]
    pub product_id: Option<String>,
    pub version: String,
    pub min_compatible_version: String,
    pub arch: String,
    pub artifact_name: String,
    pub download_url: String,
    pub sha256: String,
    pub signature_hex: String,
    pub changelog: String,
}

pub(crate) fn parse_semver_tuple(v: &str) -> Result<(u64, u64, u64), String> {
    let clean = v.trim().trim_start_matches('v');
    let main_part = clean.split('-').next().unwrap_or(clean);
    let parts: Vec<&str> = main_part.split('.').collect();
    if parts.len() != 3 {
        return Err(format!("非法 SemVer 版本号: {v}"));
    }
    Ok((
        parts[0].parse::<u64>().map_err(|_| "主版本号无效")?,
        parts[1].parse::<u64>().map_err(|_| "次版本号无效")?,
        parts[2].parse::<u64>().map_err(|_| "修订版本号无效")?,
    ))
}

/// 签名原文。v1 与 v2 必须严格区分：
/// - v1（旧客户端与旧清单）：`version|arch|artifactName|sha256`
/// - v2（当前）：`productId|version|arch|artifactName|sha256`
///
/// 只升级“新清单用新格式”，旧清单仍按旧格式验签，
/// 这样已经发布的 v1 清单不会因为客户端升级而突然失效。
fn signed_payload(manifest: &UpdateManifest) -> Result<String, String> {
    match manifest.schema_version {
        0 | 1 => Ok(format!(
            "{}|{}|{}|{}",
            manifest.version, manifest.arch, manifest.artifact_name, manifest.sha256
        )),
        2 => {
            let product_id = manifest
                .product_id
                .as_deref()
                .ok_or_else(|| "清单格式 v2 缺少 productId".to_string())?;
            if product_id != PRODUCT_ID {
                return Err(format!(
                    "清单属于其它产品（{product_id}），不是峡谷工具箱的更新包"
                ));
            }
            Ok(format!(
                "{}|{}|{}|{}|{}",
                product_id,
                manifest.version,
                manifest.arch,
                manifest.artifact_name,
                manifest.sha256
            ))
        }
        other => Err(format!("不支持的更新清单格式: {other}")),
    }
}

/// 校验下载地址：HTTPS、无凭据、主机在白名单内。
///
/// 只校验协议不够：一个被篡改的清单可以把用户导向任意 HTTPS 站点。
/// 发布者签名已经覆盖了 downloadUrl 之外的字段，这里再限制来源主机，
/// 避免签名密钥之外的分发链条被替换。
fn validate_download_url(raw: &str) -> Result<(), String> {
    let url = reqwest::Url::parse(raw).map_err(|_| "下载地址不是合法 URL")?;
    if url.scheme() != "https" {
        return Err("下载地址必须使用 HTTPS".into());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("下载地址不允许携带凭据".into());
    }
    let host = url.host_str().unwrap_or("").to_ascii_lowercase();
    let allowed = ALLOWED_DOWNLOAD_HOSTS
        .iter()
        .any(|item| host == *item || host.ends_with(&format!(".{item}")));
    if !allowed {
        return Err(format!("下载来源不在允许列表内: {host}"));
    }
    Ok(())
}

/// 只校验清单签名与基础约束（不涉及安装包字节）。
///
/// 拆分出来是为了在「检查更新」阶段就能判断发布者是否可信，
/// 不必先把几十 MB 的包下完再告诉用户签名不对。
pub fn verify_manifest_signature(
    manifest: &UpdateManifest,
    verifying_key_bytes: &[u8; 32],
) -> Result<(), String> {
    if manifest.arch != "x86_64" {
        return Err(format!("架构不兼容: {}", manifest.arch));
    }
    validate_download_url(&manifest.download_url)?;
    let payload = signed_payload(manifest)?;

    let sig_raw = hex::decode(&manifest.signature_hex).map_err(|_| "签名 Hex 解码失败")?;
    let sig_arr: [u8; 64] = sig_raw
        .try_into()
        .map_err(|_| "Ed25519 签名长度必须为 64 字节")?;
    let signature = Signature::from_bytes(&sig_arr);
    let vk = VerifyingKey::from_bytes(verifying_key_bytes).map_err(|_| "内置公钥无效")?;
    vk.verify(payload.as_bytes(), &signature)
        .map_err(|_| "Ed25519 发布者签名校验失败，拒绝安装不可信安装包".to_string())?;
    Ok(())
}

/// 替换前复核：此时只剩本地 `pending-update.json`，必须重新验一次发布者签名。
///
/// 只比对文件摘要是不够的——标记文件本身可被改写，攻击者可以把自己的 exe
/// 连同它的摘要一起写进去。这里要求清单原文仍能通过内置公钥验签，
/// 并核对版本、摘要、架构与产物名一致，才允许进入文件替换。
pub fn verify_pending_manifest(
    manifest_json: &str,
    expected_version: &str,
    expected_sha256: &str,
    verifying_key_bytes: &[u8; 32],
) -> Result<UpdateManifest, String> {
    let manifest: UpdateManifest =
        serde_json::from_str(manifest_json).map_err(|_| "清单原文无法解析".to_string())?;
    verify_manifest_signature(&manifest, verifying_key_bytes)?;

    if manifest.version != expected_version {
        return Err(format!(
            "清单版本 {} 与待应用版本 {} 不一致",
            manifest.version, expected_version
        ));
    }
    if !manifest.sha256.eq_ignore_ascii_case(expected_sha256) {
        return Err("清单摘要与待应用摘要不一致".into());
    }
    // 反例来自属性测试：`..` 不含分隔符，但同样是目录穿越。
    // 只挡 '/' '\\' 会漏掉 "." 与 ".."，以及空文件名。
    let name = manifest.artifact_name.trim();
    if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\') {
        return Err(format!("清单产物名不是安全的文件名: {name:?}"));
    }
    if manifest.sha256.len() != 64 || !manifest.sha256.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("清单摘要格式非法".into());
    }
    Ok(manifest)
}

/// 自更新文件路径约束：辅助进程只能替换自己旁边的本程序，且暂存包必须来自应用目录。
///
/// `pending-update.json` 与命令行参数都是本地可改的，所以不能只信里面的路径：
/// - 目标名只允许正式版 `ShangHao-RiftKit.exe` 与开发构建 `shanghao-lol.exe`
/// - 目标必须与辅助进程位于同一目录（辅助进程就放在主程序旁边）
/// - 暂存包必须位于 `ShangHao-LoL\updates\` 且路径不得包含 `..`
pub fn validate_update_paths(
    helper_exe: &Path,
    target: &Path,
    source: &Path,
) -> Result<(), String> {
    const TARGET_NAMES: [&str; 2] = ["shanghao-riftkit.exe", "shanghao-lol.exe"];
    let target_name = target
        .file_name()
        .map(|n| n.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    if !TARGET_NAMES.contains(&target_name.as_str()) {
        return Err(format!(
            "目标文件名不是 {}，拒绝替换：{}",
            TARGET_NAMES.join(" / "),
            target.display()
        ));
    }
    let same_dir = match (helper_exe.parent(), target.parent()) {
        (Some(helper_dir), Some(target_dir)) => {
            let canon = |p: &Path| p.canonicalize().unwrap_or_else(|_| p.to_path_buf());
            canon(helper_dir)
                .to_string_lossy()
                .eq_ignore_ascii_case(&canon(target_dir).to_string_lossy())
        }
        _ => false,
    };
    if !same_dir {
        return Err(format!(
            "目标程序与更新辅助进程不在同一目录，拒绝替换：{}",
            target.display()
        ));
    }

    let source_lower = source
        .to_string_lossy()
        .replace('/', "\\")
        .to_ascii_lowercase();
    if !source_lower.contains("shanghao-lol\\updates\\") {
        return Err(format!(
            "暂存包不在应用的 updates 目录，拒绝替换：{}",
            source.display()
        ));
    }
    if source
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err("暂存路径包含 ..，拒绝替换".into());
    }
    if !source.is_file() {
        return Err("暂存包不存在，取消更新".into());
    }
    Ok(())
}

/// 内置发布者公钥（hex 解码后供验签使用）
pub fn default_public_key_bytes() -> Result<[u8; 32], String> {
    let raw = hex::decode(service::DEFAULT_PUBLIC_KEY_HEX).map_err(|_| "内置公钥不是合法 hex")?;
    raw.try_into()
        .map_err(|_| "内置公钥长度必须为 32 字节".to_string())
}

/// 校验更新清单与安装包字节流（Ed25519 发布者签名 + SHA-256 + 防降级 + 架构 + 路径安全）
pub fn verify_update_package(
    manifest: &UpdateManifest,
    current_version: &str,
    package_bytes: &[u8],
    verifying_key_bytes: &[u8; 32],
    staging_dir: &Path,
) -> Result<(), String> {
    verify_manifest_signature(manifest, verifying_key_bytes)?;

    let _ = validate_safe_relative_path(staging_dir, &manifest.artifact_name)?;

    let cur = parse_semver_tuple(current_version)?;
    let target = parse_semver_tuple(&manifest.version)?;
    if target <= cur {
        return Err(format!(
            "拒绝同版本或降级安装: {} <= {}",
            manifest.version, current_version
        ));
    }

    // 跨大版本升级必须先确认客户端够新，否则可能出现「装完打不开」
    let min = parse_semver_tuple(&manifest.min_compatible_version)?;
    if cur < min {
        return Err(format!(
            "当前版本 {} 低于该更新要求的最低版本 {}，请先升级到中间版本",
            current_version, manifest.min_compatible_version
        ));
    }

    let actual_hash = sha256_hex(package_bytes);
    if !actual_hash.eq_ignore_ascii_case(&manifest.sha256) {
        return Err("安装包 SHA-256 摘要校验失败".into());
    }
    Ok(())
}

/// 更新前安全准备：回滚系统优化并备份 SQLite 数据库
pub fn prepare_safe_update(
    db: &AppDatabase,
    backup_dir: &Path,
    current_version: &str,
) -> Result<String, String> {
    let restored = restore_all_pending_optimizations(db)?;
    let backup_path = db.backup_to(backup_dir, &format!("pre-update-{current_version}"))?;
    Ok(format!(
        "已恢复 {restored} 项临时优化，并备份数据库至 {}",
        backup_path.display()
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    use proptest::prelude::*;

    fn manifest() -> UpdateManifest {
        UpdateManifest {
            schema_version: 2,
            product_id: Some(PRODUCT_ID.into()),
            version: "0.2.0".into(),
            min_compatible_version: "0.1.0".into(),
            arch: "x86_64".into(),
            artifact_name: "ShangHao-RiftKit-0.2.0-win64.exe".into(),
            download_url:
                "https://github.com/soberbw/ShangHao-RiftKit/releases/download/v0.2.0/app.exe"
                    .into(),
            sha256: String::new(),
            signature_hex: String::new(),
            changelog: "test".into(),
        }
    }

    fn sign(manifest: &mut UpdateManifest, key: &SigningKey) {
        let payload = signed_payload(manifest).unwrap();
        manifest.signature_hex = hex::encode(key.sign(payload.as_bytes()).to_bytes());
    }

    #[test]
    fn verifies_valid_ed25519_and_blocks_tamper_and_downgrade() {
        let signing_key = SigningKey::from_bytes(&[7u8; 32]);
        let verifying_key = signing_key.verifying_key().to_bytes();
        let pkg = b"fake-nsis-installer-payload-bytes";
        let hash = sha256_hex(pkg);

        let mut manifest = manifest();
        manifest.sha256 = hash;
        sign(&mut manifest, &signing_key);

        let staging = Path::new("C:\\Temp\\staging");
        assert!(verify_update_package(&manifest, "0.1.0", pkg, &verifying_key, staging).is_ok());

        // 篡改包内容
        assert!(
            verify_update_package(&manifest, "0.1.0", b"tampered", &verifying_key, staging)
                .is_err()
        );
        // 拒绝降级
        assert!(verify_update_package(&manifest, "0.3.0", pkg, &verifying_key, staging).is_err());
        // 拒绝低于最低兼容版本
        assert!(verify_update_package(&manifest, "0.0.9", pkg, &verifying_key, staging).is_err());
    }

    proptest! {
        #![proptest_config(proptest::prelude::ProptestConfig::with_cases(200))]

        /// 不变量：产物名里出现路径分隔符一律拒绝（防目录穿越）
        ///
        /// 注意不要把 ".exe" 后缀拼在 ".." 后面——"....exe" 其实是合法文件名，
        /// 那样写出来的「反例」是测试自身的 bug，不是实现的问题。
        #[test]
        fn artifact_name_with_separators_is_always_rejected(
            head in "[A-Za-z0-9]{0,8}",
            tail in "[A-Za-z0-9]{0,8}",
            sep in prop::sample::select(vec!["/", "\\", "..\\", "../", "a/b"]),
        ) {
            let signing_key = SigningKey::from_bytes(&[21u8; 32]);
            let verifying_key = signing_key.verifying_key().to_bytes();
            let mut m = manifest();
            m.sha256 = sha256_hex(b"payload");
            m.artifact_name = format!("{head}{sep}{tail}");
            sign(&mut m, &signing_key);
            let json = serde_json::to_string(&m).unwrap();
            prop_assert!(verify_pending_manifest(&json, &m.version, &m.sha256, &verifying_key).is_err());
        }

        /// 不变量：空名、"."、".." 这类「不含分隔符但仍是穿越」的名字必须拒绝
        #[test]
        fn dot_only_artifact_names_are_rejected(name in prop::sample::select(vec!["", ".", "..", "  ", " .. "])) {
            let signing_key = SigningKey::from_bytes(&[25u8; 32]);
            let verifying_key = signing_key.verifying_key().to_bytes();
            let mut m = manifest();
            m.sha256 = sha256_hex(b"payload");
            m.artifact_name = name.to_string();
            sign(&mut m, &signing_key);
            let json = serde_json::to_string(&m).unwrap();
            prop_assert!(verify_pending_manifest(&json, &m.version, &m.sha256, &verifying_key).is_err());
        }

        /// 不变量：摘要或版本与待应用值不一致时，永远通不过复核
        #[test]
        fn mismatched_version_or_digest_is_always_rejected(
            other_version in r"[0-9]{1,2}\.[0-9]{1,2}\.[0-9]{1,2}",
            other_digest in "[0-9a-f]{64}",
        ) {
            let signing_key = SigningKey::from_bytes(&[23u8; 32]);
            let verifying_key = signing_key.verifying_key().to_bytes();
            let mut m = manifest();
            m.sha256 = sha256_hex(b"payload");
            sign(&mut m, &signing_key);
            let json = serde_json::to_string(&m).unwrap();

            prop_assume!(other_version != m.version);
            prop_assert!(verify_pending_manifest(&json, &other_version, &m.sha256, &verifying_key).is_err());
            prop_assume!(other_digest != m.sha256);
            prop_assert!(verify_pending_manifest(&json, &m.version, &other_digest, &verifying_key).is_err());
        }
    }

    #[test]
    fn pending_manifest_must_keep_publisher_signature() {
        let signing_key = SigningKey::from_bytes(&[9u8; 32]);
        let verifying_key = signing_key.verifying_key().to_bytes();
        let mut m = manifest();
        m.sha256 = sha256_hex(b"payload");
        sign(&mut m, &signing_key);

        let json = serde_json::to_string(&m).unwrap();
        assert!(verify_pending_manifest(&json, &m.version, &m.sha256, &verifying_key).is_ok());

        // 只改标记里的摘要：签名仍然对不上，必须拒绝
        assert!(
            verify_pending_manifest(&json, &m.version, &"0".repeat(64), &verifying_key).is_err()
        );
        // 改版本号同理
        assert!(verify_pending_manifest(&json, "9.9.9", &m.sha256, &verifying_key).is_err());

        // 篡改清单正文但不重新签名：验签失败
        let mut tampered = m.clone();
        tampered.sha256 = "a".repeat(64);
        let tampered_json = serde_json::to_string(&tampered).unwrap();
        assert!(verify_pending_manifest(
            &tampered_json,
            &tampered.version,
            &tampered.sha256,
            &verifying_key
        )
        .is_err());
    }

    #[test]
    fn pending_manifest_rejects_artifact_path_traversal() {
        let signing_key = SigningKey::from_bytes(&[11u8; 32]);
        let verifying_key = signing_key.verifying_key().to_bytes();
        let mut m = manifest();
        m.sha256 = sha256_hex(b"payload");
        m.artifact_name = "..\\evil.exe".into();
        sign(&mut m, &signing_key);
        let json = serde_json::to_string(&m).unwrap();
        assert!(verify_pending_manifest(&json, &m.version, &m.sha256, &verifying_key).is_err());
    }

    #[test]
    fn rejects_wrong_product_and_foreign_download_host() {
        let signing_key = SigningKey::from_bytes(&[7u8; 32]);
        let verifying_key = signing_key.verifying_key().to_bytes();
        let pkg = b"payload";
        let hash = sha256_hex(pkg);

        let mut wrong_product = manifest();
        wrong_product.sha256 = hash.clone();
        wrong_product.product_id = Some("com.shanghao.desktop".into());
        // 发布者确实为「另一个产品」签名过，但本客户端必须拒绝
        let foreign_payload = format!(
            "com.shanghao.desktop|{}|{}|{}|{}",
            wrong_product.version,
            wrong_product.arch,
            wrong_product.artifact_name,
            wrong_product.sha256
        );
        wrong_product.signature_hex =
            hex::encode(signing_key.sign(foreign_payload.as_bytes()).to_bytes());
        assert!(verify_update_package(
            &wrong_product,
            "0.1.0",
            pkg,
            &verifying_key,
            Path::new("C:\\Temp")
        )
        .is_err());

        let mut foreign = manifest();
        foreign.sha256 = hash;
        foreign.download_url = "https://evil.example.com/app.exe".into();
        sign(&mut foreign, &signing_key);
        assert!(verify_update_package(
            &foreign,
            "0.1.0",
            pkg,
            &verifying_key,
            Path::new("C:\\Temp")
        )
        .is_err());
    }

    #[test]
    fn accepts_legacy_v1_manifest_signature() {
        // 旧清单没有 productId/schemaVersion，仍按四字段验签
        let signing_key = SigningKey::from_bytes(&[9u8; 32]);
        let verifying_key = signing_key.verifying_key().to_bytes();
        let pkg = b"legacy";
        let hash = sha256_hex(pkg);
        let mut manifest = manifest();
        manifest.schema_version = 1;
        manifest.product_id = None;
        manifest.sha256 = hash;
        manifest.download_url =
            "https://github.com/soberbw/ShangHao-RiftKit/releases/download/v0.2.0/app.exe".into();
        let payload = format!(
            "{}|{}|{}|{}",
            manifest.version, manifest.arch, manifest.artifact_name, manifest.sha256
        );
        manifest.signature_hex = hex::encode(signing_key.sign(payload.as_bytes()).to_bytes());
        assert!(verify_update_package(
            &manifest,
            "0.1.0",
            pkg,
            &verifying_key,
            Path::new("C:\\Temp")
        )
        .is_ok());
    }

    #[test]
    fn update_paths_require_same_dir_and_known_exe_name() {
        let base = std::env::temp_dir().join(format!("sh_upd_paths_{}", rand::random::<u32>()));
        let app_dir = base.join("Programs").join("ShangHao-RiftKit");
        let updates = base.join("ShangHao-LoL").join("updates");
        std::fs::create_dir_all(&app_dir).unwrap();
        std::fs::create_dir_all(&updates).unwrap();
        let helper = app_dir.join("riftkit-updater.exe");
        std::fs::write(&helper, b"helper").unwrap();
        let target = app_dir.join("ShangHao-RiftKit.exe");
        std::fs::write(&target, b"old").unwrap();
        let source = updates.join("staged-0.9.0.exe");
        std::fs::write(&source, b"new").unwrap();

        assert!(validate_update_paths(&helper, &target, &source).is_ok());
        // 开发构建文件名也允许替换
        let dev_target = app_dir.join("shanghao-lol.exe");
        assert!(validate_update_paths(&helper, &dev_target, &source).is_ok());

        // 别的目录里的同名 exe 拒绝（防止辅助进程被当成任意文件替换器）
        let other_dir = base.join("Other");
        std::fs::create_dir_all(&other_dir).unwrap();
        let other_target = other_dir.join("ShangHao-RiftKit.exe");
        std::fs::write(&other_target, b"old").unwrap();
        assert!(validate_update_paths(&helper, &other_target, &source).is_err());

        // 任意文件名拒绝
        let evil = app_dir.join("notepad.exe");
        assert!(validate_update_paths(&helper, &evil, &source).is_err());

        // 暂存包不在 updates 目录或带 .. 时拒绝
        let foreign_source = app_dir.join("staged-0.9.0.exe");
        std::fs::write(&foreign_source, b"new").unwrap();
        assert!(validate_update_paths(&helper, &target, &foreign_source).is_err());
        let dotted = updates.join("..").join("staged-0.9.0.exe");
        assert!(validate_update_paths(&helper, &target, &dotted).is_err());

        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn rejects_plain_http_and_userinfo() {
        let signing_key = SigningKey::from_bytes(&[7u8; 32]);
        let mut manifest = manifest();
        manifest.sha256 = sha256_hex(b"x");
        for url in [
            "http://github.com/a.exe",
            "https://user:pass@github.com/a.exe",
            "https://github.com.evil.example/a.exe",
        ] {
            manifest.download_url = url.into();
            sign(&mut manifest, &signing_key);
            assert!(
                verify_manifest_signature(&manifest, &signing_key.verifying_key().to_bytes())
                    .is_err(),
                "{url} 应被拒绝"
            );
        }
    }
}
