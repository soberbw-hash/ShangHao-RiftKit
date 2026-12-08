import { useMemo, useState } from "react";
import { Search, Star, Wand2 } from "lucide-react";
import {
  Button,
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
  ITEMS_DB,
  RUNES_DB,
  STATIC_KNOWLEDGE_META,
} from "@/data/knowledgeBase";
import { matchChampionSearch } from "@/data/lolAssets";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const GuidesPage = () => {
  const [tab, setTab] = useState<"champions" | "items" | "runes">("champions");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "TOP" | "JUNGLE" | "MID" | "ADC" | "SUPPORT">("ALL");
  const [runeTreeFilter, setRuneTreeFilter] = useState<string>("全部");
  const [search, setSearch] = useState("");
  const [selectedChampId, setSelectedChampId] = useState(103);
  const [customBuildNote, setCustomBuildNote] = useState("");
  const [savedBuilds, setSavedBuilds] = useState<Array<{ champ: string; note: string }>>([
    { champ: "阿狸", note: "卢登 -> 影焰 -> 金身，对阵劫提前出探索者护臂" },
  ]);

  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const guideFeature = FEATURE_REGISTRY.find((f) => f.id === "guides.encyclopedia")!;

  const filteredChamps = useMemo(() => {
    return CHAMPIONS_DB.filter((c) => {
      if (roleFilter !== "ALL" && !c.roles.includes(roleFilter)) return false;
      return matchChampionSearch(c, search);
    });
  }, [roleFilter, search]);

  const selectedChamp = CHAMPIONS_DB.find((c) => c.id === selectedChampId) ?? CHAMPIONS_DB[0];
  const isFav = account.favoriteChampions.includes(selectedChamp.id);

  return (
    <div className="space-y-3">
      <SectionCard
        title="英雄攻略、装备与符文百科"
        description={`${STATIC_KNOWLEDGE_META.source} · 版本 ${STATIC_KNOWLEDGE_META.patch}`}
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: "champions", label: "英雄攻略", badge: CHAMPIONS_DB.length },
                { value: "items", label: "装备百科", badge: ITEMS_DB.length },
                { value: "runes", label: "符文库", badge: RUNES_DB.length },
              ]}
            />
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
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <SectionCard title={`英雄列表 (${filteredChamps.length})`}>
            <div className="sg-scroll max-h-[560px] space-y-1.5 overflow-y-auto pr-1">
              {filteredChamps.map((c) => (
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
                        <span className="truncate">{c.name} · {c.title}</span>
                        <span
                          className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-bold leading-none ${
                            c.tier === "T1"
                              ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                              : c.tier === "T2"
                                ? "bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
                                : "bg-[var(--sg-glass-bg-strong)] text-[var(--sg-ink-2)]"
                          }`}
                        >
                          {c.tier}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--sg-ink-2)]">
                        {c.roles.join(" / ")} · {c.damageType}
                      </div>
                    </div>
                  </div>
                  {account.favoriteChampions.includes(c.id) ? (
                    <Star className="h-3.5 w-3.5 shrink-0 fill-current text-[var(--sg-warning)]" />
                  ) : null}
                </button>
              ))}
            </div>
          </SectionCard>

          <div className="space-y-3">
            <SectionCard
              title={`${selectedChamp.name} · ${selectedChamp.title}`}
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
                      const res = await desktopBridge.applyLcuRunesAndSpells({
                        championId: selectedChamp.id,
                        pageName: `RiftKit · ${selectedChamp.name}`,
                        primaryStyleId: 8100,
                        subStyleId: 8200,
                        selectedPerkIds: [8112, 8139, 8138, 8106, 8226, 8210, 5008, 5008, 5001],
                        flashKey: account.prophetConfig.flashKey,
                        secondarySpellId: 14,
                      });
                      pushToast({
                        tone: res.ok ? "success" : "warning",
                        title: `一键应用 ${selectedChamp.name} 符文与召唤师技能`,
                        detail: res.message,
                      });
                    }}
                  >
                    <Wand2 className="h-3.5 w-3.5" /> 一键应用符文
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
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
                <div className="flex items-center gap-3">
                  <ChampionAvatar champRef={selectedChamp.key} name={selectedChamp.name} size="xl" rounded="square" />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[15px] font-bold text-[var(--sg-ink-0)]">
                        {selectedChamp.title} {selectedChamp.name}
                      </span>
                      <StatusPill tone={selectedChamp.tier === "T1" ? "blue" : "success"}>
                        {selectedChamp.tier} 强势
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
                <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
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

                <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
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

              <div className="mt-3 grid gap-2 md:grid-cols-5">
                {selectedChamp.spells.map((sp) => (
                  <div key={sp.slot} className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] p-2.5 text-[11px]">
                    <div className="flex items-center gap-2 font-semibold text-[var(--sg-blue-deep)]">
                      <AbilityIcon champKey={selectedChamp.key} slot={sp.slot} name={sp.name} size="md" />
                      <span className="leading-tight">{sp.name}</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-[var(--sg-ink-1)]">{sp.summary}</p>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="个人自定义出装备忘">
              <div className="mb-2.5 flex gap-2">
                <Input
                  value={customBuildNote}
                  onChange={(e) => setCustomBuildNote(e.target.value)}
                  placeholder={`为 ${selectedChamp.name} 记录一套个人备选出装或对线思路...`}
                />
                <Button
                  variant="primary"
                  onClick={() => {
                    if (!customBuildNote.trim()) return;
                    setSavedBuilds((prev) => [{ champ: selectedChamp.name, note: customBuildNote.trim() }, ...prev]);
                    setCustomBuildNote("");
                    pushToast({ tone: "success", title: "已保存个人出装思路" });
                  }}
                >
                  保存方案
                </Button>
              </div>
              <div className="space-y-1.5">
                {savedBuilds.map((b, idx) => (
                  <div key={idx} className="flex items-center justify-between rounded-[12px] border border-[var(--sg-glass-stroke)] px-3 py-2 text-[12px]">
                    <span><strong>[{b.champ}]</strong> {b.note}</span>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        </div>
      ) : null}

      {tab === "items" ? (
        <SectionCard title="装备属性与合成百科">
          <div className="grid gap-3 md:grid-cols-2">
            {ITEMS_DB.filter((i) => !search.trim() || i.name.includes(search) || i.stats.includes(search)).map((item) => (
              <div key={item.id} className="flex items-start gap-3 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
                <ItemIcon itemRef={item.id} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-semibold">{item.name}</span>
                    <StatusPill tone="warning">{item.gold} 金币</StatusPill>
                  </div>
                  <div className="mt-1 text-[12px] text-[var(--sg-blue-deep)]">{item.stats}</div>
                  <div className="mt-1.5 text-[11px] text-[var(--sg-ink-2)]">
                    合成配件：{item.buildsFrom.join(" + ")}
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--sg-ink-1)]">{item.note}</p>
                </div>
              </div>
            ))}
          </div>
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
              <div key={r.id} className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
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
