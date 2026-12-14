import { useMemo, useState } from "react";
import { isFeatureEnabled } from "@/features/registry/featureState";
import { FolderSearch, PanelLeft, PowerOff, RefreshCw, ShieldCheck, Sparkles, Users } from "lucide-react";
import {
  Button,
  EmptyState,
  IconButton,
  Input,
  SectionCard,
  StatusPill,
} from "@/design-system/components";
import { OnboardingGuide } from "@/components/OnboardingGuide";
import { AugmentCrest, ChampionAvatar } from "@/components/LoLAssets";
import { getChampionDisplayName } from "@/data/lolAssets";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { buildTidyLobbyReport, type ComputedScoutSlot } from "@/features/prophet/chatReportFormatter";
import { DamageMixBar } from "@/features/prophet/DamageMixBar";
import { DraftAssistPanel } from "@/features/prophet/DraftAssistPanel";
import { MatchHeaderBar } from "@/features/prophet/MatchHeaderBar";
import { PlayerDetailDrawer } from "@/features/prophet/PlayerDetailDrawer";
import { applyPremadeAnnotations } from "@/features/prophet/premadeDetector";
import { TeamSideColumn } from "@/features/prophet/TeamSideColumn";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import { aggregateScoutScore } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const ACTIVE_LOBBY_PHASES = new Set(["champ-select", "loading", "in-game", "post-game"]);



export const ProphetPage = () => {
  const [teamTab, setTeamTab] = useState<"all" | "blue" | "red">("all");
  const [sortByScore, setSortByScore] = useState(true);
  const session = useAppStore(s=>s.slotsSessionId);
  const [selected, select] = useState<{id:string; player:string; session:string|null} | null>(null);
  const selectedSlotId = selected?.session === session ? selected.id : null;
  const [pathDraft, setPathDraft] = useState("");

  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const friendsLive = useAppStore((s) => s.friendsLive);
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

  const sourceSlots = useMemo(
    () => applyPremadeAnnotations(rawSlots, hostMemberNames),
    [hostMemberNames, rawSlots],
  );

  const computedSlots = useMemo<ComputedScoutSlot[]>(() => {
    return sourceSlots
      .filter((s) => teamTab === "all" || s.team === teamTab)
      .map((slot) => ({
        slot,
        agg: aggregateScoutScore(slot.matches, account.horseTiers),
      }))
      .sort((a, b) =>
        sortByScore ? b.agg.adjustedScore - a.agg.adjustedScore : a.slot.floorIndex - b.slot.floorIndex,
      );
  }, [account.horseTiers, sortByScore, sourceSlots, teamTab]);

  const blueSlots = computedSlots.filter((x) => x.slot.team === "blue");
  const redSlots = computedSlots.filter((x) => x.slot.team === "red");
  const selectedItem = computedSlots.find((x) => x.slot.slotId === selectedSlotId && (x.slot.puuid || x.slot.displayName) === selected?.player) ?? null;

  const copyTidyReport = () => {
    const lines = buildTidyLobbyReport(computedSlots, {
      allowedTierIds: new Set(account.prophetConfig.sendTierIds),
      includeSelf: account.prophetConfig.includeSelfHorse,
      teamScope: teamTab,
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
    const lines = buildTidyLobbyReport(computedSlots, {
      allowedTierIds: new Set(account.prophetConfig.sendTierIds),
      includeSelf: account.prophetConfig.includeSelfHorse,
      teamScope: "blue",
    });
    if (lines.length === 0) {
      pushToast({ tone: "warning", title: "没有符合勾选档位的己方战绩摘要可发送" });
      return;
    }
    if (!isRealLobbyActive) {
      void navigator.clipboard?.writeText(lines.join("\n"));
      pushToast({
        tone: "info",
        title: "当前未在实机选人房间，已复制到剪贴板",
        detail: lines.slice(0, 2).join(" / "),
      });
      return;
    }
    const res = await desktopBridge.sendLcuLobbyChat(lines);
    pushToast({
      tone: res.ok ? "success" : "warning",
      title: res.ok ? "已发送整齐战报至选人聊天室" : "选人聊天发送提示",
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
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* 连接状态条：一行说清状态，未登录时不摆不可用的控件 */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={
              clientStatus.summonerName
                ? "h-2 w-2 shrink-0 rounded-full bg-[var(--sg-success)]"
                : clientStatus.needAdmin
                  ? "h-2 w-2 shrink-0 rounded-full bg-[var(--sg-warning)]"
                  : "h-2 w-2 shrink-0 rounded-full bg-[var(--sg-ink-2)]"
            }
          />
          <span className="truncate text-[12px] font-medium text-[var(--sg-ink-0)]">{clientLabel}</span>
          <span className="hidden truncate text-[11px] text-[var(--sg-ink-2)] sm:inline">
            · {clientStatus.region}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {clientStatus.needAdmin ? (
            // 不弹「以管理员重启」：那是让用户替程序解决权限问题。
            // 这里只说明状态，后台会静默重试，可读时自动连上。
            <span className="text-[11px] text-[var(--sg-ink-2)]">正在等待客户端可读取</span>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void (async () => {
                const res = await desktopBridge.toggleOverlayWindow(true);
                pushToast({ tone: res.ok ? "info" : "warning", title: res.message });
              })();
            }}
          >
            <PanelLeft className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 悬浮窗
          </Button>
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
      </div>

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

      {clientStatus.phase === "champ-select" ? <DraftAssistPanel /> : null}

      <SectionCard
        className={`flex min-h-[240px] flex-col ${
          isProphetEnabled && sourceSlots.length > 0 ? "shrink-0" : "flex-1"
        }`}
        title="战局洞察 · 5v5"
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
            <div>
              <div className="text-[13px] font-medium text-[var(--sg-ink-1)]">
                {isRealLobbyActive ? "正在读取队伍数据" : "进入选人后自动显示双方阵容"}
              </div>
              <p className="mt-1 text-[11px] text-[var(--sg-ink-2)]">没有数据时保持空白，不显示任何示例对局。</p>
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
              teamTab={teamTab}
              onTeamTabChange={setTeamTab}
              sortByScore={sortByScore}
              onToggleSort={() => setSortByScore((v) => !v)}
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
            <div className="rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-semibold">
                  <ChampionAvatar
                    champRef={heroAugRec.champion.id}
                    name={heroAugRec.champion.name}
                    size="xs"
                  />
                  <Sparkles className="h-3.5 w-3.5 text-[var(--sg-blue)]" />
                  <span>{heroAugRec.champion.name} · 推荐海克斯强化</span>
                  {heroAugRec.haidouBacked ? (
                    <span className="rounded-[6px] bg-[var(--sg-blue-soft)] px-1.5 py-0.5 text-[10px] text-[var(--sg-blue-deep)]">
                      海斗数据 · 胜率 {heroAugRec.haidouWinRate?.toFixed(1) ?? "--"}%
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[...heroAugRec.prismatic.slice(0, 2), ...heroAugRec.gold.slice(0, 2)].map((aug) => (
                    <div
                      key={aug.id}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2 py-1 text-[11px]"
                      title={aug.description}
                    >
                      <AugmentCrest
                        augmentId={aug.id}
                        name={aug.name}
                        tier={aug.tier}
                        iconUrl={aug.iconUrl}
                        cdnFallbackUrl={aug.cdnFallbackUrl}
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold leading-tight text-[var(--sg-ink-0)]">{aug.name}</span>
                          {"haidouGrade" in aug && aug.haidouGrade ? (
                            <span
                              className={
                                "rounded-[5px] px-1 text-[10px] font-bold " +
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

            {teamTab === "all" ? (
              <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2">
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
            ) : (
              <TeamSideColumn
                team={teamTab}
                items={computedSlots}
                playerNotes={account.playerNotes}
                selectedSlotId={selectedSlotId}
                onSelectSlot={(it) => select({id:it.slot.slotId,player:it.slot.puuid || it.slot.displayName,session})}
              />
            )}
          </div>
        )}
      </SectionCard>



      {friendsLive.length > 0 ? (
        // 不做成大卡片：这里只解决「现在谁能一起排、谁段位够带」，
        // 一条细栏＋头像胶囊就够，占版面反而挤掉真正的战局信息。
        <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg)] px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--sg-ink-2)]">
            <Users className="h-3.5 w-3.5" />
            在打 {friendsLive.length}
          </span>
          <span className="h-3 w-px bg-[var(--sg-glass-stroke)]" />
          {friendsLive.slice(0, 5).map((f) => (
            <span
              key={f.puuid}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sg-fill-1)] py-0.5 pl-0.5 pr-2.5"
              title={[
                f.championId ? getChampionDisplayName(f.championId) : "",
                f.queueLabel,
                f.gameStatus === "championSelect" ? "选人中，刚开" : "对局中",
                f.isObservable ? "可观战" : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              <ChampionAvatar champRef={f.championId ?? 0} name={f.name} size="xs" />
              <span className="max-w-[84px] truncate text-[11px] font-medium text-[var(--sg-ink-0)]">
                {f.name}
              </span>
              {f.rankLabel ? (
                <span className="shrink-0 text-[10px] text-[var(--sg-ink-2)]">{f.rankLabel}</span>
              ) : null}
              {f.queueLabel ? (
                <span className="shrink-0 text-[10px] text-[var(--sg-blue-deep)]">{f.queueLabel}</span>
              ) : null}
              {f.gameStatus === "championSelect" ? (
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sg-warning)]"
                  title="选人中：刚开一局，等的时间更长"
                />
              ) : null}
            </span>
          ))}
          {friendsLive.length > 5 ? (
            <span className="text-[10px] text-[var(--sg-ink-2)]">+{friendsLive.length - 5}</span>
          ) : null}
        </div>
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
