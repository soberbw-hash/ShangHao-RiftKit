import { SegmentedControl } from "@/design-system/components";
import { AiCoachPage } from "@/pages/AiCoachPage";
import { AutomationPage } from "@/pages/AutomationPage";
import { CollectionNewsPage } from "@/pages/CollectionNewsPage";
import { FunTrainingPage } from "@/pages/FunTrainingPage";
import { HostLinkPage } from "@/pages/HostLinkPage";
import { PerformancePage } from "@/pages/PerformancePage";
import { ToolsPage } from "@/pages/ToolsPage";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const ToolboxWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.toolbox);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);
  const account = useAppStore(getActiveAccount);

  const showCollection = Boolean(account.featureToggles["collection.news"]);
  const showTraining = Boolean(account.featureToggles["fun.training"]);

  const options = [
    { value: "hostLink" as const, label: "上号联动" },
    { value: "automation" as const, label: "BP 与话术" },
    { value: "aiCoach" as const, label: "AI 复盘" },
    { value: "performance" as const, label: "性能诊断" },
    { value: "tools" as const, label: "路径与保险箱" },
    ...(showCollection ? [{ value: "collection" as const, label: "藏品扩展" }] : []),
    ...(showTraining ? [{ value: "funTraining" as const, label: "反应训练扩展" }] : []),
  ];

  const resolvedTab =
    activeTab === "collection" && !showCollection
      ? "tools"
      : activeTab === "funTraining" && !showTraining
        ? "tools"
        : activeTab;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={resolvedTab}
          onChange={(tab) => setPrimaryAndTab("toolbox", tab)}
          options={options}
        />
      </div>
      {resolvedTab === "hostLink" ? (
        <HostLinkPage />
      ) : resolvedTab === "automation" ? (
        <AutomationPage />
      ) : resolvedTab === "aiCoach" ? (
        <AiCoachPage />
      ) : resolvedTab === "performance" ? (
        <PerformancePage />
      ) : resolvedTab === "collection" ? (
        <CollectionNewsPage />
      ) : resolvedTab === "funTraining" ? (
        <FunTrainingPage />
      ) : (
        <ToolsPage />
      )}
    </div>
  );
};
