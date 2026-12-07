import { SegmentedControl } from "@/design-system/components";
import { AiCoachPage } from "@/pages/AiCoachPage";
import { MatchHistoryPage } from "@/pages/MatchHistoryPage";
import { SquadArchivePage } from "@/pages/SquadArchivePage";
import { useAppStore } from "@/stores/appStore";

export const RecordsWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.records);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeTab}
          onChange={(tab) => setPrimaryAndTab("records", tab)}
          options={[
            { value: "matches", label: "战绩档案" },
            { value: "aiCoach", label: "AI 战术复盘" },
            { value: "squadArchive", label: "五黑荣誉簿" },
          ]}
        />
      </div>
      {activeTab === "matches" ? (
        <MatchHistoryPage />
      ) : activeTab === "aiCoach" ? (
        <AiCoachPage />
      ) : (
        <SquadArchivePage />
      )}
    </div>
  );
};
