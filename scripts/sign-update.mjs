#!/usr/bin/env node
/**
 * 生成一次发布的签名清单（Ed25519，清单格式 v2）。
 *
 * 私钥来源（按优先级）：
 *   1. 环境变量 RIFTKIT_SIGNING_KEY：PEM 文本（发布环境用 Secret 注入，推荐）
 *   2. --key <path>：本地 PEM 文件（默认 .keys/update-signing-key.pem，已在 .gitignore）
 * 私钥缺失时**不会**自动生成新密钥——那会让所有已发布版本失去可信升级路径。
 * 确需首次初始化，显式加 --init-key。
 *
 * 用法：
 *   node scripts/sign-update.mjs --exe "artifacts/release/ShangHao-RiftKit-0.6.0-win64.exe" \
 *        --version 0.6.0 \
 *        --url https://github.com/soberbw-hash/ShangHao-RiftKit/releases/download/v0.6.0/ShangHao-RiftKit-0.6.0-win64.exe \
 *        --out artifacts/release
 *
 * 产物：
 *   latest.json          更新清单（客户端拉取 releases/latest/download/latest.json）
 *   <artifact>           复制到输出目录，便于随 Release 一起上传
 *   public-key.txt       本次使用的公钥（用于核对，不是秘密）
 *
 * 签名原文（v2）：`{productId}|{version}|{arch}|{artifactName}|{sha256}`
 * 旧客户端只认 v1 四字段格式，因此同时写出 latest-v1.json，供仍在使用
 * 0.3.x 的用户手动升级时使用（见 docs/UPDATE_PROTOCOL.md「兼容路径」）。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const hasFlag = (name) => args.includes(`--${name}`);

const productId = arg("product-id", "com.shanghao.riftkit");
const version = arg("version", "");
const downloadUrl = arg("url", "");
const outDir = path.resolve(root, arg("out", "artifacts/release"));
const keyPath = path.resolve(root, arg("key", ".keys/update-signing-key.pem"));
const schemaVersion = Number(arg("schema", "2"));
const changelogRaw = arg("notes", "");
// 清单只放摘要，完整发布说明在 Release 页面；避免把整篇 notes 塞进清单
const changelog = changelogRaw.replace(/\r/g, "").trim().slice(0, 1200);

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("必须提供 --version，且形如 0.6.0");
  process.exit(1);
}
if (!downloadUrl.startsWith("https://")) {
  console.error("--url 必须是 https:// 地址（客户端只接受 HTTPS 更新源）");
  process.exit(1);
}
if (![1, 2].includes(schemaVersion)) {
  console.error("--schema 只支持 1 或 2");
  process.exit(1);
}

const exePath = path.resolve(root, arg("exe", ""));
if (!arg("exe", "") || !fs.existsSync(exePath)) {
  console.error(`找不到待签名的安装包：${exePath || "(未指定 --exe)"}`);
  process.exit(1);
}

let privateKey;
const envKey = process.env.RIFTKIT_SIGNING_KEY;
if (envKey && envKey.includes("PRIVATE KEY")) {
  privateKey = crypto.createPrivateKey(envKey);
  console.log("使用环境变量 RIFTKIT_SIGNING_KEY 中的私钥");
} else if (fs.existsSync(keyPath)) {
  privateKey = crypto.createPrivateKey(fs.readFileSync(keyPath));
  console.log(`使用本地签名私钥：${keyPath}`);
} else if (hasFlag("init-key")) {
  fs.mkdirSync(path.dirname(keyPath), { recursive: true });
  const pair = crypto.generateKeyPairSync("ed25519");
  fs.writeFileSync(keyPath, pair.privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
  privateKey = pair.privateKey;
  console.log(`已生成新的签名私钥：${keyPath}`);
  console.log("⚠ 立刻备份到 Secret 管理器；丢失后无法再签发可被旧版本接受的更新。");
} else {
  console.error("找不到签名私钥。请设置 RIFTKIT_SIGNING_KEY，或用 --key 指定 PEM 文件。");
  process.exit(1);
}

const publicKeyRaw = crypto
  .createPublicKey(privateKey)
  .export({ format: "der", type: "spki" })
  .subarray(-32);
const publicKeyHex = Buffer.from(publicKeyRaw).toString("hex");

// 附件名会进 HTTPS 路径与签名原文，只保留 ASCII；中文名会被剥空，因此兜底成英文名
const cleaned = path
  .basename(exePath)
  .replace(/[^\x20-\x7E]/g, "")
  .replace(/^[-_.\s]+/, "");
const artifactName =
  arg("name", "") || (cleaned.length > 4 ? cleaned : `ShangHao-RiftKit-${version}-win64.exe`);

const bytes = fs.readFileSync(exePath);
const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");

const sign = (payload) => crypto.sign(null, Buffer.from(payload, "utf8"), privateKey).toString("hex");

const payloadV2 = `${productId}|${version}|x86_64|${artifactName}|${sha256}`;
const payloadV1 = `${version}|x86_64|${artifactName}|${sha256}`;
const signatureHex = sign(schemaVersion === 2 ? payloadV2 : payloadV1);

// 自检：签名必须能被对应公钥验证通过，否则绝不写出清单
const verifyKey = crypto.createPublicKey({
  key: Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"), // Ed25519 SPKI 头
    Buffer.from(publicKeyRaw),
  ]),
  format: "der",
  type: "spki",
});
const verifyPayload = schemaVersion === 2 ? payloadV2 : payloadV1;
if (!crypto.verify(null, Buffer.from(verifyPayload, "utf8"), verifyKey, Buffer.from(signatureHex, "hex"))) {
  console.error("自检失败：签名无法通过验证，已中止");
  process.exit(1);
}

const baseManifest = {
  schemaVersion,
  productId: schemaVersion === 2 ? productId : undefined,
  version,
  minCompatibleVersion: arg("min", "0.5.0"),
  arch: "x86_64",
  artifactName,
  downloadUrl,
  sha256,
  signatureHex,
  changelog: changelog || `峡谷工具箱 ${version}`,
};
if (schemaVersion === 1) delete baseManifest.productId;

const manifestName = arg("manifest-name", schemaVersion === 2 ? "latest.json" : "latest-v1.json");
const manifestPath = path.join(outDir, manifestName);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(manifestPath, `${JSON.stringify(baseManifest, null, 2)}\n`);

// 兼容路径：正式更新清单才顺带产出 v1 清单，只给还在 0.3.x 的用户手动升级用
if (schemaVersion === 2 && manifestName === "latest.json") {
  const legacy = {
    version,
    minCompatibleVersion: arg("min", "0.5.0"),
    arch: "x86_64",
    artifactName,
    downloadUrl,
    sha256,
    signatureHex: sign(payloadV1),
    changelog: baseManifest.changelog,
  };
  const legacyPath = path.join(outDir, "latest-v1.json");
  fs.writeFileSync(legacyPath, `${JSON.stringify(legacy, null, 2)}\n`);
  console.log(`  兼容清单  ${legacyPath}`);
}

const artifactOut = path.join(outDir, artifactName);
if (path.resolve(artifactOut) !== path.resolve(exePath)) {
  fs.copyFileSync(exePath, artifactOut);
}
fs.writeFileSync(path.join(outDir, "public-key.txt"), `${publicKeyHex}\n`);

console.log("\n已生成：");
console.log(`  清单      ${manifestPath}`);
console.log(`  安装包    ${artifactOut}`);
console.log(`  SHA-256   ${sha256}`);
console.log(`  公钥      ${publicKeyHex}`);
console.log(`\n稳定清单入口（随 Release 上传后生效）：\n  https://github.com/soberbw-hash/ShangHao-RiftKit/releases/latest/download/latest.json`);
