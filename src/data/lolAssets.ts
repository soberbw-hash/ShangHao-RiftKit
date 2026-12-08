const DDRAGON_VER = "16.23.1";

const CHAMPION_ALIASES: Record<string, string> = {
  // ID -> Key
  "103": "Ahri",
  "64": "LeeSin",
  "145": "Kaisa",
  "412": "Thresh",
  "122": "Darius",
  "222": "Jinx",
  "777": "Yone",
  "117": "Lulu",
  "38": "Kassadin",
  "134": "Syndra",
  "112": "Viktor",
  "59": "JarvanIV",
  "254": "Vi",
  "78": "Poppy",
  "163": "Taliyah",
  "77": "Udyr",
  "157": "Yasuo",
  "61": "Orianna",
  "119": "Draven",
  "51": "Caitlyn",
  "523": "Aphelios",
  "111": "Nautilus",
  "89": "Leona",
  "497": "Rakan",
  "25": "Morgana",
  "201": "Braum",
  "143": "Zyra",
  "236": "Lucian",
  "429": "Kalista",
  "133": "Quinn",
  "67": "Vayne",
  "85": "Kennen",
  "516": "Ornn",
  "26": "Zilean",
  "238": "Zed",
  "7": "Leblanc",
  "80": "Pantheon",
  "84": "Akali",
  "131": "Diana",
  "54": "Malphite",
  "526": "Rell",
  "101": "Xerath",
  "53": "Blitzcrank",
  "555": "Pyke",
  "96": "KogMaw",
  "29": "Twitch",
  "24": "Jax",
  "11": "MasterYi",
  "106": "Volibear",
  "79": "Gragas",
  "99": "Lux",
  "81": "Ezreal",
  "517": "Sylas",
  "234": "Viego",
  "164": "Camille",
  "92": "Riven",
  "266": "Aatrox",
  "21": "MissFortune",
  "22": "Ashe",
  "55": "Katarina",
  "120": "Hecarim",
  "10": "Kayle",
  "887": "Gwen",
  "268": "Azir",
  "45": "Veigar",
  "30": "Karthus",
  "14": "Sion",
  "31": "Chogath",
  "36": "DrMundo",

  // 中文名 / 称号 -> Key
  阿狸: "Ahri",
  九尾妖狐: "Ahri",
  盲僧: "LeeSin",
  李青: "LeeSin",
  卡莎: "Kaisa",
  虚空之女: "Kaisa",
  锤石: "Thresh",
  魂锁典狱长: "Thresh",
  德莱厄斯: "Darius",
  诺克萨斯之手: "Darius",
  金克丝: "Jinx",
  暴走萝莉: "Jinx",
  永恩: "Yone",
  封魔剑魂: "Yone",
  璐璐: "Lulu",
  仙灵女巫: "Lulu",
  卡萨丁: "Kassadin",
  辛德拉: "Syndra",
  维克托: "Viktor",
  嘉文四世: "JarvanIV",
  皇子: "JarvanIV",
  蔚: "Vi",
  波比: "Poppy",
  岩雀: "Taliyah",
  乌迪尔: "Udyr",
  亚索: "Yasuo",
  发条魔灵: "Orianna",
  发条: "Orianna",
  德莱文: "Draven",
  凯特琳: "Caitlyn",
  厄斐琉斯: "Aphelios",
  泰坦: "Nautilus",
  曙光女神: "Leona",
  洛: "Rakan",
  莫甘娜: "Morgana",
  布隆: "Braum",
  婕拉: "Zyra",
  卢锡安: "Lucian",
  卡莉丝塔: "Kalista",
  奎因: "Quinn",
  薇恩: "Vayne",
  凯南: "Kennen",
  奥恩: "Ornn",
  基兰: "Zilean",
  劫: "Zed",
  乐芙兰: "Leblanc",
  潘森: "Pantheon",
  阿卡丽: "Akali",
  黛安娜: "Diana",
  墨菲特: "Malphite",
  芮尔: "Rell",
  泽拉斯: "Xerath",
  布里茨: "Blitzcrank",
  派克: "Pyke",
  克格莫: "KogMaw",
  老鼠: "Twitch",
  图奇: "Twitch",
  贾克斯: "Jax",
  剑圣: "MasterYi",
  沃利贝尔: "Volibear",
  古拉加斯: "Gragas",
  酒桶: "Gragas",
  拉克丝: "Lux",
  伊泽瑞尔: "Ezreal",
  塞拉斯: "Sylas",
  佛耶戈: "Viego",
  卡蜜尔: "Camille",
  锐雯: "Riven",
  亚托克斯: "Aatrox",
  厄运小姐: "MissFortune",
  艾希: "Ashe",
  卡特琳娜: "Katarina",
  赫卡里姆: "Hecarim",
  凯尔: "Kayle",
  格温: "Gwen",
  阿兹尔: "Azir",
  维迦: "Veigar",
  死歌: "Karthus",
  赛恩: "Sion",
  塞恩: "Sion",
  科加斯: "Chogath",
  蒙多: "DrMundo",
};

const ITEM_NAME_TO_ID: Record<string, number> = {
  多兰之盾: 1054,
  多兰之刃: 1055,
  多兰之戒: 1056,
  焰爪猫幼崽: 1101,
  风行狐幼体: 1102,
  踏苔蜥幼苗: 1103,
  生命药水: 2003,
  "生命药水 x2": 2003,
  控制守卫: 2055,
  舒瑞娅的战歌: 2065,
  无终恨意: 2502,
  狂战士胫甲: 3006,
  轻灵之靴: 3009,
  法师之靴: 3020,
  守护天使: 3026,
  无尽之刃: 3031,
  育恩塔尔荒野箭: 3032,
  多米尼克领主的致意: 3036,
  炽天使之拥: 3040,
  铁板靴: 3047,
  基克的聚合: 3050,
  斯特拉克的挑战护手: 3053,
  黑色切割者: 3071,
  饮血剑: 3072,
  三相之力: 3078,
  心之钢: 3084,
  卢安娜的飓风: 3085,
  灭世者的死亡之帽: 3089,
  智慧末刃: 3091,
  救赎: 3107,
  骑士之誓: 3109,
  冰霜之心: 3110,
  水银之靴: 3111,
  纳什之牙: 3115,
  鬼索的狂暴之刃: 3124,
  虚空之杖: 3135,
  兰顿之兆: 3143,
  破败王者之刃: 3153,
  中娅沙漏: 3157,
  明朗之靴: 3158,
  钢铁烈阳之匣: 3190,
  米凯尔的祝福: 3222,
  界弓: 3302,
  侦察守卫: 3340,
  炽热香炉: 3504,
  亡者的板甲: 3742,
  云游图鉴: 3865,
  星界据守: 3869,
  自然之力: 4401,
  影焰: 4645,
  风暴狂涌: 4646,
  死亡之舞: 6333,
  焚天: 6610,
  流水法杖: 6616,
  月石再生器: 6617,
  挺进破坏者: 6631,
  卢登的伙伴: 6655,
  卢登的回声: 6655,
  海妖杀手: 6672,
  不朽盾弓: 6673,
  收集者: 6676,
  星蚀: 6692,
};

const ITEM_ID_TO_NAME: Record<number, string> = Object.entries(ITEM_NAME_TO_ID).reduce<Record<number, string>>(
  (acc, [name, id]) => {
    if (!(id in acc)) acc[id] = name;
    return acc;
  },
  {},
);

const SPELL_FILE_NAMES: Record<number, string> = {
  1: "SummonerBoost.png",
  3: "SummonerExhaust.png",
  4: "SummonerFlash.png",
  6: "SummonerHaste.png",
  7: "SummonerHeal.png",
  11: "SummonerSmite.png",
  12: "SummonerTeleport.png",
  14: "SummonerDot.png",
  21: "SummonerBarrier.png",
  32: "SummonerSnowball.png",
};

const SPELL_NAMES: Record<number, string> = {
  1: "净化",
  3: "虚弱",
  4: "闪现",
  6: "幽灵疾步",
  7: "治疗术",
  11: "惩戒",
  12: "传送",
  14: "引燃",
  21: "屏障",
  32: "标记/雪球",
};

const RUNE_ALIASES: Record<string, number> = {
  精密: 8000,
  主宰: 8100,
  巫术: 8200,
  启迪: 8300,
  坚决: 8400,
  强攻: 8005,
  致命节奏: 8008,
  征服者: 8010,
  迅捷步法: 8021,
  电刑: 8112,
  黑暗收割: 8128,
  丛刃: 9923,
  "召唤：艾黎": 8214,
  奥术彗星: 8229,
  相位猛冲: 8230,
  冰川增幅: 8351,
  启封的秘籍: 8360,
  先攻: 8369,
  不灭之握: 8437,
  余震: 8439,
  守护者: 8465,
};

const RUNE_ID_TO_NAME: Record<number, string> = Object.entries(RUNE_ALIASES).reduce<Record<number, string>>(
  (acc, [name, id]) => {
    acc[id] = name;
    return acc;
  },
  {},
);

export type RankTierKey =
  | "iron"
  | "bronze"
  | "silver"
  | "gold"
  | "platinum"
  | "emerald"
  | "diamond"
  | "master"
  | "grandmaster"
  | "challenger";

export function resolveChampionKey(ref: number | string): string | null {
  const s = String(ref).trim();
  if (!s) return null;
  if (CHAMPION_ALIASES[s]) return CHAMPION_ALIASES[s];
  // 匹配自带英文 Key
  if (/^[A-Za-z]+$/.test(s)) return s;
  return null;
}

export function getChampionIconUrl(ref: number | string): string | null {
  const key = resolveChampionKey(ref);
  if (!key) return null;
  return `/lol-assets/champions/${key}.png`;
}

export interface SelectableChampionOption {
  id: number;
  key: string;
  label: string;
}

const KEY_TO_CN_LABEL: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [alias, key] of Object.entries(CHAMPION_ALIASES)) {
    if (!/^\d+$/.test(alias) && !map[key]) {
      map[key] = alias;
    }
  }
  return map;
})();

export const SELECTABLE_CHAMPIONS: SelectableChampionOption[] = Object.entries(CHAMPION_ALIASES)
  .filter(([k]) => /^\d+$/.test(k))
  .map(([idStr, key]) => ({
    id: Number(idStr),
    key,
    label: KEY_TO_CN_LABEL[key] ?? key,
  }));

export function getChampionCdnFallbackUrl(ref: number | string): string | null {
  const key = resolveChampionKey(ref);
  if (!key) return null;
  return `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/champion/${key}.png`;
}

export function getAbilityIconUrl(champKey: string, slot: "P" | "Q" | "W" | "E" | "R"): string {
  return `/lol-assets/abilities/${champKey}_${slot}.png`;
}

export function getAbilityCdnFallbackUrl(champKey: string, slot: "P" | "Q" | "W" | "E" | "R"): string {
  return `https://cdn.communitydragon.org/latest/champion/${encodeURIComponent(champKey)}/ability-icon/${slot.toLowerCase()}`;
}

export function resolveItemId(ref: number | string): number | null {
  if (typeof ref === "number") return ref > 0 ? ref : null;
  const trimmed = ref.trim();
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    return n > 0 ? n : null;
  }
  return ITEM_NAME_TO_ID[trimmed] ?? null;
}

export function getItemIconUrl(ref: number | string): string | null {
  const id = resolveItemId(ref);
  return id ? `/lol-assets/items/${id}.png` : null;
}

export function getItemCdnFallbackUrl(ref: number | string): string | null {
  const id = resolveItemId(ref);
  return id ? `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/item/${id}.png` : null;
}

export function getItemDisplayName(ref: number | string): string {
  if (typeof ref === "string" && !/^\d+$/.test(ref.trim())) return ref;
  const id = resolveItemId(ref);
  return id ? ITEM_ID_TO_NAME[id] ?? `装备 #${id}` : "空槽位";
}

export function getSpellIconUrl(spellId: number): string {
  return `/lol-assets/spells/${spellId}.png`;
}

export function getSpellCdnFallbackUrl(spellId: number): string | null {
  const file = SPELL_FILE_NAMES[spellId];
  return file ? `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/spell/${file}` : null;
}

export function getSpellDisplayName(spellId: number): string {
  return SPELL_NAMES[spellId] ?? `技能 #${spellId}`;
}

export function resolveRuneId(ref: number | string): number | null {
  if (typeof ref === "number") return ref > 0 ? ref : null;
  const s = ref.trim();
  if (/^\d+$/.test(s)) return Number(s);
  return RUNE_ALIASES[s] ?? null;
}

export function getRuneIconUrl(ref: number | string): string | null {
  const id = resolveRuneId(ref);
  return id ? `/lol-assets/runes/${id}.png` : null;
}

export function getRuneCdnFallbackUrl(ref: number | string): string | null {
  const id = resolveRuneId(ref);
  return id ? `https://cdn.communitydragon.org/latest/perk/${id}` : null;
}

export function getRuneDisplayName(ref: number | string): string {
  if (typeof ref === "string" && !/^\d+$/.test(ref.trim())) return ref;
  const id = resolveRuneId(ref);
  return id ? RUNE_ID_TO_NAME[id] ?? `符文 #${id}` : "未知符文";
}

export function resolveRankTierKey(text?: string | null): RankTierKey {
  const lower = (text ?? "").toLowerCase();
  if (lower.includes("challenger") || lower.includes("王者")) return "challenger";
  if (lower.includes("grandmaster") || lower.includes("宗师")) return "grandmaster";
  if (lower.includes("master") || lower.includes("大师")) return "master";
  if (lower.includes("diamond") || lower.includes("钻石")) return "diamond";
  if (lower.includes("emerald") || lower.includes("翡翠")) return "emerald";
  if (lower.includes("platinum") || lower.includes("铂金") || lower.includes("白金")) return "platinum";
  if (lower.includes("gold") || lower.includes("黄金")) return "gold";
  if (lower.includes("silver") || lower.includes("白银")) return "silver";
  if (lower.includes("bronze") || lower.includes("青铜")) return "bronze";
  if (lower.includes("iron") || lower.includes("黑铁")) return "iron";
  return "emerald";
}

export function getRankCrestUrl(tierText?: string | null): string {
  return `/lol-assets/ranks/${resolveRankTierKey(tierText)}.svg`;
}

const AUGMENT_ICON_SLUGS: Record<string, string> = {
  "aug-mystic-punch": "mysticpunch_large.png",
  "aug-jeweled-gauntlet": "jeweledgauntlet_large.png",
  "aug-marksmage": "marksmage_large.png",
  "aug-apex-inventor": "apexinventor_large.png",
  "aug-ocean-soul": "oceansoul_large.png",
  "aug-deft": "deft_large.png",
  "aug-goliath": "goliath_large.png",
  "aug-recursion": "recursion_large.png",
};

export function getAugmentIconUrl(id: string): string {
  return `/lol-assets/augments/${id}.png`;
}

export function getAugmentCdnFallbackUrl(id: string): string | null {
  const file = AUGMENT_ICON_SLUGS[id];
  return file
    ? `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/ux/cherry/augments/icons/${file}`
    : null;
}
