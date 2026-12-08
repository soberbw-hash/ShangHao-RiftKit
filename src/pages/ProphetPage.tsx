import { useMemo, useState } from "react";
import { Eye, EyeOff, PanelLeft, Search, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import {
  Button,
  EmptyState,
  InfoHint,
  Input,
  SectionCard,
  Select,
  StatusPill,
  Switch,
} from "@/design-system/components";
import { AugmentCrest, ChampionAvatar } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { recommendAugmentsForChampion } from "@/features/augments/championAugmentRecommender";
import { PickBanQuickConfig } from "@/features/automation/PickBanQuickConfig";
import { buildTidyLobbyReport, type ComputedScoutSlot } from "@/features/prophet/chatReportFormatter";
import { DamageMixBar } from "@/features/prophet/DamageMixBar";
import { MatchHeaderBar } from "@/features/prophet/MatchHeaderBar";
import { PlayerDetailDrawer } from "@/features/prophet/PlayerDetailDrawer";
import { applyPremadeAnnotations } from "@/features/prophet/premadeDetector";
import { DEV_PREVIEW_SLOTS } from "@/features/prophet/previewData";
import { TeamSideColumn } from "@/features/prophet/TeamSideColumn";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import {
  aggregatePlayerScore,
  DEFAULT_HORSE_TIERS,
} from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const ACTIVE_LOBBY_PHASES = new Set(["champ-select", "loading", "in-game", "post-game"]);

export const ProphetPage = () => {
  const [viewMode, setViewMode] = useState<"lobby" | "config">("lobby");
  const [showDevPreview, setShowDevPreview] = useState(false);
  const [teamTab, setTeamTab] = useState<"all" | "blue" | "red">("all");
  const [sortByScore, setSortByScore] = useState(true);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupResult, setLookupResult] = useState<string>("");
  const [lookedUpSlot, setLookedUpSlot] = useState<LobbySlotAnalysis | null>(null);

  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const liveLobbySlots = useAppStore((s) => s.liveLobbySlots);
  const refreshLiveLobbyScout = useAppStore((s) => s.refreshLiveLobbyScout);
  const upsertPlayerNote = useAppStore((s) => s.upsertPlayerNote);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const [tierDrafts, setTierDrafts] = useState(account.horseTiers);

  const isProphetEnabled = Boolean(account.featureToggles["prophet.panel"]);
  const isRealLobbyActive = ACTIVE_LOBBY_PHASES.has(clientStatus.phase);

  const rawSlots: LobbySlotAnalysis[] = isRealLobbyActive
    ? liveLobbySlots
    : showDevPreview
      ? DEV_PREVIEW_SLOTS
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
      .sort((a, b) => (sortByScore ? b.agg.adjustedScore - a.agg.adjustedScore : a.slot.floorIndex - b.slot.floorIndex));
  }, [account.horseTiers, sortByScore, sourceSlots, teamTab]);

  const blueSlots = computedSlots.filter((x) => x.slot.team === "blue");
  const redSlots = computedSlots.filter((x) => x.slot.team === "red");
  const selectedItem = computedSlots.find((x) => x.slot.slotId === selectedSlotId) ?? null;

  const updateProphetCfg = (patch: Partial<typeof account.prophetConfig>) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, ...patch },
    }));
  };

  const handleAutoToggle = (
    key: "autoAccept" | "autoPick" | "autoBan" | "autoSendLobbyMsg",
    next: boolean,
    label: string,
  ) => {
    updateProphetCfg({ [key]: next });
    pushToast({
      tone: next ? "success" : "info",
      title: `${label}已${next ? "开启" : "关闭"}`,
    });
  };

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
    pushToast({ tone: "success", title: "已复制整齐格式战力简报", detail: `共 ${lines.length - 1} 名召唤师` });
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
      const res = await desktopBridge.lookupSummonerMatches("");
      if (res.ok && res.slot) {
        setLookedUpSlot(res.slot);
        setSelectedSlotId(res.slot.slotId);
        setViewMode("lobby");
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
    const res = await desktopBridge.lookupSummonerMatches(q);
    if (res.ok && res.slot) {
      setLookedUpSlot(res.slot);
      setSelectedSlotId(res.slot.slotId);
      setViewMode("lobby");
      const agg = aggregatePlayerScore(res.slot.matches, account.horseTiers);
      setLookupResult(
        `查询成功「${res.slot.displayName}」· ${res.slot.rankTier} · ${agg.tier.label} · 近 ${res.slot.matches.length} 场胜率 ${agg.winRate}% / 均KDA ${agg.avgKda}`,
      );
      pushToast({ tone: "success", title: `已加载 ${res.slot.displayName} 最近战绩面板` });
    } else {
      setLookupResult(res.message ?? `未找到玩家「${q}」，请确认游戏已启动且昵称#编号正确。`);
    }
  };

  return (
    <div className="space-y-3">
      <SectionCard title="战局洞察 · 5v5">
        <MatchHeaderBar
          isRealLobbyActive={isRealLobbyActive}
          showDevPreview={showDevPreview}
          onToggleDevPreview={() => setShowDevPreview((v) => !v)}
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
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />

        {!isProphetEnabled ? (
          <div className="mt-3">
            <EmptyState
              icon={<EyeOff className="h-5 w-5" />}
              title="战局洞察已关闭"
              description="可在「设置 → 功能管理」重新开启战局洞察。"
            />
          </div>
        ) : viewMode === "lobby" ? (
          sourceSlots.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                icon={<ShieldCheck className="h-5 w-5" />}
                title={isRealLobbyActive ? "等待读取公开队员信息" : "当前未处于选人或对局阶段"}
                description="未启动对局时保持干净空白，不虚构队友与对手战力；点击下方按钮可直接预览、查任意玩家或呼出左侧游戏悬浮窗。"
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setShowDevPreview(true)}>
                      <Eye className="h-3.5 w-3.5" /> 加载 5v5 演示预览
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        void (async () => {
                          const res = await desktopBridge.toggleOverlayWindow(true);
                          pushToast({ tone: res.ok ? "info" : "warning", title: res.message });
                        })();
                      }}
                    >
                      <PanelLeft className="h-3.5 w-3.5" /> 打开游戏悬浮窗
                    </Button>
                  </div>
                }
              />
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <DamageMixBar
                blueSlots={sourceSlots.filter((s) => s.team === "blue")}
                redSlots={sourceSlots.filter((s) => s.team === "red")}
              />

              {/* 当前锁定英雄 · 海克斯大乱斗即时推荐条 */}
              <div className="rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                    <ChampionAvatar champRef={heroAugRec.champion.id} name={heroAugRec.champion.name} size="xs" />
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
          )
        ) : (
          <div className="mt-3 space-y-4 text-[13px]">
            <PickBanQuickConfig />

            <div className="grid gap-x-6 gap-y-3 rounded-[10px] bg-[var(--sg-glass-bg-soft)] p-4 md:grid-cols-2">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1">
                  自动接受对局
                  <InfoHint text="仅通过允许接口准备触发，绝不模拟键鼠点击。" />
                </span>
                <Switch
                  checked={account.prophetConfig.autoAccept}
                  onChange={(v) => handleAutoToggle("autoAccept", v, "自动接受对局")}
                  ariaLabel="是否自动接受对局"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1">
                  发送整齐战报到选人界面
                  <InfoHint text="按 1楼~5楼 整齐格式输出勾选档位中性摘要，不含攻击性文案。" />
                </span>
                <Switch
                  checked={account.prophetConfig.autoSendLobbyMsg}
                  onChange={(v) => handleAutoToggle("autoSendLobbyMsg", v, "选人界面消息")}
                  ariaLabel="是否发送消息到选人界面"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span>发送自身战力标签</span>
                <Switch
                  checked={account.prophetConfig.includeSelfHorse}
                  onChange={(v) => updateProphetCfg({ includeSelfHorse: v })}
                  ariaLabel="是否发送自身战力标签"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <span>进对局自动唤醒面板</span>
                <Switch
                  checked={account.prophetConfig.autoOpenOverview}
                  onChange={(v) => updateProphetCfg({ autoOpenOverview: v })}
                  ariaLabel="进入对局自动唤醒面板"
                />
              </div>

              <div className="flex items-center justify-between gap-2 md:col-span-2 border-t border-[var(--sg-divider)] pt-3">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  大乱斗秒抢候选池
                  <InfoHint text="进入 ARAM 选人时若替补席出现预设英雄，按延迟自动换入。" />
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={String(account.prophetConfig.aramWishlist[0] ?? 103)}
                    onChange={(e) => {
                      const nextFirst = Number(e.target.value);
                      const rest = account.prophetConfig.aramWishlist.filter((id) => id !== nextFirst);
                      updateProphetCfg({ aramWishlist: [nextFirst, ...rest].slice(0, 5) });
                    }}
                    className="h-8 w-36 text-[12px]"
                  >
                    {CHAMPIONS_DB.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} {c.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="大乱斗延迟"
                    value={String(account.prophetConfig.aramSwapDelayMs)}
                    onChange={(e) => updateProphetCfg({ aramSwapDelayMs: Number(e.target.value) })}
                    className="h-8 w-24 text-[12px]"
                  >
                    <option value="200">200 ms</option>
                    <option value="350">350 ms</option>
                    <option value="600">600 ms</option>
                  </Select>
                  <Switch
                    checked={account.prophetConfig.aramAutoGrab}
                    onChange={(v) => {
                      updateProphetCfg({ aramAutoGrab: v });
                      pushToast({ tone: v ? "success" : "info", title: `大乱斗替补自动换人已${v ? "开启" : "关闭"}` });
                    }}
                    ariaLabel="是否开启大乱斗自动换人"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-[10px] bg-[var(--sg-glass-bg-soft)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">战力评价标签（6 档自定义）</span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setTierDrafts(DEFAULT_HORSE_TIERS);
                      updateActiveAccount((a) => ({ ...a, horseTiers: DEFAULT_HORSE_TIERS }));
                    }}
                  >
                    恢复默认
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      updateActiveAccount((a) => ({ ...a, horseTiers: tierDrafts }));
                      pushToast({ tone: "success", title: "已保存 6 档战力标签配置" });
                    }}
                  >
                    保存
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
                {tierDrafts.map((tier, idx) => (
                  <div key={tier.id} className="space-y-1">
                    <Input
                      value={tier.label}
                      aria-label={`战力档位 ${idx + 1}`}
                      onChange={(e) =>
                        setTierDrafts((prev) =>
                          prev.map((t) => (t.id === tier.id ? { ...t, label: e.target.value } : t)),
                        )
                      }
                      className="h-8 text-center text-[12px] font-semibold"
                    />
                    <div className="text-center tabular-nums text-[11px] text-[var(--sg-ink-2)]">
                      ≥ {tier.minScore} 分
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sg-divider)] pt-3">
                <div className="flex flex-wrap items-center gap-3 text-[12px]">
                  <span className="font-semibold text-[var(--sg-ink-0)]">发送哪些评价标签：</span>
                  {account.horseTiers.map((tier) => {
                    const checked = account.prophetConfig.sendTierIds.includes(tier.id);
                    return (
                      <label key={tier.id} className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...account.prophetConfig.sendTierIds, tier.id]
                              : account.prophetConfig.sendTierIds.filter((id) => id !== tier.id);
                            updateProphetCfg({ sendTierIds: next });
                          }}
                        />
                        <span>{tier.label}</span>
                      </label>
                    );
                  })}
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--sg-ink-2)]">
                  <ShieldAlert className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 仅发送勾选档位的中性战绩摘要
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="font-medium">查询我的评级</span>
                <Button size="sm" variant="primary" onClick={handleQuerySelf}>
                  查询
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-medium">查询玩家评级</span>
                <Input
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="用户名#数字"
                  className="h-8 w-40 text-[12px]"
                />
                <Button size="sm" variant="primary" onClick={handleQueryUser}>
                  <Search className="h-3.5 w-3.5" /> 查询
                </Button>
              </div>
              {lookupResult ? (
                <div className="w-full text-[12px] text-[var(--sg-ink-1)]">{lookupResult}</div>
              ) : null}
            </div>
          </div>
        )}
      </SectionCard>

      {viewMode === "lobby" && selectedItem ? (
        <PlayerDetailDrawer
          item={selectedItem}
          existingNote={account.playerNotes[selectedItem.slot.displayName]}
          flashKey={account.prophetConfig.flashKey}
          onChangeFlashKey={(flashKey) => updateProphetCfg({ flashKey })}
          onSaveNote={(playerKey, alias, tag) => {
            void upsertPlayerNote(playerKey, alias.trim() || tag, [tag], tag === "大腿");
            pushToast({ tone: "success", title: `已标记为「${tag}」并写入本地数据库`, detail: playerKey });
          }}
          onApplyChampionBuild={async (championId, championName, key) => {
            const res = await desktopBridge.applyLcuRunesAndSpells({
              championId,
              pageName: `RiftKit · ${championName}`,
              primaryStyleId: 8100,
              subStyleId: 8200,
              selectedPerkIds: [8112, 8139, 8138, 8106, 8226, 8210, 5008, 5008, 5001],
              flashKey: key,
              secondarySpellId: 14,
            });
            pushToast({
              tone: res.ok ? "success" : "info",
              title: `${championName} 符文同步（${key} 闪现）`,
              detail: res.message,
            });
          }}
          onClose={() => setSelectedSlotId(null)}
        />
      ) : null}
    </div>
  );
};
