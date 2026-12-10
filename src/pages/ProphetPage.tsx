import { useMemo, useState, type ClipboardEvent } from "react";
import { isFeatureEnabled } from "@/features/registry/featureState";
import { FolderSearch, PanelLeft, PowerOff, RefreshCw, Search, ShieldAlert, ShieldCheck, Sparkles, Users } from "lucide-react";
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
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { buildTidyLobbyReport, type ComputedScoutSlot } from "@/features/prophet/chatReportFormatter";
import { DamageMixBar } from "@/features/prophet/DamageMixBar";
import { MatchHeaderBar } from "@/features/prophet/MatchHeaderBar";
import { PlayerDetailDrawer } from "@/features/prophet/PlayerDetailDrawer";
import { applyPremadeAnnotations } from "@/features/prophet/premadeDetector";
import { TeamSideColumn } from "@/features/prophet/TeamSideColumn";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const ACTIVE_LOBBY_PHASES = new Set(["champ-select", "loading", "in-game", "post-game"]);



export const ProphetPage = () => {
  const [teamTab, setTeamTab] = useState<"all" | "blue" | "red">("all");
  const [sortByScore, setSortByScore] = useState(true);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupResult, setLookupResult] = useState<string>("");
  const [lookedUpSlot, setLookedUpSlot] = useState<LobbySlotAnalysis | null>(null);
  const [pathDraft, setPathDraft] = useState("");

  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const friendsLive = useAppStore((s) => s.friendsLive);
  const hostContext = useAppStore((s) => s.hostContext);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const customClientPath = useAppStore((s) => s.customClientPath);
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const refreshLiveLobbyScout = useAppStore((s) => s.refreshLiveLobbyScout);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const upsertPlayerNote = useAppStore((s) => s.upsertPlayerNote);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const isProphetEnabled = isFeatureEnabled(account, "prophet.panel");
  const isRealLobbyActive = ACTIVE_LOBBY_PHASES.has(clientStatus.phase);

  const rawSlots: LobbySlotAnalysis[] = isRealLobbyActive
    ? liveLobbySlots
    : lookedUpSlot
      ? [lookedUpSlot]
      : [];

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
        agg: aggregatePlayerScore(slot.matches, account.horseTiers),
      }))
      .sort((a, b) =>
        sortByScore ? b.agg.adjustedScore - a.agg.adjustedScore : a.slot.floorIndex - b.slot.floorIndex,
      );
  }, [account.horseTiers, sortByScore, sourceSlots, teamTab]);

  const blueSlots = computedSlots.filter((x) => x.slot.team === "blue");
  const redSlots = computedSlots.filter((x) => x.slot.team === "red");
  const selectedItem = computedSlots.find((x) => x.slot.slotId === selectedSlotId) ?? null;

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

  const handleQuerySelf = async () => {
    if (clientStatus.runtimeSource === "tauri-live") {
      const res = await desktopBridge.lookupSummonerMatches("", account.prophetConfig.rankLookupEnabled);
      if (res.ok && res.slot) {
        setLookedUpSlot(res.slot);
        setSelectedSlotId(res.slot.slotId);
        const agg = aggregatePlayerScore(res.slot.matches, account.horseTiers);
        setLookupResult(
          `已查询本机：${res.slot.displayName}（${res.slot.rankTier}）· 均分 ${agg.adjustedScore}（${agg.tier.label}）· 胜率 ${agg.winRate}% · 均 KDA ${agg.avgKda}（${res.slot.matches.length} 场）`,
        );
        return;
      }
    }
    if (!clientStatus.summonerName && cachedMatches.length === 0) {
      setLookupResult("未连接客户端且暂无本地历史对局记录；请启动游戏登录后查询。");
      return;
    }
    const agg = aggregatePlayerScore(cachedMatches, account.horseTiers);
    setLookupResult(
      `本机查询结果：${clientStatus.summonerName ?? "本机缓存账号"} · 均分 ${agg.adjustedScore}（${agg.tier.label}）· 胜率 ${agg.winRate}% · 均 KDA ${agg.avgKda}（样本 ${agg.validCount} 场）`,
    );
  };

  const handleQueryUser = async () => {
    const q = lookupInput.trim();
    if (!q) {
      pushToast({ tone: "warning", title: "请输入 用户名#数字" });
      return;
    }
    const res = await desktopBridge.lookupSummonerMatches(q, account.prophetConfig.rankLookupEnabled);
    if (res.ok && res.slot) {
      setLookedUpSlot(res.slot);
      setSelectedSlotId(res.slot.slotId);
      const agg = aggregatePlayerScore(res.slot.matches, account.horseTiers);
      setLookupResult(
        `查询成功「${res.slot.displayName}」· ${res.slot.rankTier} · ${agg.tier.label} · 近 ${res.slot.matches.length} 场胜率 ${agg.winRate}% / 均KDA ${agg.avgKda}`,
      );
      pushToast({ tone: "success", title: `已加载 ${res.slot.displayName} 最近战绩面板` });
    } else {
      setLookupResult(res.message ?? `未找到玩家「${q}」，请确认游戏已启动且昵称#编号正确。`);
    }
  };

  const clientLabel = clientStatus.summonerName
    ? `${clientStatus.summonerName}${clientStatus.summonerTag ? ` #${clientStatus.summonerTag}` : ""}`
    : clientStatus.needAdmin
      ? "客户端运行中（需管理员权限）"
      : clientStatus.installPath
        ? "客户端待机（未登录或未启动游戏）"
        : "未识别游戏安装目录";

  // 名称与编号分开输入，中间的「#」由界面提供，用户不用打
  const hashIndex = lookupInput.indexOf("#");
  const namePart = hashIndex === -1 ? lookupInput : lookupInput.slice(0, hashIndex);
  const tagPart = hashIndex === -1 ? "" : lookupInput.slice(hashIndex + 1);

  /** 粘贴「名字#1234」整串时自动拆开：粘到哪个框都能识别 */
  const handleNamePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").trim();
    if (!text.includes("#")) return;
    e.preventDefault();
    const i = text.indexOf("#");
    setLookupInput(`${text.slice(0, i).trim()}#${text.slice(i + 1).trim()}`);
  };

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
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                void (async () => {
                  const res = await desktopBridge.relaunchAsAdmin();
                  if (!res.ok) pushToast({ tone: "warning", title: res.message });
                })();
              }}
            >
              <ShieldAlert className="h-3.5 w-3.5" /> 管理员重启
            </Button>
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

      <SectionCard
        className="flex min-h-[240px] flex-col"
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
          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-8 text-center">
            <ShieldCheck className="h-4 w-4 text-[var(--sg-ink-2)]" />
            <div className="text-[12.5px] font-medium text-[var(--sg-ink-1)]">
              {isRealLobbyActive ? "正在读取队伍数据" : "进入选人后自动显示双方阵容"}
            </div>
            <p className="text-[11px] text-[var(--sg-ink-2)]">没有数据时保持空白，不显示示例。</p>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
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
                        <div className="font-semibold leading-tight text-[var(--sg-ink-0)]">{aug.name}</div>
                        <StatusPill tone={aug.tier === "棱彩" ? "danger" : "warning"}>{aug.tier}</StatusPill>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {teamTab === "all" ? (
              <div className="grid gap-4 md:grid-cols-2">
                <TeamSideColumn
                  team="blue"
                  items={blueSlots}
                  playerNotes={account.playerNotes}
                  selectedSlotId={selectedSlotId}
                  onSelectSlot={(it) => setSelectedSlotId(it.slot.slotId)}
                />
                <TeamSideColumn
                  team="red"
                  items={redSlots}
                  playerNotes={account.playerNotes}
                  selectedSlotId={selectedSlotId}
                  onSelectSlot={(it) => setSelectedSlotId(it.slot.slotId)}
                />
              </div>
            ) : (
              <TeamSideColumn
                team={teamTab}
                items={computedSlots}
                playerNotes={account.playerNotes}
                selectedSlotId={selectedSlotId}
                onSelectSlot={(it) => setSelectedSlotId(it.slot.slotId)}
              />
            )}
          </div>
        )}
      </SectionCard>

      <SectionCard title="查人">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-9 min-w-[240px] flex-1 items-center rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 transition focus-within:border-[var(--sg-blue)]">
            <input
              aria-label="召唤师名称"
              value={namePart}
              onChange={(e) => setLookupInput(`${e.target.value}#${tagPart}`)}
              onPaste={handleNamePaste}
              placeholder="召唤师名称"
              className="h-8 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--sg-ink-0)] outline-none placeholder:text-[var(--sg-ink-2)]"
            />
            <span className="px-1.5 text-[13px] text-[var(--sg-ink-2)]">#</span>
            <input
              aria-label="编号"
              value={tagPart}
              onChange={(e) => setLookupInput(`${namePart}#${e.target.value.replace(/#/g, "")}`)}
              onPaste={handleNamePaste}
              placeholder="编号"
              className="h-8 w-[80px] shrink-0 bg-transparent text-[13px] tabular-nums text-[var(--sg-ink-0)] outline-none placeholder:text-[var(--sg-ink-2)]"
            />
          </div>
          <Button size="sm" variant="primary" onClick={handleQueryUser}>
            <Search className="h-3.5 w-3.5" /> 查询玩家
          </Button>
          <Button size="sm" variant="secondary" onClick={handleQuerySelf}>
            查我自己
          </Button>
        </div>
        {lookupResult ? (
          <div className="mt-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3 py-2 text-[12px] leading-relaxed text-[var(--sg-ink-1)]">
            {lookupResult}
          </div>
        ) : null}
      </SectionCard>

      {friendsLive.length > 0 ? (
        <SectionCard title={`好友在打（${friendsLive.length} 人）`} description="来自客户端的实时对局状态。">
          <div className="grid gap-2 md:grid-cols-3">
            {friendsLive.slice(0, 9).map((f) => (
              <div key={f.puuid} className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Users className="h-3 w-3 shrink-0 text-[var(--sg-ink-2)]" />
                  <span className="truncate font-medium text-[var(--sg-ink-0)]">{f.name}</span>
                </span>
                <span className="shrink-0 tabular-nums text-[var(--sg-blue-deep)]">
                  {f.queueLabel} · {f.elapsedText}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      ) : null}

      {selectedItem ? (
        <PlayerDetailDrawer
          item={selectedItem}
          existingNote={account.playerNotes[selectedItem.slot.displayName]}
          flashKey={account.prophetConfig.flashKey}
          onChangeFlashKey={(flashKey) =>
            updateActiveAccount((a) => ({
              ...a,
              prophetConfig: { ...a.prophetConfig, flashKey },
            }))
          }
          onSaveNote={(playerKey, alias, tag) => {
            void upsertPlayerNote(playerKey, alias.trim() || tag, [tag], tag === "大腿");
            pushToast({ tone: "success", title: `已标记为「${tag}」并写入本地数据库`, detail: playerKey });
          }}
          onApplyChampionBuild={async (_championId, _championName, key) => {
            // 符文写入已下线：本地静态库缺副系符文，写入会覆盖用户真实符文页。
            const res = await desktopBridge.applyLcuSpellsOnly(key);
            pushToast({
              tone: res.ok ? "success" : "warning",
              title: res.ok ? `已同步 ${key} 闪现键位` : "闪现键位同步未生效",
              detail: res.message,
            });
          }}
          onClose={() => setSelectedSlotId(null)}
        />
      ) : null}
    </div>
  );
};
