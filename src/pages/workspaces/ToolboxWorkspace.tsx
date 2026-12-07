import { SegmentedControl } from "@/design-system/components";
import { FunTrainingPage } from "@/pages/FunTrainingPage";
import { PerformancePage } from "@/pages/PerformancePage";
import { ToolsPage } from "@/pages/ToolsPage";
import { useAppStore } from "@/stores/appStore";

export const ToolboxWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.toolbox);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeTab}
          onChange={(tab) => setPrimaryAndTab("toolbox", tab)}
          options={[
            { value: "tools", label: "键位保险箱" },
            { value: "performance", label: "性能仪表盘" },
            { value: "funTraining", label: "惩戒试炼场" },
          ]}
        />
      </div>
      {activeTab === "tools" ? (
        <ToolsPage />
      ) : activeTab === "performance" ? (
        <PerformancePage />
      ) : (
        <FunTrainingPage />
      )}
    </div>
  );
};
