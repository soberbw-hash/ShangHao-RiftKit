import { useEffect, useMemo, useState } from "react";
import { Search, Star, Wand2 } from "lucide-react";
import {
  Button,
  EmptyState,
  Input,
  SectionCard,
  SegmentedControl,
  StatusPill,
} from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import {
  AbilityIcon,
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
import { CHAMPION_SKINS } from "@/data/skinsDb";
import { matchChampionSearch } from "@/data/lolAssets";
import { buildLocalChampionStats, hasEnoughSamples, sortChampions } from "@/features/tiering/localTiering";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export type GuidesSection = "champions" | "items" | "runes";

/**
 * 攻略模块。
 * 二级导航由外部（攻略工作区）提供，这里只负责当前分区的渲染，
 * 避免页面里出现两套同义切换器。
 */
export const GuidesPage = ({
  section = "champions",
  hideSectionSwitch = false,
}: {
  section?: GuidesSection;
  hideSectionSwitch?: boolean;
} = {}) => {
  const [tab, setTab] = useState<GuidesSection>(section);
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TOP" | "JUNGLE" | "MID" | "ADC" | "SUPPORT">("ALL");
  const [runeTreeFilter, setRuneTreeFilter] = useState<string>("全部");
  const [itemTierFilter, setItemTierFilter] = useState<"全部" | ItemTier>("全部");
  /** 档位来源：默认用本机真实统计，无样本的英雄自动回退到内置参考档位 */
  const [tierSource, setTierSource] = useState<"local" | "reference">("local");
  const [search, setSearch] = useState("");
  const [selectedChampId, setSelectedChampId] = useState(103);
  const focusChampionId = useAppStore((s) => s.focusChampionId);
  const setFocusChampionId = useAppStore((s) => s.setFocusChampionId);
  const skinBundle = CHAMPION_SKINS[selectedChampId];

  useEffect(() => {
    setTab(section);
  }, [section]);

  // 全局搜索跳转过来时，直接定位到该英雄
  useEffect(() => {
    if (focusChampionId == null) return;
    setSelectedChampId(focusChampionId);
    setFocusChampionId(null);
  }, [focusChampionId, setFocusChampionId]);

  const account = useAppStore(getActiveAccount);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const guideFeature = FEATURE_REGISTRY.find((f) => f.id === "guides.encyclopedia")!;

  const localStats = useMemo(() => buildLocalChampionStats(cachedMatches), [cachedMatches]);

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
      localStats,
      useLocal: tierSource === "local",
    });
  }, [account.favoriteChampions, localStats, roleFilter, search, tierSource]);

  const selectedChamp = CHAMPIONS_DB.find((c) => c.id === selectedChampId) ?? CHAMPIONS_DB[0];
  const isFav = account.favoriteChampions.includes(selectedChamp.id);
  const selectedLocalStat = localStats.get(selectedChamp.id);
  const selectedUseLocal = tierSource === "local" && hasEnoughSamples(selectedLocalStat);
  const selectedTier = selectedUseLocal ? selectedLocalStat!.tier : selectedChamp.tier;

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
              placeholder="搜索英雄名字 / 外号 / 英文、装备或符文..."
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
        <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[260px_1fr]">
          <SectionCard
            title={`英雄列表 (${filteredChamps.length})`}
            className="flex h-full min-h-[360px] flex-col"
            headerAction={
              <SegmentedControl
                value={tierSource}
                onChange={setTierSource}
                options={[
                  { value: "local", label: "我的表现" },
                  { value: "reference", label: "内置参考" },
                ]}
              />
            }
          >
            <div className="sg-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
              {filteredChamps.map((c) => {
                const localStat = localStats.get(c.id);
                const useLocal = tierSource === "local" && hasEnoughSamples(localStat);
                const shownTier = useLocal ? localStat!.tier : c.tier;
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
                            title={useLocal ? "基于本机对局统计" : "内置参考档位（无官方来源）"}
                          >
                            {shownTier}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 whitespace-nowrap text-[11px] text-[var(--sg-ink-2)]">
                          <span className="truncate">
                            {c.roles.join("/")}
                            {c.roles.length === 1 ? ` · ${c.damageType}` : ""}
                          </span>
                          {useLocal ? (
                            <span className="shrink-0 tabular-nums text-[var(--sg-blue-deep)]">
                              {localStat!.games}场 · {localStat!.winRate}%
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

          <div className="min-h-0 space-y-3">
            <SectionCard
              title={selectedChamp.name}
              description={selectedChamp.patchNotes}
              headerAction={
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl
                    value={account.prophetConfig.flashKey}
                    onChange={(flashKey) =>
                      updateActiveAccount((a) => ({
                        ...a,
                        prophetConfig: { ...a.prophetConfig, flashKey },
                      }))
                    }
                    options={[
                      { value: "D", label: "D 闪现" },
                      { value: "F", label: "F 闪现" },
                    ]}
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={async () => {
                      // 符文写入已下线：本地静态库缺副系符文，写入会覆盖用户真实符文页
                      const res = await desktopBridge.applyLcuSpellsOnly(account.prophetConfig.flashKey);
                      pushToast({
                        tone: res.ok ? "success" : "warning",
                        title: res.ok
                          ? `已同步 ${account.prophetConfig.flashKey} 闪现键位`
                          : "闪现同步未生效",
                        detail: res.message,
                      });
                    }}
                  >
                    <Wand2 className="h-3.5 w-3.5" /> 同步闪现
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
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--sg-fill-1)] p-3">
                <div className="flex items-center gap-3">
                  <ChampionAvatar champRef={selectedChamp.key} name={selectedChamp.name} size="xl" rounded="square" />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[16px] font-bold text-[var(--sg-ink-0)]">
                        {selectedChamp.name}
                      </span>
                      <StatusPill
                        tone={selectedTier === "T1" ? "blue" : selectedTier === "T2" ? "success" : "neutral"}
                      >
                        {selectedTier}
                        {selectedUseLocal
                          ? ` · 本机 ${selectedLocalStat!.games} 场 ${selectedLocalStat!.winRate}%`
                          : " · 参考"}
                      </StatusPill>
                      <StatusPill tone="blue">{selectedChamp.roles.join(" / ")}</StatusPill>
                      <StatusPill tone="neutral">{selectedChamp.damageType} 输出</StatusPill>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--sg-ink-2)]">
                      <span>大乱斗平衡：输出 {selectedChamp.aramModifier.damageDealtPct}% · 承伤 {selectedChamp.aramModifier.damageTakenPct}%</span>
                      <span>· 加点：{selectedChamp.recommendedBuilds.skillOrder}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[14px] bg-[var(--sg-fill-1)] p-3">
                  <div className="text-[13px] font-semibold">推荐出装图标路径</div>
                  <div className="mt-2.5 space-y-2 text-[12px]">
                    <div className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-[var(--sg-ink-2)]">出门</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedChamp.recommendedBuilds.starter.map((it) => (
                          <div key={it} className="inline-flex items-center gap-1 rounded-[8px] bg-[var(--sg-glass-bg-strong)] px-1.5 py-1">
                            <ItemIcon itemRef={it} size="xs" />
                            <span className="text-[11px]">{it}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-[var(--sg-ink-2)]">核心</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedChamp.recommendedBuilds.core.map((it, idx) => (
                          <div key={it} className="inline-flex items-center gap-1">
                            {idx > 0 ? <span className="text-[10px] text-[var(--sg-ink-2)]">→</span> : null}
                            <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--sg-blue)]/25 bg-[var(--sg-glass-bg-strong)] px-1.5 py-1">
                              <ItemIcon itemRef={it} size="xs" />
                              <span className="text-[11px] font-medium">{it}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-10 shrink-0 text-[var(--sg-ink-2)]">备选</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedChamp.recommendedBuilds.situational.map((it) => (
                          <div key={it} className="inline-flex items-center gap-1 rounded-[8px] bg-[var(--sg-glass-bg-strong)] px-1.5 py-1">
                            <ItemIcon itemRef={it} size="xs" />
                            <span className="text-[11px]">{it}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-[14px] bg-[var(--sg-fill-1)] p-3">
                  <div className="text-[13px] font-semibold">推荐符文与克制搭档</div>
                  <div className="mt-2.5 space-y-2 text-[12px]">
                    <div className="flex items-center gap-2 rounded-[10px] bg-[var(--sg-glass-bg-strong)] px-2.5 py-1.5">
                      <RuneBadge runeRef={selectedChamp.recommendedRunes.primaryTree} size="sm" />
                      <RuneBadge runeRef={selectedChamp.recommendedRunes.keystone} size="md" />
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--sg-ink-0)]">
                          {selectedChamp.recommendedRunes.primaryTree} · {selectedChamp.recommendedRunes.keystone}
                        </div>
                        <div className="truncate text-[11px] text-[var(--sg-ink-2)]">
                          {selectedChamp.recommendedRunes.subRunes.join(" / ")} · 副系 {selectedChamp.recommendedRunes.secondaryTree}
                        </div>
                      </div>
                    </div>
                    <div className="px-1 text-[11px] text-[var(--sg-ink-2)]">
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[var(--sg-danger)]">难打克制：</span>
                      {selectedChamp.counters.map((cName) => (
                        <span key={cName} className="inline-flex items-center gap-1 rounded-full bg-[var(--sg-danger-soft)] px-2 py-0.5 text-[11px] text-[var(--sg-danger)]">
                          <ChampionAvatar champRef={cName} name={cName} size="xs" /> {cName}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[var(--sg-success)]">推荐搭档：</span>
                      {selectedChamp.synergies.map((sName) => (
                        <span key={sName} className="inline-flex items-center gap-1 rounded-full bg-[var(--sg-success-soft)] px-2 py-0.5 text-[11px] text-[var(--sg-success)]">
                          <ChampionAvatar champRef={sName} name={sName} size="xs" /> {sName}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 技能只留图标 + 名称：具体说明移到悬停气泡，避免五张卡各占三行 */}
              <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-5">
                {selectedChamp.spells.map((sp, idx) => (
                  <div
                    key={sp.slot}
                    className="group relative flex min-w-0 items-center gap-1.5 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2 py-1.5"
                  >
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-[var(--sg-blue-soft)] text-[10px] font-bold text-[var(--sg-blue-deep)]">
                      {sp.slot}
                    </span>
                    <AbilityIcon champKey={selectedChamp.key} slot={sp.slot} name={sp.name} size="sm" />
                    <span className="truncate text-[11px] font-medium text-[var(--sg-ink-0)]">{sp.name}</span>

                    <div
                      className={`pointer-events-none absolute top-full z-30 mt-1.5 hidden w-[240px] rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] p-2.5 text-[11px] shadow-[var(--sg-shadow-popover)] group-hover:block ${
                        idx >= 3 ? "right-0" : "left-0"
                      }`}
                    >
                      <div className="mb-1 font-semibold text-[var(--sg-ink-0)]">
                        {sp.slot} · {sp.name}
                      </div>
                      <p className="leading-relaxed text-[var(--sg-ink-1)]">{sp.summary}</p>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard
              title={`皮肤 · ${skinBundle?.skins.length ?? 0} 款`}
              description="仅作资料浏览；原画来自官方 CDN，可在此查看当前英雄的全部皮肤名称。"
            >
              {skinBundle && skinBundle.skins.length > 0 ? (
                <div className="grid grid-cols-2 gap-1 md:grid-cols-4">
                  {skinBundle.skins.map((skin) => (
                    <div
                      key={skin.id}
                      className="flex items-center justify-between gap-2 rounded-[6px] bg-[var(--sg-fill-1)] px-2 py-0.5 text-[11px]"
                      title={`${skin.name} · #${skin.num}`}
                    >
                      <span className="truncate text-[var(--sg-ink-1)]">{skin.name}</span>
                      <span className="shrink-0 tabular-nums text-[var(--sg-ink-2)]">#{skin.num}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-[var(--sg-ink-2)]">该英雄暂无皮肤资料。</p>
              )}
            </SectionCard>

          </div>
        </div>
      ) : null}

      {tab === "items" ? (
        <SectionCard
          title={`装备百科 · ${ITEMS_DB.length} 件`}
          description="覆盖召唤师峡谷商店在售全部装备，属性、售价与合成路径均取自 Data Dragon 16.23.1 官方元数据。"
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
            <div className="sg-scroll grid max-h-[560px] gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[14px] bg-[var(--sg-fill-1)] p-3"
                >
                  <div className="flex items-start gap-3">
                    <ItemIcon itemRef={item.id} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold text-[var(--sg-ink-0)]">
                          {item.name}
                        </span>
                        <span className="shrink-0 tabular-nums text-[12px] font-semibold text-[var(--sg-warning)]">
                          {item.gold} 金
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <StatusPill tone="blue">{item.tier}</StatusPill>
                        {item.tags.slice(0, 4).map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-[var(--sg-glass-bg-strong)] px-1.5 py-0.5 text-[11px] text-[var(--sg-ink-2)]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {item.stats ? (
                        <div className="mt-1.5 text-[12px] leading-relaxed text-[var(--sg-blue-deep)]">
                          {item.stats}
                        </div>
                      ) : null}

                      {item.buildsFrom.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] text-[var(--sg-ink-2)]">
                          <span>合成：</span>
                          {groupItemIds(item.buildsFrom).map(({ id: partId, count }) => (
                            <span
                              key={partId}
                              className="inline-flex items-center gap-1 rounded bg-[var(--sg-glass-bg-strong)] px-1 py-0.5"
                            >
                              <ItemIcon itemRef={partId} size="xs" />
                              {getItemMeta(partId)?.name ?? `#${partId}`}
                              {count > 1 ? ` ×${count}` : ""}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {item.description ? (
                        <p className="mt-1.5 whitespace-pre-line text-[12px] leading-relaxed text-[var(--sg-ink-1)]">
                          {item.description}
                        </p>
                      ) : null}

                      {item.note ? (
                        <p className="mt-1 text-[12px] text-[var(--sg-blue-deep)]">实战：{item.note}</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      ) : null}

      {tab === "runes" ? (
        <SectionCard
          title={`全系符文百科 (${RUNES_DB.length})`}
          description="收录官方全部 5 大符文系共 62 枚基石与常规小符文（含精密 / 主宰 / 巫术 / 坚决 / 启迪）"
          headerAction={
            <SegmentedControl
              value={runeTreeFilter}
              onChange={setRuneTreeFilter}
              options={[
                { value: "全部", label: "全部" },
                { value: "精密", label: "精密" },
                { value: "主宰", label: "主宰" },
                { value: "巫术", label: "巫术" },
                { value: "坚决", label: "坚决" },
                { value: "启迪", label: "启迪" },
              ]}
            />
          }
        >
          <div className="sg-scroll grid max-h-[540px] gap-3 overflow-y-auto pr-1 md:grid-cols-3">
            {RUNES_DB.filter((r) => {
              if (runeTreeFilter !== "全部" && r.tree !== runeTreeFilter) return false;
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return (
                r.name.toLowerCase().includes(q) ||
                r.summary.toLowerCase().includes(q) ||
                r.tree.toLowerCase().includes(q)
              );
            }).map((r) => (
              <div key={r.id} className="rounded-[14px] bg-[var(--sg-fill-1)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <RuneBadge runeRef={r.id} size="md" />
                    <span className="truncate text-[14px] font-semibold">{r.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {r.isKeystone ? <StatusPill tone="warning">基石</StatusPill> : null}
                    <StatusPill tone="blue">{r.tree}</StatusPill>
                  </div>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-[var(--sg-ink-1)]">{r.summary}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
};
