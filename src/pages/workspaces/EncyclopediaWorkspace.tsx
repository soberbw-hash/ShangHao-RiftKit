import { SegmentedControl } from "@/design-system/components";
import { GuidesPage } from "@/pages/GuidesPage";
import { SpecialModesPage } from "@/pages/SpecialModesPage";
import { useAppStore } from "@/stores/appStore";

export const EncyclopediaWorkspace = () => {
  const mode = useAppStore((s) => s.subTabs.guides);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={mode}
          onChange={(tab) => setPrimaryAndTab("library", tab)}
          options={[
            { value: "rift", label: "召唤师峡谷" },
            { value: "aram", label: "海克斯大乱斗" },
            { value: "arena", label: "斗魂竞技场" },
          ]}
        />
      </div>
      {mode === "rift" ? (
        <GuidesPage />
      ) : (
        <SpecialModesPage initialMode={mode === "arena" ? "斗魂竞技场" : "海克斯大乱斗"} />
      )}
    </div>
  );
};
