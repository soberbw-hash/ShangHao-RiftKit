import { describe, expect, it } from "vitest";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { buildRuneSyncPayload } from "@/features/automation/runePayload";
import type { ChampionMeta } from "@/types/domain";

const ahri = CHAMPIONS_DB.find((c) => c.id === 103)!;

describe("符文页载荷构建：宁可拒绝也不写入错误配置", () => {
  it("静态库缺少副系具体符文时，全部英雄都必须被拒绝写入", () => {
    // 回归：此前无论选哪个英雄，写进客户端的都是同一套固定电刑符文，
    // 会直接覆盖用户自己的符文页。现在数据不完整就一律拒绝。
    const results = CHAMPIONS_DB.map((c) => buildRuneSyncPayload(c, "F"));
    expect(results.every((r) => !r.ok)).toBe(true);
    for (const r of results) {
      if (!r.ok) {
        expect(r.reason.length).toBeGreaterThan(0);
      }
    }
  });

  it("数据补齐后生成 9 个符文且主副系不同树", () => {
    const complete: ChampionMeta = {
      ...ahri,
      recommendedRunes: {
        ...ahri.recommendedRunes,
        // 全部使用当前 16.23 符文库中确实存在的符文名
        subRunes: ["血之滋味", "猛然冲击", "终极猎人"],
        secondaryRunes: ["法力流系带", "超然"],
      },
    };
    const res = buildRuneSyncPayload(complete, "D");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.payload.selectedPerkIds).toHaveLength(9);
      expect(res.payload.primaryStyleId).not.toBe(res.payload.subStyleId);
      expect(res.payload.flashKey).toBe("D");
      // 前 6 个是符文，后 3 个是属性碎片
      expect(res.payload.selectedPerkIds.slice(0, 6).every((id) => id >= 8000 && id <= 8999)).toBe(true);
      expect(res.payload.selectedPerkIds.slice(6).every((id) => id >= 5001 && id <= 5008)).toBe(true);
    }
  });

  it("无法识别的属性碎片、已移除的符文名与同名主副系都会被拒绝", () => {
    const base: ChampionMeta = {
      ...ahri,
      recommendedRunes: {
        ...ahri.recommendedRunes,
        subRunes: ["血之滋味", "猛然冲击", "终极猎人"],
        secondaryRunes: ["法力流系带", "超然"],
      },
    };

    const badShard: ChampionMeta = {
      ...base,
      recommendedRunes: { ...base.recommendedRunes, shards: ["攻速", "适应之力", "成长生命"] },
    };
    expect(buildRuneSyncPayload(badShard, "F").ok).toBe(false);

    // 眼球收集器已在 16.23 被移除，静态库里的旧推荐必须被拒绝而不是写入无效符文页
    const staleRune: ChampionMeta = {
      ...base,
      recommendedRunes: { ...base.recommendedRunes, subRunes: ["血之滋味", "眼球收集器", "终极猎人"] },
    };
    expect(buildRuneSyncPayload(staleRune, "F").ok).toBe(false);

    const sameTree: ChampionMeta = {
      ...base,
      recommendedRunes: {
        ...base.recommendedRunes,
        secondaryTree: base.recommendedRunes.primaryTree,
      },
    };
    expect(buildRuneSyncPayload(sameTree, "F").ok).toBe(false);
  });

  it("静态库中不再存在「成长生命」这一无效碎片取值", () => {
    const shardNames = CHAMPIONS_DB.flatMap((c) => c.recommendedRunes.shards);
    expect(shardNames).not.toContain("成长生命");
  });
});
