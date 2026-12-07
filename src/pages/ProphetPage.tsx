import { useMemo, useState } from "react";
import {
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  Button,
  EmptyState,
  IconButton,
  InfoHint,
  Input,
  SectionCard,
  SegmentedControl,
  Select,
  StatusPill,
  Switch,
} from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { ChampionAvatar, RankCrestBadge } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import {
  aggregatePlayerScore,
  DEFAULT_HORSE_TIERS,
  SCORING_RULE_VERSION,
} from "@/features/scoring/engine";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { MatchParticipantStats } from "@/types/domain";

interface LobbySlotAnalysis {
  slotId: string;
  team: "blue" | "red";
  displayName: string;
  isAnonymous: boolean;
  isSelf: boolean;
  duoGroup?: string;
  championId: number;
  championName: string;
  roleLabel: string;
  rankTier: string;
  damageType: "AD" | "AP" | "MIXED";
  matches: MatchParticipantStats[];
  noDataReason?: string;
}

function makePreviewMatch(
  puuid: string,
  teamId: 100 | 200,
  championId: number,
  championName: string,
  role: MatchParticipantStats["role"],
  win: boolean,
  kills: number,
  deaths: number,
  assists: number,
  playedAt: string,
): MatchParticipantStats {
  return {
    puuid,
    summonerName: puuid,
    tag: "CN",
    teamId,
    championId,
    championName,
    role,
    archetype: role === "SUPPORT" ? "support" : role === "ADC" ? "marksman" : role === "MID" ? "mage" : "fighter",
    mode: "ranked_solo",
    win,
    durationSec: 1820,
    kills,
    deaths,
    assists,
    cs: role === "SUPPORT" ? 36 : 212,
    gold: 13400,
    damageDealt: win ? 29500 : 19800,
    damageTaken: 19200,
    healingDone: 3600,
    shieldDone: 2100,
    ccScore: 24,
    visionScore: 28,
    teamKills: 28,
    teamDamage: 98000,
    items: [6655, 3020, 4645, 3157, 3089, 1056],
    summonerSpells: [4, 14],
    keystoneRune: 8112,
    playedAt,
  };
}

// 开发期演示 5v5 对局样本（正式发布前可一键移除，绝不在未进对局时默认展示）
const DEV_PREVIEW_SLOTS: LobbySlotAnalysis[] = [
  {
    slotId: "b1",
    team: "blue",
    displayName: "霜刃微凉#2026",
    isAnonymous: false,
    isSelf: true,
    duoGroup: "双排 A",
    championId: 103,
    championName: "阿狸",
    roleLabel: "MID",
    rankTier: "钻石 III",
    damageType: "AP",
    matches: [
      makePreviewMatch("b1", 100, 103, "阿狸", "MID", true, 11, 2, 9, "12-07"),
      makePreviewMatch("b1", 100, 103, "阿狸", "MID", true, 8, 1, 10, "12-06"),
      makePreviewMatch("b1", 100, 134, "辛德拉", "MID", true, 9, 3, 7, "12-06"),
    ],
  },
  {
    slotId: "b2",
    team: "blue",
    displayName: "野区节拍器#8821",
    isAnonymous: false,
    isSelf: false,
    duoGroup: "双排 A",
    championId: 64,
    championName: "盲僧",
    roleLabel: "JUNGLE",
    rankTier: "翡翠 I",
    damageType: "AD",
    matches: [
      makePreviewMatch("b2", 100, 64, "盲僧", "JUNGLE", true, 7, 3, 14, "12-07"),
      makePreviewMatch("b2", 100, 254, "蔚", "JUNGLE", false, 4, 6, 8, "12-06"),
      makePreviewMatch("b2", 100, 59, "皇子", "JUNGLE", true, 6, 2, 16, "12-05"),
    ],
  },
  {
    slotId: "b3",
    team: "blue",
    displayName: "诺手绝活哥#5102",
    isAnonymous: false,
    isSelf: false,
    championId: 122,
    championName: "德莱厄斯",
    roleLabel: "TOP",
    rankTier: "翡翠 II",
    damageType: "AD",
    matches: [
      makePreviewMatch("b3", 100, 122, "德莱厄斯", "TOP", true, 9, 4, 4, "12-07"),
      makePreviewMatch("b3", 100, 164, "卡蜜尔", "TOP", true, 6, 5, 7, "12-06"),
      makePreviewMatch("b3", 100, 266, "剑魔", "TOP", false, 3, 7, 4, "12-05"),
    ],
  },
  {
    slotId: "b4",
    team: "blue",
    displayName: "下路稳健补刀#3019",
    isAnonymous: false,
    isSelf: false,
    championId: 145,
    championName: "卡莎",
    roleLabel: "ADC",
    rankTier: "铂金 I",
    damageType: "MIXED",
    matches: [
      makePreviewMatch("b4", 100, 145, "卡莎", "ADC", true, 12, 4, 8, "12-07"),
      makePreviewMatch("b4", 100, 222, "金克丝", "ADC", false, 5, 6, 7, "12-06"),
      makePreviewMatch("b4", 100, 81, "伊泽瑞尔", "ADC", false, 4, 7, 6, "12-05"),
    ],
  },
  {
    slotId: "b5",
    team: "blue",
    displayName: "召唤师 5（匿名保护）",
    isAnonymous: true,
    isSelf: false,
    championId: 412,
    championName: "锤石",
    roleLabel: "SUPPORT",
    rankTier: "隐藏",
    damageType: "MIXED",
    matches: [],
    noDataReason: "排位选人保护：尊重匿名机制",
  },
  {
    slotId: "r1",
    team: "red",
    displayName: "双剑合璧#1001",
    isAnonymous: false,
    isSelf: false,
    championId: 777,
    championName: "永恩",
    roleLabel: "MID",
    rankTier: "翡翠 I",
    damageType: "MIXED",
    matches: [
      makePreviewMatch("r1", 200, 777, "永恩", "MID", false, 4, 8, 3, "12-07"),
      makePreviewMatch("r1", 200, 157, "亚索", "MID", false, 3, 9, 5, "12-06"),
      makePreviewMatch("r1", 200, 238, "劫", "MID", true, 10, 4, 6, "12-05"),
    ],
  },
  {
    slotId: "r2",
    team: "red",
    displayName: "青钢影专精#9402",
    isAnonymous: false,
    isSelf: false,
    championId: 164,
    championName: "卡蜜尔",
    roleLabel: "TOP",
    rankTier: "钻石 IV",
    damageType: "AD",
    matches: [
      makePreviewMatch("r2", 200, 164, "卡蜜尔", "TOP", true, 10, 2, 6, "12-07"),
      makePreviewMatch("r2", 200, 92, "锐雯", "TOP", true, 8, 3, 9, "12-06"),
      makePreviewMatch("r2", 200, 887, "格温", "TOP", true, 7, 4, 5, "12-05"),
    ],
  },
  {
    slotId: "r3",
    team: "red",
    displayName: "佛耶戈收割#4420",
    isAnonymous: false,
    isSelf: false,
    championId: 234,
    championName: "佛耶戈",
    roleLabel: "JUNGLE",
    rankTier: "翡翠 III",
    damageType: "AD",
    matches: [
      makePreviewMatch("r3", 200, 234, "佛耶戈", "JUNGLE", true, 8, 4, 9, "12-07"),
      makePreviewMatch("r3", 200, 120, "赫卡里姆", "JUNGLE", false, 3, 5, 6, "12-06"),
      makePreviewMatch("r3", 200, 64, "盲僧", "JUNGLE", true, 6, 3, 11, "12-05"),
    ],
  },
  {
    slotId: "r4",
    team: "red",
    displayName: "暴走萝莉#7718",
    isAnonymous: false,
    isSelf: false,
    duoGroup: "双排 B",
    championId: 222,
    championName: "金克丝",
    roleLabel: "ADC",
    rankTier: "翡翠 II",
    damageType: "AD",
    matches: [
      makePreviewMatch("r4", 200, 222, "金克丝", "ADC", true, 11, 3, 9, "12-07"),
      makePreviewMatch("r4", 200, 51, "凯特琳", "ADC", true, 7, 2, 8, "12-06"),
      makePreviewMatch("r4", 200, 21, "厄运小姐", "ADC", false, 4, 5, 7, "12-05"),
    ],
  },
  {
    slotId: "r5",
    team: "red",
    displayName: "仙灵护卫#7719",
    isAnonymous: false,
    isSelf: false,
    duoGroup: "双排 B",
    championId: 117,
    championName: "璐璐",
    roleLabel: "SUPPORT",
    rankTier: "铂金 II",
    damageType: "AP",
    matches: [
      makePreviewMatch("r5", 200, 117, "璐璐", "SUPPORT", true, 1, 2, 21, "12-07"),
      makePreviewMatch("r5", 200, 25, "莫甘娜", "SUPPORT", false, 2, 6, 10, "12-06"),
      makePreviewMatch("r5", 200, 111, "泰坦", "SUPPORT", true, 2, 5, 16, "12-05"),
    ],
  },
];

const ACTIVE_LOBBY_PHASES = new Set(["champ-select", "loading", "in-game", "post-game"]);

export const ProphetPage = () => {
  const [viewMode, setViewMode] = useState<"lobby" | "config">("lobby");
  const [showDevPreview, setShowDevPreview] = useState(false);
  const [teamTab, setTeamTab] = useState<"all" | "blue" | "red">("all");
  const [sortByScore, setSortByScore] = useState(true);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupResult, setLookupResult] = useState<string>("");

  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const [tierDrafts, setTierDrafts] = useState(account.horseTiers);

  const prophetFeature = FEATURE_REGISTRY.find((f) => f.id === "prophet.panel")!;
  const isProphetEnabled = Boolean(account.featureToggles[prophetFeature.id]);
  const isRealLobbyActive = ACTIVE_LOBBY_PHASES.has(clientStatus.phase);

  const sourceSlots: LobbySlotAnalysis[] = isRealLobbyActive
    ? []
    : showDevPreview
      ? DEV_PREVIEW_SLOTS
      : [];

  const computedSlots = useMemo(() => {
    return sourceSlots
      .filter((s) => teamTab === "all" || s.team === teamTab)
      .map((slot) => ({
        slot,
        agg: aggregatePlayerScore(slot.matches, account.horseTiers),
      }))
      .sort((a, b) => (sortByScore ? b.agg.adjustedScore - a.agg.adjustedScore : 0));
  }, [account.horseTiers, sortByScore, sourceSlots, teamTab]);

  const blueSlots = computedSlots.filter((x) => x.slot.team === "blue");
  const redSlots = computedSlots.filter((x) => x.slot.team === "red");

  const updateProphetCfg = (patch: Partial<typeof account.prophetConfig>) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, ...patch },
    }));
  };

  const handleAutoToggleWithCompliance = (
    key: "autoAccept" | "autoPick" | "autoBan" | "autoSendLobbyMsg",
    next: boolean,
    label: string,
  ) => {
    updateProphetCfg({ [key]: next });
    pushToast({
      tone: next ? "success" : "info",
      title: `${label}已${next ? "开启" : "关闭"}`,
      detail: next
        ? "进入对应对局阶段时将按当前配置执行。"
        : "已停止该辅助选项。",
    });
  };

  const copyCompliantSummary = () => {
    const allowedTierIds = new Set(account.prophetConfig.sendTierIds);
    const lines = computedSlots
      .filter((x) => !x.slot.isAnonymous && x.agg.sampleCount > 0 && allowedTierIds.has(x.agg.tier.id))
      .map(
        (x) =>
          `${x.slot.team === "blue" ? "[己方]" : "[敌方]"} ${x.slot.championName} (${x.slot.roleLabel}) · 评分 ${x.agg.adjustedScore}（${x.agg.tier.label} · 胜率 ${x.agg.winRate}%）`,
      );
    if (lines.length === 0) {
      pushToast({ tone: "warning", title: "当前没有符合已勾选战力档位的玩家可发送" });
      return;
    }
    const text = `[上号助手对局摘要 · ${SCORING_RULE_VERSION}]\n${lines.join("\n")}`;
    void navigator.clipboard?.writeText(text);
    pushToast({ tone: "success", title: "已按勾选档位复制对局摘要" });
  };

  const handleQuerySelf = () => {
    if (!clientStatus.summonerName && cachedMatches.length === 0) {
      setLookupResult("未连接客户端且暂无本地历史对局记录；请启动游戏登录后查询。");
      return;
    }
    const agg = aggregatePlayerScore(cachedMatches, account.horseTiers);
    setLookupResult(
      `本机查询结果：${clientStatus.summonerName ?? "本机缓存账号"} · 均分 ${agg.adjustedScore}（${agg.tier.label}）· 胜率 ${agg.winRate}% · 均 KDA ${agg.avgKda}（样本 ${agg.validCount} 场）`,
    );
  };

  const handleQueryUser = () => {
    const q = lookupInput.trim();
    if (!q) {
      pushToast({ tone: "warning", title: "请输入 用户名#数字" });
      return;
    }
    if (clientStatus.phase === "not-installed" || clientStatus.phase === "stopped") {
      setLookupResult(`待查询「${q}」：当前游戏客户端未启动，启动国服客户端后可通过已授权接口检索公开战绩与战力评级。`);
    } else {
      setLookupResult(`已记录查询请求「${q}」：请确保该玩家战绩未设为隐私保护。`);
    }
  };

  const renderSlotCard = ({ slot, agg }: (typeof computedSlots)[number]) => (
    <div
      key={slot.slotId}
      className="flex flex-col gap-1.5 rounded-[13px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-2.5 py-2 transition-colors hover:bg-[var(--sg-row-hover)]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ChampionAvatar
            champRef={slot.championId}
            name={slot.championName}
            size="sm"
            teamBorder={slot.team}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[12.5px] font-semibold text-[var(--sg-ink-0)]">
                {slot.displayName}
              </span>
              {slot.isSelf ? <StatusPill tone="success">我</StatusPill> : null}
              {slot.duoGroup ? (
                <StatusPill tone="warning">
                  <Users className="h-3 w-3" /> {slot.duoGroup}
                </StatusPill>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--sg-ink-2)]">
              <span className="font-medium text-[var(--sg-ink-1)]">{slot.championName}</span>
              <span>· {slot.roleLabel}</span>
              {!slot.isAnonymous ? <RankCrestBadge tierText={slot.rankTier} compact /> : null}
            </div>
          </div>
        </div>

        {slot.isAnonymous || agg.sampleCount === 0 ? (
          <StatusPill tone="neutral">
            <ShieldCheck className="h-3 w-3" /> 匿名
          </StatusPill>
        ) : (
          <div className="flex shrink-0 items-center gap-2">
            <div className="text-right">
              <div className="tabular-nums text-[14px] font-bold leading-none text-[var(--sg-ink-0)]">
                {agg.adjustedScore}
              </div>
              <div className="text-[10px] tabular-nums text-[var(--sg-ink-2)]">
                胜率 {agg.winRate}%
              </div>
            </div>
            <span
              className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-xs"
              style={{ backgroundColor: agg.tier.color }}
            >
              {agg.tier.label}
            </span>
          </div>
        )}
      </div>

      {/* 近期战绩缩略带：真实英雄头像 + 胜负底色 + KDA */}
      {slot.isAnonymous ? (
        <div className="rounded-[8px] bg-[var(--sg-glass-bg-strong)] px-2 py-1 text-[10.5px] text-[var(--sg-ink-2)]">
          {slot.noDataReason ?? "匿名保护：单列展示，不强查隐藏战绩"}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {slot.matches.slice(0, 3).map((m, idx) => (
            <div
              key={`${slot.slotId}-m-${idx}`}
              className={`flex items-center justify-between gap-1 rounded-[7px] border px-1.5 py-0.5 text-[10px] tabular-nums ${
                m.win
                  ? "border-[#3b82f6]/25 bg-[#3b82f6]/10 text-[var(--sg-ink-0)]"
                  : "border-[#ef4444]/25 bg-[#ef4444]/10 text-[var(--sg-ink-0)]"
              }`}
              title={`${m.championName} (${m.kills}/${m.deaths}/${m.assists}) · ${m.win ? "胜利" : "失败"}`}
            >
              <div className="flex min-w-0 items-center gap-1">
                <ChampionAvatar champRef={m.championId} name={m.championName} size="xs" />
                <span className="truncate font-medium">
                  {m.kills}/{m.deaths}/{m.assists}
                </span>
              </div>
              <span className={m.win ? "font-semibold text-[#2563eb]" : "font-semibold text-[#dc2626]"}>
                {m.win ? "胜" : "负"}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <SectionCard
        title="战局洞察"
        description="平时无对局保持干净空白；进入选人阶段自动拉取公开资料与英雄/战绩缩略卡片。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: "lobby", label: "战局实时面板" },
                { value: "config", label: "洞察配置与查询" },
              ]}
            />
            {!isRealLobbyActive && viewMode === "lobby" ? (
              <IconButton
                onClick={() => setShowDevPreview((v) => !v)}
                title={showDevPreview ? "关闭开发预览示例" : "开发期预览示例（正式版移除）"}
                aria-label="切换开发预览示例"
                className={showDevPreview ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]" : undefined}
              >
                <Eye className="h-4 w-4" />
              </IconButton>
            ) : null}
            <CompactFeatureControl feature={prophetFeature} />
          </div>
        }
      >
        {!isProphetEnabled ? (
          <EmptyState
            icon={<EyeOff className="h-5 w-5" />}
            title="战局洞察已关闭"
            description="已停止对局订阅与分析；打开右上角开关即可恢复。"
          />
        ) : viewMode === "lobby" ? (
          sourceSlots.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck className="h-5 w-5" />}
              title={isRealLobbyActive ? "等待读取公开队员信息" : "当前未处于选人或对局阶段"}
              description="游戏未启动或大厅空闲时保持空白，不虚构队友与对手评分。"
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <IconButton
                    onClick={() => setShowDevPreview(true)}
                    title="查看开发预览示例（正式版移除）"
                    aria-label="查看开发预览示例"
                    className="border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)]"
                  >
                    <Eye className="h-4 w-4" />
                  </IconButton>
                  <Button size="sm" variant="ghost" onClick={() => setViewMode("config")}>
                    洞察配置与查询 →
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2 text-[12px]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="warning">开发预览 5v5 示例（非实机对局）</StatusPill>
                  <StatusPill tone="blue">{SCORING_RULE_VERSION}</StatusPill>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl
                    value={teamTab}
                    onChange={setTeamTab}
                    options={[
                      { value: "all", label: "对称 5v5" },
                      { value: "blue", label: "蓝方" },
                      { value: "red", label: "红方" },
                    ]}
                  />
                  <Button size="sm" variant={sortByScore ? "primary" : "secondary"} onClick={() => setSortByScore(!sortByScore)}>
                    {sortByScore ? "评分排序" : "楼层排序"}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={copyCompliantSummary}>
                    <Copy className="h-3.5 w-3.5" /> 复制摘要
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => pushToast({ tone: "info", title: "已刷新对局快照" })}>
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {teamTab === "all" ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[#2563eb]">
                      <span>己方阵营（蓝方 · {blueSlots.length} 人）</span>
                      <span>含段位与近期三场表现</span>
                    </div>
                    {blueSlots.map(renderSlotCard)}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[#dc2626]">
                      <span>敌方阵营（红方 · {redSlots.length} 人）</span>
                      <span>点击顶部可切换单独阵营</span>
                    </div>
                    {redSlots.map(renderSlotCard)}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">{computedSlots.map(renderSlotCard)}</div>
              )}
            </div>
          )
        ) : (
          <div className="space-y-4 text-[13px]">
            <div className="grid gap-x-6 gap-y-3 rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-4 md:grid-cols-2">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1">
                  自动接受对局
                  <InfoHint text="默认关闭，仅通过允许接口准备触发，绝不模拟键鼠点击。" />
                </span>
                <Switch
                  checked={account.prophetConfig.autoAccept}
                  onChange={(v) => handleAutoToggleWithCompliance("autoAccept", v, "自动接受对局")}
                  ariaLabel="是否自动接受对局"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap">自动预选英雄</span>
                <div className="flex items-center gap-2">
                  <ChampionAvatar champRef={account.prophetConfig.autoPickChampionId} size="sm" />
                  <Select
                    value={String(account.prophetConfig.autoPickChampionId)}
                    onChange={(e) => updateProphetCfg({ autoPickChampionId: Number(e.target.value) })}
                    className="h-8 w-36 text-[12px]"
                  >
                    {CHAMPIONS_DB.map((c) => (
                      <option key={c.id} value={c.id}>{c.title} {c.name}</option>
                    ))}
                  </Select>
                  <Switch
                    checked={account.prophetConfig.autoPick}
                    onChange={(v) => handleAutoToggleWithCompliance("autoPick", v, "自动预选英雄")}
                    ariaLabel="是否自动秒选英雄"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  自动 Ban 人
                  <InfoHint text="自动开启队友预选保护：若队友亮出目标英雄则自动跳过。" />
                </span>
                <div className="flex items-center gap-2">
                  <ChampionAvatar champRef={account.prophetConfig.autoBanChampionId} size="sm" />
                  <Select
                    value={String(account.prophetConfig.autoBanChampionId)}
                    onChange={(e) => updateProphetCfg({ autoBanChampionId: Number(e.target.value) })}
                    className="h-8 w-36 text-[12px]"
                  >
                    {CHAMPIONS_DB.map((c) => (
                      <option key={c.id} value={c.id}>{c.title} {c.name}</option>
                    ))}
                  </Select>
                  <Switch
                    checked={account.prophetConfig.autoBan}
                    onChange={(v) => handleAutoToggleWithCompliance("autoBan", v, "自动Ban人")}
                    ariaLabel="是否自动ban人"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1">
                  发送消息到选人界面
                  <InfoHint text="仅发送已勾选档位的中性战绩摘要，需手工确认，不含攻击性文案。" />
                </span>
                <Switch
                  checked={account.prophetConfig.autoSendLobbyMsg}
                  onChange={(v) => handleAutoToggleWithCompliance("autoSendLobbyMsg", v, "选人界面消息")}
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
            </div>

            <div className="space-y-3 rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">战力评价标签（6 档自定义，纯趣味评级）</span>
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
              <div className="grid gap-2 grid-cols-2 md:grid-cols-6">
                {tierDrafts.map((tier, idx) => (
                  <div key={tier.id} className="rounded-[12px] bg-[var(--sg-glass-bg-strong)] p-2">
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
                    <div className="mt-1 text-center text-[10.5px] text-[var(--sg-ink-2)]">
                      ≥ {tier.minScore} 分
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--sg-divider)] pt-3">
                <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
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

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-[var(--sg-glass-bg-soft)] px-4 py-3">
              <div className="flex flex-nowrap items-center gap-2.5">
                <span className="whitespace-nowrap font-medium">查询我的评级</span>
                <Button size="sm" variant="primary" onClick={handleQuerySelf}>
                  查询
                </Button>
              </div>
              <div className="flex flex-nowrap items-center gap-2">
                <span className="whitespace-nowrap font-medium">查询玩家评级</span>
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
                <div className="w-full rounded-[12px] bg-[var(--sg-glass-bg-strong)] px-3 py-2 text-[12px] text-[var(--sg-ink-1)]">
                  {lookupResult}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
