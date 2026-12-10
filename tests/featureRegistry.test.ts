import { describe, expect, it } from "vitest";
import { GENERATED_CHAMPION_SKINS } from "@/data/generatedSkins";
import { AUGMENTS_DB, CHAMPIONS_DB, RUNES_DB } from "@/data/knowledgeBase";
import {
  FEATURE_REGISTRY,
  resolveFeatureRuntimeState,
} from "@/features/registry/featureRegistry";
import { useAppStore } from "@/stores/appStore";

describe("Feature Registry 状态机与配置导入导出", () => {
  it("所有功能 ID 唯一且高风险项默认关闭", () => {
    const ids = FEATURE_REGISTRY.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);

    // 会替用户操作客户端的功能一律默认关闭
    for (const id of ["auto.accept", "auto.pickBan", "auto.aramGrab", "auto.sendReport"]) {
      const feature = FEATURE_REGISTRY.find((f) => f.id === id)!;
      expect(feature.defaultEnabled, id).toBe(false);
      expect(feature.requiresConfirmationToEnable, id).toBe(true);
    }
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

  it("导入配置强制保持需二次确认的高风险功能关闭", () => {
    const store = useAppStore.getState();
    const exported = JSON.parse(store.exportConfigJson());
    exported.account.featureToggles["auto.accept"] = true;
    // 导入配置也不能激活自动化：prophetConfig 会被强制压回关闭
    exported.account.prophetConfig = {
      ...exported.account.prophetConfig,
      autoAccept: true,
      autoPick: true,
      aramAutoGrab: true,
    };
    const res = store.importConfigJson(JSON.stringify(exported));
    expect(res.ok).toBe(true);
    const updatedAcc = useAppStore.getState().accounts[useAppStore.getState().activeAccountKey];
    expect(updatedAcc.featureToggles["auto.accept"]).toBe(false);
    expect(updatedAcc.prophetConfig.autoAccept).toBe(false);
    expect(updatedAcc.prophetConfig.autoPick).toBe(false);
    expect(updatedAcc.prophetConfig.aramAutoGrab).toBe(false);
  });

  it("全量英雄、符文、海克斯强化与官方皮肤库均已完整挂载", () => {
    expect(CHAMPIONS_DB.length).toBe(173);
    expect(RUNES_DB.length).toBe(62);
    expect(AUGMENTS_DB.filter((a) => a.mode === "海克斯大乱斗").length).toBe(171);
    expect(Object.keys(GENERATED_CHAMPION_SKINS).length).toBe(173);
  });
});
