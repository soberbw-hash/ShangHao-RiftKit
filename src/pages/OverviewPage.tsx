import { useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  FolderSearch,
  Link2,
  PanelLeft,
  RefreshCw,
  ShieldAlert,
  Users,
  Zap,
} from "lucide-react";
import {
  Button,
  IconButton,
  InfoHint,
  Input,
  SectionCard,
  SegmentedControl,
  Select,
  StatusPill,
  Switch,
} from "@/design-system/components";
import { ChampionAvatar, RankCrestBadge } from "@/components/LoLAssets";
import { PickBanQuickConfig } from "@/features/automation/PickBanQuickConfig";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { ClientPhase } from "@/types/domain";

export const OverviewPage = () => {
  const clientStatus = useAppStore((s) => s.clientStatus);
  const clientAvailability = useAppStore((s) => s.clientAvailability);
  const friendsLive = useAppStore((s) => s.friendsLive);
  const hostContext = useAppStore((s) => s.hostContext);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const isMatchesSandboxSample = useAppStore((s) => s.isMatchesSandboxSample);
  const customClientPath = useAppStore((s) => s.customClientPath);
  const account = useAppStore(getActiveAccount);

  const navigate = useAppStore((s) => s.navigate);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const setPreviewPhase = useAppStore((s) => s.setPreviewPhase);
  const setClientAvailability = useAppStore((s) => s.setClientAvailability);
  const setDevPreviewMatchesEnabled = useAppStore((s) => s.setDevPreviewMatchesEnabled);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const [pathDraft, setPathDraft] = useState(customClientPath);

  const recentMatches = cachedMatches.slice(0, 5);
  const stats = aggregatePlayerScore(recentMatches, account.horseTiers);

  const toggleProphetBool = (
    key: "autoAccept" | "autoBan" | "autoPick",
    next: boolean,
    label: string,
  ) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, [key]: next },
    }));
    pushToast({
      tone: next ? "success" : "info",
      title: `${label}已${next ? "开启" : "关闭"}`,
    });
  };

  const toggleAutoRunes = (next: boolean) => {
    updateActiveAccount((a) => ({
      ...a,
      featureToggles: { ...a.featureToggles, "auto.presets": next },
    }));
    pushToast({
      tone: next ? "success" : "info",
      title: `选人自动符文/预设已${next ? "开启" : "关闭"}`,
    });
  };

  return (
    <div className="space-y-3">
      {/* 1. 客户端连接状态 + 隐身状态切换 + 上号车队联动 */}
      <SectionCard
        title="运行概览"
        description="独立运行可用全部战绩与攻略能力；启动游戏或连接上号主程序后自动进入实时联动状态。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={clientAvailability}
              onChange={(mode) => {
                void (async () => {
                  const res = await setClientAvailability(mode);
                  pushToast({
                    tone: res.ok ? "success" : "warning",
                    title: res.ok ? res.message : "客户端状态切换未生效",
                    detail: res.ok ? undefined : res.message,
                  });
                })();
              }}
              options={[
                { value: "chat", label: "在线" },
                { value: "away", label: "离开" },
                { value: "offline", label: "隐身" },
              ]}
            />
            {clientStatus.runtimeSource === "preview-sandbox" ? (
              <Select
                aria-label="预览沙盒切换客户端阶段"
                value={clientStatus.phase}
                onChange={(e) => void setPreviewPhase(e.target.value as ClientPhase)}
                className="h-8 text-[12px]"
              >
                <option value="stopped">沙盒：未启动</option>
                <option value="lobby">沙盒：大厅在线</option>
                <option value="ready-check">沙盒：匹配就绪</option>
                <option value="champ-select">沙盒：选人阶段</option>
                <option value="in-game">沙盒：对局中</option>
                <option value="post-game">沙盒：结算</option>
              </Select>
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
              title="呼出独立置顶悬浮窗（选人队友战绩与海克斯推荐）"
            >
              <PanelLeft className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 游戏悬浮窗
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void refreshClientStatus();
                pushToast({ tone: "info", title: "已重新探测本地客户端" });
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" /> 探测客户端
            </Button>
          </div>
        }
      >
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3.5">
            <div className="flex items-center justify-between text-[12px] text-[var(--sg-ink-2)]">
              <span>国服客户端状态</span>
              <StatusPill tone={clientStatus.summonerName ? "success" : "neutral"}>
                {clientStatus.region}
              </StatusPill>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-[16px] font-semibold text-[var(--sg-ink-0)]">
                  {clientStatus.summonerName
                    ? `${clientStatus.summonerName} #${clientStatus.summonerTag ?? "CN"}`
                    : clientStatus.needAdmin
                      ? "客户端运行中（需管理员权限读取 LCU）"
                      : clientStatus.installPath
                        ? "客户端待机（未启动游戏）"
                        : "未识别游戏安装目录"}
                </div>
                <div className="mt-0.5 truncate text-[12px] text-[var(--sg-ink-2)]">
                  {clientStatus.installPath ?? "启动游戏或指定目录后自动连接"}
                </div>
              </div>
              {clientStatus.needAdmin ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    void (async () => {
                      const res = await desktopBridge.relaunchAsAdmin();
                      if (!res.ok) {
                        pushToast({ tone: "warning", title: res.message });
                      }
                    })();
                  }}
                >
                  <ShieldAlert className="h-3.5 w-3.5" /> 管理员重启连接
                </Button>
              ) : clientStatus.rankedTier ? (
                <RankCrestBadge tierText={clientStatus.rankedTier} lp={clientStatus.rankedLp} compact />
              ) : null}
            </div>
            {clientStatus.needAdmin ? (
              <div className="mt-2 rounded-[8px] border border-[var(--sg-warning)]/35 bg-[var(--sg-warning-soft)] px-2.5 py-1.5 text-[11.5px] text-[var(--sg-warning)]">
                检测到国服 WeGame 客户端以管理员权限运行（且目录 lockfile 为空），普通权限无法触发自动接受与状态切换。请点击上方「管理员重启连接」。
              </div>
            ) : null}
          </div>

          <div className="rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3.5">
            <div className="flex items-center justify-between text-[12px] text-[var(--sg-ink-2)]">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 上号开黑车队联动
              </span>
              <StatusPill tone={hostContext.connected ? "success" : "neutral"} dot>
                {hostContext.connected ? `已联机 · ${hostContext.members.length} 人` : "独立运行"}
              </StatusPill>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[16px] font-semibold text-[var(--sg-ink-0)]">
                  {hostContext.connected ? hostContext.roomName : "未接入上号语音房"}
                </div>
                <div className="mt-0.5 truncate text-[12px] text-[var(--sg-ink-2)]">
                  {hostContext.connected
                    ? `宿主 ${hostContext.hostVersion} · 可一键同步当前对局`
                    : "连接 ShangHao 后自动识别语音房开黑队友"}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {hostContext.connected ? (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      void desktopBridge.publishGameStatusToHost({
                        phase: clientStatus.phase,
                        scoreLabel: stats.sampleCount > 0 ? `${stats.adjustedScore} (${stats.tier.label})` : undefined,
                      });
                      pushToast({ tone: "success", title: "已将当前对局状态同步到上号房间" });
                    }}
                  >
                    同步战况
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" onClick={() => navigate("hostLink")}>
                  <Link2 className="h-3.5 w-3.5" /> {hostContext.connected ? "管理" : "连接"}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {friendsLive.length > 0 ? (
          <div className="mt-3 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
            <div className="mb-1.5 text-[11.5px] font-semibold text-[var(--sg-ink-2)]">
              好友实时对局动态（{friendsLive.length} 人）
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              {friendsLive.slice(0, 6).map((f) => (
                <div key={f.puuid} className="flex items-center justify-between text-[12px]">
                  <span className="truncate font-medium text-[var(--sg-ink-0)]">{f.name}</span>
                  <span className="shrink-0 tabular-nums text-[var(--sg-blue-deep)]">
                    {f.queueLabel} · {f.elapsedText}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {clientStatus.phase === "not-installed" ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
            <FolderSearch className="h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
            <span className="text-[12px] text-[var(--sg-ink-1)]">如国服安装在自定义盘符，可在此指定目录：</span>
            <Input
              value={pathDraft}
              onChange={(e) => setPathDraft(e.target.value)}
              placeholder="例如 D:\WeGameApps\英雄联盟"
              className="h-8 min-w-[240px] flex-1 text-[12px]"
            />
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setCustomClientPath(pathDraft.trim());
                void refreshClientStatus();
                pushToast({ tone: "info", title: "已保存目录并重新探测" });
              }}
            >
              确认路径
            </Button>
          </div>
        ) : null}
      </SectionCard>

      {/* 2. 快捷自动化总开关 + 自动选禁首选/备选配置 */}
      <SectionCard
        title="快捷自动化与选禁预设"
        description="仅使用标准 LCU 会话接口，内置队友预选防误 Ban 保护；首选与备选英雄可在下方直接选择。"
        headerAction={
          <Button size="sm" variant="ghost" onClick={() => setPrimaryAndTab("prophet")}>
            进入 5v5 战局 <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-[12px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
                  <Zap className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 自动接受对局
                </div>
                <div className="mt-0.5 truncate text-[11.5px] text-[var(--sg-ink-2)]">
                  匹配就绪自动点击确认
                </div>
              </div>
              <Switch
                checked={account.prophetConfig.autoAccept}
                onChange={(v) => toggleProphetBool("autoAccept", v, "自动接受对局")}
                ariaLabel="自动接受对局"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-[12px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
                  自动符文同步
                </div>
                <div className="mt-0.5 truncate text-[11.5px] text-[var(--sg-ink-2)]">
                  按 D/F 习惯写入推荐符文页
                </div>
              </div>
              <Switch
                checked={Boolean(account.featureToggles["auto.presets"])}
                onChange={toggleAutoRunes}
                ariaLabel="自动符文同步"
              />
            </div>
          </div>

          <PickBanQuickConfig />
        </div>
      </SectionCard>

      {/* 3. 近期 5 场状态摘要 */}
      <SectionCard
        title="近期 5 场状态摘要"
        description="未进入实机对局且无本地缓存时默认保持空白；右上角小眼睛仅用于演示样例预览。"
        headerAction={
          <div className="flex items-center gap-2">
            {isMatchesSandboxSample ? (
              <IconButton
                size="sm"
                onClick={() => setDevPreviewMatchesEnabled(false)}
                title="清空预览样本"
                aria-label="清空预览样本"
                className="bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </IconButton>
            ) : stats.sampleCount === 0 ? (
              <IconButton
                size="sm"
                onClick={() => setDevPreviewMatchesEnabled(true)}
                title="加载演示样本预览"
                aria-label="预览战绩样本"
              >
                <Eye className="h-3.5 w-3.5" />
              </IconButton>
            ) : (
              <StatusPill tone="success">实机缓存</StatusPill>
            )}
            <Button size="sm" variant="ghost" onClick={() => setPrimaryAndTab("records", "matches")}>
              全部战绩 <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        }
      >
        {recentMatches.length === 0 ? (
          <div className="flex min-h-[68px] items-center justify-between rounded-[12px] bg-[var(--sg-glass-bg-soft)] px-4 py-3 text-[12.5px] text-[var(--sg-ink-2)]">
            <span className="inline-flex items-center gap-2">
              暂无本地近期对局缓存，启动游戏完成对局后自动收录。
              <InfoHint text="实机连接 LCU 后会自动拉取并缓存个人战绩；离线时可点右上角小眼睛预览界面效果。" />
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2 text-[12.5px]">
              <div className="flex items-baseline gap-2.5">
                <span className="tabular-nums text-[20px] font-bold text-[var(--sg-blue-deep)]">
                  {stats.adjustedScore}
                </span>
                <span className="font-semibold text-[var(--sg-ink-0)]">{stats.tier.label}</span>
                <span className="tabular-nums text-[var(--sg-ink-1)]">
                  近 {recentMatches.length} 场胜率 {stats.winRate}% · 均 KDA {stats.avgKda}
                </span>
              </div>
              {isMatchesSandboxSample ? (
                <StatusPill tone="warning">演示样本（非实机）</StatusPill>
              ) : null}
            </div>

            <div className="grid gap-2 md:grid-cols-5">
              {recentMatches.map((m, idx) => (
                <div
                  key={`${m.playedAt}-${m.championId}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ChampionAvatar
                      champRef={m.championId}
                      name={m.championName}
                      size="sm"
                      teamBorder={m.win ? "blue" : "red"}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold text-[var(--sg-ink-0)]">
                        {m.championName}
                      </div>
                      <div className="tabular-nums text-[11px] text-[var(--sg-ink-2)]">
                        {m.kills}/{m.deaths}/{m.assists}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[11px] font-semibold ${
                      m.win ? "text-[var(--sg-success)]" : "text-[var(--sg-danger)]"
                    }`}
                  >
                    {m.win ? "胜" : "负"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
