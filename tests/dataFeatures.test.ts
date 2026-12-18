import { describe, expect, it } from "vitest";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { dataQualityReport } from "@/features/data-quality/datasets";
import { missingNames, winRateOutliers } from "@/features/data-quality/quality";
import { getModeBalance } from "@/features/modes/modeBalance";
import { modeRecommendation } from "@/features/recommendations/modeRecommendations";
import { championSkillMechanics, formatCooldown, parseSkillPriority } from "@/features/skills/skillMechanics";

describe("多模式推荐、结构化加点与模式平衡修正", () => {
  it("模式平衡修正按模式+英雄+版本查询，旧版本返回 null", () => {
    const m = getModeBalance(103, "aram");
    expect(m).not.toBeNull();
    expect(m!.championId).toBe(103);
    expect(m!.mode).toBe("aram");
    expect(m!.patch).toBe(m!.patch.trim());
    expect(getModeBalance(103, "aram_hex")!.mode).toBe("aram_hex");
    expect(getModeBalance(103, "aram", "15.1")).toBeNull();
    expect(getModeBalance(999999)).toBeNull();
  });

  it("技能加点拆成主副优先级，来源没给就不编造顺序", () => {
    expect(parseSkillPriority("主Q副E，有R点R")).toEqual({ primary: "Q", secondary: "E", hasUlt: true });
    expect(parseSkillPriority("主W副Q，有R点R")).toEqual({ primary: "W", secondary: "Q", hasUlt: true });
    expect(parseSkillPriority("暂无可靠加点")).toBeNull();
    expect(parseSkillPriority("")).toBeNull();
  });

  it("技能机制带每级冷却与版本来源", () => {
    const mech = championSkillMechanics(103)!;
    expect(mech.patch).toBe("16.24.1");
    expect(mech.skills).toHaveLength(5);
    const q = mech.skills.find((s) => s.slot === "Q")!;
    expect(q.cooldownByRank.length).toBeGreaterThan(0);
    expect(q.cooldownText).toContain("秒");
    expect(formatCooldown([10, 8, 6])).toBe("10 / 8 / 6 秒");
    expect(championSkillMechanics(999999)).toBeNull();
  });

  it("同一英雄在不同模式下给出独立的出装路线与数据口径", () => {
    const kaisa = CHAMPIONS_DB.find((c) => c.id === 145)!;
    const ranked = modeRecommendation(kaisa, "ranked");
    const aram = modeRecommendation(kaisa, "aram");
    const hex = modeRecommendation(kaisa, "aram_hex");
    expect(ranked.builds.every((b) => !b.isSea)).toBe(true);
    expect(ranked.evidence).toContain("OP.GG");
    expect(aram.builds.every((b) => !b.isSea)).toBe(true);
    expect(aram.evidence).toContain("暂无");
    expect(aram.balance).not.toBeNull();
    expect(hex.builds.every((b) => b.isSea)).toBe(true);
    expect(hex.builds.length).toBeGreaterThan(0);
    expect(hex.builds[0].evidence).toContain("阿伦海斗");
    expect(hex.provenance.source).toContain("阿伦海斗");
    expect(ranked.skillPriority).not.toBeNull();
  });

  it("排位模式按分路给出独立出装（多分路英雄）", () => {
    const multi = CHAMPIONS_DB.filter((c) => (c.roleBuilds?.length ?? 0) > 1);
    expect(multi.length).toBeGreaterThan(10);
    const rec = modeRecommendation(multi[0], "ranked");
    expect(rec.builds.length).toBeGreaterThan(1);
    expect(new Set(rec.builds.map((b) => b.id)).size).toBe(rec.builds.length);
    expect(rec.builds.every((b) => !b.isSea && b.items.length > 0 && b.evidence.includes("OP.GG 16.24"))).toBe(true);
  });

  it("数据质量巡检能发现离群与缺失，当前内置数据无异常", () => {
    const report = dataQualityReport();
    expect(report.status).toBe("normal");
    expect(report.issues).toEqual([]);
    expect(report.checked).toBeGreaterThan(100);
    const outliers = winRateOutliers(
      [
        { name: "a", winRate: 50, sampleSize: 5000 },
        { name: "b", winRate: 78, sampleSize: 8000 },
        { name: "c", winRate: 52, sampleSize: 100 },
      ],
      { threshold: 15, minSample: 1000 },
    );
    expect(outliers.map((o) => o.name)).toEqual(["b"]);
    expect(missingNames(["a", "b", "c"], ["a", "c"])).toEqual(["b"]);
  });
});
