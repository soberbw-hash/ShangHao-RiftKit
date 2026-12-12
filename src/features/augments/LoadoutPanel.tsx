import { useState } from "react";
import { Check, WandSparkles } from "lucide-react";
import { ItemIcon, RuneBadge } from "@/components/LoLAssets";
import { Button } from "@/design-system/components";
import { getSpellDisplayName, getSpellIconUrl } from "@/data/lolAssets";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import type { ChampionMeta } from "@/types/domain";
import { buildRunes, spellPair } from "./loadout";
import { buildRows, shopBlocks } from "./shop";

export function LoadoutPanel({ hero, sea, lane, selected }: {
  hero: ChampionMeta; sea: boolean; lane?: string; selected: boolean;
}) {
  const plan = sea ? null : buildRunes(hero);
  const spells = spellPair(hero, lane, sea);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string[]>([]);
  const equip = async (withRunes: boolean) => {
    if (busy) return;
    if (!isTauriRuntime()) { setOutcome(["请在桌面版连接游戏客户端"]); return; }
    setBusy(true);
    setOutcome([]);
    const status: string[] = [];
    try {
      if (withRunes && plan) {
        try {
          await desktopBridge.applyRunes(hero.id, plan.primary, plan.secondary, plan.perks);
          status.push("符文已启用");
        } catch (error) { status.push("符文 · " + String(error)); }
      }
      const set = await desktopBridge.applyItemSet("上号 · " + hero.name, hero.id, shopBlocks(hero));
      status.push(set ? "商店配装已导入" : "配装未确认");
    } catch (error) { status.push("配装 · " + String(error)); }
    finally { setBusy(false); setOutcome(status); }
  };
  return <>
    <div className="rift-stat"><b>{hero.name}</b><span>{hero.recommendedBuilds.skillOrder}</span></div>
    <div className="rk-loadout">
      {plan && <div>
        <b>符文</b>
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            {plan.runes.map((r, i) => <span key={r.id} className={i === 4 ? "ml-1 border-l border-[var(--sg-divider)] pl-2" : ""}
              title={r.name + " · " + r.summary}><RuneBadge runeRef={r.id} size={i ? "sm" : "md"} /></span>)}
          </div>
          <p className="mt-1 text-[11px] text-[var(--sg-ink-1)]">{plan.runes[0].name} · {plan.shardText}</p>
        </div>
      </div>}
      {buildRows(hero, sea).map((row, idx) =>
        <div key={idx} data-sea={sea}><b>{row.type}</b>
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            {row.names.map((it, i) => <span key={i} title={it} className="inline-flex items-center gap-1">
              <ItemIcon itemRef={it.replace(/\s*[x×]\d+$/, "")} size="sm" />
              {!sea && <span className="rk-item-name">{it}</span>}
              {it.match(/[x×]\d+$/)?.[0] && <small className="rk-qty">{it.match(/[x×]\d+$/)?.[0]}</small>}
            </span>)}
          </div>
        </div>)}
      <div title="按分路与英雄定位推荐，保留你的 D / F 设置"><b>技能</b>
        <div className="flex items-center gap-3">{spells.map((id) =>
          <span key={id} className="flex items-center gap-1"><img src={getSpellIconUrl(id)} alt="" width={22} height={22} className="rounded-md" />{getSpellDisplayName(id)}</span>)}</div>
      </div>
    </div>
    <div className="flex gap-2">
      {plan && <Button size="sm" disabled={busy || !selected} variant="primary" className="flex-1"
        title="选人阶段应用专用符文页和商店配装，保留 D/F" onClick={() => void equip(true)}>
        <WandSparkles size={14} />一键应用
      </Button>}
      <Button size="sm" disabled={busy} variant={plan ? "secondary" : "primary"} className="flex-1" onClick={() => void equip(false)}>
        {busy ? "应用中…" : plan ? "仅导入装备" : "导入商店配装"}
      </Button>
    </div>
    <div className="text-center text-[11px] text-[var(--sg-ink-2)] break-words" role="status">
      {outcome.length ? outcome.map((line) => <div key={line}>{line.endsWith("已启用") || line.endsWith("已导入") ? <Check size={12} className="inline" /> : null} {line}</div>) :
        plan ? (selected ? "应用符文和装备 · 召唤师技能仅推荐" : "选中对应英雄后，可应用符文和装备") : "商店 → 配装方案 · 召唤师技能仅推荐"}
    </div>
  </>;
}
