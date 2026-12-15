import { useState, type ClipboardEvent } from "react";
import { Search } from "lucide-react";
import { Button, EmptyState, SectionCard } from "@/design-system/components";
import { ChampionAvatar } from "@/components/LoLAssets";
import { formatRankTier } from "@/data/lolAssets";
import { modeLabel } from "@/data/modeLabels";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { LobbySlotAnalysis } from "@/features/prophet/types";

/**
 * 玩家查询。
 *
 * 从原「对局」页拆出来：查询是独立动作，结果独立展示，不写入当前对局队伍。
 * 失败时必须说明原因，不能显示成「0 场战绩」。
 */
export const PlayerLookupPage = () => {
  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slot, setSlot] = useState<LobbySlotAnalysis | null>(null);

  const hashIndex = input.indexOf("#");
  const namePart = hashIndex === -1 ? input : input.slice(0, hashIndex);
  const tagPart = hashIndex === -1 ? "" : input.slice(hashIndex + 1);

  /** 粘贴「名字#1234」整串时自动拆分 */
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").trim();
    if (!text.includes("#")) return;
    e.preventDefault();
    const i = text.indexOf("#");
    setInput(`${text.slice(0, i).trim()}#${text.slice(i + 1).trim()}`);
  };

  const runQuery = async (query: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await desktopBridge.lookupSummonerMatches(query, account.prophetConfig.rankLookupEnabled);
      if (!res.ok || !res.slot) {
        setSlot(null);
        setError(res.message ?? "查询失败：客户端未连接或该玩家不可查");
        return;
      }
      setSlot(res.slot);
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!input.trim()) {
      pushToast({ tone: "warning", title: "请输入 名称#编号" });
      return;
    }
    void runQuery(input.trim());
  };

  const agg = slot ? aggregatePlayerScore(slot.matches, account.horseTiers) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SectionCard
        title="玩家查询"
        description="支持直接粘贴「名称#编号」自动拆分，结果仅作临时查询展示，不写入当前对局队伍。"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex h-9 w-full max-w-[420px] items-center rounded-[10px] border border-[var(--sg-hairline)] bg-[var(--sg-glass-bg-soft)] px-3 transition-colors focus-within:border-[var(--sg-blue)] focus-within:bg-[var(--sg-surface-elevated)]">
            <input
              aria-label="玩家名称"
              value={namePart}
              onChange={(e) => setInput(`${e.target.value}#${tagPart}`)}
              onPaste={onPaste}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
              }}
              placeholder="玩家名称"
              className="h-8 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--sg-ink-0)] outline-none placeholder:text-[var(--sg-ink-2)]"
            />
            <span className="mx-1.5 h-3.5 w-px shrink-0 bg-[var(--sg-divider)]" aria-hidden="true" />
            <span className="pr-1 text-[13px] text-[var(--sg-ink-2)]">#</span>
            <input
              aria-label="编号"
              value={tagPart}
              onChange={(e) => setInput(`${namePart}#${e.target.value.replace(/#/g, "")}`)}
              onPaste={onPaste}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
              }}
              placeholder="编号"
              className="h-8 w-[96px] shrink-0 bg-transparent text-[13px] tabular-nums text-[var(--sg-ink-0)] outline-none placeholder:text-[var(--sg-ink-2)]"
            />
          </div>
          <Button size="sm" variant="primary" disabled={busy} onClick={submit}>
            <Search className="h-3.5 w-3.5" /> {busy ? "查询中…" : "查询"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || !clientStatus.puuid}
            onClick={() => {
              setInput(
                clientStatus.summonerName
                  ? `${clientStatus.summonerName}${clientStatus.summonerTag ? `#${clientStatus.summonerTag}` : ""}`
                  : "",
              );
              void runQuery("");
            }}
          >
            查我自己
          </Button>
        </div>
        {error ? (
          <p className="mt-2 rounded-[8px] bg-[var(--sg-danger-soft)] px-3 py-2 text-[12px] text-[var(--sg-danger)]">
            {error}
          </p>
        ) : null}
      </SectionCard>

      {slot && agg ? (
        <>
          <SectionCard title="查询结果">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ChampionAvatar champRef={slot.matches[0]?.championId ?? 103} size="md" />
                <div>
                  <div className="text-[15px] font-semibold text-[var(--sg-ink-0)]">{slot.displayName}</div>
                  <div className="text-[12px] text-[var(--sg-ink-2)]">
                    {formatRankTier(slot.rankTier)} · 近 {slot.matches.length} 场
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-5 text-[12px]">
                <div>
                  <div className="text-[var(--sg-ink-2)]">综合评分</div>
                  <div className="text-[16px] font-semibold tabular-nums text-[var(--sg-ink-0)]">
                    {agg.adjustedScore}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--sg-ink-2)]">胜率</div>
                  <div className="text-[16px] font-semibold tabular-nums text-[var(--sg-ink-0)]">
                    {agg.winRate}%
                  </div>
                </div>
                <div>
                  <div className="text-[var(--sg-ink-2)]">均 KDA</div>
                  <div className="text-[16px] font-semibold tabular-nums text-[var(--sg-ink-0)]">
                    {agg.kdaRatio.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--sg-ink-2)]">评级</div>
                  <div className="text-[13px] font-medium text-[var(--sg-ink-0)]">{agg.tier.label}</div>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard className="flex min-h-0 flex-1 flex-col" title="近期对局">
            <div className="sg-scroll min-h-0 flex-1 overflow-y-auto">
              <div className="space-y-1">
                {slot.matches.slice(0, 20).map((m) => (
                  <div
                    key={`${m.championId}-${m.playedAt ?? m.durationSec}-${m.kills}-${m.deaths}`}
                    className="flex items-center gap-3 rounded-[6px] px-2 py-1.5 text-[12px] hover:bg-[var(--sg-row-hover)]"
                  >
                    <span
                      className={
                        m.win
                          ? "h-4 w-[2px] shrink-0 rounded bg-[var(--sg-danger)]"
                          : "h-4 w-[2px] shrink-0 rounded bg-[var(--sg-success)]"
                      }
                    />
                    <ChampionAvatar champRef={m.championId} size="xs" />
                    <span className="w-[92px] shrink-0 truncate text-[var(--sg-ink-1)]">{m.championName}</span>
                    <span className="w-[120px] shrink-0 truncate text-[var(--sg-ink-2)]">{modeLabel(m.mode)}</span>
                    <span className="w-[86px] shrink-0 tabular-nums text-[var(--sg-ink-0)]">
                      {m.kills}/{m.deaths}/{m.assists}
                    </span>
                    <span className="w-[56px] shrink-0 text-right tabular-nums text-[var(--sg-ink-2)]">
                      {Math.round(m.durationSec / 60)} 分
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </SectionCard>
        </>
      ) : !error ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <EmptyState
            title="查询某个玩家"
            description="输入「名称#编号」后回车；结果只在下方展示，不会写入对局队伍。未连接客户端时只能查本机缓存。"
          />
        </div>
      ) : null}
    </div>
  );
};
