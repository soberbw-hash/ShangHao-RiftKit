import { describe, expect, it } from "vitest";
import { GENERATED_CHAMPION_SKINS } from "@/data/generatedSkins";
import { AUGMENTS_DB, CHAMPIONS_DB, RUNES_DB } from "@/data/knowledgeBase";
import {
  FEATURE_REGISTRY,
  resolveFeatureRuntimeState,
} from "@/features/registry/featureRegistry";
import { GUIDES_TAB_SET } from "@/features/registry/pageRoutes";
import type { GuidesTabId } from "@/stores/appStore";

describe("Feature Registry 状态机", () => {
  it("所有功能 ID 唯一；替玩家做选择的功能默认关闭", () => {
    const ids = FEATURE_REGISTRY.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);

    // 会替玩家「做选择」的默认关闭；只提交一次准备确认的自动接受按产品定义默认开启
    for (const id of ["auto.pickBan", "auto.aramGrab"]) {
      const feature = FEATURE_REGISTRY.find((f) => f.id === id)!;
      expect(feature.defaultEnabled, id).toBe(false);
      expect(feature.requiresConfirmationToEnable, id).toBe(true);
    }
    const accept = FEATURE_REGISTRY.find((f) => f.id === "auto.accept")!;
    expect(accept.defaultEnabled).toBe(true);
    expect(accept.requiresConfirmationToEnable).toBeFalsy();
    const ai = FEATURE_REGISTRY.find((f) => f.id === "ai.coach")!;
    expect(ai.defaultEnabled).toBe(false);
  });

  it("开启状态不等于运行中：按客户端阶段区分 waiting-client / waiting-phase / running", () => {
    const prophet = FEATURE_REGISTRY.find((f) => f.id === "prophet.panel")!;
    expect(resolveFeatureRuntimeState(prophet, false, "champ-select", false)).toBe("disabled");
    expect(resolveFeatureRuntimeState(prophet, true, "stopped", false)).toBe("waiting-client");
    expect(resolveFeatureRuntimeState(prophet, true, "lobby", false)).toBe("waiting-phase");
    expect(resolveFeatureRuntimeState(prophet, true, "champ-select", false)).toBe("running");
    expect(resolveFeatureRuntimeState(prophet, true, "not-installed", false)).toBe("unavailable");
  });

  it("全量英雄、符文、海克斯强化与官方皮肤库均已完整挂载", () => {
    expect(CHAMPIONS_DB.length).toBe(173);
    expect(RUNES_DB.length).toBe(62);
    expect(AUGMENTS_DB.filter((a) => a.mode === "海克斯大乱斗").length).toBe(171);
    expect(Object.keys(GENERATED_CHAMPION_SKINS).length).toBe(173);
  });

  it("攻略页每个二级标签都能被路由接受", () => {
    // 曾经这份名单里漏了 haidou，点标签完全没反应，界面看起来像「什么都没有」。
    // 现在海斗数据并进了英雄详情，一级标签只剩三个，名单必须与之同步。
    const declared: GuidesTabId[] = ["heroes", "items", "runes", "augments"];
    const registered = Object.keys(GUIDES_TAB_SET).sort();
    expect(registered).toEqual([...declared].sort());
  });
});
