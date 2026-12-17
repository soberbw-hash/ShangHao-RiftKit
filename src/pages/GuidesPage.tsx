import { BuildLab, GameText } from "@/features/augments/BuildLab";
import { useEffect, useMemo, useState } from "react";
import { Download, Search, Star, WandSparkles } from "lucide-react";
import { roleLabel, roleShort } from "@/data/roleLabels";
import { buildRunePresets, importLoadout, importRunes, matchRunePlanForBuild } from "@/features/augments/loadout";
import { SeaStarterPicker } from "@/features/augments/SeaStarterPicker";
import { buildPresets, importShop } from "@/features/augments/shop";

import { DataPatchBadge } from "@/features/gamedata/DataPatchBadge";
import {
  Button,
  EmptyState,
  FloatingHoverCard,
  InfoHint,
  Input,
  type PointerPoint,
  SectionCard,
  SegmentedControl,
  StatusPill,
} from "@/design-system/components";
import { PresetSelect } from "@/components/PresetSelect";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import {
  AbilityIcon,
  AugmentCrest,
  ChampionAvatar,
  ItemIcon,
  RuneBadge,
} from "@/components/LoLAssets";
import {
  CHAMPIONS_DB,
  getItemMeta,
  groupItemIds,
  ITEMS_DB,
  ITEM_TIER_ORDER,
  RUNES_DB,
  STATIC_KNOWLEDGE_META,
  type ItemTier,
} from "@/data/knowledgeBase";
import { insightText, getHaidouHeroStat, haidouHeroTier } from "@/data/haidouData";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { augmentSynergy, synergyTooltip, type AugmentSynergy } from "@/features/augments/augmentSynergy";
import { matchChampionSearch } from "@/data/lolAssets";
import {
  buildLocalChampionStats,
  buildRecentChampionGames,
  FREQUENT_GAMES_THRESHOLD,
  sortChampions,
} from "@/features/tiering/localTiering";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

type GuidesSection = "champions" | "items" | "runes";

/**
 * 攻略模块。
 * 二级导航由外部（攻略工作区）提供，这里只负责当前分区的渲染，
 * 避免页面里出现两套同义切换器。
 */

/** 用 id 反查名字，作为搜索框内容：比"打开默认页"更精确 */
function findItemName(id: string): string {
  const hit = ITEMS_DB.find((i) => String(i.id) === id);
  return hit?.name ?? "";
}

function findRuneName(id: string): string {
  const hit = RUNES_DB.find((r) => String(r.id) === id);
  return hit?.name ?? "";
}

export const GuidesPage = ({
  section = "champions",
  hideSectionSwitch = false,
}: {
  section?: GuidesSection;
  hideSectionSwitch?: boolean;
} = {}) => {
  const [detail, setDetail] = useState<"build" | "aug">("build");
  const [tab, setTab] = useState<GuidesSection>(section);
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TOP" | "JUNGLE" | "MID" | "ADC" | "SUPPORT">("ALL");
  const [runeTree, setRuneTree] = useState<string>("精密");
  const [runeHover, setRuneHover] = useState<{
    x: number;
    y: number;
    name: string;
    tree: string;
    summary: string;
    isKeystone: boolean;
  } | null>(null);
  const [skillHover, setSkillHover] = useState<{
    slot: string;
    name: string;
    summary: string;
    rect: { left: number; top: number; bottom: number };
    pointer: PointerPoint;
  } | null>(null);
  const [augHover, setAugHover] = useState<{
    name: string;
    tier: string;
    tagLabel?: string;
    tagHint?: string;
    description: string;
    insight: string;
    rect: { left: number; top: number; bottom: number };
    pointer: PointerPoint;
  } | null>(null);
  const [buildPresetId, setBuildPresetId] = useState<string>("");
  const [runePresetId, setRunePresetId] = useState<string>("");
  const [itemTierFilter, setItemTierFilter] = useState<"全部" | ItemTier>("全部");
  /** 档位来源：默认用本机真实统计，无样本的英雄自动回退到内置参考档位 */
  const [search, setSearch] = useState("");
  const selectedChampId = useAppStore((s) => s.guideChampionId);
  const setSelectedChampId = useAppStore((s) => s.setGuideChampionId);
  const focusChampionId = useAppStore((s) => s.focusChampionId);
  const setFocusChampionId = useAppStore((s) => s.setFocusChampionId);
  const focusTarget = useAppStore((s) => s.focusTarget);
  const setFocusTarget = useAppStore((s) => s.setFocusTarget);

  useEffect(() => {
    setTab(section);
  }, [section]);

  // 全局搜索跳转过来时，直接定位到该英雄
  useEffect(() => {
    if (focusChampionId === null || focusChampionId === undefined) return;
    setSelectedChampId(focusChampionId);
    setFocusChampionId(null);
  }, [focusChampionId, setFocusChampionId, setSelectedChampId]);

  // 搜索到装备 / 符文 / 海克斯：切到对应标签并把它筛出来，而不是只打开默认页
  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.kind === "item") {
      setTab("items");
      setItemTierFilter("全部");
      setSearch(findItemName(focusTarget.id));
      setFocusTarget(null);
    } else if (focusTarget.kind === "rune") {
      setTab("runes");
      if (focusTarget.tree) setRuneTree(focusTarget.tree);
      setSearch(findRuneName(focusTarget.id));
      setFocusTarget(null);
    }
  }, [focusTarget, setFocusTarget]);

  const account = useAppStore(getActiveAccount);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);

  const guideFeature = FEATURE_REGISTRY.find((f) => f.id === "guides.encyclopedia")!;

  const localStats = useMemo(() => buildLocalChampionStats(cachedMatches), [cachedMatches]);
  /** 最近 20 场每个英雄用了几场：≥3 场算「常玩」 */
  const recentGames = useMemo(() => buildRecentChampionGames(cachedMatches), [cachedMatches]);

  /**
   * 英雄列表排序：收藏置顶，其余按档位从上到下（T1 → T2 → T3）。
   * 档位来源可选：「我的表现」（本机对局真实统计）或「内置参考」（无官方来源，仅供参考）。
   */
  const filteredChamps = useMemo(() => {
    const matched = CHAMPIONS_DB.filter((champ) => {
      if (roleFilter !== "ALL" && !champ.roles.includes(roleFilter)) return false;
      return matchChampionSearch(champ, search);
    });
    return sortChampions(matched, {
      favoriteIds: account.favoriteChampions,
      recentGames,
    });
  }, [account.favoriteChampions, recentGames, roleFilter, search]);

  const selectedChamp = CHAMPIONS_DB.find((c) => c.id === selectedChampId) ?? CHAMPIONS_DB[0];
  const isFav = account.favoriteChampions.includes(selectedChamp.id);
  const selectedLocalStat = localStats.get(selectedChamp.id);
  const selectedTier = selectedChamp.tier;

  // 扩充海克斯候选项（最多 9 个，覆盖棱彩/金色/银色高胜率方案）
  const augRec = useMemo(() => recommendAugmentsForChampion(selectedChamp.id), [selectedChamp.id]);
  const haidouHero = useMemo(() => getHaidouHeroStat(selectedChamp.id), [selectedChamp.id]);
  const topAugments = useMemo(() => {
    const picked = [
      ...augRec.prismatic.slice(0, 3),
      ...augRec.gold.slice(0, 3),
      ...augRec.silver.slice(0, 3),
    ];
    if (picked.length < 9) {
      const seen = new Set(picked.map((a) => a.id));
      for (const a of [...augRec.prismatic, ...augRec.gold, ...augRec.silver]) {
        if (picked.length >= 9) break;
        if (!seen.has(a.id)) {
          seen.add(a.id);
          picked.push(a);
        }
      }
    }
    return picked;
  }, [augRec]);
  // 海克斯 → 联动组合 / 推荐装备。按英雄+候选缓存：悬停时鼠标移动会频繁重渲染，不能每次都重算
  const synergyByAug = useMemo(() => {
    const map = new Map<string, { syn: AugmentSynergy; text: string }>();
    for (const a of topAugments) {
      const syn = augmentSynergy(selectedChamp.id, a.name);
      map.set(a.name, { syn, text: synergyTooltip(syn, a.name) });
    }
    return map;
  }, [selectedChamp.id, topAugments]);
  const emptySynergy: { syn: AugmentSynergy; text: string } = {
    syn: { pair: null, strong: false, items: [] },
    text: "",
  };
  const trapAugments = [...augRec.traps, ...augRec.cautions];
  const savedHeroLoadout = account.championLoadouts?.[selectedChamp.id];
  const champBuildPresets = useMemo(() => buildPresets(selectedChamp), [selectedChamp]);
  const champRunePresets = useMemo(() => buildRunePresets(selectedChamp), [selectedChamp]);
  useEffect(() => {
    const saved = savedHeroLoadout?.buildId;
    setBuildPresetId((prev) => {
      if (saved && champBuildPresets.some((b) => b.id === saved)) return saved;
      return champBuildPresets.some((b) => b.id === prev) ? prev : (champBuildPresets[0]?.id ?? "");
    });
  }, [champBuildPresets, savedHeroLoadout?.buildId]);
  useEffect(() => {
    const saved = savedHeroLoadout?.runeId;
    setRunePresetId((prev) => {
      if (saved && champRunePresets.some((r) => r.id === saved)) return saved;
      return champRunePresets.some((r) => r.id === prev) ? prev : (champRunePresets[0]?.id ?? "");
    });
  }, [champRunePresets, savedHeroLoadout?.runeId]);
  const activeBuildPreset =
    champBuildPresets.find((b) => b.id === buildPresetId) ?? champBuildPresets[0] ?? null;
  const secondaryBuildPreset =
    champBuildPresets.find((b) => b.id !== activeBuildPreset?.id) ?? null;
  const activeRunePlan =
    champRunePresets.find((r) => r.id === runePresetId) ?? champRunePresets[0] ?? null;

  const saveHeroLoadoutPref = (nextBuildId: string, nextRuneId: string) => {
    updateActiveAccount((acc) => ({
      ...acc,
      championLoadouts: {
        ...(acc.championLoadouts ?? {}),
        [selectedChamp.id]: { buildId: nextBuildId, runeId: nextRuneId },
      },
    }));
  };
  const gradeClass = (grade?: string) =>
    grade === "S"
      ? "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]"
      : grade === "A"
        ? "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]"
        : "bg-[var(--sg-fill-2)] text-[var(--sg-ink-1)]";

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ITEMS_DB.filter((item) => {
      if (itemTierFilter !== "全部" && item.tier !== itemTierFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.stats.toLowerCase().includes(q) ||
        item.plaintext.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [itemTierFilter, search]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <SectionCard
        title="英雄攻略、装备与符文百科"
        description={`${STATIC_KNOWLEDGE_META.source} · 版本 ${STATIC_KNOWLEDGE_META.patch}`}
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <DataPatchBadge />
            {hideSectionSwitch ? null : (
              <SegmentedControl
                value={tab}
                onChange={setTab}
                options={[
                  { value: "champions", label: "英雄", badge: CHAMPIONS_DB.length },
                  { value: "items", label: "装备", badge: ITEMS_DB.length },
                  { value: "runes", label: "符文", badge: RUNES_DB.length },
                ]}
              />
            )}
            <CompactFeatureControl feature={guideFeature} />
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索英雄名字 / 外号 / 同音字 / 英文、装备或符文..."
              className="pl-9"
            />
          </div>
          {tab === "champions" ? (
            <SegmentedControl
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: "ALL", label: "全部分路" },
                { value: "TOP", label: "上单" },
                { value: "JUNGLE", label: "打野" },
                { value: "MID", label: "中单" },
                { value: "ADC", label: "下路" },
                { value: "SUPPORT", label: "辅助" },
              ]}
            />
          ) : null}
        </div>
      </SectionCard>

      {tab === "champions" ? (
        <div className="guide-columns grid min-h-0 flex-1 gap-3 md:grid-cols-[260px_1fr]">
          <SectionCard
            title={`英雄列表 (${filteredChamps.length})`}
            description="收藏置顶 · 常玩 · T 级"
            className="flex h-full min-h-[360px] flex-col"
          >
            <div className="sg-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {filteredChamps.map((c) => {
                const localStat = localStats.get(c.id);
                const shownTier = c.tier;
                const frequentGames = recentGames.get(c.id) ?? 0;
                const isFrequent = frequentGames >= FREQUENT_GAMES_THRESHOLD;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedChampId(c.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-[12px] border px-2.5 py-2 text-left transition ${
                      c.id === selectedChamp.id
                        ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)]"
                        : "border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] hover:bg-[var(--sg-row-hover)]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ChampionAvatar champRef={c.key} name={c.name} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-[var(--sg-ink-0)]">
                          <span className="truncate">
                            {c.name}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-bold leading-none ${
                              shownTier === "T1"
                                ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                                : shownTier === "T2"
                                  ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                                  : "bg-[var(--sg-glass-bg-strong)] text-[var(--sg-ink-2)]"
                            }`}
                            title="内置参考档位（无官方来源）"
                          >
                            {shownTier}
                          </span>
                          {isFrequent ? (
                            <span
                              className="shrink-0 rounded bg-[var(--sg-blue-soft)] px-1 text-[10px] font-medium text-[var(--sg-blue-deep)]"
                              title={`最近 20 场用了 ${frequentGames} 场`}
                            >
                              常玩
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 whitespace-nowrap text-[11px] text-[var(--sg-ink-2)]">
                          <span className="truncate">
                            {c.roles.map(roleShort).join("/")}
                          </span>
                          {localStat ? (
                            <span className="shrink-0 tabular-nums text-[var(--sg-ink-2)]">
                              {localStat.games}场 {localStat.winRate}%
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    {account.favoriteChampions.includes(c.id) ? (
                      <Star className="h-3.5 w-3.5 shrink-0 fill-current text-[var(--sg-warning)]" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </SectionCard>

          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <SectionCard
              className={"guide-detail flex min-h-0 flex-1 flex-col guide-show-" + detail}
              title={selectedChamp.name}
              description={`${selectedChamp.roles.map(roleLabel).join(" / ")} · ${selectedChamp.damageType} 输出 · ${selectedChamp.patchNotes}`}
              headerAction={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="guide-subnav">
                    <SegmentedControl value={detail} onChange={setDetail}
                      options={[{ value: "build", label: "出装符文" }, { value: "aug", label: "海克斯" }]} />
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    title="应用当前符文页，并将全部流派一起导入商店（当前查看的流派排在第一栏）"
                    onClick={() =>
                      void importLoadout(selectedChamp, {
                        allowOutsideChampSelect: true,
                        runePlan: activeRunePlan ?? undefined,
                        buildPresetId: activeBuildPreset?.id,
                        preferSea: activeBuildPreset?.isSea ?? false,
                      })
                    }
                  >
                    <WandSparkles className="h-3.5 w-3.5" /> 一键应用
                  </Button>
                  <Button
                    size="sm"
                    variant={isFav ? "primary" : "secondary"}
                    onClick={() => {
                      updateActiveAccount((a) => ({
                        ...a,
                        favoriteChampions: isFav
                          ? a.favoriteChampions.filter((id) => id !== selectedChamp.id)
                          : [...a.favoriteChampions, selectedChamp.id],
                      }));
                    }}
                  >
                    <Star className="h-3.5 w-3.5" /> {isFav ? "已收藏" : "收藏"}
                  </Button>
                </div>
              }
            >
              <div className="guide-identity mb-2.5 flex items-center justify-between gap-2.5 rounded-[14px] bg-[var(--sg-fill-1)] p-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <ChampionAvatar champRef={selectedChamp.key} name={selectedChamp.name} size="lg" rounded="square" />
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span className="text-[16px] font-bold text-[var(--sg-ink-0)]">
                      {selectedChamp.name}
                    </span>
                    <StatusPill
                      tone={selectedTier === "T1" ? "blue" : selectedTier === "T2" ? "success" : "neutral"}
                    >
                      峡谷 {selectedTier}
                    </StatusPill>
                    {haidouHero?.winRate ? (
                      <StatusPill tone="blue">
                        海斗 {haidouHeroTier(haidouHero.winRate)} · {haidouHero.winRate.toFixed(2)}%
                      </StatusPill>
                    ) : null}
                    {selectedLocalStat ? (
                      <StatusPill tone="neutral">
                        本机 {selectedLocalStat.games} 场 {selectedLocalStat.winRate}%
                      </StatusPill>
                    ) : null}
                    <StatusPill tone="blue">{selectedChamp.roles.map(roleLabel).join(" / ")}</StatusPill>
                    <StatusPill tone="neutral">{selectedChamp.damageType} 输出</StatusPill>
                    {selectedChamp.aramModifier.damageDealtPct !== 100 ||
                    selectedChamp.aramModifier.damageTakenPct !== 100 ||
                    selectedChamp.aramModifier.healingPct ||
                    selectedChamp.aramModifier.shieldPct ? (
                      <StatusPill tone="neutral">
                        大乱斗 输出{selectedChamp.aramModifier.damageDealtPct}% · 承伤
                        {selectedChamp.aramModifier.damageTakenPct}%
                      </StatusPill>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="guide-build grid gap-2.5 md:grid-cols-2">
                <div className="rounded-[14px] bg-[var(--sg-fill-1)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="shrink-0 text-[13px] font-semibold">推荐出装</span>
                      {activeBuildPreset ? (
                        <PresetSelect
                          ariaLabel="选择出装方案"
                          className="max-w-[210px] flex-1"
                          value={activeBuildPreset.id}
                          onChange={(nextId) => {
                            setBuildPresetId(nextId);
                            const nextBuild = champBuildPresets.find((b) => b.id === nextId);
                            const matched = matchRunePlanForBuild(nextBuild, champRunePresets);
                            const nextRuneId = matched ? matched.id : (activeRunePlan?.id ?? runePresetId);
                            if (matched) setRunePresetId(matched.id);
                            saveHeroLoadoutPref(nextId, nextRuneId);
                          }}
                          options={champBuildPresets.map((b) => ({
                            id: b.id,
                            label: b.label,
                            tag: b.tag,
                            preview: b.items.slice(0, 6).map((it, idx) => (
                              <ItemIcon
                                key={`${it}-${idx}`}
                                itemRef={it.replace(/\s*[x×]\d+$/, "")}
                                size="xs"
                              />
                            )),
                          }))}
                        />
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      title="将全部流派一起导入游戏商店，当前查看的流派排在第一栏"
                      onClick={() =>
                        void importShop(selectedChamp, activeBuildPreset?.id, activeBuildPreset?.isSea ?? false)
                      }
                    >
                      <Download className="h-3.5 w-3.5" /> 导入
                    </Button>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--sg-ink-2)]">
                    导入会自动带上全部流派方便局内切换，出门装永远置顶（{activeBuildPreset?.isSea ? "海斗已过滤红药水与红水晶" : "首选流派紧随其后"}）
                  </p>

                  <div className="mt-2 space-y-2">
                    {activeBuildPreset ? (
                      <div className="grid grid-cols-6 gap-2 rounded-[10px] bg-[var(--sg-glass-bg-strong)] px-2.5 py-1.5">
                        {activeBuildPreset.items.slice(0, 6).map((it, idx) => (
                          <div
                            key={`${it}-${idx}`}
                            title={it}
                            className="flex flex-col items-center gap-1"
                          >
                            <ItemIcon itemRef={it.replace(/\s*[x×]\d+$/, "")} size="md" />
                            <span className="w-full truncate text-center text-[10px] text-[var(--sg-ink-2)]">
                              {it}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {activeBuildPreset?.isSea ? (
                      <SeaStarterPicker hero={selectedChamp} pickedPreset={activeBuildPreset} compact />
                    ) : null}
                    {secondaryBuildPreset ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBuildPresetId(secondaryBuildPreset.id);
                          const matched = matchRunePlanForBuild(secondaryBuildPreset, champRunePresets);
                          const nextRuneId = matched ? matched.id : (activeRunePlan?.id ?? runePresetId);
                          if (matched) setRunePresetId(matched.id);
                          saveHeroLoadoutPref(secondaryBuildPreset.id, nextRuneId);
                        }}
                        title={`点击切换为「${secondaryBuildPreset.label}」`}
                        className="flex w-full items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--sg-row-hover)]"
                      >
                        <span className="shrink-0 truncate text-[11px] font-medium text-[var(--sg-ink-2)]">
                          {secondaryBuildPreset.label}
                        </span>
                        <div className="grid shrink-0 grid-cols-6 gap-1.5">
                          {secondaryBuildPreset.items.slice(0, 6).map((it, idx) => (
                            <span key={`${it}-${idx}`} title={it}>
                              <ItemIcon itemRef={it.replace(/\s*[x×]\d+$/, "")} size="xs" />
                            </span>
                          ))}
                        </div>
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-[14px] bg-[var(--sg-fill-1)] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="shrink-0 text-[13px] font-semibold">推荐符文</span>
                      {activeRunePlan ? (
                        <PresetSelect
                          ariaLabel="选择符文方案"
                          className="max-w-[220px] flex-1"
                          value={activeRunePlan.id}
                          onChange={(nextRuneId) => {
                            setRunePresetId(nextRuneId);
                            saveHeroLoadoutPref(activeBuildPreset?.id ?? buildPresetId, nextRuneId);
                          }}
                          options={champRunePresets.map((r) => ({
                            id: r.id,
                            label: r.label,
                            tag: r.styleTag,
                            preview: r.runes.slice(0, 4).map((rune) => (
                              <RuneBadge key={rune.id} runeRef={rune.id} size="xs" />
                            )),
                          }))}
                        />
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void importRunes(selectedChamp, {
                          allowOutsideChampSelect: true,
                          plan: activeRunePlan ?? undefined,
                        })
                      }
                    >
                      <Download className="h-3.5 w-3.5" /> 导入
                    </Button>
                  </div>
                  <div className="mt-2 space-y-1.5 text-[12px]">
                    {activeRunePlan ? (
                      <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-strong)] px-2.5 py-1.5">
                        <div className="flex items-center gap-1.5">
                          {activeRunePlan.runes.map((r, idx) => (
                            <span
                              key={r.id}
                              className={idx === 4 ? "ml-1 border-l border-[var(--sg-divider)] pl-2" : ""}
                              title={`${r.name} · ${r.summary}`}
                            >
                              <RuneBadge runeRef={r.id} size={idx === 0 ? "md" : "sm"} />
                            </span>
                          ))}
                        </div>
                        <span className="truncate text-[11px] text-[var(--sg-ink-2)]">
                          {activeRunePlan.shardText}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex h-[22px] flex-nowrap items-center gap-1.5 overflow-hidden">
                      <span className="shrink-0 text-[11px] text-[var(--sg-danger)]">难打克制：</span>
                      {selectedChamp.counters.map((cName) => (
                        <span key={cName} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--sg-danger-soft)] px-2 py-0.5 text-[11px] text-[var(--sg-danger)]">
                          <ChampionAvatar champRef={cName} name={cName} size="xs" /> {cName}
                        </span>
                      ))}
                    </div>
                    <div className="flex h-[22px] flex-nowrap items-center gap-1.5 overflow-hidden">
                      <span className="shrink-0 text-[11px] text-[var(--sg-success)]">推荐搭档：</span>
                      {selectedChamp.synergies.map((sName) => (
                        <span key={sName} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--sg-success-soft)] px-2 py-0.5 text-[11px] text-[var(--sg-success)]">
                          <ChampionAvatar champRef={sName} name={sName} size="xs" /> {sName}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 海斗推荐：避坑/按需收进右上角，确保所有英雄的海克斯区高度完全固定，不挤压下方技能条 */}
              <div className="guide-aug mt-2.5 shrink-0 rounded-[14px] bg-[var(--sg-fill-1)] p-2.5">
                <div className="flex flex-nowrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 text-[13px] font-semibold">海斗海克斯候选 ({topAugments.length})</span>
                    <BuildLab key={selectedChamp.id} hero={selectedChamp.id} />
                    <InfoHint
                      text={
                        augRec.haidouBacked
                          ? "评级（S/A/B/C）是相对该英雄自身的提升幅度，不是跨英雄强度排名。数据来源：英雄实测 · 阿伦海斗 16.24 × 虎牙攻略。右侧「看流派」表示特定出装/阵容才需拿，「样本少」表示不足 100 场，「避坑」建议绕开；「联动」表示有双海克斯组合数据明显高于英雄自身胜率。"
                          : "数据来源：按英雄定位与技能机制推荐"
                      }
                    />
                  </div>
                  {trapAugments.length > 0 ? (
                    <div className="flex shrink-0 flex-nowrap items-center gap-1.5 text-[11px]">
                      {trapAugments.slice(0, 2).map((t) => {
                        const tagInfo =
                          t.caution === "按需"
                            ? {
                                label: "看流派",
                                hint: "不是绝对废卡：只在特定流派或明显缺该属性时拿，常规出装不优先",
                              }
                            : t.caution === "待核"
                              ? {
                                  label: "样本少",
                                  hint: "该英雄拿到此海克斯不足 100 场，样本偏少仅供参考",
                                }
                              : {
                                  label: "避坑",
                                  hint: "实测胜率显著低于基准且攻略提醒不契合，建议尽量绕开",
                                };
                        const insight = insightText(selectedChamp.id, t.name);
                        return (
                          <span
                            key={t.name}
                            onMouseEnter={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              setAugHover({
                                name: t.name,
                                tier: t.tier,
                                tagLabel: tagInfo.label,
                                tagHint: tagInfo.hint,
                                description: t.description,
                                insight,
                                rect: { left: rect.left, top: rect.top, bottom: rect.bottom },
                                pointer: { x: e.clientX, y: e.clientY },
                              });
                            }}
                            onMouseMove={(e) =>
                              setAugHover((prev) =>
                                prev?.name === t.name
                                  ? { ...prev, pointer: { x: e.clientX, y: e.clientY } }
                                  : prev,
                              )
                            }
                            onMouseLeave={() =>
                              setAugHover((prev) => (prev?.name === t.name ? null : prev))
                            }
                            className={
                              "inline-flex cursor-help items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] " +
                              (t.caution === "按需"
                                ? "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]"
                                : t.caution
                                  ? "bg-[var(--sg-fill-2)] text-[var(--sg-ink-1)]"
                                  : "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]")
                            }
                          >
                            <b>{tagInfo.label}</b>
                            <span className="rift-mini">
                              <AugmentCrest
                                augmentId={t.id}
                                name={t.name}
                                tier={t.tier}
                                iconUrl={t.iconUrl}
                                cdnFallbackUrl={t.cdnFallbackUrl}
                              />
                            </span>
                            <span className="max-w-[78px] truncate">{t.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-3">
                  {topAugments.map((aug) => {
                    const { syn, text: synText } = synergyByAug.get(aug.name) ?? emptySynergy;
                    const insight = [insightText(selectedChamp.id, aug.name), synText].filter(Boolean).join("\n");
                    return (
                    <div
                      key={aug.id}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setAugHover({
                          name: aug.name,
                          tier: aug.tier,
                          description: aug.description,
                          insight,
                          rect: { left: rect.left, top: rect.top, bottom: rect.bottom },
                          pointer: { x: e.clientX, y: e.clientY },
                        });
                      }}
                      onMouseMove={(e) =>
                        setAugHover((prev) =>
                          prev?.name === aug.name
                            ? { ...prev, pointer: { x: e.clientX, y: e.clientY } }
                            : prev,
                        )
                      }
                      onMouseLeave={() =>
                        setAugHover((prev) => (prev?.name === aug.name ? null : prev))
                      }
                      className="guide-top-aug flex cursor-help items-center gap-2 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2 py-1.5 transition-colors hover:border-[var(--sg-blue)]/40"
                    >
                      <AugmentCrest
                        augmentId={aug.id}
                        name={aug.name}
                        tier={aug.tier}
                        iconUrl={aug.iconUrl}
                        cdnFallbackUrl={aug.cdnFallbackUrl}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-[12px] font-semibold text-[var(--sg-ink-0)]">
                            {aug.name}
                          </span>
                          {aug.haidouGrade ? (
                            <span
                              className={`shrink-0 rounded-[5px] px-1 text-[10px] font-bold ${gradeClass(aug.haidouGrade)}`}
                            >
                              {aug.haidouGrade}
                            </span>
                          ) : null}
                          {syn.strong ? (
                            <span className="shrink-0 rounded-[5px] bg-[var(--sg-blue-soft)] px-1 text-[10px] font-bold text-[var(--sg-blue-deep)]">
                              联动
                            </span>
                          ) : null}
                        </div>
                        <div className="truncate text-[10px] text-[var(--sg-ink-2)]">
                          {aug.tier} · 胜率 {aug.haidouWinRate?.toFixed(2) ?? "--"}%
                        </div>
                      </div>
                      {syn.items.length > 0 ? (
                        <span className="flex shrink-0 items-center gap-0.5">
                          {syn.items.map((it) => (
                            <ItemIcon key={it.name} itemRef={it.id ?? it.name} size="xs" />
                          ))}
                        </span>
                      ) : null}
                    </div>
                    );
                  })}
                </div>
              </div>

              {/* 技能与加点：固定高度、去掉内部白框套娃，点任意英雄都保持整齐同一位置 */}
              <div className="guide-skills mt-2.5 flex min-h-[104px] flex-1 flex-col justify-between gap-1.5 rounded-[14px] bg-[var(--sg-fill-1)] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--sg-ink-0)]">技能与加点</span>
                    <span className="rounded-[6px] bg-[var(--sg-blue-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--sg-blue-deep)]">
                      {selectedChamp.recommendedBuilds.skillOrder}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--sg-ink-2)]">悬停技能图标查看完整详情</span>
                </div>
                <div className="grid flex-1 grid-cols-5 items-center gap-2">
                  {selectedChamp.spells.map((sp) => (
                    <div
                      key={sp.slot}
                      onMouseEnter={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        setSkillHover({
                          slot: sp.slot,
                          name: sp.name,
                          summary: sp.summary,
                          rect: { left: rect.left, top: rect.top, bottom: rect.bottom },
                          pointer: { x: e.clientX, y: e.clientY },
                        });
                      }}
                      onMouseMove={(e) =>
                        setSkillHover((prev) =>
                          prev?.slot === sp.slot
                            ? { ...prev, pointer: { x: e.clientX, y: e.clientY } }
                            : prev,
                        )
                      }
                      onMouseLeave={() => setSkillHover((prev) => (prev?.slot === sp.slot ? null : prev))}
                      className="flex cursor-help flex-col items-center justify-center gap-1 rounded-[10px] px-1.5 py-1 text-center transition-colors hover:bg-[var(--sg-row-hover)]"
                    >
                      <AbilityIcon
                        champKey={selectedChamp.key}
                        slot={sp.slot}
                        name={sp.name}
                        size="md"
                        showTitle={false}
                      />
                      <div className="w-full truncate text-[12px] font-semibold text-[var(--sg-ink-0)]">
                        {sp.name}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>



          </div>
        </div>
      ) : null}

      {tab === "items" ? (
        <SectionCard
          className="flex min-h-0 flex-1 flex-col"
          title={`装备百科 · ${ITEMS_DB.length} 件`}
          description="覆盖召唤师峡谷商店在售全部装备，属性、售价与合成路径取自 Data Dragon 官方元数据（当前快照见右上角补丁号）。"
          headerAction={
            <SegmentedControl
              value={itemTierFilter}
              onChange={setItemTierFilter}
              options={[
                { value: "全部" as const, label: "全部", badge: ITEMS_DB.length },
                ...ITEM_TIER_ORDER.map((tier) => ({
                  value: tier,
                  label: tier,
                  badge: ITEMS_DB.filter((i) => i.tier === tier).length,
                })),
              ]}
            />
          }
        >
          {filteredItems.length === 0 ? (
            <EmptyState title="没有匹配的装备" description="换个关键词，或切换上方的装备分类。" />
          ) : (
            <div className="sg-scroll grid min-h-0 flex-1 grid-cols-1 content-start gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
              {filteredItems.map((item) => {
                const recipeParts = item.buildsFrom.length > 0 ? groupItemIds(item.buildsFrom) : [];
                const fallbackDesc = item.buildsFrom.length === 0 ? (item.description?.split("\n")[0] ?? "") : "";
                return (
                  <div
                    key={item.id}
                    className="flex h-full items-start gap-3 rounded-[12px] border border-[var(--sg-hairline)] bg-[var(--sg-glass-bg-soft)] px-3 py-2.5 transition-colors hover:border-[var(--sg-blue)]/25 hover:bg-[var(--sg-glass-bg-strong)]"
                  >
                    <ItemIcon itemRef={item.id} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-[var(--sg-ink-0)]">
                            {item.name}
                          </span>
                          <StatusPill tone="blue">{item.tier}</StatusPill>
                          {item.tags.length > 0 ? (
                            <span className="truncate text-[11px] text-[var(--sg-ink-2)]">
                              {item.tags.join(" · ")}
                            </span>
                          ) : null}
                        </div>
                        <span className="shrink-0 tabular-nums text-[12px] font-semibold text-[var(--sg-warning)]">
                          {item.gold} 金
                        </span>
                      </div>
                      {item.stats ? (
                        <div className="mt-1 truncate text-[11px] text-[var(--sg-blue-deep)]" title={item.stats}>
                          {item.stats}
                        </div>
                      ) : null}
                      {recipeParts.length > 0 ? (
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-[var(--sg-ink-2)]">
                          <span className="shrink-0">合成：</span>
                          {recipeParts.map(({ id: partId, count }, idx) => {
                            const partName = getItemMeta(partId)?.name ?? `#${partId}`;
                            return (
                              <span key={`${partId}-${idx}`} className="inline-flex items-center gap-1">
                                {idx > 0 ? <span className="text-[var(--sg-ink-2)]/70">+</span> : null}
                                <ItemIcon itemRef={partId} size="2xs" />
                                <span className="text-[var(--sg-ink-1)]">
                                  {partName}
                                  {count > 1 ? `×${count}` : ""}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      ) : fallbackDesc ? (
                        <div className="mt-0.5 truncate text-[11px] text-[var(--sg-ink-2)]" title={fallbackDesc}>
                          <GameText text={fallbackDesc} />
                        </div>
                      ) : null}
                      {item.note ? (
                        <div className="mt-0.5 line-clamp-2 text-[11px] leading-[16px] text-[var(--sg-blue-deep)]" title={item.note}>
                          实战：{item.note}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      ) : null}

      {tab === "runes" ? (() => {
        const q = search.trim().toLowerCase();
        const matches = (r: (typeof RUNES_DB)[number]) =>
          !q || r.name.toLowerCase().includes(q) || r.summary.toLowerCase().includes(q) || r.tree.toLowerCase().includes(q);
        const trees = ["精密", "主宰", "巫术", "坚决", "启迪"].filter((t) =>
          RUNES_DB.some((r) => r.tree === t),
        );
        const treeRunes = RUNES_DB.filter((r) => r.tree === runeTree && matches(r));
        const keystones = treeRunes.filter((r) => r.isKeystone);
        const rows = [1, 2, 3].map((slot) => treeRunes.filter((r) => r.slotIndex === slot));

        const hoverProps = (r: (typeof RUNES_DB)[number]) => ({
          onMouseEnter: (e: React.MouseEvent) =>
            setRuneHover({
              x: e.clientX,
              y: e.clientY,
              name: r.name,
              tree: r.tree,
              summary: r.summary,
              isKeystone: r.isKeystone,
            }),
          onMouseMove: (e: React.MouseEvent) =>
            setRuneHover((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : prev)),
          onMouseLeave: () => setRuneHover(null),
        });

        return (
          <SectionCard
            className="flex min-h-0 flex-1 flex-col"
            title={`符文 · ${RUNES_DB.length} 枚`}
            description="按符文系查看：基石在上，常规符文按行排列；鼠标悬停看具体效果"
          >
            <div className="flex min-h-0 flex-1 gap-3">
              {/* 左侧符文系 */}
              <div className="flex w-[124px] shrink-0 flex-col gap-1">
                {trees.map((tree) => {
                  const count = RUNES_DB.filter((r) => r.tree === tree).length;
                  const active = tree === runeTree;
                  return (
                    <button
                      key={tree}
                      type="button"
                      onClick={() => {
                        setRuneTree(tree);
                        setRuneHover(null);
                      }}
                      className={`flex items-center justify-between rounded-[10px] border px-2.5 py-2 text-left text-[12px] transition ${
                        active
                          ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                          : "border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)]"
                      }`}
                    >
                      <span>{tree}</span>
                      <span className="text-[10px] tabular-nums text-[var(--sg-ink-2)]">{count}</span>
                    </button>
                  );
                })}
              </div>

              {/* 右侧符文树 */}
              <div className="sg-scroll flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
                {keystones.length === 0 && rows.every((r) => r.length === 0) ? (
                  <div className="flex h-full items-center justify-center text-[12px] text-[var(--sg-ink-2)]">
                    该符文系没有匹配的符文
                  </div>
                ) : (
                  <>
                    <div
                      className="grid flex-[1.15] gap-2"
                      style={{ gridTemplateColumns: `repeat(${Math.max(1, keystones.length)}, minmax(0, 1fr))` }}
                    >
                      {keystones.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          {...hoverProps(r)}
                          className="flex h-full flex-col items-center justify-center gap-1 rounded-[12px] border border-[#e0b861]/35 bg-[var(--sg-fill-1)] px-2 py-2.5 transition hover:border-[#e0b861]/70"
                        >
                          <RuneBadge runeRef={r.id} size="lg" />
                          <span className="w-full truncate text-center text-[11px] font-semibold text-[var(--sg-ink-0)]">
                            {r.name}
                          </span>
                          <span className="text-[9px] text-[var(--sg-warning)]">基石</span>
                          <p className="line-clamp-2 px-1 text-center text-[10px] leading-[14px] text-[var(--sg-ink-2)]">
                            {r.summary}
                          </p>
                        </button>
                      ))}
                    </div>

                    {rows.map((row, idx) => (
                      <div key={idx} className="flex flex-1">
                        <div
                          className="grid w-full gap-2"
                          style={{ gridTemplateColumns: `repeat(${Math.max(1, row.length)}, minmax(0, 1fr))` }}
                        >
                          {row.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              {...hoverProps(r)}
                              className="flex h-full flex-col items-center justify-center gap-1 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-2 py-2 text-center transition hover:border-[var(--sg-blue)]/40 hover:bg-[var(--sg-row-hover)]"
                            >
                              <div className="flex items-center gap-1.5">
                                <RuneBadge runeRef={r.id} size="md" />
                                <span className="min-w-0 truncate text-[11px] font-medium text-[var(--sg-ink-0)]">{r.name}</span>
                              </div>
                              <p className="line-clamp-2 w-full text-[10px] leading-[14px] text-[var(--sg-ink-2)]">
                                {r.summary}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </SectionCard>
        );
      })() : null}
      {skillHover ? (
        <FloatingHoverCard
          rect={skillHover.rect}
          pointer={skillHover.pointer}
          width={330}
          zIndexClass="z-[120]"
        >
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--sg-ink-0)]">
            <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded bg-[var(--sg-blue-soft)] px-1 text-[10px] font-bold text-[var(--sg-blue-deep)]">
              {skillHover.slot}
            </span>
            <span>{skillHover.name}</span>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-[var(--sg-ink-1)]">
            {skillHover.summary}
          </p>
        </FloatingHoverCard>
      ) : null}
      {augHover ? (
        <FloatingHoverCard
          rect={augHover.rect}
          pointer={augHover.pointer}
          width={336}
          zIndexClass="z-[120]"
        >
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--sg-ink-0)]">
            <span>{augHover.name}</span>
            <span className="rounded bg-[var(--sg-fill-2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--sg-ink-1)]">
              {augHover.tier}
            </span>
            {augHover.tagLabel ? (
              <span className="rounded bg-[var(--sg-warning-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--sg-warning)]">
                {augHover.tagLabel}
              </span>
            ) : null}
          </div>
          {augHover.tagHint ? (
            <p className="mt-1 rounded-[7px] bg-[var(--sg-fill-1)] px-2 py-1 text-[11px] leading-snug text-[var(--sg-ink-1)]">
              {augHover.tagHint}
            </p>
          ) : null}
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-[var(--sg-ink-1)]">
            <GameText text={augHover.description} />
          </p>
          {augHover.insight ? (
            <p className="mt-1.5 whitespace-pre-line border-t border-[var(--sg-divider)] pt-1.5 text-[11px] leading-relaxed text-[var(--sg-ink-2)]">
              {augHover.insight}
            </p>
          ) : null}
        </FloatingHoverCard>
      ) : null}
      {runeHover ? (
        <FloatingHoverCard
          rect={{ left: runeHover.x, top: runeHover.y, bottom: runeHover.y + 1 }}
          pointer={{ x: runeHover.x, y: runeHover.y }}
          width={280}
          zIndexClass="z-[120]"
        >
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--sg-ink-0)]">
            <span>{runeHover.name}</span>
            <span className="text-[10px] font-normal text-[var(--sg-ink-2)]">
              {runeHover.tree}
              {runeHover.isKeystone ? " · 基石" : ""}
            </span>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-[var(--sg-ink-1)]">
            {runeHover.summary}
          </p>
        </FloatingHoverCard>
      ) : null}
    </div>
  );
};
