import { describe, expect, it } from "vitest";
import {
  FEATURE_REGISTRY,
  resolveFeatureRuntimeState,
} from "@/features/registry/featureRegistry";
import { useAppStore } from "@/stores/appStore";

describe("Feature Registry 状态机与配置导入导出", () => {
  it("所有功能 ID 唯一且高风险项默认关闭", () => {
    const ids = FEATURE_REGISTRY.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);

    const candidate = FEATURE_REGISTRY.find((f) => f.id === "auto.candidateActions")!;
    const perfOpt = FEATURE_REGISTRY.find((f) => f.id === "perf.reversibleOpt")!;
    const ai = FEATURE_REGISTRY.find((f) => f.id === "ai.coach")!;
    expect(candidate.defaultEnabled).toBe(false);
    expect(perfOpt.defaultEnabled).toBe(false);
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
    exported.account.featureToggles["auto.candidateActions"] = true;
    const res = store.importConfigJson(JSON.stringify(exported));
    expect(res.ok).toBe(true);
    const updatedAcc = useAppStore.getState().accounts[useAppStore.getState().activeAccountKey];
    expect(updatedAcc.featureToggles["auto.candidateActions"]).toBe(false);
  });
});
