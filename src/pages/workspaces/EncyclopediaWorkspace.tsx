import { SegmentedControl } from "@/design-system/components";
import { Archmage } from "@/features/augments/Archmage";
import { SeaLab } from "@/features/augments/SeaLab";
import { GuidesPage } from "@/pages/GuidesPage";
import { SpecialModesPage } from "@/pages/SpecialModesPage";
import { useAppStore } from "@/stores/appStore";

/**
 * 攻略：英雄 / 装备 / 符文。
 *
 * 原来这里是 英雄/装备/符文/海克斯/海斗数据 五个平级标签：
 * 海斗数据和海克斯都是「按英雄查」的内容，单独摆一排等于让用户自己拼图。
 * 现在英雄详情里直接给出该英雄的出装、海克斯（含评级与避坑）和符文，
 * 海克斯图鉴保留为二级入口（全局搜索或英雄详情里的「全部海克斯」可达）。
 */
export const EncyclopediaWorkspace = () => {
  const tab = useAppStore((s) => s.subTabs.guides);
  const guideChampionId = useAppStore((s) => s.guideChampionId);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  const section = tab === "items" ? "items" : tab === "runes" ? "runes" : "champions";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          value={tab}
          onChange={(next) => setPrimaryAndTab("library", next)}
          options={[
            { value: "heroes", label: "英雄" },
            { value: "items", label: "装备" },
            { value: "runes", label: "符文" },
          ]}
        />
        <div className="flex shrink-0 items-center gap-2">
          <SeaLab hero={guideChampionId} />
          <Archmage hero={guideChampionId} />
        </div>
      </div>
      {tab === "augments" ? (
        // 从全局搜索或英雄详情跳进来：只作为二级入口，不占一级标签位
        <SpecialModesPage />
      ) : (
        <GuidesPage section={section} hideSectionSwitch />
      )}
    </div>
  );
};
