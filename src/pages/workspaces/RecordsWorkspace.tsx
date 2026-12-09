import { SegmentedControl } from "@/design-system/components";
import { AiCoachPage } from "@/pages/AiCoachPage";
import { MatchHistoryPage } from "@/pages/MatchHistoryPage";
import { useAppStore } from "@/stores/appStore";

export const RecordsWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.records);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeTab}
          onChange={(tab) => setPrimaryAndTab("records", tab)}
          options={[
            { value: "matches", label: "个人战绩" },
            { value: "aiCoach", label: "单局复盘" },
          ]}
        />
      </div>
      {activeTab === "aiCoach" ? <AiCoachPage /> : <MatchHistoryPage />}
    </div>
  );
};
