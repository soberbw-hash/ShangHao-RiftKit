import { useMemo, useState } from "react";
import { Bot, Download, Eye, EyeOff, Pin, Search, Star, Tag } from "lucide-react";
import {
  Button,
  EmptyState,
  IconButton,
  Input,
  SectionCard,
  Select,
  StatusPill,
} from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import {
  ChampionAvatar,
  ItemSlotRow,
  RankCrestBadge,
  SpellRuneCluster,
} from "@/components/LoLAssets";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { aggregatePlayerScore, scoreSingleMatch } from "@/features/scoring/engine";
import { CN_REGIONS } from "@/data/knowledgeBase";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { GameModeId, MatchParticipantStats } from "@/types/domain";

const MODE_LABELS: Record<GameModeId, string> = {
  ranked_solo: "单双排",
  ranked_flex: "灵活组排",
  normal: "匹配模式",
  aram: "极地大乱斗",
  aram_hex: "海克斯大乱斗",
  arena: "斗魂竞技场",
  urf: "无限火力",
};

export const MatchHistoryPage = () => {
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const isSandbox = useAppStore((s) => s.isMatchesSandboxSample);
  const devPreviewMatchesEnabled = useAppStore((s) => s.devPreviewMatchesEnabled);
  const setDevPreviewMatchesEnabled = useAppStore((s) => s.setDevPreviewMatchesEnabled);
  const account = useAppStore(getActiveAccount);
  const navigate = useAppStore((s) => s.navigate);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const clientStatus = useAppStore((s) => s.clientStatus);
  const [queryName, setQueryName] = useState(
    clientStatus.summonerName ? `${clientStatus.summonerName}#${clientStatus.summonerTag ?? "CN"}` : "",
  );
  const [regionFilter, setRegionFilter] = useState("HN1");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [winFilter, setWinFilter] = useState<"all" | "win" | "loss">("all");
  const [selectedMatchIdx, setSelectedMatchIdx] = useState<number>(0);
  const [newNoteAlias, setNewNoteAlias] = useState("");
  const [liveMatches, setLiveMatches] = useState<MatchParticipantStats[] | null>(null);
  const [liveTitle, setLiveTitle] = useState<string>("");
  const [lookupBusy, setLookupBusy] = useState(false);

  const matchFeature = FEATURE_REGISTRY.find((f) => f.id === "matches.center")!;
  const isEnabled = Boolean(account.featureToggles[matchFeature.id]);

  const baseMatches = liveMatches ?? cachedMatches;
  const filteredMatches = useMemo(() => {
    return baseMatches.filter((m) => {
      if (modeFilter !== "all" && m.mode !== modeFilter) return false;
      if (winFilter === "win" && !m.win) return false;
      if (winFilter === "loss" && m.win) return false;
      return true;
    });
  }, [baseMatches, modeFilter, winFilter]);

  const handleLookupSummoner = async () => {
    setLookupBusy(true);
    try {
      const res = await desktopBridge.lookupSummonerMatches(queryName);
      if (res.ok && res.slot) {
        setLiveMatches(res.slot.matches);
        setLiveTitle(`${res.slot.displayName} · ${res.slot.rankTier}`);
        setSelectedMatchIdx(0);
        pushToast({
          tone: "success",
          title: `已加载 ${res.slot.displayName} 最近 ${res.slot.matches.length} 场战绩`,
        });
      } else {
        pushToast({
          tone: "warning",
          title: "未能获取实时战绩",
          detail: res.message ?? "请确认客户端已连接且召唤师昵称#编号正确",
        });
      }
    } finally {
      setLookupBusy(false);
    }
  };

  const agg = useMemo(
    () => aggregatePlayerScore(filteredMatches, account.horseTiers),
    [filteredMatches, account.horseTiers],
  );

  const selectedMatch: MatchParticipantStats | undefined = filteredMatches[selectedMatchIdx] ?? filteredMatches[0];
  const selectedScore = useMemo(
    () => (selectedMatch ? scoreSingleMatch(selectedMatch, account.horseTiers) : null),
    [selectedMatch, account.horseTiers],
  );

  const exportData = (format: "json" | "csv") => {
    const content =
      format === "json"
        ? JSON.stringify({ region: regionFilter, query: queryName, matches: filteredMatches }, null, 2)
        : [
            "playedAt,champion,mode,win,kills,deaths,assists,cs,gold,damageDealt",
            ...filteredMatches.map(
              (m) =>
                `${m.playedAt},${m.championName},${m.mode},${m.win},${m.kills},${m.deaths},${m.assists},${m.cs},${m.gold},${m.damageDealt}`,
            ),
          ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shanghao-lol-matches.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ tone: "success", title: `已导出 ${format.toUpperCase()} 战绩文件` });
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="战绩档案"
        description="按召唤师名称与大区检索近期战绩，支持 CSV / JSON 导出"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            {isSandbox ? (
              <IconButton
                onClick={() => setDevPreviewMatchesEnabled(false)}
                title="关闭开发演示样本"
                aria-label="关闭开发演示样本"
                className="bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
              >
                <EyeOff className="h-4 w-4" />
              </IconButton>
            ) : !devPreviewMatchesEnabled && cachedMatches.length === 0 ? (
              <IconButton
                onClick={() => setDevPreviewMatchesEnabled(true)}
                title="加载开发演示样本（正式版移除）"
                aria-label="加载开发演示样本"
              >
                <Eye className="h-4 w-4" />
              </IconButton>
            ) : null}
            <Button size="sm" variant="secondary" onClick={() => exportData("csv")}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button size="sm" variant="secondary" onClick={() => exportData("json")}>
              <Download className="h-3.5 w-3.5" /> JSON
            </Button>
            <CompactFeatureControl feature={matchFeature} />
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[210px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
            <Input
              value={queryName}
              onChange={(e) => setQueryName(e.target.value)}
              placeholder="输入 召唤师名称#Tag..."
              className="pl-9"
            />
          </div>
          <Select value={regionFilter} onChange={(e) => setRegionFilter(e.target.value)}>
            {CN_REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.group})
              </option>
            ))}
          </Select>
          <Select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
            <option value="all">全部模式</option>
            {Object.entries(MODE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select value={winFilter} onChange={(e) => setWinFilter(e.target.value as "all" | "win" | "loss")}>
            <option value="all">全部胜负</option>
            <option value="win">仅胜场</option>
            <option value="loss">仅败场</option>
          </Select>
          <Button variant="primary" disabled={lookupBusy} onClick={() => void handleLookupSummoner()}>
            {lookupBusy ? "查询中..." : "查询战绩"}
          </Button>
          {liveMatches ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setLiveMatches(null);
                setLiveTitle("");
              }}
            >
              返回本地缓存
            </Button>
          ) : null}
        </div>
        {liveTitle ? (
          <div className="mt-2 text-[12px] text-[var(--sg-blue-deep)]">当前展示：{liveTitle}</div>
        ) : null}
      </SectionCard>

      {!isEnabled ? (
        <EmptyState
          title="战绩档案已关闭"
          description="已停止战绩预取与缓存同步，打开上方开关即可查看记录。"
        />
      ) : (
        <div className="grid gap-3.5 lg:grid-cols-[1.25fr_1fr]">
          <SectionCard
            title={`对局流水 (${filteredMatches.length} 场)`}
            description={`综合均分 ${agg.adjustedScore} · 胜率 ${agg.winRate}% · 平均 KDA ${agg.avgKda}`}
          >
            {filteredMatches.length === 0 ? (
              <EmptyState
                title={cachedMatches.length === 0 ? "暂无本地战绩记录" : "没有匹配的战绩"}
                description={
                  cachedMatches.length === 0
                    ? "游戏未启动或尚未缓存对局，启动游戏后自动收录。"
                    : "请放宽模式或胜负筛选条件。"
                }
                action={
                  cachedMatches.length === 0 ? (
                    <IconButton
                      onClick={() => setDevPreviewMatchesEnabled(true)}
                      title="加载开发演示样本（正式版移除）"
                      aria-label="加载开发演示样本"
                      className="border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)]"
                    >
                      <Eye className="h-4 w-4" />
                    </IconButton>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-2">
                {filteredMatches.map((m, idx) => {
                  const res = scoreSingleMatch(m, account.horseTiers);
                  const active = idx === selectedMatchIdx;
                  return (
                    <button
                      key={`${m.playedAt}-${m.championId}-${idx}`}
                      type="button"
                      onClick={() => setSelectedMatchIdx(idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-[14px] border border-l-4 px-3 py-2.5 text-left transition ${
                        m.win ? "border-l-[#3b82f6]" : "border-l-[#ef4444]"
                      } ${
                        active
                          ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)] shadow-xs"
                          : m.win
                            ? "border-[var(--sg-glass-stroke)] bg-[#3b82f6]/[0.05] hover:bg-[#3b82f6]/[0.10]"
                            : "border-[var(--sg-glass-stroke)] bg-[#ef4444]/[0.05] hover:bg-[#ef4444]/[0.10]"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ChampionAvatar
                          champRef={m.championId}
                          name={m.championName}
                          size="lg"
                          teamBorder={m.win ? "blue" : "red"}
                        />
                        <SpellRuneCluster spells={m.summonerSpells} keystoneRune={m.keystoneRune} size="xs" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13.5px] font-semibold text-[var(--sg-ink-0)]">
                              {m.championName}
                            </span>
                            <StatusPill tone={m.win ? "success" : "danger"}>
                              {m.win ? "胜利" : "失败"}
                            </StatusPill>
                            <span className="text-[11px] text-[var(--sg-ink-2)]">
                              {MODE_LABELS[m.mode]} · {Math.round(m.durationSec / 60)}分钟
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <span className="text-[11.5px] font-medium tabular-nums text-[var(--sg-ink-1)]">
                              {m.kills}/{m.deaths}/{m.assists} · {m.cs} 刀 · {(m.damageDealt / 1000).toFixed(1)}k 伤害
                            </span>
                            <ItemSlotRow items={m.items} maxSlots={6} size="xs" />
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="tabular-nums text-[16px] font-bold text-[var(--sg-blue-deep)]">
                          {res.score}
                        </div>
                        <div className="text-[10px] text-[var(--sg-ink-2)]">{m.playedAt.slice(5)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SectionCard>

          <div className="space-y-3">
            <SectionCard
              title="单局评分拆解与记分板"
              headerAction={
                selectedMatch ? (
                  <Button size="sm" variant="secondary" onClick={() => navigate("aiCoach")}>
                    <Bot className="h-3.5 w-3.5" /> AI 教练复盘 →
                  </Button>
                ) : null
              }
            >
              {selectedMatch && selectedScore ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[14px] bg-[var(--sg-glass-bg-soft)] p-3">
                    <div className="flex items-center gap-2.5">
                      <ChampionAvatar
                        champRef={selectedMatch.championId}
                        name={selectedMatch.championName}
                        size="lg"
                        teamBorder={selectedMatch.win ? "blue" : "red"}
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[15px] font-semibold">
                            {selectedMatch.championName} · {selectedMatch.role}
                          </span>
                          {clientStatus.rankedTier ? (
                            <RankCrestBadge tierText={clientStatus.rankedTier} compact />
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-[var(--sg-ink-2)]">
                          经济 {selectedMatch.gold} · 视野 {selectedMatch.visionScore} · 承伤 {selectedMatch.damageTaken}
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <SpellRuneCluster
                            spells={selectedMatch.summonerSpells}
                            keystoneRune={selectedMatch.keystoneRune}
                            size="xs"
                          />
                          <ItemSlotRow items={selectedMatch.items} maxSlots={6} size="sm" />
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="tabular-nums text-[20px] font-bold text-[var(--sg-blue-deep)]">
                        {selectedScore.score}
                      </div>
                      <StatusPill tone="blue">{selectedScore.tierLabel}</StatusPill>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {selectedScore.breakdown.map((b) => (
                      <div
                        key={b.label}
                        className="flex items-center justify-between rounded-[10px] border border-[var(--sg-glass-stroke)] px-3 py-1.5 text-[12px]"
                      >
                        <div>
                          <span className="font-medium text-[var(--sg-ink-0)]">{b.label}</span>
                          <span className="ml-2 text-[11px] text-[var(--sg-ink-2)]">{b.detail}</span>
                        </div>
                        <span className="tabular-nums font-semibold text-[var(--sg-blue-deep)]">
                          {b.delta >= 0 ? `+${b.delta}` : b.delta}
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-[var(--sg-ink-2)]">{selectedScore.heuristicNotice}</p>
                </div>
              ) : (
                <EmptyState title="请选择一场对局" description="点击左侧列表查看单局分项加减分详情。" />
              )}
            </SectionCard>

            <SectionCard title="收藏与玩家备注分组">
              <div className="mb-2.5 flex gap-2">
                <Input
                  value={newNoteAlias}
                  onChange={(e) => setNewNoteAlias(e.target.value)}
                  placeholder={`给 ${queryName} 添加备注（如：稳定上单）`}
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    if (!newNoteAlias.trim()) return;
                    updateActiveAccount((acc) => ({
                      ...acc,
                      playerNotes: {
                        ...acc.playerNotes,
                        [queryName]: { alias: newNoteAlias.trim(), tags: ["关注"], pinned: false },
                      },
                    }));
                    setNewNoteAlias("");
                    pushToast({ tone: "success", title: "已保存玩家备注" });
                  }}
                >
                  <Star className="h-3.5 w-3.5" /> 收藏
                </Button>
              </div>
              <div className="space-y-1.5">
                {Object.entries(account.playerNotes).map(([key, info]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-3 py-2 text-[12px]"
                  >
                    <div>
                      <span className="font-semibold text-[var(--sg-ink-0)]">{key}</span>
                      <span className="ml-2 text-[var(--sg-ink-1)]">({info.alias})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {info.tags.map((t) => (
                        <StatusPill key={t} tone="neutral">
                          <Tag className="h-3 w-3" /> {t}
                        </StatusPill>
                      ))}
                      {info.pinned ? <Pin className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> : null}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        </div>
      )}
    </div>
  );
};
