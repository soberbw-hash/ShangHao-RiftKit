import fs from "node:fs";
import path from "node:path";
import { resolveSyncVersions } from "./sync-config.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const ASSET_OUT = path.join(ROOT, "public", "lol-assets");
const DATA_OUT = path.join(ROOT, "src", "data");
let DDRAGON_VER = process.env.DDRAGON_VER || "16.24.1";
let CDRAGON_PATCH = process.env.CDRAGON_PATCH || DDRAGON_VER.split(".").slice(0, 2).join(".");

async function fetchJson(url) {
  if (process.env.RIFTKIT_DATA_CACHE) {
    const key = path.basename(new URL(url).pathname, ".json");
    return JSON.parse(fs.readFileSync(path.join(process.env.RIFTKIT_DATA_CACHE, key === "zh_cn" ? "arena" : key), "utf8"));
  }
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (e) {
      if (i === 2) throw e;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
}

async function downloadFile(url, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (fs.existsSync(dest) && fs.statSync(dest).size > 200) return true;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) return false;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100) return false;
      fs.writeFileSync(dest, buf);
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    }
  }
  return false;
}

async function batchRun(tasks, concurrency = 14) {
  const results = [];
  for (let i = 0; i < tasks.length; i += concurrency) {
    results.push(...(await Promise.all(tasks.slice(i, i + concurrency).map((fn) => fn()))));
  }
  return results;
}

function cleanRiotHtml(raw, dataValues = {}) {
  if (!raw) return "";
  let s = String(raw)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/%i:[^%]+%/g, "");
  s = s.replace(/@([A-Za-z0-9_.*]+?)@/g, (_m, expr) => {
    const key = expr.split("*")[0];
    const val = dataValues[key];
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === "number") {
      const n = expr.includes("*100") ? Math.round(val[0] * 100) : Math.round(val[0] * 10) / 10;
      return String(n);
    }
    return "若干";
  });
  return s.replace(/\s+/g, " ").trim();
}

function mapRarity(r) {
  if (r === "kPrismatic" || r === 2) return "棱彩";
  if (r === "kGold" || r === 1) return "金色";
  return "银色";
}

function mapTagLabel(tags = []) {
  const tagMap = {
    kDamage: "输出伤害",
    kResilience: "防御坦度",
    kSpeed: "机动移速",
    kAlly: "团队辅助",
    kEconomy: "经济发育",
    kUtility: "功能冷却",
    kQuest: "任务觉醒",
    kQuestline: "系列任务",
    kGeneral: "通用强化",
  };
  const labels = (tags || []).map((t) => tagMap[t]).filter(Boolean);
  return labels.slice(0, 2).join(" / ") || "综合强化";
}

function cdragonAssetUrl(rawPath) {
  if (!rawPath) return null;
  const rel = String(rawPath).replace(/^\/lol-game-data\/assets\//i, "").replace(/^assets\//i, "").toLowerCase();
  return `https://raw.communitydragon.org/${CDRAGON_PATCH}/plugins/rcp-be-lol-game-data/global/default/assets/${rel}`;
}

async function main() {
  const versions = await resolveSyncVersions();
  DDRAGON_VER = versions.ddragon;
  CDRAGON_PATCH = versions.cdragonPatch;
  console.log(`数据版本：Data Dragon ${DDRAGON_VER} · CommunityDragon ${CDRAGON_PATCH}${versions.opggPatch ? ` · OP.GG ${versions.opggPatch}` : ""}`);
  console.log("Fetching DataDragon runesReforged & championFull, plus CommunityDragon augments...");
  const [runesTrees, champFull, cherryAugs, arenaData] = await Promise.all([
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/zh_CN/runesReforged.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/data/zh_CN/championFull.json`),
    fetchJson(`https://raw.communitydragon.org/${CDRAGON_PATCH}/plugins/rcp-be-lol-game-data/global/zh_cn/v1/cherry-augments.json`),
    fetchJson(`https://raw.communitydragon.org/${CDRAGON_PATCH}/cdragon/arena/zh_cn.json`),
  ]);

  // 1. 全量 62 符文
  const fullRunes = [];
  const runeTasks = [];
  for (const tree of runesTrees) {
    tree.slots.forEach((slot, slotIndex) => {
      for (const r of slot.runes) {
        const iconUrl = `https://ddragon.leagueoflegends.com/cdn/img/${r.icon}`;
        const dest = path.join(ASSET_OUT, "runes", `${r.id}.png`);
        runeTasks.push(() => downloadFile(iconUrl, dest));
        fullRunes.push({
          id: r.id,
          treeId: tree.id,
          tree: tree.name,
          slotIndex,
          isKeystone: slotIndex === 0,
          name: r.name,
          summary: cleanRiotHtml(r.shortDesc),
          iconPath: r.icon,
        });
      }
    });
  }
  const runeDl = await batchRun(runeTasks, 16);
  console.log(`Runes: ${fullRunes.length}, icons ok: ${runeDl.filter(Boolean).length}/${runeTasks.length}`);

  fs.writeFileSync(
    path.join(DATA_OUT, "generatedRunes.ts"),
    `// Auto-generated from Riot Data Dragon ${DDRAGON_VER} zh_CN runesReforged.json\n` +
      `export interface GeneratedRuneMeta {\n` +
      `  id: number;\n` +
      `  treeId: number;\n` +
      `  tree: string;\n` +
      `  slotIndex: number;\n` +
      `  isKeystone: boolean;\n` +
      `  name: string;\n` +
      `  summary: string;\n` +
      `  iconPath: string;\n` +
      `}\n\n` +
      `export const GENERATED_RUNES_DB: GeneratedRuneMeta[] = ${JSON.stringify(fullRunes, null, 2)};\n`,
    "utf8",
  );

  // 2. 全量海克斯大乱斗 + 斗魂海克斯强化
  const arenaByApi = new Map();
  for (const a of arenaData.augments || []) {
    if (a.apiName) arenaByApi.set(a.apiName.toLowerCase(), a);
  }

  // 保留原有的 8 个手写精编别名，方便兼容收藏 ID
  const curatedIdsByName = new Map([
    ["秘术冲拳", "aug-mystic-punch"],
    ["珠光护手", "aug-jeweled-gauntlet"],
    ["法术射手", "aug-marksmage"],
    ["顶级发明家", "aug-apex-inventor"],
    ["海洋龙魂", "aug-ocean-soul"],
    ["灵巧", "aug-deft"],
    ["巨人杀手", "aug-goliath"],
    ["递归", "aug-recursion"],
  ]);

  const seenModeName = new Set();
  const augmentsOut = [];
  const augmentTasks = [];
  const iconFileByCdn = new Map();

  for (const item of cherryAugs) {
    const rawNameId = String(item.augmentNameId || "");
    const name = String(item.nameTRA || item.simpleNameTRA || "").trim();
    if (!name || item.rarity === "kEventChoice") continue;

    const isAram = rawNameId.startsWith("ARAM_");
    const mode = isAram ? "海克斯大乱斗" : "斗魂竞技场";
    const dedupKey = `${mode}:${name}`;
    if (seenModeName.has(dedupKey)) continue;
    seenModeName.add(dedupKey);

    const baseKey = rawNameId.replace(/^ARAM_/, "").toLowerCase();
    const arenaMatch = arenaByApi.get(baseKey);
    const id = curatedIdsByName.get(name) || `aug-${item.id}`;
    const cdnUrl = cdragonAssetUrl(item.augmentLargeIconPath || item.augmentSmallIconPath || arenaMatch?.iconLarge);

    let localFileName = null;
    if (curatedIdsByName.has(name)) {
      localFileName = `${curatedIdsByName.get(name)}.png`;
    } else if (cdnUrl) {
      const basePng = path.basename(new URL(cdnUrl).pathname);
      localFileName = basePng;
      if (!iconFileByCdn.has(basePng)) {
        iconFileByCdn.set(basePng, cdnUrl);
        augmentTasks.push(() => downloadFile(cdnUrl, path.join(ASSET_OUT, "augments", basePng)));
      }
    }

    const cleanedDesc = arenaMatch?.desc
      ? cleanRiotHtml(arenaMatch.desc, arenaMatch.dataValues)
      : arenaMatch?.tooltip
        ? cleanRiotHtml(arenaMatch.tooltip, arenaMatch.dataValues)
        : "";
    const tagText = mapTagLabel(item.augmentDisplayTags);
    const description = cleanedDesc || `${mode}海克斯强化（${tagText}），对局内提供对应强化增益。`;

    augmentsOut.push({
      id,
      name,
      tier: mapRarity(item.rarity),
      mode,
      category: tagText,
      description,
      fitRoles: tagText.includes("任务")
        ? "适合特定机制或成长流英雄"
        : tagText.includes("坦度")
          ? "坦克 / 重装战士"
          : tagText.includes("辅助")
            ? "软辅 / 保护型英雄"
            : tagText.includes("输出")
              ? "输出法师 / 射手 / 刺客"
              : "海克斯模式通用适配",
      iconUrl: localFileName ? `/lol-assets/augments/${localFileName}` : undefined,
      cdnFallbackUrl: cdnUrl ?? undefined,
    });
  }

  const tierRank = { 棱彩: 0, 金色: 1, 银色: 2 };
  augmentsOut.sort((a, b) => {
    if (a.mode !== b.mode) return a.mode === "海克斯大乱斗" ? -1 : 1;
    return (tierRank[a.tier] ?? 9) - (tierRank[b.tier] ?? 9);
  });

  const augDl = await batchRun(augmentTasks, 16);
  console.log(
    `Augments: ${augmentsOut.length} (ARAM: ${augmentsOut.filter((x) => x.mode === "海克斯大乱斗").length}, Arena: ${augmentsOut.filter((x) => x.mode === "斗魂竞技场").length}), unique icons ok: ${augDl.filter(Boolean).length}/${augmentTasks.length}`,
  );

  fs.writeFileSync(
    path.join(DATA_OUT, "generatedAugments.ts"),
    `// Auto-generated from CommunityDragon zh_cn cherry-augments.json & arena/zh_cn.json\n` +
      `import type { AugmentMeta } from "@/types/domain";\n\n` +
      `export const GENERATED_AUGMENTS_DB: AugmentMeta[] = ${JSON.stringify(augmentsOut, null, 2)};\n`,
    "utf8",
  );

  // 3. 全英雄官方皮肤数据
  const skinsMap = {};
  let skinCount = 0;
  for (const champ of Object.values(champFull.data)) {
    const cid = Number(champ.key);
    const skins = (champ.skins || [])
      .filter((s) => !s.parentSkin)
      .map((s) => {
        skinCount++;
        return {
          id: Number(s.id),
          num: Number(s.num),
          name: s.name === "default" ? `经典原画 · ${champ.title}` : s.name,
        };
      });
    skinsMap[cid] = { key: champ.id, name: champ.title, title: champ.name, skins };
  }
  console.log(`Champions with skins: ${Object.keys(skinsMap).length}, total skins: ${skinCount}`);

  fs.writeFileSync(
    path.join(DATA_OUT, "generatedSkins.ts"),
    `// Auto-generated from Riot Data Dragon ${DDRAGON_VER} zh_CN championFull.json\n` +
      `export interface ChampionSkinEntry {\n` +
      `  id: number;\n` +
      `  num: number;\n` +
      `  name: string;\n` +
      `}\n\n` +
      `export interface ChampionSkinsBundle {\n` +
      `  key: string;\n` +
      `  name: string;\n` +
      `  title: string;\n` +
      `  skins: ChampionSkinEntry[];\n` +
      `}\n\n` +
      `export const GENERATED_CHAMPION_SKINS: Record<number, ChampionSkinsBundle> = ${JSON.stringify(skinsMap)};\n`,
    "utf8",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
