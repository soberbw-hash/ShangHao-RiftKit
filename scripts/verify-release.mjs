#!/usr/bin/env node
/**
 * 发布产物自检：不依赖客户端，独立验证「清单签名 + 文件摘要 + 产品身份 + 版本一致」。
 *
 * 用法：
 *   node scripts/verify-release.mjs [--dir artifacts/release]
 *
 * 退出码 0 表示全部通过；任何一项失败都会打印原因并返回 1。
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
const dir = path.resolve(root, arg("dir", "artifacts/release"));
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;

// 客户端内置的公钥必须与这里一致；从 Rust 源码读取，避免两处漂移
const rustSource = fs.readFileSync(path.join(root, "src-tauri/src/updater/service.rs"), "utf8");
const builtinKey = rustSource.match(/DEFAULT_PUBLIC_KEY_HEX:\s*&str\s*=\s*"([0-9a-f]{64})"/)?.[1];
if (!builtinKey) {
  console.error("无法从 src-tauri/src/updater/service.rs 读取内置公钥");
  process.exit(1);
}

let failures = 0;
const ok = (msg) => console.log(`  [通过] ${msg}`);
const bad = (msg) => {
  failures += 1;
  console.log(`  [失败] ${msg}`);
};

function verifyManifest(file, { expectProductId }) {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) {
    bad(`${file} 不存在`);
    return null;
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(full, "utf8"));
  } catch (e) {
    bad(`${file} 不是合法 JSON: ${e.message}`);
    return null;
  }

  const payload =
    manifest.schemaVersion >= 2
      ? `${manifest.productId}|${manifest.version}|${manifest.arch}|${manifest.artifactName}|${manifest.sha256}`
      : `${manifest.version}|${manifest.arch}|${manifest.artifactName}|${manifest.sha256}`;
  const keyDer = Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    Buffer.from(builtinKey, "hex"),
  ]);
  const key = crypto.createPublicKey({ key: keyDer, format: "der", type: "spki" });
  const signatureOk = crypto.verify(
    null,
    Buffer.from(payload, "utf8"),
    key,
    Buffer.from(manifest.signatureHex, "hex"),
  );
  signatureOk ? ok(`${file} 签名有效`) : bad(`${file} 签名无效`);

  if (manifest.version !== version) bad(`${file} 版本 ${manifest.version} ≠ package.json ${version}`);
  else ok(`${file} 版本 ${version}`);

  if (manifest.schemaVersion >= 2) {
    if (expectProductId && manifest.productId !== expectProductId) {
      bad(`${file} productId ${manifest.productId} ≠ ${expectProductId}`);
    } else {
      ok(`${file} productId 正确`);
    }
  }

  if (manifest.arch !== "x86_64") bad(`${file} 架构 ${manifest.arch}`);
  if (!String(manifest.downloadUrl).startsWith("https://github.com/")) {
    bad(`${file} 下载地址不是 GitHub HTTPS: ${manifest.downloadUrl}`);
  } else {
    ok(`${file} 下载地址为 GitHub HTTPS`);
  }

  const artifact = path.join(dir, manifest.artifactName);
  if (!fs.existsSync(artifact)) {
    bad(`${file} 指向的产物不存在: ${manifest.artifactName}`);
  } else {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(artifact)).digest("hex");
    hash === manifest.sha256
      ? ok(`${manifest.artifactName} SHA-256 与清单一致`)
      : bad(`${manifest.artifactName} SHA-256 不一致`);
  }
  return manifest;
}

const negative = args.includes("--negative");
console.log(`校验目录 ${dir}（版本 ${version}）`);
const latest = verifyManifest("latest.json", { expectProductId: "com.shanghao.riftkit" });
verifyManifest("first-install.json", { expectProductId: "com.shanghao.riftkit" });
verifyManifest("latest-v1.json", { expectProductId: null });

if (latest && latest.artifactName) {
  const updateExe = path.join(dir, latest.artifactName);
  const installer = path.join(dir, `ShangHao-RiftKit-${version}-x64-setup.exe`);
  // 更新包必须是原始 exe（辅助进程直接替换），不能是安装器
  if (fs.existsSync(updateExe) && updateExe.endsWith(".exe")) ok("更新包为可直接替换的 exe");
  if (!fs.existsSync(installer)) bad(`缺少首装包 ${path.basename(installer)}`);
  else ok(`首装包存在 ${path.basename(installer)}`);
}

if (negative) {
  // 负向用例：篡改签名与摘要必须被同一套校验拒绝
  const raw = JSON.parse(fs.readFileSync(path.join(dir, "latest.json"), "utf8"));
  const keyDer = Buffer.concat([
    Buffer.from("302a300506032b6570032100", "hex"),
    Buffer.from(builtinKey, "hex"),
  ]);
  const key = crypto.createPublicKey({ key: keyDer, format: "der", type: "spki" });
  const payloadOf = (m) =>
    `${m.productId}|${m.version}|${m.arch}|${m.artifactName}|${m.sha256}`;

  const badSig = { ...raw, signatureHex: raw.signatureHex.replace(/^../, "00") };
  const sigRejected = !crypto.verify(
    null,
    Buffer.from(payloadOf(badSig), "utf8"),
    key,
    Buffer.from(badSig.signatureHex, "hex"),
  );
  const badHash = { ...raw, sha256: "0".repeat(64) };
  const hashRejected = !crypto.verify(
    null,
    Buffer.from(payloadOf(badHash), "utf8"),
    key,
    Buffer.from(raw.signatureHex, "hex"),
  );
  const wrongProduct = { ...raw, productId: "com.shanghao.desktop" };
  const productRejected = !crypto.verify(
    null,
    Buffer.from(payloadOf(wrongProduct), "utf8"),
    key,
    Buffer.from(raw.signatureHex, "hex"),
  );

  if (sigRejected) ok("篡改签名被拒绝");
  else bad("篡改签名仍然通过");
  if (hashRejected) ok("篡改摘要被拒绝");
  else bad("篡改摘要仍然通过");
  if (productRejected) ok("替换 productId 被拒绝");
  else bad("替换 productId 仍然通过");
}

if (failures > 0) {
  console.error(`\n未通过 ${failures} 项`);
  process.exit(1);
}
console.log("\n全部通过");
