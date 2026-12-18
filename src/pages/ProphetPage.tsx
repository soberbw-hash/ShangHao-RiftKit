import { useEffect, useMemo, useState } from "react";
import { isFeatureEnabled } from "@/features/registry/featureState";
import { FolderSearch, PowerOff, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import {
  Button,
  EmptyState,
  FloatingHoverCard,
  IconButton,
  Input,
  type PointerPoint,
  SectionCard,
  StatusPill,
} from "@/design-system/components";
import { OnboardingGuide } from "@/components/OnboardingGuide";
import { AugmentCrest, ChampionAvatar } from "@/components/LoLAssets";
import { insightText } from "@/data/haidouData";
import { GameText } from "@/features/augments/BuildLab";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { buildTidyLobbyReport, type ComputedScoutSlot } from "@/features/prophet/chatReportFormatter";
import { DamageMixBar } from "@/features/prophet/DamageMixBar";
import { MatchHeaderBar } from "@/features/prophet/MatchHeaderBar";
import { PlayerDetailDrawer } from "@/features/prophet/PlayerDetailDrawer";
import { applyPremadeAnnotations } from "@/features/prophet/premadeDetector";
import { reconcileInGameSlots } from "@/features/prophet/liveRoster";
import { TeamSideColumn } from "@/features/prophet/TeamSideColumn";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const ACTIVE_LOBBY_PHASES = new Set(["champ-select", "loading", "in-game", "post-game"]);

function emptyLobbyHeadline(phase: string): string {
  switch (phase) {
    case "post-game":
      return "本局已结束 · 等待下一把开局";
    case "champ-select":
    case "loading":
    case "in-game":
      return "正在读取队伍数据";
    case "matchmaking":
      return "正在匹配中 · 进入选人后自动显示双方阵容";
    default:
      return "进入选人后自动显示双方阵容";
  }
}



export const ProphetPage = () => {
  const session = useAppStore(s=>s.slotsSessionId);
  const [selected, select] = useState<{id:string; player:string; session:string|null} | null>(null);
  const selectedSlotId = selected?.session === session ? selected.id : null;
  const [pathDraft, setPathDraft] = useState("");
  /** 对局中实时公开数据：用于补全 LCU gameflow 偶尔缺少的敌方玩家，保证 5v5 十人都在 */
  const [liveGameRaw, setLiveGameRaw] = useState<unknown>(null);
  const [augHover, setAugHover] = useState<{
    name: string;
    tier: string;
    grade?: string;
    winRate?: number;
    description: string;
    insight: string;
    rect: { left: number; top: number; bottom: number };
    pointer: PointerPoint;
  } | null>(null);

  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const customClientPath = useAppStore((s) => s.customClientPath);
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const refreshLiveLobbyScout = useAppStore((s) => s.refreshLiveLobbyScout);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const navigate = useAppStore((s) => s.navigate);
  const upsertPlayerNote = useAppStore((s) => s.upsertPlayerNote);
  const pushToast = useAppStore((s) => s.pushToast);

  const isProphetEnabled = isFeatureEnabled(account, "prophet.panel");
  const isRealLobbyActive = ACTIVE_LOBBY_PHASES.has(clientStatus.phase);

  // 查询结果已移到「战绩 → 玩家查询」，对局页只展示当前真实对局
  const rawSlots: LobbySlotAnalysis[] = isRealLobbyActive ? liveLobbySlots : [];

  const activeChampId =
    clientStatus.currentChampionId && clientStatus.currentChampionId > 0
      ? clientStatus.currentChampionId
      : (rawSlots.find((s) => s.slotId && s.championId > 0)?.championId ?? 103);
  const heroAugRec = useMemo(
    () =>
      recommendAugmentsForChampion(
        activeChampId,
        clientStatus.currentQueueId === 1700 ? "斗魂竞技场" : "海克斯大乱斗",
      ),
    [activeChampId, clientStatus.currentQueueId],
  );

  const hostMemberNames = useMemo(
    () => (hostContext.connected ? hostContext.members.map((m) => m.nickname) : []),
    [hostContext.connected, hostContext.members],
  );

  useEffect(() => {
    if (clientStatus.phase !== "in-game") {
      setLiveGameRaw(null);
      return;
    }
    let alive = true;
    const load = () => {
      void desktopBridge
        .liveGameData()
        .then((raw) => {
          if (alive && raw) setLiveGameRaw(raw);
        })
        .catch(() => {});
    };
    load();
    const timer = window.setInterval(load, 1200);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [clientStatus.phase]);

  const baseSlots = useMemo(
    () => applyPremadeAnnotations(rawSlots, hostMemberNames),
    [hostMemberNames, rawSlots],
  );
  const sourceSlots = useMemo(
    () => (liveGameRaw ? reconcileInGameSlots(baseSlots, liveGameRaw) : baseSlots),
    [baseSlots, liveGameRaw],
  );

  const computedSlots = useMemo<ComputedScoutSlot[]>(() => {
    return sourceSlots
      .map((slot) => ({
        slot,
        agg: aggregateScoutScore(
          selectQueueMatches(slot.matches, clientStatus.currentQueueId),
          account.horseTiers,
        ),
      }))
      // 固定按楼层从低到高排序（1楼 → 5楼）
      .sort((a, b) => a.slot.floorIndex - b.slot.floorIndex);
  }, [account.horseTiers, clientStatus.currentQueueId, sourceSlots]);

  const blueSlots = computedSlots.filter((x) => x.slot.team === "blue");
  const redSlots = computedSlots.filter((x) => x.slot.team === "red");
  const selectedItem = computedSlots.find((x) => x.slot.slotId === selectedSlotId && (x.slot.puuid || x.slot.displayName) === selected?.player) ?? null;

  const copyTidyReport = () => {
    const lines = buildTidyLobbyReport(computedSlots, {
      allowedTierIds: new Set(account.prophetConfig.sendTierIds),
      includeSelf: account.prophetConfig.includeSelfHorse,
      teamScope: "all",
      format: account.prophetConfig.lobbyReportFormat,
      queueId: clientStatus.currentQueueId,
    });
    if (lines.length === 0) {
      pushToast({ tone: "warning", title: "当前没有符合已勾选档位的玩家可生成简报" });
      return;
    }
    void navigator.clipboard?.writeText(lines.join("\n"));
    pushToast({
      tone: "success",
      title: "已复制整齐格式战力简报",
      detail: `共 ${lines.length - 1} 名召唤师`,
    });
  };

  const sendLobbySummary = async () => {
    const selfTeam = computedSlots.find((s) => s.slot.isSelf)?.slot.team === "red" ? "red" : "blue";
    const lines = buildTidyLobbyReport(computedSlots, {
      allowedTierIds: new Set(account.prophetConfig.sendTierIds),
      includeSelf: account.prophetConfig.includeSelfHorse,
      teamScope: selfTeam,
      format: account.prophetConfig.lobbyReportFormat,
      queueId: clientStatus.currentQueueId,
    });
    if (lines.length === 0) {
      pushToast({ tone: "warning", title: "没有符合勾选档位的己方战绩摘要可发送" });
      return;
    }
    if (!isRealLobbyActive || clientStatus.phase !== "champ-select") {
      void navigator.clipboard?.writeText(lines.join("\n"));
      pushToast({
        tone: "info",
        title: "当前不在英雄选择阶段，已复制战报到剪贴板",
        detail: "进入选人界面后才能发送到选人聊天室；选人时可再点「发到选人聊天」",
      });
      return;
    }
    const res = await desktopBridge.sendLcuLobbyChat(lines);
    pushToast({
      tone: res.ok ? "success" : "warning",
      title: res.ok ? "已发送战报至选人聊天室" : "选人聊天发送提示",
      detail: res.message,
    });
  };

  const clientLabel = clientStatus.summonerName
    ? `${clientStatus.summonerName}${clientStatus.summonerTag ? ` #${clientStatus.summonerTag}` : ""}`
    : clientStatus.phase === "login"
      ? "客户端已启动（未登录）"
      : clientStatus.needAdmin
        ? "客户端运行中（等待读取）"
        : clientStatus.installPath
          ? "客户端待机（未登录或未启动游戏）"
          : "未识别游戏安装目录";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {clientStatus.phase === "not-installed" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[12px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
          <FolderSearch className="h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
          <span className="text-[12px] text-[var(--sg-ink-1)]">国服装在自定义盘符？指定目录：</span>
          <Input
            value={pathDraft || customClientPath}
            onChange={(e) => setPathDraft(e.target.value)}
            placeholder="例如 D:\WeGameApps\英雄联盟"
            className="h-8 min-w-[220px] flex-1 text-[12px]"
          />
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setCustomClientPath(pathDraft.trim());
              void refreshClientStatus();
            }}
          >
            应用
          </Button>
        </div>
      ) : null}

      <OnboardingGuide />

      <SectionCard
        className={`flex min-h-[240px] flex-col ${
          isProphetEnabled && sourceSlots.length > 0 ? "shrink-0" : "flex-1"
        }`}
        title="战局洞察"
        headerAction={
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full bg-[var(--sg-fill-1)] px-2.5 py-1">
              <span
                className={
                  clientStatus.summonerName
                    ? "h-2 w-2 shrink-0 rounded-full bg-[var(--sg-success)]"
                    : clientStatus.needAdmin
                      ? "h-2 w-2 shrink-0 rounded-full bg-[var(--sg-warning)]"
                      : "h-2 w-2 shrink-0 rounded-full bg-[var(--sg-ink-2)]"
                }
              />
              <span className="max-w-[200px] truncate text-[12px] font-medium text-[var(--sg-ink-0)]">
                {clientLabel}
              </span>
              <span className="hidden text-[11px] text-[var(--sg-ink-2)] sm:inline">
                · {clientStatus.region}
              </span>
            </div>
            {clientStatus.needAdmin ? (
              <span className="text-[11px] text-[var(--sg-ink-2)]">等待可读</span>
            ) : null}
            <IconButton
              size="sm"
              title="重新探测客户端"
              aria-label="重新探测客户端"
              onClick={() => {
                void refreshClientStatus();
                pushToast({ tone: "info", title: "已重新探测本地客户端" });
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        }
      >
        {!isProphetEnabled ? (
          <div className="mt-3">
            <EmptyState
              icon={<PowerOff className="h-5 w-5" />}
              title="战局洞察已关闭"
              description="可在「设置 → 功能总览」重新开启战局洞察。"
            />
          </div>
        ) : sourceSlots.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center">
            <ShieldCheck className="h-4 w-4 text-[var(--sg-ink-2)]" />
            <div className="text-[13px] font-medium text-[var(--sg-ink-1)]">
              {emptyLobbyHeadline(clientStatus.phase)}
            </div>
            {/* 未连接时给两条真实可用的出口，而不是留一大片空白 */}
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => navigate("matches")}>
                查看我的战绩
              </Button>
              <Button size="sm" variant="ghost" onClick={() => navigate("guides")}>
                去攻略看看
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2">
            <MatchHeaderBar
              isRealLobbyActive={isRealLobbyActive}
              canSendLobbyChat={clientStatus.phase === "champ-select"}
              onCopySummary={copyTidyReport}
              onSendLobbySummary={sendLobbySummary}
              onToggleOverlay={() => {
                void (async () => {
                  const res = await desktopBridge.toggleOverlayWindow();
                  pushToast({ tone: res.ok ? "info" : "warning", title: res.message });
                })();
              }}
              onRefresh={() => {
                void refreshLiveLobbyScout();
                pushToast({ tone: "info", title: "已刷新对局快照" });
              }}
            />
            <DamageMixBar
              blueSlots={sourceSlots.filter((s) => s.team === "blue")}
              redSlots={sourceSlots.filter((s) => s.team === "red")}
            />

            {/* 当前锁定英雄 · 海克斯即时推荐 */}
            <div className="rounded-[10px] bg-[var(--sg-fill-1)] px-2.5 py-1.5">
              <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
                <div className="flex shrink-0 items-center gap-2">
                  <ChampionAvatar
                    champRef={heroAugRec.champion.id}
                    name={heroAugRec.champion.name}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--sg-ink-0)]">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
                      <span className="truncate">{heroAugRec.champion.name} · 推荐海克斯强化</span>
                    </div>
                    {heroAugRec.haidouBacked ? (
                      <div className="mt-0.5 text-[11px] tabular-nums text-[var(--sg-blue-deep)]">
                        海斗数据 · 胜率 {heroAugRec.haidouWinRate?.toFixed(1) ?? "--"}%
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="grid min-w-0 flex-1 grid-cols-2 gap-1 sm:grid-cols-4">
                  {[...heroAugRec.prismatic.slice(0, 2), ...heroAugRec.gold.slice(0, 2)].map((aug) => (
                    <div
                      key={aug.id}
                      onMouseEnter={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        setAugHover({
                          name: aug.name,
                          tier: aug.tier,
                          grade: "haidouGrade" in aug ? aug.haidouGrade : undefined,
                          winRate: "haidouWinRate" in aug ? aug.haidouWinRate : undefined,
                          description: aug.description,
                          insight: insightText(heroAugRec.champion.id, aug.name),
                          rect: { left: r.left, top: r.top, bottom: r.bottom },
                          pointer: { x: e.clientX, y: e.clientY },
                        });
                      }}
                      onMouseMove={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        setAugHover((prev) =>
                          prev && prev.name === aug.name
                            ? {
                                ...prev,
                                rect: { left: r.left, top: r.top, bottom: r.bottom },
                                pointer: { x: e.clientX, y: e.clientY },
                              }
                            : prev,
                        );
                      }}
                      onMouseLeave={() => setAugHover(null)}
                      className="flex min-w-0 cursor-default items-center gap-1.5 rounded-[8px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-1.5 py-1 text-[11px] transition-colors hover:border-[var(--sg-blue)]/40"
                    >
                      <AugmentCrest
                        augmentId={aug.id}
                        name={aug.name}
                        tier={aug.tier}
                        iconUrl={aug.iconUrl}
                        cdnFallbackUrl={aug.cdnFallbackUrl}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate font-semibold leading-tight text-[var(--sg-ink-0)]">{aug.name}</span>
                          {"haidouGrade" in aug && aug.haidouGrade ? (
                            <span
                              className={
                                "shrink-0 rounded-[5px] px-1 text-[10px] font-bold " +
                                (aug.haidouGrade === "S"
                                  ? "bg-[var(--sg-danger-soft)] text-[var(--sg-danger)]"
                                  : aug.haidouGrade === "A"
                                    ? "bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]"
                                    : "bg-[var(--sg-fill-2)] text-[var(--sg-ink-1)]")
                              }
                              title={"海斗胜率 " + aug.haidouWinRate?.toFixed(2) + "%"}
                            >
                              {aug.haidouGrade}
                            </span>
                          ) : null}
                        </div>
                        <StatusPill tone={aug.tier === "棱彩" ? "danger" : "warning"}>{aug.tier}</StatusPill>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
              <TeamSideColumn
                team="blue"
                items={blueSlots}
                playerNotes={account.playerNotes}
                selectedSlotId={selectedSlotId}
                onSelectSlot={(it) => select({id:it.slot.slotId,player:it.slot.puuid || it.slot.displayName,session})}
              />
              <TeamSideColumn
                team="red"
                items={redSlots}
                playerNotes={account.playerNotes}
                selectedSlotId={selectedSlotId}
                onSelectSlot={(it) => select({id:it.slot.slotId,player:it.slot.puuid || it.slot.displayName,session})}
              />
            </div>
          </div>
        )}
      </SectionCard>



      {augHover ? (
        <FloatingHoverCard rect={augHover.rect} pointer={augHover.pointer} width={330}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[var(--sg-ink-0)]">{augHover.name}</span>
            <div className="flex items-center gap-1">
              {augHover.grade ? (
                <StatusPill tone={augHover.grade === "S" ? "danger" : augHover.grade === "A" ? "warning" : "neutral"}>
                  {augHover.grade}{augHover.winRate !== undefined ? ` · ${augHover.winRate.toFixed(1)}%` : ""}
                </StatusPill>
              ) : null}
              <StatusPill tone={augHover.tier === "棱彩" ? "danger" : "warning"}>{augHover.tier}</StatusPill>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--sg-ink-1)]">
            <GameText text={augHover.description} />
          </p>
          {augHover.insight ? (
            <p className="mt-1.5 whitespace-pre-line border-t border-[var(--sg-divider)] pt-1.5 text-[11px] leading-relaxed text-[var(--sg-ink-2)]">
              {augHover.insight}
            </p>
          ) : null}
        </FloatingHoverCard>
      ) : null}

      {selectedItem ? (
        <PlayerDetailDrawer
          key={selectedItem.slot.puuid || selectedItem.slot.slotId}
          item={selectedItem}
          existingNote={account.playerNotes[selectedItem.slot.displayName]}
          onSaveNote={(playerKey, alias, tag) => {
            void upsertPlayerNote(playerKey, alias.trim() || tag, [tag], tag === "大腿");
            pushToast({ tone: "success", title: `已标记为「${tag}」并写入本地数据库`, detail: playerKey });
          }}
          onClose={() => select(null)}
        />
      ) : null}
    </div>
  );
};
