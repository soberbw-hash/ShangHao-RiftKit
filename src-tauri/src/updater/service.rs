//! 独立更新服务：检查 → 下载 → 校验 → 暂存 → 下次启动应用。
//!
//! 设计约束（对应 docs/UPDATE_PROTOCOL.md）：
//! - 只接受 HTTPS 更新源；清单体积与安装包体积都有硬上限
//! - 任何阶段都必须先验签（Ed25519）+ 校验 SHA-256，再落盘
//! - 没有配置公钥时**不做**自动更新，明确报 `SIGNING_NOT_CONFIGURED`
//! - 暂存后用「重命名运行中的 exe + 复制新文件」完成替换，失败自动回滚
//!
//! 为什么不做「下载完立即重启」：Windows 无法覆盖正在运行的 exe。
//! 这里采用的做法是：本次启动时把新文件放到磁盘上（旧文件改名留底），
//! 用户重启后即生效；如果复制失败则把旧文件改名回来。

use super::{verify_manifest_signature, verify_update_package, UpdateManifest};
use crate::security::sha256_hex;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use std::time::Duration;

/// 清单体积上限：256 KiB，正常清单只有几 KB
pub const MAX_MANIFEST_BYTES: usize = 256 * 1024;
/// 安装包体积上限：256 MiB（当前 exe 约 24 MB）
pub const MAX_PACKAGE_BYTES: u64 = 256 * 1024 * 1024;

const FEED_TIMEOUT_SECS: u64 = 20;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum UpdatePhase {
    Idle,
    Checking,
    Available,
    Downloading,
    Staged,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub phase: UpdatePhase,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub changelog: Option<String>,
    pub signature_verified: bool,
    pub staged_path: Option<String>,
    pub message: Option<String>,
    pub checked_at: Option<String>,
}

impl UpdateStatus {
    fn idle(current: &str) -> Self {
        Self {
            phase: UpdatePhase::Idle,
            current_version: current.to_string(),
            latest_version: None,
            changelog: None,
            signature_verified: false,
            staged_path: None,
            message: None,
            checked_at: None,
        }
    }
}

/// `pending-update.json`：暂存成功后写入，下次启动据此替换可执行文件
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingUpdate {
    pub version: String,
    pub staged_path: String,
    pub sha256: String,
}

pub struct UpdateService {
    current_version: String,
    status: RwLock<UpdateStatus>,
    manifest: RwLock<Option<UpdateManifest>>,
    feed_url: RwLock<Option<String>>,
    public_key: RwLock<Option<[u8; 32]>>,
    client: reqwest::Client,
}

impl UpdateService {
    pub fn new(current_version: &str) -> Arc<Self> {
        Arc::new(Self {
            current_version: current_version.to_string(),
            status: RwLock::new(UpdateStatus::idle(current_version)),
            manifest: RwLock::new(None),
            feed_url: RwLock::new(None),
            public_key: RwLock::new(None),
            client: reqwest::Client::builder()
                .timeout(Duration::from_secs(FEED_TIMEOUT_SECS))
                .build()
                .unwrap_or_default(),
        })
    }

    /// 配置更新源与公钥。公钥是 32 字节 Ed25519 的 hex。
    pub fn configure(&self, feed_url: Option<String>, public_key_hex: Option<String>) {
        if let Ok(mut guard) = self.feed_url.write() {
            *guard = feed_url.filter(|u| !u.trim().is_empty());
        }
        if let Ok(mut guard) = self.public_key.write() {
            *guard = public_key_hex
                .and_then(|hex_str| hex::decode(hex_str.trim()).ok())
                .and_then(|bytes| bytes.try_into().ok());
        }
    }

    pub fn is_configured(&self) -> bool {
        let feed = self.feed_url.read().map(|g| g.is_some()).unwrap_or(false);
        let key = self.public_key.read().map(|g| g.is_some()).unwrap_or(false);
        feed && key
    }

    pub fn status(&self) -> UpdateStatus {
        self.status
            .read()
            .map(|s| s.clone())
            .unwrap_or_else(|_| UpdateStatus::idle(&self.current_version))
    }

    fn set_status(&self, mutate: impl FnOnce(&mut UpdateStatus)) {
        if let Ok(mut guard) = self.status.write() {
            mutate(&mut guard);
        }
    }

    /// 检查更新：抓清单 → 验签 → 版本比较。
    pub async fn check(&self) -> UpdateStatus {
        self.set_status(|s| {
            s.phase = UpdatePhase::Checking;
            s.message = None;
        });

        let feed = self.feed_url.read().ok().and_then(|g| g.clone());
        let key = self.public_key.read().ok().and_then(|g| *g);

        let (Some(feed), Some(key)) = (feed, key) else {
            let message =
                "未配置更新源或更新公钥：无法验证发布者身份，因此不提供自动更新".to_string();
            self.set_status(|s| {
                s.phase = UpdatePhase::Failed;
                s.message = Some(message.clone());
            });
            return self.status();
        };

        match self.fetch_manifest(&feed, &key).await {
            Ok(manifest) => {
                self.set_status(|s| {
                    s.phase = UpdatePhase::Available;
                    s.latest_version = Some(manifest.version.clone());
                    s.changelog = Some(manifest.changelog.clone());
                    s.signature_verified = true;
                    s.checked_at = Some(chrono::Utc::now().to_rfc3339());
                    s.message = None;
                });
                if let Ok(mut guard) = self.manifest.write() {
                    *guard = Some(manifest);
                }
            }
            Err(message) => {
                self.set_status(|s| {
                    s.phase = UpdatePhase::Failed;
                    s.message = Some(message);
                    s.checked_at = Some(chrono::Utc::now().to_rfc3339());
                });
            }
        }
        self.status()
    }

    async fn fetch_manifest(&self, feed: &str, key: &[u8; 32]) -> Result<UpdateManifest, String> {
        if !feed.starts_with("https://") {
            return Err("更新源必须使用 HTTPS".into());
        }
        let response = self
            .client
            .get(feed)
            .send()
            .await
            .map_err(|e| format!("获取更新清单失败: {e}"))?;
        if !response.status().is_success() {
            return Err(format!("更新清单返回 HTTP {}", response.status()));
        }
        if let Some(len) = response.content_length() {
            if len as usize > MAX_MANIFEST_BYTES {
                return Err("更新清单体积异常，已拒绝解析".into());
            }
        }
        let bytes = response
            .bytes()
            .await
            .map_err(|e| format!("读取更新清单失败: {e}"))?;
        if bytes.len() > MAX_MANIFEST_BYTES {
            return Err("更新清单体积异常，已拒绝解析".into());
        }

        let manifest: UpdateManifest =
            serde_json::from_slice(&bytes).map_err(|e| format!("更新清单格式错误: {e}"))?;

        verify_manifest_signature(&manifest, key)?;

        // 防降级：只有更高版本才算「有更新」
        let current = super::parse_semver_tuple(&self.current_version)?;
        let target = super::parse_semver_tuple(&manifest.version)?;
        if target <= current {
            return Err(format!(
                "已是最新版本（当前 {}，清单 {}）",
                self.current_version, manifest.version
            ));
        }
        Ok(manifest)
    }

    /// 下载并校验安装包，成功后写入 pending 标记，等下次启动应用。
    pub async fn download_and_stage(&self, data_dir: &Path) -> Result<UpdateStatus, String> {
        let manifest = self
            .manifest
            .read()
            .ok()
            .and_then(|g| g.clone())
            .ok_or_else(|| "还没有可用的更新清单，请先检查更新".to_string())?;
        let key = self
            .public_key
            .read()
            .ok()
            .and_then(|g| *g)
            .ok_or_else(|| "未配置更新公钥，拒绝下载".to_string())?;

        self.set_status(|s| {
            s.phase = UpdatePhase::Downloading;
            s.message = None;
        });

        let response = self
            .client
            .get(&manifest.download_url)
            .send()
            .await
            .map_err(|e| format!("下载失败: {e}"))?;
        if !response.status().is_success() {
            let message = format!("下载返回 HTTP {}", response.status());
            self.set_status(|s| {
                s.phase = UpdatePhase::Failed;
                s.message = Some(message.clone());
            });
            return Err(message);
        }
        if let Some(len) = response.content_length() {
            if len > MAX_PACKAGE_BYTES {
                return Err("安装包超出体积上限，已拒绝下载".into());
            }
        }

        let mut bytes: Vec<u8> = Vec::new();
        let mut stream = response;
        while let Some(chunk) = stream.chunk().await.map_err(|e| format!("下载中断: {e}"))? {
            if bytes.len() as u64 + chunk.len() as u64 > MAX_PACKAGE_BYTES {
                let message = "安装包超出体积上限，已中止".to_string();
                self.set_status(|s| {
                    s.phase = UpdatePhase::Failed;
                    s.message = Some(message.clone());
                });
                return Err(message);
            }
            bytes.extend_from_slice(&chunk);
        }

        let staging_dir = data_dir.join("updates");
        std::fs::create_dir_all(&staging_dir).map_err(|e| format!("创建暂存目录失败: {e}"))?;
        verify_update_package(&manifest, &self.current_version, &bytes, &key, &staging_dir)
            .map_err(|e| {
                self.set_status(|s| {
                    s.phase = UpdatePhase::Failed;
                    s.message = Some(e.clone());
                });
                e
            })?;

        let staged = staging_dir.join(format!("staged-{}.exe", manifest.version));
        std::fs::write(&staged, &bytes).map_err(|e| format!("写入暂存文件失败: {e}"))?;

        // 再读一次校验落盘结果，避免磁盘写坏
        let written = std::fs::read(&staged).map_err(|e| format!("回读暂存文件失败: {e}"))?;
        if sha256_hex(&written) != sha256_hex(&bytes) {
            let _ = std::fs::remove_file(&staged);
            return Err("暂存文件校验失败，已删除".into());
        }

        let pending = PendingUpdate {
            version: manifest.version.clone(),
            staged_path: staged.to_string_lossy().to_string(),
            sha256: manifest.sha256.clone(),
        };
        let marker = data_dir.join("pending-update.json");
        std::fs::write(
            &marker,
            serde_json::to_vec_pretty(&pending).map_err(|e| e.to_string())?,
        )
        .map_err(|e| format!("写入更新标记失败: {e}"))?;

        self.set_status(|s| {
            s.phase = UpdatePhase::Staged;
            s.staged_path = Some(staged.to_string_lossy().to_string());
            s.message = Some(format!("{} 已下载并校验，重启后生效", manifest.version));
        });
        Ok(self.status())
    }
}

/// 启动时应用暂存更新。
///
/// Windows 允许重命名正在运行的 exe，所以顺序是：
/// 旧文件 → `.old`，复制新文件到原路径，失败则把 `.old` 改回来。
/// 只有下一次启动才会真正运行新版本。
pub fn apply_staged_update(data_dir: &Path, exe_path: &Path) -> Result<Option<String>, String> {
    let marker = data_dir.join("pending-update.json");
    let backup = exe_path.with_extension("exe.old");

    if !marker.exists() {
        // 上一次更新成功后遗留的备份，这里清理掉
        if backup.exists() {
            let _ = std::fs::remove_file(&backup);
        }
        return Ok(None);
    }

    let raw = std::fs::read(&marker).map_err(|e| format!("读取更新标记失败: {e}"))?;
    let pending: PendingUpdate =
        serde_json::from_slice(&raw).map_err(|e| format!("更新标记格式错误: {e}"))?;

    let staged = PathBuf::from(&pending.staged_path);
    if !staged.exists() {
        let _ = std::fs::remove_file(&marker);
        return Err("暂存文件已丢失，已取消本次更新".into());
    }
    let bytes = std::fs::read(&staged).map_err(|e| format!("读取暂存文件失败: {e}"))?;
    if sha256_hex(&bytes) != pending.sha256 {
        let _ = std::fs::remove_file(&staged);
        let _ = std::fs::remove_file(&marker);
        return Err("暂存文件与清单摘要不一致，已取消更新".into());
    }

    std::fs::rename(exe_path, &backup).map_err(|e| format!("无法让出旧程序: {e}"))?;
    match std::fs::copy(&staged, exe_path) {
        Ok(_) => {
            let written = std::fs::metadata(exe_path).map(|m| m.len()).unwrap_or(0);
            if written != bytes.len() as u64 {
                let _ = std::fs::remove_file(exe_path);
                let _ = std::fs::rename(&backup, exe_path);
                return Err("写入新程序后体积不一致，已回滚".into());
            }
            let _ = std::fs::remove_file(&staged);
            let _ = std::fs::remove_file(&marker);
            Ok(Some(pending.version))
        }
        Err(e) => {
            let _ = std::fs::rename(&backup, exe_path);
            Err(format!("替换程序失败，已回滚: {e}"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    fn sign(manifest: &mut UpdateManifest, key: &SigningKey) {
        let msg = format!(
            "{}|{}|{}|{}",
            manifest.version, manifest.arch, manifest.artifact_name, manifest.sha256
        );
        manifest.signature_hex = hex::encode(key.sign(msg.as_bytes()).to_bytes());
    }

    fn manifest() -> UpdateManifest {
        UpdateManifest {
            version: "0.5.0".into(),
            min_compatible_version: "0.4.0".into(),
            arch: "x86_64".into(),
            artifact_name: "ShangHao-RiftKit-0.5.0.exe".into(),
            download_url: "https://example.com/app.exe".into(),
            sha256: sha256_hex(b"payload"),
            signature_hex: String::new(),
            changelog: "test".into(),
        }
    }

    #[test]
    fn manifest_signature_roundtrip() {
        let key = SigningKey::from_bytes(&[9u8; 32]);
        let mut m = manifest();
        sign(&mut m, &key);
        assert!(verify_manifest_signature(&m, &key.verifying_key().to_bytes()).is_ok());

        // 改动任一签名覆盖字段都必须失败
        let mut tampered = m.clone();
        tampered.sha256 = sha256_hex(b"other");
        assert!(verify_manifest_signature(&tampered, &key.verifying_key().to_bytes()).is_err());
    }

    #[test]
    fn rejects_plain_https_and_non_x64() {
        let key = SigningKey::from_bytes(&[9u8; 32]);
        let mut m = manifest();
        m.download_url = "http://example.com/app.exe".into();
        sign(&mut m, &key);
        assert!(verify_manifest_signature(&m, &key.verifying_key().to_bytes()).is_err());

        let mut m2 = manifest();
        m2.arch = "arm64".into();
        sign(&mut m2, &key);
        assert!(verify_manifest_signature(&m2, &key.verifying_key().to_bytes()).is_err());
    }

    #[test]
    fn staged_update_swaps_and_cleans_up() {
        let dir = std::env::temp_dir().join(format!("sh_upd_{}", rand::random::<u32>()));
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("app.exe");
        std::fs::write(&exe, b"old-binary").unwrap();

        let staged = dir.join("staged.exe");
        std::fs::write(&staged, b"new-binary").unwrap();
        let pending = PendingUpdate {
            version: "0.5.0".into(),
            staged_path: staged.to_string_lossy().to_string(),
            sha256: sha256_hex(b"new-binary"),
        };
        std::fs::write(
            dir.join("pending-update.json"),
            serde_json::to_vec(&pending).unwrap(),
        )
        .unwrap();

        let applied = apply_staged_update(&dir, &exe).expect("apply");
        assert_eq!(applied.as_deref(), Some("0.5.0"));
        assert_eq!(std::fs::read(&exe).unwrap(), b"new-binary");
        assert!(!dir.join("pending-update.json").exists());
        assert!(!staged.exists());

        // 第二次调用没有标记，应当什么都不做
        assert!(apply_staged_update(&dir, &exe).unwrap().is_none());

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn staged_update_with_bad_hash_keeps_old_binary() {
        let dir = std::env::temp_dir().join(format!("sh_upd_bad_{}", rand::random::<u32>()));
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("app.exe");
        std::fs::write(&exe, b"old-binary").unwrap();

        let staged = dir.join("staged.exe");
        std::fs::write(&staged, b"tampered").unwrap();
        let pending = PendingUpdate {
            version: "0.5.0".into(),
            staged_path: staged.to_string_lossy().to_string(),
            sha256: sha256_hex(b"expected"),
        };
        std::fs::write(
            dir.join("pending-update.json"),
            serde_json::to_vec(&pending).unwrap(),
        )
        .unwrap();

        assert!(apply_staged_update(&dir, &exe).is_err());
        assert_eq!(std::fs::read(&exe).unwrap(), b"old-binary");
        assert!(!dir.join("pending-update.json").exists());

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn unconfigured_service_refuses_to_update() {
        let service = UpdateService::new("0.4.0");
        assert!(!service.is_configured());
        assert_eq!(service.status().phase, UpdatePhase::Idle);

        let runtime = tokio::runtime::Runtime::new().expect("runtime");
        let status = runtime.block_on(service.check());
        assert_eq!(status.phase, UpdatePhase::Failed);
        assert!(status
            .message
            .as_deref()
            .unwrap_or_default()
            .contains("公钥"));
    }

    #[test]
    fn configured_service_marks_signature_verification_requirement() {
        let service = UpdateService::new("0.4.0");
        let key = hex::encode([7u8; 32]);
        service.configure(Some("https://example.com/latest.json".into()), Some(key));
        assert!(service.is_configured());
    }
}
