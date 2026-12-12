import { SegmentedControl } from "@/design-system/components";
import { GuidesPage } from "@/pages/GuidesPage";
import { HaidouGuidePage } from "@/pages/HaidouGuidePage";
import { SpecialModesPage } from "@/pages/SpecialModesPage";
import { useAppStore } from "@/stores/appStore";

/** 攻略：英雄 / 装备 / 符文 / 海克斯（模式作为页内筛选，不再作为一级分类） */
export const EncyclopediaWorkspace = () => {
  const tab = useAppStore((s) => s.subTabs.guides);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  const section = tab === "items" ? "items" : tab === "runes" ? "runes" : "champions";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={tab}
          onChange={(next) => setPrimaryAndTab("library", next)}
          options={[
            { value: "heroes", label: "英雄" },
            { value: "items", label: "装备" },
            { value: "runes", label: "符文" },
            { value: "augments", label: "海克斯" },
            { value: "haidou", label: "海斗数据" },
          ]}
        />
      </div>
      {tab === "haidou" ? (
        <HaidouGuidePage />
      ) : tab === "augments" ? (
        <SpecialModesPage />
      ) : (
        <GuidesPage section={section} hideSectionSwitch />
      )}
    </div>
  );
};
