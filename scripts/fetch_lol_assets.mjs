import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "public", "lol-assets");
const VERSION = "16.23.1";

async function fetchJson(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (i === retries - 1) throw err;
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
      await new Promise((r) => setTimeout(r, 350 * (i + 1)));
    }
  }
  return false;
}

async function batchRun(tasks, concurrency = 10) {
  const results = [];
  for (let i = 0; i < tasks.length; i += concurrency) {
    results.push(...(await Promise.all(tasks.slice(i, i + concurrency).map((fn) => fn()))));
  }
  return results;
}

async function main() {
  console.log(`Fetching DataDragon ${VERSION} zh_CN metadata...`);
  const [champRes, itemRes, spellRes, runesData] = await Promise.all([
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/data/zh_CN/champion.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/data/zh_CN/item.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/data/zh_CN/summoner.json`),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/data/zh_CN/runesReforged.json`),
  ]);

  const champData = champRes.data;
  const itemData = itemRes.data;
  const spellData = spellRes.data;

  const wantedChampKeys = Object.keys(champData);

  const champLookup = {};
  const tasks = [];
  let champOk = 0;

  for (const key of wantedChampKeys) {
    const info = champData[key];
    if (!info) continue;
    champLookup[key] = { id: Number(info.key), name: info.name, title: info.title };
    tasks.push(async () => {
      const ok = await downloadFile(
        `https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/champion/${key}.png`,
        path.join(OUT, "champions", `${key}.png`),
      );
      if (ok) champOk++;
    });
  }

  // 全部英雄技能图标：本地缓存，避免运行时依赖 CDN（社区源会限流，表现为「有的英雄有图标、有的空白」）
  const allKeys = Object.keys(champLookup).filter((k) => /^[A-Za-z][A-Za-z0-9]*$/.test(k));
  let abilityOk = 0;
  const SLOTS = ["Q", "W", "E", "R"];
  for (const key of allKeys) {
    // DDragon 有该英雄详情时用它（图标文件名最准）；新英雄缺失时退回 CommunityDragon
    let detail = null;
    try {
      detail = (await fetchJson(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/data/zh_CN/champion/${key}.json`)).data[key];
    } catch {
      detail = null;
    }
    if (detail) {
      const passiveImg = detail.passive?.image?.full;
      if (passiveImg) {
        tasks.push(async () => {
          if (await downloadFile(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/passive/${passiveImg}`, path.join(OUT, "abilities", `${key}_P.png`))) abilityOk++;
        });
      }
      detail.spells?.forEach((sp, idx) => {
        const file = sp?.image?.full;
        if (!file) return;
        tasks.push(async () => {
          if (await downloadFile(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/spell/${file}`, path.join(OUT, "abilities", `${key}_${SLOTS[idx]}.png`))) abilityOk++;
        });
      });
    }
    // 无论 DDragon 成功与否，都补齐 5 个槽位（已存在且体积正常的会跳过）
    for (const slot of ["P", ...SLOTS]) {
      tasks.push(async () => {
        const dest = path.join(OUT, "abilities", `${key}_${slot}.png`);
        if (fs.existsSync(dest) && fs.statSync(dest).size > 200) {
          abilityOk++;
          return;
        }
        if (await downloadFile(`https://cdn.communitydragon.org/latest/champion/${key}/ability-icon/${slot.toLowerCase()}`, dest)) abilityOk++;
      });
    }
    // 每 20 个英雄让出一次，避免把社区 CDN 打限流
    if (allKeys.indexOf(key) % 20 === 19) await new Promise((r) => setTimeout(r, 250));
  }

  // Items
  const wantedItemNames = new Set([
    "多兰之戒", "多兰之刃", "多兰之盾", "生命药水", "控制守卫", "监视图腾", "云游图鉴", "焰爪猫幼崽",
    "法师之靴", "铁板靴", "水银之靴", "狂战士胫甲", "明朗之靴", "轻灵之靴",
    "卢登的伙伴", "影焰", "中娅沙漏", "灭世者的死亡之帽", "虚空之杖",
    "三相之力", "星蚀", "焚天", "黑色切割者", "斯特拉克的挑战护手", "守护天使",
    "海妖杀手", "鬼索的狂暴之刃", "纳什之牙", "界弓", "育恩塔尔荒野箭", "卢安娜的飓风", "无尽之刃",
    "多米尼克领主的致意", "饮血剑", "破败王者之刃", "不朽盾弓", "死亡之舞", "智慧末刃",
    "钢铁烈阳之匣", "骑士之誓", "基克的聚合", "冰霜之心", "米凯尔的祝福",
    "挺进破坏者", "亡者的板甲", "自然之力", "兰顿之兆",
    "月石再生器", "炽热香炉", "流水法杖", "救赎", "舒瑞娅的战歌",
    "收集者", "风暴狂涌", "炽天使之拥", "恶意", "心之钢", "无终恨意",
  ]);
  const itemNameToId = {};
  for (const [iidStr, idata] of Object.entries(itemData)) {
    const iid = Number(iidStr);
    if (wantedItemNames.has(idata.name) && iid < 10000) {
      if (!(idata.name in itemNameToId) || iid < itemNameToId[idata.name]) {
        itemNameToId[idata.name] = iid;
      }
    }
  }
  const extraIds = [
    3078, 6655, 3031, 3157, 3190, 6692, 3020, 4645, 3089, 1056, 3153, 6673, 3006, 6333, 1054,
    3869, 3109, 3158, 2055, 3340, 3047, 3111, 3071, 3053, 3026, 6672, 3124, 3115, 3085,
    3036, 3072, 6631, 3742, 4401, 3143, 6617, 3504, 6616, 3107, 2065, 1055, 2003,
    1101, 1102, 1103, 3865, 3135, 3091, 3110, 3222, 6610, 6676,
  ];
  const allItemIds = Array.from(new Set([...Object.values(itemNameToId), ...extraIds])).sort((a, b) => a - b);
  let itemOk = 0;
  const validItems = {};
  for (const iid of allItemIds) {
    const info = itemData[String(iid)];
    if (!info) continue;
    tasks.push(async () => {
      if (await downloadFile(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/item/${iid}.png`, path.join(OUT, "items", `${iid}.png`))) {
        itemOk++;
        validItems[iid] = info.name;
      }
    });
  }

  // Spells
  let spellOk = 0;
  const wantedSpells = new Set([1, 3, 4, 6, 7, 11, 12, 14, 21, 32]);
  for (const sdata of Object.values(spellData)) {
    const skey = Number(sdata.key);
    if (wantedSpells.has(skey)) {
      tasks.push(async () => {
        if (await downloadFile(`https://ddragon.leagueoflegends.com/cdn/${VERSION}/img/spell/${sdata.id}.png`, path.join(OUT, "spells", `${skey}.png`))) spellOk++;
      });
    }
  }

  // Runes
  let runeOk = 0;
  for (const style of runesData) {
    const sid = Number(style.id);
    tasks.push(async () => {
      if (await downloadFile(`https://ddragon.leagueoflegends.com/cdn/img/${style.icon}`, path.join(OUT, "runes", `${sid}.png`))) runeOk++;
    });
    for (const slot of style.slots) {
      for (const r of slot.runes) {
        const rid = Number(r.id);
        if (slot === style.slots[0] || [8005, 8008, 8010, 8021, 8112, 8128, 9923, 8214, 8229, 8230, 8351, 8360, 8369, 8437, 8439, 8465].includes(rid)) {
          tasks.push(async () => {
            if (await downloadFile(`https://ddragon.leagueoflegends.com/cdn/img/${r.icon}`, path.join(OUT, "runes", `${rid}.png`))) runeOk++;
          });
        }
      }
    }
  }

  // Ranks
  let rankOk = 0;
  for (const tier of ["iron", "bronze", "silver", "gold", "platinum", "emerald", "diamond", "master", "grandmaster", "challenger"]) {
    tasks.push(async () => {
      if (await downloadFile(`https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/${tier}.svg`, path.join(OUT, "ranks", `${tier}.svg`))) rankOk++;
    });
  }

  await batchRun(tasks, 12);

  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(
    path.join(OUT, "manifest.json"),
    JSON.stringify({ version: VERSION, champions: champLookup, itemNameToId, validItems }, null, 2),
    "utf-8",
  );
  console.log(`DONE: champs=${champOk}, abilities=${abilityOk}, items=${itemOk}, spells=${spellOk}, runes=${runeOk}, ranks=${rankOk}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
