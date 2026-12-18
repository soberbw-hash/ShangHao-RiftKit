import { describe, expect, it } from "vitest";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { datasetStatuses } from "@/features/data-quality/datasets";
import {
  canCompareProvenance,
  classifyProvenance,
  provenanceGaps,
  skillOrderConcentration,
  wilsonLowerBound,
} from "@/features/data-quality/quality";

describe("数据可信度基础设施", () => {
  it("Wilson 置信下界让小样本极端胜率排不过大样本稳定胜率", () => {
    const small = wilsonLowerBound(70, 20);
    const large = wilsonLowerBound(57, 5000);
    expect(small).toBeLessThan(large);
    expect(wilsonLowerBound(60, 1000)).toBeGreaterThan(wilsonLowerBound(60, 50));
    expect(wilsonLowerBound(60, 0)).toBe(0);
  });

  it("跨来源 / 跨地区 / 跨版本 / 跨模式不允许直接比较", () => {
    const base = {
      source: "ARAMKit",
      patch: "16.24",
      region: "UNKNOWN",
      mode: "aram_hex",
      rankTier: "all",
      sampleUnit: "augment_pick",
    } as const;
    expect(canCompareProvenance(base, { ...base })).toBe(true);
    expect(canCompareProvenance(base, { ...base, source: "Alunhex" })).toBe(false);
    expect(canCompareProvenance(base, { ...base, region: "CN" })).toBe(false);
    expect(canCompareProvenance(base, { ...base, patch: "16.25" })).toBe(false);
    expect(canCompareProvenance(base, { ...base, mode: "ranked_solo" })).toBe(false);
    expect(canCompareProvenance(base, { ...base, sampleUnit: "match" })).toBe(false);
  });

  it("缺少来源/版本判异常，地区未核验判待核验，完整才正常", () => {
    expect(classifyProvenance({ patch: "16.24", region: "KR", updatedAt: "2026-12-12" })).toBe("anomaly");
    expect(classifyProvenance({ source: "OP.GG", region: "KR", updatedAt: "2026-12-12" })).toBe("anomaly");
    expect(
      classifyProvenance({ source: "ARAMKit", patch: "16.24", region: "UNKNOWN", updatedAt: "2026-12-12" }),
    ).toBe("review");
    expect(
      classifyProvenance({ source: "Data Dragon", patch: "16.24", region: "GLOBAL", updatedAt: "2026-12-12" }),
    ).toBe("normal");
    expect(provenanceGaps({ source: "ARAMKit", patch: "16.24", region: "MIXED", updatedAt: "2026-12-12" })).toEqual([
      "region",
    ]);
  });

  it("技能加点集中度能发现全量英雄里过度相似的一套加点", () => {
    const result = skillOrderConcentration(CHAMPIONS_DB.map((c) => c.recommendedBuilds.skillOrder));
    expect(result.total).toBeGreaterThan(150);
    expect(result.share).toBeGreaterThan(0.35);
    expect(result.top.length).toBeGreaterThan(0);
    expect(skillOrderConcentration(["主Q副E", "主Q副E", "主W副Q"])).toEqual({
      top: "主Q副E",
      count: 2,
      total: 3,
      share: 2 / 3,
    });
  });

  it("数据来源状态来自真实元数据，不把未核验地区标成国服", () => {
    const rows = datasetStatuses();
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId.aram.patch).toBe("16.24");
    expect(byId.aram.updatedAt).toBe("2026-12-12");
    expect(byId.aram.status).toBe("normal");
    expect(byId.aram.region).not.toBe("CN");
    expect(byId.ranked.region).toBe("MIXED");
    expect(byId.ranked.note).toContain("主Q副E");
    expect(byId.huya.source).toContain("虎牙");
    expect(byId.lcu.region).toBe("CN");
    expect(byId.base.status).toBe("trusted");
    // 2026-12-18 已逐个核验来源，不再有「待核验」项
    expect(rows.some((r) => r.status === "review")).toBe(false);
    expect(rows.every((r) => r.source && r.region && r.patch && r.updatedAt && r.verified && r.verifiedAt)).toBe(true);
  });
});
