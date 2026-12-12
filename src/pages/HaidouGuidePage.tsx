import { useMemo, useState } from "react";
import { ExternalLink, Sparkles } from "lucide-react";
import { Input, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import {
  HAIDOU_ARTICLES,
  HAIDOU_DATA_META,
  getAllHaidouCombinations,
  getHaidouAugmentStat,
  getHaidouBuildFlows,
  getHaidouCombinationsForHero,
  getHaidouHeroStat,
  getHaidouItemStat,
  haidouAugmentGrade,
  haidouHeroTier,
  resolveHaidouHeroName,
} from "@/data/haidouData";
import { HAIDOU_HERO_STATS as HERO_STATS, HAIDOU_AUGMENT_STATS as AUGMENT_STATS } from "@/data/generatedHaidou";

type SubTab = "heroes" | "augments" | "combos" | "articles";

/** 海斗模式数据页：展示从虎牙海斗助手公开数据抓取的排行、评级、组合与攻略。 */
export const HaidouGuidePage = () => {
  const [tab, setTab] = useState<SubTab>("heroes");
  const [query, setQuery] = useState("");
  const [selectedHero, setSelectedHero] = useState<string | null>(null);

  const heroEntries = useMemo(() => {
    const all = Object.entries(
      // 直接从数据层提供的查询接口之外拿全量：借助 known 英雄名由组合与文章反推不便，
      // 这里用 meta 条数配合查询函数，遍历已知中文名需要数据源本身，故用轻量静态导入。
      HERO_STATS,
    );
    const q = query.trim().toLowerCase();
    return all
      .filter(([name]) => !q || name.toLowerCase().includes(q) || name.includes(q))
      .sort((a, b) => (b[1].winRate ?? 0) - (a[1].winRate ?? 0));
  }, [query]);

  const augmentEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.entries(AUGMENT_STATS)
      .filter(([name]) => !q || name.toLowerCase().includes(q) || name.includes(q))
      .sort((a, b) => (b[1].winRate ?? 0) - (a[1].winRate ?? 0));
  }, [query]);

  const combos = useMemo(() => {
    const q = query.trim();
    const base = q ? getHaidouCombinationsForHero(q) : getAllHaidouCombinations();
    return base.length ? base : getAllHaidouCombinations();
  }, [query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <SectionCard
        title="海斗数据"
        description={`来源：虎牙海斗助手公开数据 · ${HAIDOU_DATA_META.heroCount} 英雄 / ${HAIDOU_DATA_META.augmentCount} 海克斯 / ${HAIDOU_DATA_META.combinationCount} 套组合`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { value: "heroes", label: "英雄排行" },
              { value: "augments", label: "海克斯评级" },
              { value: "combos", label: "组合玩法" },
              { value: "articles", label: "攻略文章" },
            ]}
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === "heroes" ? "搜英雄名" : tab === "augments" ? "搜海克斯" : "搜英雄定位组合"}
            className="h-8 w-48 text-[12px]"
          />
        </div>
      </SectionCard>

      {tab === "heroes" ? (
        <SectionCard title="英雄强度排行" description="胜率来自海斗模式对局统计，按胜率从高到低排列。">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {heroEntries.slice(0, 60).map(([name, stat]) => {
              const tier = haidouHeroTier(stat.winRate ?? 0);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedHero(selectedHero === name ? null : name)}
                  className="rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2 text-left hover:bg-[var(--sg-row-hover)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[var(--sg-ink-0)]">{name}</span>
                    <StatusPill tone={tier === "T1" ? "danger" : tier === "T2" ? "warning" : "neutral"}>
                      {tier}
                    </StatusPill>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">
                    胜率 {stat.winRate?.toFixed(2) ?? "--"}% · 专属海克斯 {stat.specialAugments?.length ?? 0} 个
                  </div>
                  {selectedHero === name ? (
                    <HeroDetail name={name} />
                  ) : null}
                </button>
              );
            })}
          </div>
        </SectionCard>
      ) : null}

      {tab === "augments" ? (
        <SectionCard title="海克斯评级" description="S/A/B/C 按海斗胜率分档，含推荐与避坑装备。">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {augmentEntries.slice(0, 60).map(([name, stat]) => {
              const grade = haidouAugmentGrade(stat.winRate ?? 0);
              const flows = getHaidouBuildFlows(stat.items as string[]);
              return (
                <div key={name} className="rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[var(--sg-ink-0)]">{name}</span>
                    <StatusPill tone={grade === "S" ? "danger" : grade === "A" ? "warning" : "neutral"}>
                      {grade}
                    </StatusPill>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">
                    胜率 {stat.winRate?.toFixed(2) ?? "--"}% · {stat.rarity} · {stat.position?.join("/") || "通用"}
                  </div>
                  {flows.length ? (
                    <div className="mt-1 text-[10px] text-[var(--sg-blue)]">适配流派：{flows.map((f) => f.label).join("、")}</div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : null}

      {tab === "combos" ? (
        <SectionCard title="组合玩法" description="海克斯搭配套路，含核心强化、分支流派与出装。">
          <div className="flex flex-col gap-2">
            {combos.map((combo) => (
              <div key={combo.name} className="rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--sg-blue)]" />
                  <span className="text-[13px] font-semibold text-[var(--sg-ink-0)]">{combo.name}</span>
                  <span className="text-[10px] text-[var(--sg-ink-2)]">{combo.lastUpdate}</span>
                </div>
                <p className="mt-1 text-[11px] leading-[18px] text-[var(--sg-ink-1)]">{combo.description}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(combo.augments as Array<{ name: string; core?: boolean }>).map((a, i) => (
                    <span key={`${a.name}-${i}`} className="rounded-[5px] bg-[var(--sg-fill-2)] px-1.5 py-0.5 text-[10px]">
                      {a.core ? "★ " : ""}{a.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      {tab === "articles" ? (
        <SectionCard title="攻略文章" description="版本玩法要点，点击标题跳转原文。">
          <div className="flex flex-col gap-2">
            {HAIDOU_ARTICLES.map((article, i) => {
              const a = article as { title?: string; link?: string; heros?: string[] };
              return (
                <a
                  key={i}
                  href={a.link}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2 text-[12px] text-[var(--sg-ink-0)] hover:bg-[var(--sg-row-hover)]"
                >
                  <span>{a.title}</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[var(--sg-ink-2)]" />
                </a>
              );
            })}
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
};

/** 英雄详情：专属/避坑海克斯（含理由）、装备流派、组合玩法 */
const HeroDetail = ({ name }: { name: string }) => {
  const stat = getHaidouHeroStat(resolveHaidouHeroName(name) ?? name);
  if (!stat) return null;
  const flows = getHaidouBuildFlows(stat.specialAugments.flatMap((r) => getHaidouAugmentStat(r.name)?.items ?? []) as string[]);
  const combos = getHaidouCombinationsForHero(name);
  return (
    <div className="mt-2 border-t border-[var(--sg-divider)] pt-2 text-left">
      {stat.specialAugments.length ? (
        <div className="text-[11px] leading-[18px] text-[var(--sg-ink-1)]">
          <span className="font-semibold text-[var(--sg-success)]">专属：</span>
          {stat.specialAugments.map((r) => r.name).join("、")}
        </div>
      ) : null}
      {stat.trapAugments.length ? (
        <div className="text-[11px] leading-[18px] text-[var(--sg-ink-1)]">
          <span className="font-semibold text-[var(--sg-danger)]">避坑：</span>
          {stat.trapAugments.map((r) => r.name).join("、")}
        </div>
      ) : null}
      {flows.length ? (
        <div className="mt-1 text-[11px] text-[var(--sg-blue)]">
          出装流派：{flows.map((f) => `${f.label}(${f.core.map((c) => getHaidouItemStat(c.name)?.name ?? c.name).join("/")})`).join("；")}
        </div>
      ) : null}
      {combos.length ? (
        <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">
          适配组合：{combos.map((c) => c.name).join("、")}
        </div>
      ) : null}
    </div>
  );
};
