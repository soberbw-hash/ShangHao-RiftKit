#!/usr/bin/env node
/**
 * 为一次发布生成签名清单（Ed25519）。
 *
 * 用法：
 *   node scripts/sign-update.mjs --exe "release/ShangHao-RiftKit-便携版/上号-峡谷工具箱.exe" \
 *        --version 0.4.1 --url https://你的域名/ShangHao-RiftKit-0.4.1.exe --out release
 *
 * 首次运行会在 `.keys/update-signing-key.pem` 生成签名私钥（.pem 已被 .gitignore 忽略）。
 * 私钥**只能留在发布者本机**，丢失后无法再签发可被旧版本接受的更新。
 *
 * 产物：
 *   <out>/latest.json      更新清单（客户端拉取这个）
 *   <out>/<artifact>.exe   把 exe 复制到 out 目录，方便一起上传
 *   终端会打印 publicKeyHex —— 填进应用「更新源配置」即可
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

const exePath = path.resolve(root, arg("exe", "release/ShangHao-RiftKit-便携版/上号-峡谷工具箱.exe"));
const version = arg("version", "");
const downloadUrl = arg("url", "");
const outDir = path.resolve(root, arg("out", "release"));
const keyPath = path.resolve(root, arg("key", ".keys/update-signing-key.pem"));

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error("必须提供 --version，且形如 0.4.1");
  process.exit(1);
}
if (!downloadUrl.startsWith("https://")) {
  console.error("--url 必须是 https:// 地址（客户端只接受 HTTPS 更新源）");
  process.exit(1);
}
if (!fs.existsSync(exePath)) {
  console.error(`找不到安装包：${exePath}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(keyPath), { recursive: true });
let privateKey;
if (fs.existsSync(keyPath)) {
  privateKey = crypto.createPrivateKey(fs.readFileSync(keyPath));
  console.log(`使用已有签名私钥：${keyPath}`);
} else {
  const pair = crypto.generateKeyPairSync("ed25519");
  fs.writeFileSync(keyPath, pair.privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
  privateKey = pair.privateKey;
  console.log(`已生成新的签名私钥：${keyPath}`);
  console.log("⚠ 请立刻备份该文件，并确保它不会被提交到仓库。");
}

const publicKeyRaw = crypto
  .createPublicKey(privateKey)
  .export({ format: "der", type: "spki" })
  .subarray(-32);
const publicKeyHex = Buffer.from(publicKeyRaw).toString("hex");

// 附件名会进 HTTPS 路径与签名原文，只保留 ASCII；中文文件名会被剥空，因此兜底成英文名
const cleaned = path
  .basename(exePath)
  .replace(/[^\x20-\x7E]/g, "")
  .replace(/^[-_.\s]+/, "");
const artifactName = cleaned.length > 4 ? cleaned : `ShangHao-RiftKit-${version}.exe`;
const bytes = fs.readFileSync(exePath);
const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");

// 与 Rust 端 verify_manifest_signature 的签名原文完全一致
const payload = `${version}|x86_64|${artifactName}|${sha256}`;
const signatureHex = crypto.sign(null, Buffer.from(payload, "utf8"), privateKey).toString("hex");

// 自检：签名必须能被对应公钥验证通过
const verifyKey = crypto.createPublicKey({
  key: Buffer.concat([
    // SPKI 头（Ed25519）
    Buffer.from("302a300506032b6570032100", "hex"),
    Buffer.from(publicKeyRaw),
  ]),
  format: "der",
  type: "spki",
});
if (!crypto.verify(null, Buffer.from(payload, "utf8"), verifyKey, Buffer.from(signatureHex, "hex"))) {
  console.error("自检失败：签名无法通过验证，已中止");
  process.exit(1);
}

const manifest = {
  version,
  minCompatibleVersion: arg("min", "0.4.0"),
  arch: "x86_64",
  artifactName,
  downloadUrl,
  sha256,
  signatureHex,
  changelog: arg("notes", `ShangHao RiftKit ${version}`),
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "latest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
fs.copyFileSync(exePath, path.join(outDir, artifactName));

console.log("\n已生成：");
console.log(`  清单      ${path.join(outDir, "latest.json")}`);
console.log(`  安装包    ${path.join(outDir, artifactName)}`);
console.log(`   SHA-256  ${sha256}`);
console.log(`\n把 publicKeyHex 填到应用「更新源」配置里：\n  ${publicKeyHex}`);
console.log(`\n清单地址填：${downloadUrl.replace(/\/[^/]*$/, "/latest.json")}`);
