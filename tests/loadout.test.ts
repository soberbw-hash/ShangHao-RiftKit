import { expect, it } from "vitest";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import {
  buildRunePresets,
  buildRunes,
  dedupeRunePresetsByKeystone,
  matchRunePlanForBuild,
  spellPair,
} from "@/features/augments/loadout";
import {
  buildPresets,
  dedupeBuildPresets,
  ITEM_SET_TITLE,
  resolveSeaStarterItems,
  shopBlocks,
  suggestComplementaryBuild,
} from "@/features/augments/shop";
import { DEFAULT_ACCOUNT_CONFIG, normalizeAccount } from "@/stores/slices/automationSlice";
import { existsSync } from "node:fs";

it("全部英雄可组装两个不同符文系、九个槽位和有效技能图标", () => {
  for (const hero of CHAMPIONS_DB) {
    const plan = buildRunes(hero);
    expect(plan, hero.name).toBeTruthy();
    expect(plan?.perks).toHaveLength(9);
    expect(plan?.primary).not.toBe(plan?.secondary);
    for (const perk of plan!.runes) expect(existsSync("public/lol-assets/runes/" + perk.id + ".png"), perk.name).toBe(true);
    for (const id of [...spellPair(hero), ...spellPair(hero, "", true)]) expect(existsSync("public/lol-assets/spells/" + id + ".png")).toBe(true);
    expect(spellPair(hero, "JUNGLE")).toEqual([4, 11]);
  }
});

it("全部英雄的多套符文与多套出装方案均可合法装配且不重复", () => {
  for (const hero of CHAMPIONS_DB) {
    const runePlans = buildRunePresets(hero);
    expect(runePlans.length, hero.name).toBeGreaterThanOrEqual(1);
    const keystones = runePlans.map((r) => r.keystone);
    expect(new Set(keystones).size, hero.name).toBe(keystones.length);
    for (const rp of runePlans) {
      expect(rp.perks).toHaveLength(9);
      expect(rp.primary).not.toBe(rp.secondary);
      for (const perk of rp.runes) {
        expect(existsSync("public/lol-assets/runes/" + perk.id + ".png"), `${hero.name}-${perk.name}`).toBe(true);
      }
    }

    const builds = buildPresets(hero);
    expect(builds.length, hero.name).toBeGreaterThanOrEqual(1);
    for (const bp of builds) {
      expect(bp.items.length, `${hero.name}-${bp.label}`).toBeGreaterThanOrEqual(1);
      expect(bp.items.length, `${hero.name}-${bp.label}`).toBeLessThanOrEqual(6);
      const blocks = shopBlocks(hero, bp.id);
      expect(blocks.length, `${hero.name}-${bp.label}`).toBeGreaterThanOrEqual(1);
    }
  }
});

it("同名基石符文（如多套电刑）会自动合并，卡特保留电刑与征服者及 AD/AP 分支", () => {
  const merged = dedupeRunePresetsByKeystone([
    {
      id: "elec-1",
      primaryTree: "主宰",
      keystone: "电刑",
      subRunes: ["血之滋味", "可怖纪念品", "终极猎人"],
      secondaryTree: "巫术",
      shards: ["适应之力", "适应之力", "固定生命"],
    },
    {
      id: "elec-2",
      primaryTree: "主宰",
      keystone: "电刑",
      subRunes: ["猛然冲击", "可怖纪念品", "无情猎手"],
      secondaryTree: "精密",
      shards: ["适应之力", "适应之力", "固定生命"],
    },
    {
      id: "conq",
      primaryTree: "精密",
      keystone: "征服者",
      subRunes: ["凯旋", "传说：欢欣", "坚毅不倒"],
      secondaryTree: "主宰",
      shards: ["攻速", "适应之力", "固定生命"],
    },
  ]);
  expect(merged.map((m) => m.keystone)).toEqual(["电刑", "征服者"]);

  const dedupedBuilds = dedupeBuildPresets([
    {
      id: "a",
      label: "法爆A",
      tag: "AP",
      items: ["巫妖之祸", "纳什之牙", "影焰", "灭世者的死亡之帽", "中娅沙漏", "法师之靴"],
      isSea: false,
    },
    {
      id: "b",
      label: "法爆B（重复）",
      tag: "AP",
      items: ["巫妖之祸", "纳什之牙", "影焰", "灭世者的死亡之帽", "中娅沙漏", "明朗之靴"],
      isSea: false,
    },
    {
      id: "c",
      label: "AD流",
      tag: "AD",
      items: ["破败王者之刃", "海妖杀手", "智慧末刃", "界弓", "死亡之舞", "铁板靴"],
      isSea: false,
    },
  ]);
  expect(dedupedBuilds.map((b) => b.id)).toEqual(["a", "c"]);

  const kata = CHAMPIONS_DB.find((c) => c.id === 55);
  expect(kata).toBeTruthy();
  const kataRunes = buildRunePresets(kata!).map((r) => r.keystone);
  expect(kataRunes).toContain("电刑");
  expect(kataRunes).toContain("征服者");
  const kataBuildTags = buildPresets(kata!).map((b) => b.tag);
  expect(kataBuildTags).toContain("AD");
});

it("自动导入出装与符文默认关闭，避免未授权修改玩家赛前配置", () => {
  expect(DEFAULT_ACCOUNT_CONFIG.prophetConfig.autoApplyLoadout).toBe(false);
});

it("出门装始终置顶且保留英雄标记；海斗出门装剔除红药水与红水晶并支持单独设置", () => {
  const kata = CHAMPIONS_DB.find((c) => c.id === 55)!;
  const presets = buildPresets(kata);
  const adPreset = presets.find((p) => p.id === "kata-ad")!;
  const seaOrOther = presets.find((p) => p.id !== adPreset.id)!;
  expect(adPreset).toBeTruthy();
  expect(seaOrOther).toBeTruthy();

  // 1. 排位/峡谷：第一栏永远是带英雄名的出门装，第二栏为选中流派
  const blocks = shopBlocks(kata, adPreset.id);
  expect(ITEM_SET_TITLE).toBe("峡谷工具箱");
  expect(ITEM_SET_TITLE).not.toContain("上号");
  expect(blocks[0].type).toBe(`★ ${kata.name} · 出门装`);
  expect(blocks[1].type).toBe(`★ ${adPreset.label}`);
  expect(blocks.some((b) => b.type === seaOrOther.label)).toBe(true);

  // 2. 海斗默认（950守护者 + 散件）：置顶且绝不含红药水(2003)/复用药(2031)/红水晶(1028)
  const corki = CHAMPIONS_DB.find((c) => c.id === 42)!;
  const seaPresets = buildPresets(corki, true);
  const seaBlocks = shopBlocks(corki, seaPresets[0].id, true);
  expect(seaBlocks[0].type).toBe(`★ ${corki.name} · 海斗出门装`);
  expect(seaBlocks[1].type).toBe(`★ ${seaPresets[0].label}`);
  const forbiddenIds = new Set(["2003", "2031", "1028"]);
  expect(seaBlocks[0].items.some((it) => forbiddenIds.has(it.id))).toBe(false);
  expect(seaBlocks[0].items.some((it) => ["3184", "3177", "3112", "2051"].includes(it.id))).toBe(true);

  // 3. 海斗直憋大件模式 & 自定义模式 & 关闭出门装模式
  const rushItems = resolveSeaStarterItems(corki, seaPresets[0], { mode: "rush" });
  expect(rushItems.some((n) => /守护者|红水晶|生命药水/.test(n))).toBe(false);
  expect(rushItems[0]).toBe(seaPresets[0].items[0]);

  const customItems = resolveSeaStarterItems(corki, seaPresets[0], {
    mode: "custom",
    customItems: ["守护者战锤", "耀光", "红水晶", "生命药水"],
  });
  expect(customItems).toEqual(["守护者战锤", "耀光"]);

  const offBlocks = shopBlocks(corki, seaPresets[0].id, true, { mode: "off" });
  expect(offBlocks[0].type).toBe(`★ ${corki.name} · ${seaPresets[0].label}`);

  const runePlans = buildRunePresets(kata);
  expect(matchRunePlanForBuild(adPreset, runePlans)?.keystone).toBe("征服者");
  expect(
    matchRunePlanForBuild({ label: "AP 爆发秒杀流", tag: "AP" }, runePlans)?.keystone,
  ).toBe("电刑");
});

it("阵容伤害失衡时会建议互补流派，且能记住并归一化每个英雄的首选流派", () => {
  const kata = CHAMPIONS_DB.find((c) => c.id === 55)!;
  const presets = buildPresets(kata);
  const apPreset = presets.find((p) => p.id !== "kata-ad")!;
  const suggestion = suggestComplementaryBuild(
    ["AP", "AP", "AP", "AP", "MIXED"],
    presets,
    apPreset.id,
  );
  expect(suggestion?.preset.id).toBe("kata-ad");
  expect(suggestComplementaryBuild(["AD", "AP", "AD", "AP", "MIXED"], presets, apPreset.id)).toBeNull();

  const normalized = normalizeAccount({
    championLoadouts: {
      55: { buildId: "kata-ad", runeId: "rune-alt-0" },
      [-1]: { buildId: "bad" },
    },
  });
  expect(normalized.championLoadouts?.[55]).toEqual({ buildId: "kata-ad", runeId: "rune-alt-0" });
  expect(normalized.championLoadouts?.[-1]).toBeUndefined();
});
