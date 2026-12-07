import { SegmentedControl } from "@/design-system/components";
import { AutomationPage } from "@/pages/AutomationPage";
import { ProphetPage } from "@/pages/ProphetPage";
import { useAppStore } from "@/stores/appStore";

export const MatchPrepWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.matchPrep);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeTab}
          onChange={(tab) => setPrimaryAndTab("matchPrep", tab)}
          options={[
            { value: "prophet", label: "战局洞察" },
            { value: "automation", label: "BP 与智能协同" },
          ]}
        />
      </div>
      {activeTab === "prophet" ? <ProphetPage /> : <AutomationPage />}
    </div>
  );
};
