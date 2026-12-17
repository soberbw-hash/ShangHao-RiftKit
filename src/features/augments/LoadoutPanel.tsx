import { useEffect, useMemo, useState } from "react";
import { Check, Sparkles, WandSparkles } from "lucide-react";
import { ChampionAvatar, ItemIcon, RuneBadge } from "@/components/LoLAssets";
import { PresetSelect } from "@/components/PresetSelect";
import { Button } from "@/design-system/components";
import { getSpellDisplayName, getSpellIconUrl } from "@/data/lolAssets";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { ChampionMeta } from "@/types/domain";
import { buildRunePresets, matchRunePlanForBuild, spellPair } from "./loadout";
import { SeaStarterPicker } from "./SeaStarterPicker";
import { buildPresets, getActiveSeaStarterOptions, ITEM_SET_TITLE, shopBlocks, suggestComplementaryBuild } from "./shop";

export function LoadoutPanel({
  hero,
  sea,
  lane,
  selected,
}: {
  hero: ChampionMeta;
  sea: boolean;
  lane?: string;
  selected: boolean;
}) {
  const runePlans = useMemo(() => buildRunePresets(hero), [hero]);
  const buildList = useMemo(() => buildPresets(hero, sea), [hero, sea]);
  const savedLoadout = useAppStore((s) => getActiveAccount(s).championLoadouts?.[hero.id]);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);

  const [runeId, setRuneId] = useState<string>(() => {
    const saved = savedLoadout?.runeId;
    return saved && runePlans.some((r) => r.id === saved) ? saved : (runePlans[0]?.id ?? "");
  });
  const [buildId, setBuildId] = useState<string>(() => {
    const saved = savedLoadout?.buildId;
    return saved && buildList.some((b) => b.id === saved) ? saved : (buildList[0]?.id ?? "");
  });

  useEffect(() => {
    const saved = savedLoadout?.runeId;
    setRuneId((prev) => {
      if (saved && runePlans.some((r) => r.id === saved)) return saved;
      return runePlans.some((r) => r.id === prev) ? prev : (runePlans[0]?.id ?? "");
    });
  }, [runePlans, savedLoadout?.runeId]);

  useEffect(() => {
    const saved = savedLoadout?.buildId;
    setBuildId((prev) => {
      if (saved && buildList.some((b) => b.id === saved)) return saved;
      return buildList.some((b) => b.id === prev) ? prev : (buildList[0]?.id ?? "");
    });
  }, [buildList, savedLoadout?.buildId]);

  const activeRune = runePlans.find((r) => r.id === runeId) ?? runePlans[0] ?? null;
  const activeBuild = buildList.find((b) => b.id === buildId) ?? buildList[0] ?? null;
  const spells = spellPair(hero, lane, sea);

  const selfTeam = liveLobbySlots.find((s) => s.isSelf)?.team ?? "blue";
  const allyDamageTypes = useMemo(
    () => liveLobbySlots.filter((s) => s.team === selfTeam).map((s) => s.damageType),
    [liveLobbySlots, selfTeam],
  );
  const compSuggestion = useMemo(
    () => suggestComplementaryBuild(allyDamageTypes, buildList, activeBuild?.id),
    [allyDamageTypes, buildList, activeBuild?.id],
  );

  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string[]>([]);

  const savePreferredLoadout = (nextBuildId: string, nextRuneId: string) => {
    updateActiveAccount((acc) => ({
      ...acc,
      championLoadouts: {
        ...(acc.championLoadouts ?? {}),
        [hero.id]: { buildId: nextBuildId, runeId: nextRuneId },
      },
    }));
  };

  const handleRuneChange = (nextRuneId: string) => {
    setRuneId(nextRuneId);
    savePreferredLoadout(activeBuild?.id ?? buildId, nextRuneId);
  };

  const handleBuildChange = (nextId: string) => {
    setBuildId(nextId);
    const nextBuild = buildList.find((b) => b.id === nextId);
    const matchedRune = matchRunePlanForBuild(nextBuild, runePlans);
    const nextRuneId = matchedRune ? matchedRune.id : (activeRune?.id ?? runeId);
    if (matchedRune) setRuneId(matchedRune.id);
    savePreferredLoadout(nextId, nextRuneId);
  };

  const equip = async (withRunes: boolean) => {
    if (busy) return;
    if (!isTauriRuntime()) {
      setOutcome(["请在桌面版连接游戏客户端"]);
      return;
    }
    setBusy(true);
    setOutcome([]);
    const status: string[] = [];
    try {
      if (withRunes && activeRune) {
        try {
          await desktopBridge.applyRunes(
            hero.id,
            activeRune.primary,
            activeRune.secondary,
            activeRune.perks,
            !selected,
          );
          status.push(`${activeRune.keystone}符文已启用`);
        } catch (error) {
          status.push("符文 · " + String(error));
        }
      }
      const set = await desktopBridge.applyItemSet(
        ITEM_SET_TITLE,
        hero.id,
        shopBlocks(hero, activeBuild?.id, sea, getActiveSeaStarterOptions()),
      );
      status.push(set ? "全流派配装已导入" : "配装未确认");
    } catch (error) {
      status.push("配装 · " + String(error));
    } finally {
      setBusy(false);
      setOutcome(status);
    }
  };

  return (
    <>
      <div className="rift-stat">
        <span className="flex min-w-0 items-center gap-1.5">
          <ChampionAvatar champRef={hero.id} name={hero.name} size="xs" />
          <b>{hero.name}</b>
        </span>
        <span>{hero.recommendedBuilds.skillOrder}</span>
      </div>
      <div className="rk-loadout">
        {activeRune ? (
          <div>
            <b>符文</b>
            <div className="min-w-0 space-y-1.5">
              <PresetSelect
                ariaLabel="选择符文流派"
                value={activeRune.id}
                onChange={handleRuneChange}
                options={runePlans.map((r) => ({
                  id: r.id,
                  label: r.label,
                  tag: r.styleTag,
                  preview: r.runes.slice(0, 4).map((rune) => (
                    <RuneBadge key={rune.id} runeRef={rune.id} size="xs" />
                  )),
                }))}
              />
              <div className="flex items-center gap-1.5">
                {activeRune.runes.map((r, i) => (
                  <span
                    key={r.id}
                    className={i === 4 ? "ml-0.5 flex items-center border-l border-[var(--sg-divider)] pl-2" : "flex items-center"}
                    title={r.name + " · " + r.summary}
                  >
                    <RuneBadge runeRef={r.id} size="sm" />
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {activeBuild ? (
          <div title="导入时会自动把全部流派一起写入商店，当前选中的流派排在第一栏">
            <b>出装</b>
            <div className="min-w-0 space-y-1.5">
              <PresetSelect
                ariaLabel="选择出装流派"
                value={activeBuild.id}
                onChange={handleBuildChange}
                options={buildList.map((b) => ({
                  id: b.id,
                  label: b.label,
                  tag: b.tag,
                  preview: b.items.slice(0, 6).map((it, idx) => (
                    <ItemIcon key={`${it}-${idx}`} itemRef={it.replace(/\s*[x×]\d+$/, "")} size="xs" />
                  )),
                }))}
              />
              <div className="grid grid-cols-6 gap-1.5">
                {activeBuild.items.slice(0, 6).map((it, i) => (
                  <div key={`${it}-${i}`} title={it} className="flex items-center justify-center">
                    <ItemIcon itemRef={it.replace(/\s*[x×]\d+$/, "")} size="sm" />
                  </div>
                ))}
              </div>
              {sea ? <SeaStarterPicker hero={hero} pickedPreset={activeBuild ?? undefined} compact /> : null}
              {compSuggestion ? (
                <button
                  type="button"
                  onClick={() => handleBuildChange(compSuggestion.preset.id)}
                  className="flex w-full items-center gap-1.5 rounded-[7px] bg-[var(--sg-blue-soft)] px-2 py-1 text-left text-[11px] font-medium text-[var(--sg-blue-deep)] transition-colors hover:opacity-90"
                  title="点击切换至该流派及匹配符文"
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="truncate">{compSuggestion.reason}</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <div title="按分路与英雄定位推荐，保留你的 D / F 设置">
          <b>技能</b>
          <div className="flex items-center gap-3">
            {spells.map((id) => (
              <span key={id} className="flex items-center gap-1.5">
                <img src={getSpellIconUrl(id)} alt="" width={24} height={24} className="h-6 w-6 rounded-md object-cover" />
                <span className="text-[12px] font-medium text-[var(--sg-ink-0)]">{getSpellDisplayName(id)}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        {activeRune ? (
          <Button
            size="sm"
            disabled={busy}
            variant="primary"
            className="flex-1"
            title="应用当前符文页，并将全部流派导入商店（当前选中的排在第一栏）"
            onClick={() => void equip(true)}
          >
            <WandSparkles size={14} />
            {busy ? "应用中…" : "一键应用"}
          </Button>
        ) : null}
        <Button
          size="sm"
          disabled={busy}
          variant={activeRune ? "secondary" : "primary"}
          className={activeRune ? "shrink-0" : "flex-1"}
          title="不改符文，仅将全部流派导入商店（当前选中的排在第一栏）"
          onClick={() => void equip(false)}
        >
          {busy ? "应用中…" : activeRune ? "仅导装备" : "导入商店配装"}
        </Button>
      </div>

      {outcome.length ? (
        <div className="break-words text-center text-[11px] text-[var(--sg-ink-2)]" role="status">
          {outcome.map((line) => (
            <div key={line}>
              {line.includes("已启用") || line.includes("已导入") ? <Check size={12} className="inline" /> : null}{" "}
              {line}
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
