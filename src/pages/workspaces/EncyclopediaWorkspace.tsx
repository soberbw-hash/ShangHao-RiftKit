import { SegmentedControl } from "@/design-system/components";
import { CollectionNewsPage } from "@/pages/CollectionNewsPage";
import { GuidesPage } from "@/pages/GuidesPage";
import { SpecialModesPage } from "@/pages/SpecialModesPage";
import { useAppStore } from "@/stores/appStore";

export const EncyclopediaWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.encyclopedia);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeTab}
          onChange={(tab) => setPrimaryAndTab("encyclopedia", tab)}
          options={[
            { value: "guides", label: "出装宝典" },
            { value: "specialModes", label: "乱斗实验室" },
            { value: "collection", label: "藏品与速递" },
          ]}
        />
      </div>
      {activeTab === "guides" ? (
        <GuidesPage />
      ) : activeTab === "specialModes" ? (
        <SpecialModesPage />
      ) : (
        <CollectionNewsPage />
      )}
    </div>
  );
};
