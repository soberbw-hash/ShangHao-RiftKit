import { useEffect, useMemo, useState } from "react";
import { Search, Star } from "lucide-react";
import { Button, Input, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { AugmentCrest, ChampionAvatar } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB } from "@/data/knowledgeBase";
import { matchChampionSearch } from "@/data/lolAssets";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const SpecialModesPage = ({
  initialTab = "augments",
  initialMode = "海克斯大乱斗",
}: {
  initialTab?: "aram" | "augments" | "rules";
  initialMode?: "全部" | "海克斯大乱斗" | "斗魂竞技场";
}) => {
  const [modeTab, setModeTab] = useState<"aram" | "augments" | "rules">(initialTab);
  const [augmentModeFilter, setAugmentModeFilter] = useState<"全部" | "海克斯大乱斗" | "斗魂竞技场">(initialMode);
  const [tierFilter, setTierFilter] = useState<"全部" | "银色" | "金色" | "棱彩">("全部");
  const [favOnly, setFavOnly] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    setModeTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setAugmentModeFilter(initialMode);
    setModeTab("augments");
  }, [initialMode]);

  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);

  const modeFeature = FEATURE_REGISTRY.find((f) => f.id === "modes.special")!;

  const aramAugCount = useMemo(
    () => AUGMENTS_DB.filter((a) => a.mode === "海克斯大乱斗").length,
    [],
  );
  const arenaAugCount = useMemo(
    () => AUGMENTS_DB.filter((a) => a.mode === "斗魂竞技场").length,
    [],
  );

  const filteredAugments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return AUGMENTS_DB.filter((a) => {
      if (augmentModeFilter !== "全部" && a.mode !== augmentModeFilter) return false;
      if (tierFilter !== "全部" && a.tier !== tierFilter) return false;
      if (favOnly && !account.favoriteAugments.includes(a.id)) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.fitRoles.toLowerCase().includes(q)
      );
    });
  }, [account.favoriteAugments, augmentModeFilter, favOnly, search, tierFilter]);

  return (
    <div className="space-y-3">
      <SectionCard
        title="海克斯大乱斗 / 斗魂竞技场全量强化图鉴"
        description={`已同步官方全量海克斯强化（海克斯大乱斗 ${aramAugCount} 枚 + 斗魂竞技场 ${arenaAugCount} 枚）及全 ${CHAMPIONS_DB.length} 英雄大乱斗增减伤修正。`}
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={modeTab}
              onChange={setModeTab}
              options={[
                { value: "augments", label: "海克斯强化库", badge: AUGMENTS_DB.length },
                { value: "aram", label: "大乱斗平衡修正", badge: CHAMPIONS_DB.length },
                { value: "rules", label: "轮换规则" },
              ]}
            />
            <CompactFeatureControl feature={modeFeature} />
          </div>
        }
      />

      {modeTab === "augments" ? (
        <SectionCard
          title={`海克斯强化检索与收藏 (${filteredAugments.length})`}
          headerAction={
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                value={augmentModeFilter}
                onChange={setAugmentModeFilter}
                options={[
                  { value: "海克斯大乱斗", label: "海克斯大乱斗", badge: aramAugCount },
                  { value: "斗魂竞技场", label: "斗魂竞技场", badge: arenaAugCount },
                  { value: "全部", label: "全部", badge: AUGMENTS_DB.length },
                ]}
              />
              <SegmentedControl
                value={tierFilter}
                onChange={setTierFilter}
                options={[
                  { value: "全部", label: "全阶" },
                  { value: "棱彩", label: "棱彩" },
                  { value: "金色", label: "金色" },
                  { value: "银色", label: "银色" },
                ]}
              />
            </div>
          }
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索海克斯强化名称、标签或效果（如 珠光护手、物理转魔法、递归）..."
                className="pl-9"
              />
            </div>
            <Button
              size="sm"
              variant={favOnly ? "primary" : "secondary"}
              onClick={() => setFavOnly((v) => !v)}
            >
              <Star className={`h-3.5 w-3.5 ${favOnly ? "fill-current" : ""}`} />
              仅看收藏 ({account.favoriteAugments.length})
            </Button>
          </div>
          <div className="sg-scroll grid max-h-[520px] gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
            {filteredAugments.map((aug) => {
              const fav = account.favoriteAugments.includes(aug.id);
              return (
                <div key={aug.id} className="flex items-start gap-3 rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
                  <AugmentCrest
                    augmentId={aug.id}
                    name={aug.name}
                    tier={aug.tier}
                    iconUrl={aug.iconUrl}
                    cdnFallbackUrl={aug.cdnFallbackUrl}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13.5px] font-semibold text-[var(--sg-ink-0)]">{aug.name}</span>
                        <StatusPill
                          tone={aug.tier === "棱彩" ? "danger" : aug.tier === "金色" ? "warning" : "neutral"}
                        >
                          {aug.tier}
                        </StatusPill>
                        <StatusPill tone="blue">{aug.mode}</StatusPill>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveAccount((a) => ({
                            ...a,
                            favoriteAugments: fav
                              ? a.favoriteAugments.filter((x) => x !== aug.id)
                              : [...a.favoriteAugments, aug.id],
                          }))
                        }
                        aria-label="收藏强化"
                        className={fav ? "text-[var(--sg-warning)]" : "text-[var(--sg-ink-2)]"}
                      >
                        <Star className={`h-4 w-4 ${fav ? "fill-current" : ""}`} />
                      </button>
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-[var(--sg-ink-1)]">{aug.description}</p>
                    <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">类别：{aug.category} · 适配：{aug.fitRoles}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : null}

      {modeTab === "aram" ? (
        <SectionCard title={`海克斯大乱斗 / 极地大乱斗英雄平衡修正 (${CHAMPIONS_DB.length})`}>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索英雄名字 / 外号 / 英文名..."
              className="pl-9"
            />
          </div>
          <div className="sg-scroll grid max-h-[520px] gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
            {CHAMPIONS_DB.filter((c) => matchChampionSearch(c, search)).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <ChampionAvatar champRef={c.key} name={c.name} size="md" />
                  <div>
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <span>{c.name} · {c.title}</span>
                      {c.tier ? (
                        <StatusPill tone={c.tier === "T1" ? "blue" : c.tier === "T2" ? "success" : "neutral"}>
                          {c.tier}
                        </StatusPill>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-[var(--sg-ink-2)]">{c.roles.join("/")}</div>
                  </div>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5 tabular-nums">
                  <StatusPill tone={c.aramModifier.damageDealtPct >= 100 ? "success" : "warning"}>
                    输出 {c.aramModifier.damageDealtPct}%
                  </StatusPill>
                  <StatusPill tone={c.aramModifier.damageTakenPct <= 100 ? "success" : "danger"}>
                    承伤 {c.aramModifier.damageTakenPct}%
                  </StatusPill>
                  {c.aramModifier.healingPct ? (
                    <StatusPill tone="blue">治疗 {c.aramModifier.healingPct}%</StatusPill>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      {modeTab === "rules" ? (
        <SectionCard title="海克斯大乱斗与斗魂竞技场核心规则说明">
          <div className="grid gap-3 md:grid-cols-2 text-[13px]">
            <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-4">
              <div className="font-semibold text-[var(--sg-blue-deep)]">海克斯大乱斗（ARAM: Mayhem）节奏提示</div>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--sg-ink-1)]">
                <li>单路嚎哭深渊融合「海克斯强化三选一」与专属平衡系数，爆发与续航流派分化更明显。</li>
                <li>选人阶段自动开启「替补席愿望单保护」，避免抢英雄冲突，开局可直接对照本页强化搭配。</li>
                <li>前期优先关注「物理转魔法 / 珠光护手 / 递归」等核心机制海克斯，搭配英雄增减伤曲线。</li>
              </ul>
            </div>
            <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-4">
              <div className="font-semibold text-[var(--sg-blue-deep)]">斗魂竞技场 / 无限火力说明</div>
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--sg-ink-1)]">
                <li>2v2v2v2 多回合擂台对抗，每回合交替「购买装备 / 锻造属性 / 选择棱彩或金色强化」。</li>
                <li>不臆造官方未授权的国服实时胜率，所有强化图标与中文描述均来自 Riot 公开静态库整理。</li>
              </ul>
            </div>
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
};
