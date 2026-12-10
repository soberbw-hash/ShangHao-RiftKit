import { SegmentedControl } from "@/design-system/components";
import { GrowthAnalysisPage } from "@/pages/GrowthAnalysisPage";
import { MatchHistoryPage } from "@/pages/MatchHistoryPage";
import { PlayerLookupPage } from "@/pages/PlayerLookupPage";
import { SquadArchivePage } from "@/pages/SquadArchivePage";
import { useAppStore } from "@/stores/appStore";

/** 战绩：我的战绩 / 玩家查询 / 个人分析 / 开黑档案 */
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
            { value: "matches", label: "我的战绩" },
            { value: "analysis", label: "个人分析" },
            { value: "players", label: "玩家查询" },
            { value: "squad", label: "开黑档案" },
          ]}
        />
      </div>
      {activeTab === "players" ? (
        <PlayerLookupPage />
      ) : activeTab === "analysis" ? (
        <GrowthAnalysisPage />
      ) : activeTab === "squad" ? (
        <SquadArchivePage />
      ) : (
        <MatchHistoryPage />
      )}
    </div>
  );
};
