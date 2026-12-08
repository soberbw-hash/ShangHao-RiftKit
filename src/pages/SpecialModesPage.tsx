import { useEffect, useMemo, useState } from "react";
import { Search, Star } from "lucide-react";
import { Input, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { AugmentCrest, ChampionAvatar } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB } from "@/data/knowledgeBase";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const SpecialModesPage = ({
  initialTab = "augments",
}: {
  initialTab?: "aram" | "augments" | "rules";
}) => {
  const [modeTab, setModeTab] = useState<"aram" | "augments" | "rules">(initialTab);
  useEffect(() => {
    setModeTab(initialTab);
  }, [initialTab]);
  const [tierFilter, setTierFilter] = useState<"全部" | "银色" | "金色" | "棱彩">("全部");
  const [search, setSearch] = useState("");

  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);

  const modeFeature = FEATURE_REGISTRY.find((f) => f.id === "modes.special")!;

  const filteredAugments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return AUGMENTS_DB.filter((a) => {
      if (tierFilter !== "全部" && a.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.fitRoles.toLowerCase().includes(q)
      );
    });
  }, [search, tierFilter]);

  return (
    <div className="space-y-3">
      <SectionCard
        title="特殊模式与海克斯"
        description="海克斯大乱斗 / 斗魂竞技场强化图鉴、英雄增减伤修正与模式规则"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={modeTab}
              onChange={setModeTab}
              options={[
                { value: "augments", label: "海克斯/斗魂强化" },
                { value: "aram", label: "大乱斗平衡修正" },
                { value: "rules", label: "轮换规则" },
              ]}
            />
            <CompactFeatureControl feature={modeFeature} />
          </div>
        }
      />

      {modeTab === "augments" ? (
        <SectionCard
          title="强化符文检索与收藏"
          headerAction={
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                value={tierFilter}
                onChange={setTierFilter}
                options={[
                  { value: "全部", label: "全部" },
                  { value: "棱彩", label: "棱彩" },
                  { value: "金色", label: "金色" },
                  { value: "银色", label: "银色" },
                ]}
              />
            </div>
          }
        >
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索强化名称、效果或适用英雄..."
              className="pl-9"
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {filteredAugments.map((aug) => {
              const fav = account.favoriteAugments.includes(aug.id);
              return (
                <div key={aug.id} className="flex items-start gap-3 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3.5">
                  <AugmentCrest augmentId={aug.id} name={aug.name} tier={aug.tier} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[14px] font-semibold">{aug.name}</span>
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
                    <p className="mt-1 text-[12px] text-[var(--sg-ink-1)]">{aug.description}</p>
                    <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">适配参考：{aug.fitRoles}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : null}

      {modeTab === "aram" ? (
        <SectionCard title={`极地大乱斗 / 海克斯大乱斗英雄平衡修正 (${CHAMPIONS_DB.length})`}>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索英雄中文名 / 称号 / 英文名..."
              className="pl-9"
            />
          </div>
          <div className="sg-scroll grid max-h-[520px] gap-2.5 overflow-y-auto pr-1 md:grid-cols-2">
            {CHAMPIONS_DB.filter((c) => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return (
                c.name.toLowerCase().includes(q) ||
                c.title.toLowerCase().includes(q) ||
                c.key.toLowerCase().includes(q)
              );
            }).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <ChampionAvatar champRef={c.key} name={c.name} size="md" />
                  <div>
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <span>{c.name} · {c.title}</span>
                      <StatusPill tone={c.tier === "T1" ? "blue" : "neutral"}>{c.tier}</StatusPill>
                    </div>
                    <div className="text-[11px] text-[var(--sg-ink-2)]">{c.roles.join("/")}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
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
        <SectionCard title="常见轮换模式机制要点">
          <div className="grid gap-3 md:grid-cols-2">
            {[
              { name: "极地大乱斗", desc: "单路嚎哭深渊，具备英雄专属增减伤、治疗/护盾修正与雪球标记机制。" },
              { name: "海克斯大乱斗", desc: "在嚎哭深渊基础上融入强化符文构筑，支持事后复盘记录已选强化协同效果。" },
              { name: "斗魂竞技场", desc: "2v2v2v2 多队伍淘汰制，关注棱彩装备回合与双人控制/集火配合。" },
              { name: "无限火力 / 克隆 / 终极魔咒书", desc: "高技能急速与娱乐终极技能组合，注重线权推进与开团优先级。" },
            ].map((m) => (
              <div key={m.name} className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
                <div className="text-[14px] font-semibold">{m.name}</div>
                <p className="mt-1 text-[12px] text-[var(--sg-ink-1)]">{m.desc}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
};
