import { useEffect, useMemo, useState } from "react";
import { Check, WandSparkles } from "lucide-react";
import { ItemIcon, RuneBadge } from "@/components/LoLAssets";
import { PresetSelect } from "@/components/PresetSelect";
import { Button } from "@/design-system/components";
import { getSpellDisplayName, getSpellIconUrl } from "@/data/lolAssets";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import type { ChampionMeta } from "@/types/domain";
import { buildRunePresets, spellPair } from "./loadout";
import { buildPresets, shopBlocks } from "./shop";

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

  const [runeId, setRuneId] = useState<string>(() => runePlans[0]?.id ?? "");
  const [buildId, setBuildId] = useState<string>(() => buildList[0]?.id ?? "");

  useEffect(() => {
    setRuneId((prev) => (runePlans.some((r) => r.id === prev) ? prev : (runePlans[0]?.id ?? "")));
  }, [runePlans]);

  useEffect(() => {
    setBuildId((prev) => (buildList.some((b) => b.id === prev) ? prev : (buildList[0]?.id ?? "")));
  }, [buildList]);

  const activeRune = runePlans.find((r) => r.id === runeId) ?? runePlans[0] ?? null;
  const activeBuild = buildList.find((b) => b.id === buildId) ?? buildList[0] ?? null;
  const spells = spellPair(hero, lane, sea);

  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string[]>([]);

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
        "上号 · " + hero.name,
        hero.id,
        shopBlocks(hero, activeBuild?.id),
      );
      status.push(set ? "商店配装已导入" : "配装未确认");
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
        <b>{hero.name}</b>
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
                onChange={setRuneId}
                options={runePlans.map((r) => ({
                  id: r.id,
                  label: r.label,
                  tag: r.styleTag,
                }))}
              />
              <div className="flex items-center gap-1">
                {activeRune.runes.map((r, i) => (
                  <span
                    key={r.id}
                    className={i === 4 ? "ml-1 border-l border-[var(--sg-divider)] pl-2" : ""}
                    title={r.name + " · " + r.summary}
                  >
                    <RuneBadge runeRef={r.id} size={i ? "sm" : "md"} />
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-[var(--sg-ink-2)]">{activeRune.shardText}</p>
            </div>
          </div>
        ) : null}

        {activeBuild ? (
          <div>
            <b>出装</b>
            <div className="min-w-0 space-y-1.5">
              <PresetSelect
                ariaLabel="选择出装流派"
                value={activeBuild.id}
                onChange={setBuildId}
                options={buildList.map((b) => ({
                  id: b.id,
                  label: b.label,
                  tag: b.tag,
                }))}
              />
              <div className="grid grid-cols-6 gap-1.5">
                {activeBuild.items.slice(0, 6).map((it, i) => (
                  <div key={`${it}-${i}`} title={it} className="flex items-center justify-center">
                    <ItemIcon itemRef={it.replace(/\s*[x×]\d+$/, "")} size="sm" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <div title="按分路与英雄定位推荐，保留你的 D / F 设置">
          <b>技能</b>
          <div className="flex items-center gap-3">
            {spells.map((id) => (
              <span key={id} className="flex items-center gap-1">
                <img src={getSpellIconUrl(id)} alt="" width={22} height={22} className="rounded-md" />
                {getSpellDisplayName(id)}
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
            title="将所选出装与符文页一键写入客户端（保留你的 D/F 键位）"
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
          className="flex-1"
          onClick={() => void equip(false)}
        >
          {busy ? "应用中…" : activeRune ? "仅导装备" : "导入商店配装"}
        </Button>
      </div>

      <div className="break-words text-center text-[11px] text-[var(--sg-ink-2)]" role="status">
        {outcome.length ? (
          outcome.map((line) => (
            <div key={line}>
              {line.endsWith("已启用") || line.endsWith("已导入") ? <Check size={12} className="inline" /> : null}{" "}
              {line}
            </div>
          ))
        ) : activeRune ? (
          "下拉切换出装/符文流派 · 一键应用直写客户端"
        ) : (
          "商店 → 配装方案 · 召唤师技能仅作参考"
        )}
      </div>
    </>
  );
}
