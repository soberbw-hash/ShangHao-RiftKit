/**
 * 海斗模式选人增强面板。
 *
 * 数据来源只有两处：LCU 官方 /lol-champ-select/v1/session 的选人快照，
 * 以及已抓取到本地的虎牙海斗公开数据。锁英雄/抢备战席都走 LCU 命令，
 * 不模拟键鼠、不改游戏文件。
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Crosshair, RotateCw, Sparkles } from "lucide-react";
import { ChampionAvatar } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { getHaidouHeroRank, haidouHeroTier, mayhem } from "@/data/haidouData";
import { Button, IconButton, StatusPill, Switch } from "@/design-system/components";
import {
  formatBalanceAdjustment,
  recentFormForDraftCard,
  recommendDraftPick,
  sortDraftCandidates,
} from "@/features/prophet/draftAssist";
import {
  desktopBridge,
  isTauriRuntime,
  type DraftChampionCard,
  type DraftSnapshot,
} from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";
import type { MatchParticipantStats } from "@/types/domain";

const QUICK_GRAB_KEY = "riftkit-draft-quick-grab-v1";
const POLL_MS = 2000;

const EMPTY_DRAFT: DraftSnapshot = {
  active: false,
  gameId: null,
  queueId: null,
  candidates: [],
  alliedTeam: [],
  enemyTeam: [],
  bench: [],
  myPickActionId: null,
  myBanActionId: null,
};

function championName(championId: number): string {
  return CHAMPIONS_DB.find((c) => c.id === championId)?.name ?? `英雄 #${championId}`;
}

function rankText(championId: number): string {
  const rank = getHaidouHeroRank(championId);
  if (!rank) return "暂无海斗资料";
  const change = rank.rankChange > 0 ? ` ↑${rank.rankChange}` : rank.rankChange < 0 ? ` ↓${Math.abs(rank.rankChange)}` : "";
  return `第 ${rank.rank} / ${rank.total}${change}`;
}

function winRateText(championId: number): string {
  const rank = getHaidouHeroRank(championId);
  return rank ? `${rank.winRate.toFixed(1)}%` : "--";
}

/** compact：悬浮窗里更紧凑，主界面保留卡片留白 */
export const DraftAssistPanel = ({ compact = false }: { compact?: boolean }) => {
  const [draft, setDraft] = useState<DraftSnapshot>(EMPTY_DRAFT);
  const [selfMatches, setSelfMatches] = useState<MatchParticipantStats[]>([]);
  const [busyChampionId, setBusyChampionId] = useState<number | null>(null);
  const [quickGrab, setQuickGrab] = useState(() => {
    try {
      return localStorage.getItem(QUICK_GRAB_KEY) === "1";
    } catch {
      return false;
    }
  });

  const clientStatus = useAppStore((s) => s.clientStatus);
  const lobbySlots = useAppStore((s) => s.liveLobbySlots);
  const pushToast = useAppStore((s) => s.pushToast);

  const refreshDraft = useCallback(async () => {
    setDraft(await desktopBridge.getDraftSnapshot());
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let alive = true;
    void refreshDraft().catch(() => {
      if (alive) setDraft(EMPTY_DRAFT);
    });
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void refreshDraft().catch(() => {});
    }, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [refreshDraft]);

  useEffect(() => {
    let alive = true;
    const puuid = clientStatus.puuid;
    if (!puuid || !isTauriRuntime()) {
      setSelfMatches([]);
      return;
    }
    void desktopBridge
      .getCachedMatches(puuid, clientStatus.region ?? "CN", 30)
      .then((rows) => {
        if (alive) setSelfMatches(rows);
      })
      .catch(() => {
        if (alive) setSelfMatches([]);
      });
    return () => {
      alive = false;
    };
  }, [clientStatus.puuid, clientStatus.region]);

  const candidates = useMemo(() => sortDraftCandidates(draft.candidates), [draft.candidates]);
  const recommendedId = useMemo(() => recommendDraftPick(candidates), [candidates]);
  const modeLabel = draft.queueId === 450 || draft.queueId === 2400 ? "海克斯大乱斗" : "选人阶段";

  const toggleQuickGrab = (next: boolean) => {
    setQuickGrab(next);
    try {
      localStorage.setItem(QUICK_GRAB_KEY, next ? "1" : "0");
    } catch {
      // 存储不可用时仍保留本次会话内的开关状态
    }
  };

  const lockChampion = async (championId: number, bench = false) => {
    if (busyChampionId !== null || championId <= 0) return;
    setBusyChampionId(championId);
    try {
      const res = bench ? await desktopBridge.grabAramBenchChampion(championId) : await desktopBridge.lockInChampion(championId);
      pushToast({
        tone: res.ok ? "success" : "warning",
        title: res.ok ? `${bench ? "已换入" : "已锁定"} ${championName(championId)}` : bench ? "换人失败" : "锁定失败",
        detail: res.message,
      });
      await refreshDraft();
    } finally {
      setBusyChampionId(null);
    }
  };

  const renderStatLine = (card: DraftChampionCard) => {
    const balance = formatBalanceAdjustment(card.championId);
    const form = recentFormForDraftCard(card, lobbySlots, selfMatches);
    return (
      <>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] tabular-nums text-[var(--sg-ink-2)]">
          <span>模式胜率 {winRateText(card.championId)}</span>
          <span>{rankText(card.championId)}</span>
          <span>{form.text}</span>
        </div>
        {balance ? (
          <div className="mt-0.5 truncate text-[10px] text-[var(--sg-blue-deep)]" title={balance}>
            平衡调整 {balance}
          </div>
        ) : null}
      </>
    );
  };

  const [section, setSection] = useState<"候选" | "我方" | "备战">("候选");
  const [page, setPage] = useState(0);
  if (compact) {
    const list = section === "候选" ? candidates : section === "我方" ? draft.alliedTeam : draft.bench;
    const pages = Math.max(1, Math.ceil(list.length / 8));
    const start = (page % pages) * 8;
    return <div className="flex flex-col gap-2 text-xs">
      <div className="rift-stat">
        <span>{draft.active ? modeLabel : "等待进入选人"}</span>
        <button onClick={() => toggleQuickGrab(!quickGrab)} aria-pressed={quickGrab}>快速抢选 · {quickGrab ? "开" : "关"}</button>
      </div>
      <div className="flex gap-1">
        {(["候选","我方","备战"] as const).map((s,i) =>
          <button key={s} className="rift-filter" aria-pressed={s === section} onClick={() => { setSection(s); setPage(0); }}>{s} {[candidates,draft.alliedTeam,draft.bench][i].length}</button>)}
        <button aria-label="刷新选人" onClick={() => void refreshDraft()}><RotateCw size={14} /></button>
      </div>
      {list.length === 0 && <div className="rounded-lg bg-[var(--sg-fill-1)] p-4 text-center text-[var(--sg-ink-1)]">
        {draft.active ? "暂无" + section + "英雄" : "选人时自动显示英雄胜率、强度和推荐玩法"}
      </div>}
      <div className="rift-grid">
        {list.slice(start, start + 8).map((card) => {
          const id = card.championId;
          const sample = mayhem(id);
          const action = section === "候选" ? "锁定" : section === "备战" && quickGrab ? "抢选" : "";
          return <button key={id+"-"+card.cellId} className="rift-chip" data-best={id === recommendedId}
            disabled={!action || busyChampionId !== null || id <= 0 || (section === "候选" && card.locked)}
            onClick={() => void lockChampion(id, section === "备战")}
            title={[action + championName(id),card.displayName,sample?.route,rankText(id),formatBalanceAdjustment(id)].filter(Boolean).join(" · ")}>
            <ChampionAvatar champRef={id} name={championName(id)} size="xs" />
            <span className="min-w-0">
              <b className="block truncate">{championName(id)}</b>
              {sample && <span className="block text-[11px]">{haidouHeroTier(sample.win)} · {sample.win}%</span>}
              <span className="block truncate text-[10px] text-[var(--sg-ink-2)]">{sample?.route}</span>
            </span>
          </button>;
        })}
      </div>
      {pages > 1 && <button onClick={() => setPage((page + 1) % pages)}>{page % pages + 1} / {pages} · 下一页</button>}
      {list.length > 0 && <div className="text-center text-[var(--sg-ink-2)]">{section === "候选" ? "点击卡片锁定英雄" : section === "备战" ? quickGrab ? "点击卡片抢选" : "开启快速抢选后可点击抢选" : "我方阵容 · 海斗胜率"}</div>}
    </div>;
  }

  return (
    <div
      className={`flex min-h-0 flex-col gap-2 ${
        compact ? "" : "rounded-[12px] bg-[var(--sg-fill-1)] p-3"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
          <span className="text-[12px] font-semibold text-[var(--sg-ink-0)]">海斗选人助手</span>
          <StatusPill tone={draft.active ? "success" : "neutral"} dot>
            {draft.active ? modeLabel : "未进入选人"}
          </StatusPill>
        </div>
        <div className="flex items-center gap-2">
          {draft.active ? (
            <IconButton
              size="sm"
              title="刷新选人快照"
              aria-label="刷新选人快照"
              onClick={() => void refreshDraft()}
            >
              <RotateCw className="h-3.5 w-3.5" />
            </IconButton>
          ) : null}
          <span className="text-[11px] text-[var(--sg-ink-1)]">快速抢英雄</span>
          <Switch
            checked={quickGrab}
            onChange={toggleQuickGrab}
            ariaLabel="快速抢英雄"
          />
        </div>
      </div>

      {!draft.active ? (
        <div className="rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3 py-6 text-center">
          <div className="text-[12px] font-medium text-[var(--sg-ink-1)]">进入选人后自动读取候选与备战席</div>
          <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">
            没有选人会话时不显示任何示例数据。
          </div>
        </div>
      ) : (
        <div className="sg-scroll flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
          <div>
            <div className="mb-1.5 flex items-center justify-between px-0.5">
              <span className="text-[11px] font-semibold text-[var(--sg-ink-1)]">
                候选英雄 · 按模式胜率排序
              </span>
              <span className="text-[10px] text-[var(--sg-ink-2)]">点击卡片提交锁定</span>
            </div>
            {candidates.length === 0 ? (
              <div className="rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3 py-4 text-center text-[11px] text-[var(--sg-ink-2)]">
                当前没有可抢选的候选英雄
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5 xl:grid-cols-3">
                {candidates.map((card) => {
                  const isRecommended = card.championId === recommendedId;
                  const isBusy = busyChampionId === card.championId;
                  return (
                    <button
                      key={`${card.championId}-${card.cellId}`}
                      type="button"
                      disabled={busyChampionId !== null || card.championId <= 0 || card.locked}
                      onClick={() => void lockChampion(card.championId)}
                      title="点击提交锁定；轮到你选人时生效"
                      className={`min-w-0 rounded-[10px] border p-2 text-left transition ${
                        isRecommended
                          ? "border-[var(--sg-blue)] bg-[var(--sg-blue-soft)]"
                          : "border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] hover:border-[var(--sg-blue)]"
                      } disabled:cursor-not-allowed disabled:opacity-55`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <ChampionAvatar
                          champRef={card.championId}
                          name={championName(card.championId)}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-[11px] font-semibold text-[var(--sg-ink-0)]">
                              {championName(card.championId)}
                            </span>
                            {isRecommended ? (
                              <span className="shrink-0 rounded-[5px] bg-[var(--sg-blue)] px-1 text-[9px] font-bold text-white">
                                首选
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] font-semibold tabular-nums text-[var(--sg-blue-deep)]">
                            {winRateText(card.championId)}
                          </div>
                        </div>
                        {isBusy ? <Crosshair className="h-3 w-3 animate-pulse text-[var(--sg-blue)]" /> : null}
                      </div>
                      <div className="mt-1">{renderStatLine(card)}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="mb-1.5 px-0.5 text-[11px] font-semibold text-[var(--sg-ink-1)]">
              队友栏 · 胜率与近期战绩
            </div>
            {draft.alliedTeam.length === 0 ? (
              <div className="rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3 py-3 text-center text-[11px] text-[var(--sg-ink-2)]">
                队友尚未进入选人栏
              </div>
            ) : (
              <div className="space-y-1">
                {draft.alliedTeam.map((card) => (
                  <div
                    key={`ally-${card.cellId}-${card.championId}`}
                    className="flex min-w-0 items-center gap-2 rounded-[9px] bg-[var(--sg-glass-bg-soft)] px-2 py-1.5"
                  >
                    <ChampionAvatar
                      champRef={card.championId}
                      name={championName(card.championId)}
                      size="xs"
                      teamBorder="blue"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-medium text-[var(--sg-ink-0)]">
                        {card.displayName || championName(card.championId)}
                        {card.isSelf ? "（我）" : ""}
                        {card.championId > 0 ? ` · ${championName(card.championId)}` : ""}
                      </div>
                      <div className="mt-0.5">{renderStatLine(card)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between px-0.5">
              <span className="text-[11px] font-semibold text-[var(--sg-ink-1)]">
                备战席 · 胜率与近期战绩
              </span>
              <span className="text-[10px] text-[var(--sg-ink-2)]">
                {quickGrab ? "点击头像即可抢选" : "开启快速抢英雄后可抢选"}
              </span>
            </div>
            {draft.bench.length === 0 ? (
              <div className="rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3 py-3 text-center text-[11px] text-[var(--sg-ink-2)]">
                备战席为空
              </div>
            ) : (
              <div className="space-y-1">
                {draft.bench.map((card) => {
                  const avatar = (
                    <ChampionAvatar
                      champRef={card.championId}
                      name={championName(card.championId)}
                      size="sm"
                    />
                  );
                  return (
                    <div
                      key={`bench-${card.championId}-${card.cellId}`}
                      className="flex min-w-0 items-center gap-2 rounded-[9px] bg-[var(--sg-glass-bg-soft)] px-2 py-1.5"
                    >
                      {quickGrab ? (
                        <button
                          type="button"
                          disabled={busyChampionId !== null || card.championId <= 0}
                          onClick={() => void lockChampion(card.championId, true)}
                          title={`抢选 ${championName(card.championId)}`}
                          className="shrink-0 rounded-full ring-1 ring-[var(--sg-blue)] transition hover:ring-2 disabled:opacity-50"
                        >
                          {avatar}
                        </button>
                      ) : (
                        avatar
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-medium text-[var(--sg-ink-0)]">
                          {championName(card.championId)}
                        </div>
                        <div className="mt-0.5">{renderStatLine(card)}</div>
                      </div>
                      {quickGrab ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyChampionId !== null || card.championId <= 0}
                          onClick={() => void lockChampion(card.championId, true)}
                        >
                          抢选
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
