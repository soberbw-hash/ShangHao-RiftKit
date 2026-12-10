pub mod service;

use crate::database::AppDatabase;
use crate::performance::restore_all_pending_optimizations;
use crate::security::{sha256_hex, validate_safe_relative_path};
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateManifest {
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
    if !manifest.download_url.starts_with("https://") {
        return Err("更新源必须使用 HTTPS".into());
    }
    let sig_raw = hex::decode(&manifest.signature_hex).map_err(|_| "签名 Hex 解码失败")?;
    let sig_arr: [u8; 64] = sig_raw
        .try_into()
        .map_err(|_| "Ed25519 签名长度必须为 64 字节")?;
    let signature = Signature::from_bytes(&sig_arr);
    let vk = VerifyingKey::from_bytes(verifying_key_bytes).map_err(|_| "内置公钥无效")?;
    let signed_payload = format!(
        "{}|{}|{}|{}",
        manifest.version, manifest.arch, manifest.artifact_name, manifest.sha256
    );
    vk.verify(signed_payload.as_bytes(), &signature)
        .map_err(|_| "Ed25519 发布者签名校验失败，拒绝安装不可信安装包".to_string())?;
    Ok(())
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

    #[test]
    fn verifies_valid_ed25519_and_blocks_tamper_and_downgrade() {
        let signing_key = SigningKey::from_bytes(&[7u8; 32]);
        let verifying_key = signing_key.verifying_key().to_bytes();
        let pkg = b"fake-nsis-installer-payload-bytes";
        let hash = sha256_hex(pkg);
        let msg = format!("0.2.0|x86_64|ShangHao-LoL-0.2.0-setup.exe|{hash}");
        let sig = signing_key.sign(msg.as_bytes());

        let manifest = UpdateManifest {
            version: "0.2.0".into(),
            min_compatible_version: "0.1.0".into(),
            arch: "x86_64".into(),
            artifact_name: "ShangHao-LoL-0.2.0-setup.exe".into(),
            download_url: "https://releases.example.com/setup.exe".into(),
            sha256: hash,
            signature_hex: hex::encode(sig.to_bytes()),
            changelog: "test".into(),
        };

        let staging = Path::new("C:\\Temp\\staging");
        assert!(verify_update_package(&manifest, "0.1.0", pkg, &verifying_key, staging).is_ok());

        // 篡改包内容
        assert!(
            verify_update_package(&manifest, "0.1.0", b"tampered", &verifying_key, staging)
                .is_err()
        );
        // 拒绝降级
        assert!(verify_update_package(&manifest, "0.3.0", pkg, &verifying_key, staging).is_err());
    }
}
