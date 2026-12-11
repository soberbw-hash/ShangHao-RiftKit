import type { AugmentMeta, ChampionMeta } from "@/types/domain";
import { GENERATED_AUGMENTS_DB } from "@/data/generatedAugments";
import { GENERATED_CHAMPIONS_META } from "@/data/generatedChampions";
import { GENERATED_ITEMS_DB } from "@/data/generatedItems";
import { GENERATED_RUNES_DB } from "@/data/generatedRunes";
import { ITEM_DISPLAY_OVERRIDES } from "@/data/itemOverrides";

export const STATIC_KNOWLEDGE_META = {
  patch: "16.23 (静态离线快照)",
  source: "Data Dragon & CommunityDragon 公开静态资料整理",
  regionNote: "通用技能/装备/平衡修正静态资料；国服实机实时胜率需实机或授权数据源。",
  updatedAt: "2026-12-01",
};

export const CN_REGIONS = [
  { id: "HN1", name: "艾欧尼亚", group: "电信" },
  { id: "HN2", name: "祖安", group: "电信" },
  { id: "HN3", name: "诺克萨斯", group: "电信" },
  { id: "HN4", name: "班德尔城", group: "电信" },
  { id: "HN5", name: "皮尔特沃夫", group: "电信" },
  { id: "HN6", name: "战争学院", group: "电信" },
  { id: "HN7", name: "巨神峰", group: "电信" },
  { id: "HN8", name: "雷瑟守备", group: "电信" },
  { id: "HN10", name: "黑色玫瑰", group: "电信" },
  { id: "HN11", name: "暗影岛", group: "电信" },
  { id: "HN12", name: "钢铁烈阳", group: "电信" },
  { id: "HN14", name: "均衡教派", group: "电信" },
  { id: "HN15", name: "影流", group: "电信" },
  { id: "HN17", name: "水晶之痕", group: "电信" },
  { id: "HN18", name: "征服之海", group: "电信" },
  { id: "HN19", name: "卡拉曼达", group: "电信" },
  { id: "WT1", name: "比尔吉沃特", group: "网通" },
  { id: "WT2", name: "德玛西亚", group: "网通" },
  { id: "WT3", name: "弗雷尔卓德", group: "网通" },
  { id: "WT4", name: "无畏先锋", group: "网通" },
  { id: "WT6", name: "扭曲丛林", group: "网通" },
  { id: "EDU1", name: "教育网专区", group: "教育" },
  { id: "BGP1", name: "峡谷之巅", group: "跨区" },
  { id: "BGP2", name: "男爵领域", group: "全网络" },
] as const;

export const CURATED_CHAMPIONS_DB: ChampionMeta[] = [
  {
    id: 103,
    key: "Ahri",
    name: "阿狸",
    title: "九尾妖狐",
    tier: "T1",
    roles: ["MID"],
    archetype: "mage",
    damageType: "AP",
    aramModifier: { damageDealtPct: 100, damageTakenPct: 100 },
    spells: [
      { slot: "P", name: "摄魂夺魄", summary: "击杀小兵叠加层数回血，参与击杀英雄触发高额治疗。" },
      { slot: "Q", name: "欺诈宝珠", summary: "去程魔法伤害，回程真实伤害并附带移速爆发。" },
      { slot: "W", name: "妖异狐火", summary: "锁定附近敌人造成魔法伤害并提供短时爆发移速。" },
      { slot: "E", name: "魅惑妖术", summary: "使首个命中目标魅惑并打断部分突进。" },
      { slot: "R", name: "灵魄突袭", summary: "最多三段位移，参与击杀延长持续并返还一段充能。" },
    ],
    recommendedRunes: {
      primaryTree: "主宰",
      keystone: "电刑",
      subRunes: ["血之滋味", "眼球收集器", "终极猎人"],
      secondaryTree: "巫术",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["多兰之戒", "生命药水 x2"],
      core: ["卢登的伙伴", "法师之靴", "影焰"],
      situational: ["中娅沙漏", "灭世者的死亡之帽", "虚空之杖"],
      skillOrder: "主Q副W，有R点R",
    },
    counters: ["卡萨丁", "辛德拉", "维克托"],
    synergies: ["盲僧", "蔚", "嘉文四世"],
    patchNotes: "近期版本保持 100%/100% 大乱斗平衡基准，重点依赖 R 充能与游走节奏。",
    skins: [
      { id: "103001", name: "灵魂莲华 阿狸", series: "灵魂莲华", rarity: "传说" },
      { id: "103002", name: "星之守护者 阿狸", series: "星之守护者", rarity: "传说" },
      { id: "103003", name: "K/DA ALL OUT 阿狸", series: "K/DA", rarity: "史诗" },
    ],
  },
  {
    id: 64,
    key: "LeeSin",
    name: "盲僧",
    title: "李青",
    tier: "T1",
    roles: ["JUNGLE"],
    archetype: "fighter",
    damageType: "AD",
    aramModifier: { damageDealtPct: 105, damageTakenPct: 95, healingPct: 110, shieldPct: 110 },
    spells: [
      { slot: "P", name: "疾风骤雨", summary: "施放技能后下两次普攻获得攻速并回复能量。" },
      { slot: "Q", name: "天音波 / 回音击", summary: "标记并二段踢向目标，附带已损失生命值斩杀。" },
      { slot: "W", name: "金钟罩 / 铁布衫", summary: "摸眼或护盾队友，二段提供全能吸血。" },
      { slot: "E", name: "天雷破 / 摧筋断骨", summary: "范围内魔法伤害并显形隐身单位，二段减速。" },
      { slot: "R", name: "猛龙摆尾", summary: "击退目标并对沿途撞击敌军造成物理伤害与击飞。" },
    ],
    recommendedRunes: {
      primaryTree: "精密",
      keystone: "征服者",
      subRunes: ["凯旋", "传说：欢欣", "致命一击"],
      secondaryTree: "启迪",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["焰爪猫幼崽", "生命药水"],
      core: ["星蚀", "焚天", "铁板靴"],
      situational: ["黑色切割者", "斯特拉克的挑战护手", "守护天使"],
      skillOrder: "主Q副W，有R点R",
    },
    counters: ["波比", "岩雀", "乌迪尔"],
    synergies: ["亚索", "发条魔灵", "卡莎"],
    patchNotes: "大乱斗享受 105% 伤害与 95% 承伤加成，摸眼开团后容错提升。",
    skins: [
      { id: "64001", name: "龙的传人 李青", series: "龙年限定", rarity: "限定" },
      { id: "64002", name: "神拳 李青", series: "神拳", rarity: "传说" },
      { id: "64003", name: "天龙之子 李青", series: "天龙之子", rarity: "限定" },
    ],
  },
  {
    id: 145,
    key: "Kaisa",
    name: "卡莎",
    title: "虚空之女",
    tier: "T1",
    roles: ["ADC", "MID"],
    archetype: "marksman",
    damageType: "MIXED",
    aramModifier: { damageDealtPct: 100, damageTakenPct: 95 },
    spells: [
      { slot: "P", name: "体表活肤", summary: "叠加电浆层数引爆百分比魔法伤害，随属性进化技能。" },
      { slot: "Q", name: "艾卡西亚暴雨", summary: "发射多枚弹体分散命中或单体爆发。" },
      { slot: "W", name: "虚空索敌", summary: "远程消耗并触发电浆层数与视野显形。" },
      { slot: "E", name: "极限超载", summary: "加速并提升攻速，进化后附加短时隐身。" },
      { slot: "R", name: "猎手本能", summary: "突进至被电浆标记目标附近并获得高额护盾。" },
    ],
    recommendedRunes: {
      primaryTree: "主宰",
      keystone: "丛刃",
      subRunes: ["血之滋味", "眼球收集器", "寻宝猎人"],
      secondaryTree: "启迪",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["多兰之刃", "生命药水"],
      core: ["海妖杀手", "鬼索的狂暴之刃", "狂战士胫甲"],
      situational: ["纳什之牙", "中娅沙漏", "界弓"],
      skillOrder: "主Q副E，优先凑 100 攻击力进化 Q",
    },
    counters: ["德莱文", "凯特琳", "厄斐琉斯"],
    synergies: ["泰坦", "曙光女神", "洛"],
    patchNotes: "海妖+羊刀双修路线稳定，搭配硬辅极易在 2 级抢线击杀。",
    skins: [
      { id: "145001", name: "IG 卡莎", series: "冠军皮肤", rarity: "限定" },
      { id: "145002", name: "星之守护者 卡莎", series: "星之守护者", rarity: "传说" },
    ],
  },
  {
    id: 412,
    key: "Thresh",
    name: "锤石",
    title: "魂锁典狱长",
    tier: "T2",
    roles: ["SUPPORT"],
    archetype: "support",
    damageType: "MIXED",
    aramModifier: { damageDealtPct: 100, damageTakenPct: 100 },
    spells: [
      { slot: "P", name: "地狱诅咒", summary: "拾取灵魂永久增加护甲与法强。" },
      { slot: "Q", name: "死亡判决", summary: "拉扯控制目标并可二段飞向敌人。" },
      { slot: "W", name: "魂引之灯", summary: "提供护盾并让一名队友点灯位移至身旁。" },
      { slot: "E", name: "厄运钟摆", summary: "向指定方向扫击击退并减速，可打断位移。" },
      { slot: "R", name: "幽冥监牢", summary: "竖起五面幽魂墙，触碰造成 99% 减速。" },
    ],
    recommendedRunes: {
      primaryTree: "坚决",
      keystone: "余震",
      subRunes: ["生命源泉", "骸骨镀层", "坚定"],
      secondaryTree: "启迪",
      shards: ["技能急速", "固定生命", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["云游图鉴", "生命药水 x2"],
      core: ["钢铁烈阳之匣", "骑士之誓", "明朗之靴"],
      situational: ["基克的聚合", "冰霜之心", "米凯尔的祝福"],
      skillOrder: "主Q副E，有R点R",
    },
    counters: ["莫甘娜", "布隆", "婕拉"],
    synergies: ["金克丝", "卢锡安", "卡莉丝塔"],
    patchNotes: "经典全能功能辅助，灯笼救援与 E 打断决定了团战上限。",
    skins: [
      { id: "412001", name: "灵魂莲华 锤石", series: "灵魂莲华", rarity: "传说" },
      { id: "412002", name: "FPX 锤石", series: "冠军皮肤", rarity: "限定" },
    ],
  },
  {
    id: 122,
    key: "Darius",
    name: "德莱厄斯",
    title: "诺克萨斯之手",
    tier: "T2",
    roles: ["TOP"],
    archetype: "fighter",
    damageType: "AD",
    aramModifier: { damageDealtPct: 100, damageTakenPct: 95, healingPct: 110 },
    spells: [
      { slot: "P", name: "出血", summary: "叠满 5 层触发血怒，获得巨额攻击力且普攻直接满层。" },
      { slot: "Q", name: "大杀四方", summary: "外圈命中造成高伤并按命中英雄数回复已损生命。" },
      { slot: "W", name: "致残打击", summary: "重置普攻并附带 90% 减速，击杀返还法力与一半冷却。" },
      { slot: "E", name: "无情铁手", summary: "被动提供百分比护甲穿透，主动拉回扇形区域敌人。" },
      { slot: "R", name: "诺克萨斯断头台", summary: "真实伤害斩杀，击杀目标可刷新技能继续处决。" },
    ],
    recommendedRunes: {
      primaryTree: "精密",
      keystone: "征服者",
      subRunes: ["凯旋", "传说：韧性", "坚毅不倒"],
      secondaryTree: "巫术",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["多兰之刃", "生命药水"],
      core: ["挺进破坏者", "斯特拉克的挑战护手", "铁板靴"],
      situational: ["亡者的板甲", "自然之力", "兰顿之兆"],
      skillOrder: "主Q副E，有R点R",
    },
    counters: ["奎因", "薇恩", "凯南"],
    synergies: ["莫甘娜", "奥恩", "基兰"],
    patchNotes: "携带疾跑配合挺进破坏者补足腿短问题，血怒团战收割极强。",
    skins: [
      { id: "122001", name: "灌篮高手 德莱厄斯", series: "灌篮高手", rarity: "传说" },
      { id: "122002", name: "神王 德莱厄斯", series: "神王", rarity: "传说" },
    ],
  },
  {
    id: 222,
    key: "Jinx",
    name: "金克丝",
    title: "暴走萝莉",
    tier: "T1",
    roles: ["ADC"],
    archetype: "marksman",
    damageType: "AD",
    aramModifier: { damageDealtPct: 95, damageTakenPct: 105 },
    spells: [
      { slot: "P", name: "罪恶快感", summary: "参与击杀英雄或摧毁防御塔后爆发极高移速与突破上限攻速。" },
      { slot: "Q", name: "枪炮交响曲", summary: "轻机枪叠攻速，鱼骨头火箭炮提升射程与范围暴击。" },
      { slot: "W", name: "震荡电磁波", summary: "高额AD加成减速并显形命中的敌人。" },
      { slot: "E", name: "嚼火者手雷", summary: "布置延迟禁锢陷阱，常用于封路或接队友控制。" },
      { slot: "R", name: "超究极死神飞弹", summary: "全图火箭根据飞行距离与目标已损生命造成范围伤害。" },
    ],
    recommendedRunes: {
      primaryTree: "精密",
      keystone: "致命节奏",
      subRunes: ["气定神闲", "传说：血统", "砍倒"],
      secondaryTree: "启迪",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["多兰之刃", "生命药水"],
      core: ["育恩塔尔荒野箭", "卢安娜的飓风", "无尽之刃"],
      situational: ["多米尼克领主的致意", "饮血剑", "守护天使"],
      skillOrder: "主Q副W，有R点R",
    },
    counters: ["德莱文", "卢锡安", "劫"],
    synergies: ["璐璐", "锤石", "米利欧"],
    patchNotes: "大乱斗受 95% 输出与 105% 承伤限制，但罪恶快感一旦启动依然具备清场能力。",
    skins: [
      { id: "222001", name: "星之守护者 金克丝", series: "星之守护者", rarity: "传说" },
      { id: "222002", name: "双城之战 金克丝", series: "双城之战", rarity: "限定" },
    ],
  },
  {
    id: 777,
    key: "Yone",
    name: "永恩",
    title: "封魔剑魂",
    tier: "T2",
    roles: ["MID", "TOP"],
    archetype: "assassin",
    damageType: "MIXED",
    aramModifier: { damageDealtPct: 103, damageTakenPct: 97 },
    spells: [
      { slot: "P", name: "狩人之道", summary: "暴击率翻倍，且双剑交替普攻附带魔法伤害。" },
      { slot: "Q", name: "错玉切", summary: "两层旋风斩积攒三段直线突进击飞。" },
      { slot: "W", name: "凛神斩", summary: "扇形混合百分比伤害并获得护盾。" },
      { slot: "E", name: "破障之锋", summary: "灵魂出窍加速并在回归时引爆期间造成的真实伤害。" },
      { slot: "R", name: "封尘绝念斩", summary: "长距离闪烁斩击并将沿途敌人拉向终点击飞。" },
    ],
    recommendedRunes: {
      primaryTree: "精密",
      keystone: "致命节奏",
      subRunes: ["吸收生命", "传说：欢欣", "坚毅不倒"],
      secondaryTree: "坚决",
      shards: ["攻速", "适应之力", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["多兰之盾", "生命药水"],
      core: ["破败王者之刃", "不朽盾弓", "无尽之刃"],
      situational: ["死亡之舞", "智慧末刃", "守护天使"],
      skillOrder: "主Q副E，有R点R",
    },
    counters: ["乐芙兰", "潘森", "阿卡丽"],
    synergies: ["黛安娜", "墨菲特", "芮尔"],
    patchNotes: "破败接盾弓提供高额中后期团战容错。",
    skins: [
      { id: "777001", name: "灵魂莲华 永恩", series: "灵魂莲华", rarity: "史诗" },
      { id: "777002", name: "心之钢 永恩", series: "心之钢", rarity: "限定" },
    ],
  },
  {
    id: 117,
    key: "Lulu",
    name: "璐璐",
    title: "仙灵女巫",
    tier: "T1",
    roles: ["SUPPORT"],
    archetype: "support",
    damageType: "AP",
    aramModifier: { damageDealtPct: 95, damageTakenPct: 105, shieldPct: 95 },
    spells: [
      { slot: "P", name: "皮克斯，仙灵伙伴", summary: "被帮助的友军普攻时伴随发射魔法弹幕。" },
      { slot: "Q", name: "闪耀长枪", summary: "从自身与皮克斯同步发射减速法球。" },
      { slot: "W", name: "奇思妙想", summary: "对友军加速加攻速，或将敌方英雄变为无害小动物。" },
      { slot: "E", name: "帮忙，皮克斯！", summary: "为友军提供护盾，或对敌方附着显形并伤害。" },
      { slot: "R", name: "狂野生长", summary: "击飞周围敌人并大幅提升目标生命值与体型。" },
    ],
    recommendedRunes: {
      primaryTree: "巫术",
      keystone: "召唤：艾黎",
      subRunes: ["法力流系带", "超然", "焦灼"],
      secondaryTree: "坚决",
      shards: ["技能急速", "适应之力", "固定生命"],
    },
    recommendedBuilds: {
      starter: ["云游图鉴", "生命药水 x2"],
      core: ["月石再生器", "炽热香炉", "明朗之靴"],
      situational: ["流水法杖", "救赎", "舒瑞娅的战歌"],
      skillOrder: "主E副W，有R点R",
    },
    counters: ["泽拉斯", "布里茨", "派克"],
    synergies: ["克格莫", "金克丝", "老鼠"],
    patchNotes: "标准大核保护辅助，W 变羊对切入刺客克制显著。",
    skins: [
      { id: "117001", name: "太空律动 璐璐", series: "太空律动", rarity: "史诗" },
      { id: "117002", name: "咖啡甜心 璐璐", series: "咖啡甜心", rarity: "史诗" },
    ],
  },
];

import { gameDataSeed } from "./gameDataPackage";

const BUNDLED_CHAMPIONS: ChampionMeta[] = [
  ...CURATED_CHAMPIONS_DB,
  ...GENERATED_CHAMPIONS_META,
];

/** 优先使用外部数据包（已在入口校验过摘要与条目数），否则用内置数据 */
export const CHAMPIONS_DB: ChampionMeta[] =
  (gameDataSeed()?.champions as ChampionMeta[] | undefined) ?? BUNDLED_CHAMPIONS;

export type ItemTier = "基础" | "进阶" | "传说" | "鞋类" | "消耗品" | "打野" | "对线";

export const ITEM_TIER_ORDER: ItemTier[] = ["传说", "进阶", "基础", "鞋类", "打野", "对线", "消耗品"];

export interface ItemMeta {
  id: number;
  name: string;
  tier: ItemTier;
  gold: number;
  sellGold: number;
  tags: string[];
  stats: string;
  buildsFrom: number[];
  buildsInto: number[];
  plaintext: string;
  description: string;
  /** 人工撰写的实战注解；未收录的装备为空串 */
  note: string;
}

/** 少量人工注解，其余装备完全来自 Data Dragon 正式数据 */
const CURATED_ITEM_NOTES: Record<number, string> = {
  3078: "高频技能穿插普攻的战士核心，咒刃触发依赖技能节奏。",
  6655: "清线与远程消耗核心，法力值与技能急速双补。",
  3031: "传统暴击流 ADC 的输出质变件，需配合暴击率堆叠。",
  3157: "应对强开与爆发的保命装，凝滞可换取队友跟上时间。",
  3190: "性价比极高的团战群盾，适合先手开团的辅助。",
  6692: "两击触发百分比伤害与护盾，短 CD 换血强势。",
};

const BUNDLED_ITEMS: ItemMeta[] = GENERATED_ITEMS_DB.map((item) => ({
  id: item.id,
  name: ITEM_DISPLAY_OVERRIDES[item.id] ?? item.name,
  tier: item.tier,
  gold: item.gold,
  sellGold: item.sellGold,
  tags: item.tags,
  stats: item.stats,
  buildsFrom: item.from,
  buildsInto: item.into,
  plaintext: item.plaintext,
  description: item.description,
  note: CURATED_ITEM_NOTES[item.id] ?? "",
}));

export const ITEMS_DB: ItemMeta[] =
  (gameDataSeed()?.items as ItemMeta[] | undefined) ?? BUNDLED_ITEMS;

const ITEM_BY_ID = new Map<number, ItemMeta>(ITEMS_DB.map((item) => [item.id, item]));

export function getItemMeta(itemId: number): ItemMeta | undefined {
  return ITEM_BY_ID.get(itemId);
}

/** 把合成配件 ID 列表渲染成名称列表（用于合成路径展示） */
export function resolveItemNames(itemIds: number[]): string[] {
  return itemIds.map((id) => ITEM_BY_ID.get(id)?.name ?? `装备 #${id}`);
}

/** 装备名 → id：数据里的推荐出装写的是中文名，写装备方案要 id */
const ITEM_ID_BY_NAME = new Map<string, number>(ITEMS_DB.map((item) => [item.name, item.id]));

/** 按中文名解析装备 id；解析不到的返回 null，由调用方决定是否跳过 */
export function resolveItemIdByName(name: string): number | null {
  return ITEM_ID_BY_NAME.get(name.trim()) ?? null;
}

/** 合成配件去重汇总：同一配件出现多次时合并为「名称 ×N」 */
export function groupItemIds(itemIds: number[]): Array<{ id: number; count: number }> {
  const counter = new Map<number, number>();
  for (const id of itemIds) counter.set(id, (counter.get(id) ?? 0) + 1);
  return Array.from(counter, ([id, count]) => ({ id, count }));
}

export const RUNES_DB =
  (gameDataSeed()?.runes as typeof GENERATED_RUNES_DB | undefined) ?? GENERATED_RUNES_DB;

export const AUGMENTS_DB: AugmentMeta[] =
  (gameDataSeed()?.augments as AugmentMeta[] | undefined) ?? GENERATED_AUGMENTS_DB;
