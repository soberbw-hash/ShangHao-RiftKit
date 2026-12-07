import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  FolderSearch,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
  Zap,
} from "lucide-react";
import { Button, EmptyState, IconButton, InfoHint, Input, SectionCard, Select, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { ChampionAvatar, RankCrestBadge } from "@/components/LoLAssets";
import { FEATURE_REGISTRY, resolveFeatureRuntimeState, runtimeStateLabel } from "@/features/registry/featureRegistry";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { ClientPhase } from "@/types/domain";

export const OverviewPage = () => {
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const isMatchesSandboxSample = useAppStore((s) => s.isMatchesSandboxSample);
  const devPreviewMatchesEnabled = useAppStore((s) => s.devPreviewMatchesEnabled);
  const pinnedFeatures = useAppStore((s) => s.pinnedFeatures);
  const customClientPath = useAppStore((s) => s.customClientPath);
  const account = useAppStore(getActiveAccount);

  const navigate = useAppStore((s) => s.navigate);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const setCustomClientPath = useAppStore((s) => s.setCustomClientPath);
  const setPreviewPhase = useAppStore((s) => s.setPreviewPhase);
  const setDevPreviewMatchesEnabled = useAppStore((s) => s.setDevPreviewMatchesEnabled);
  const refreshMatches = useAppStore((s) => s.refreshMatches);
  const pushToast = useAppStore((s) => s.pushToast);

  const [pathDraft, setPathDraft] = useState(customClientPath);

  useEffect(() => {
    void refreshMatches();
  }, [devPreviewMatchesEnabled, refreshMatches]);

  const enabledCount = Object.values(account.featureToggles).filter(Boolean).length;
  const overviewFeature = FEATURE_REGISTRY.find((f) => f.id === "overview.clientMonitor")!;
  const stats = aggregatePlayerScore(cachedMatches, account.horseTiers);
  const pinnedDefs = FEATURE_REGISTRY.filter((f) => pinnedFeatures.includes(f.id));

  return (
    <div className="space-y-3">
      <SectionCard
        title="运行概览"
        description="独立运行无需上号账号；未启动游戏时可正常使用缓存战绩、攻略百科、个性化与训练场。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            {clientStatus.runtimeSource === "preview-sandbox" ? (
              <Select
                aria-label="预览沙盒切换客户端阶段"
                value={clientStatus.phase}
                onChange={(e) => void setPreviewPhase(e.target.value as ClientPhase)}
                className="h-8 text-[12px]"
              >
                <option value="stopped">沙盒：客户端未启动</option>
                <option value="lobby">沙盒：大厅空闲</option>
                <option value="ready-check">沙盒：匹配就绪</option>
                <option value="champ-select">沙盒：英雄选择中</option>
                <option value="in-game">沙盒：对局进行中</option>
                <option value="post-game">沙盒：结算画面</option>
              </Select>
            ) : null}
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
            <CompactFeatureControl feature={overviewFeature} />
          </div>
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-3.5">
            <div className="flex h-6 items-center justify-between text-[12px] text-[var(--sg-ink-2)]">
              <span>召唤师与大区</span>
              <StatusPill tone={clientStatus.summonerName ? "success" : "neutral"}>
                {clientStatus.region}
              </StatusPill>
            </div>
            <div className="mt-1.5 flex h-8 items-center truncate text-[16px] font-semibold text-[var(--sg-ink-0)]">
              {clientStatus.summonerName
                ? `${clientStatus.summonerName} #${clientStatus.summonerTag ?? "CN"}`
                : clientStatus.installPath
                  ? "客户端待机（未启动游戏）"
                  : "未识别游戏安装目录"}
            </div>
            <div className="mt-1 flex h-4 items-center truncate text-[12px] text-[var(--sg-ink-2)]">
              {clientStatus.installPath ?? "启动游戏或指定目录后自动连接"}
            </div>
          </div>

          <div className="rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-3.5">
            <div className="flex h-6 items-center justify-between text-[12px] text-[var(--sg-ink-2)]">
              <span className="inline-flex items-center gap-1">
                近期战绩摘要
                <InfoHint text="未开局默认为空；右上角小眼睛可在开发期切换演示样本。" />
              </span>
              {isMatchesSandboxSample ? (
                <IconButton
                  size="xs"
                  onClick={() => setDevPreviewMatchesEnabled(false)}
                  title="清空开发演示样本"
                  aria-label="清空预览样本"
                  className="bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                </IconButton>
              ) : stats.sampleCount === 0 ? (
                <IconButton
                  size="xs"
                  onClick={() => setDevPreviewMatchesEnabled(true)}
                  title="加载开发预览样本（正式版移除）"
                  aria-label="预览战绩样本"
                >
                  <Eye className="h-3.5 w-3.5" />
                </IconButton>
              ) : (
                <StatusPill tone="success">本地缓存</StatusPill>
              )}
            </div>
            {stats.sampleCount === 0 ? (
              <>
                <div className="mt-1.5 flex h-8 items-center justify-between gap-2">
                  <span className="text-[16px] font-semibold text-[var(--sg-ink-0)]">暂无本地战绩</span>
                  {clientStatus.rankedTier ? (
                    <RankCrestBadge tierText={clientStatus.rankedTier} lp={clientStatus.rankedLp} compact />
                  ) : null}
                </div>
                <div className="mt-1 flex h-4 items-center text-[12px] text-[var(--sg-ink-2)]">
                  对局结束后自动收录
                </div>
              </>
            ) : (
              <>
                <div className="mt-1.5 flex h-8 items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="tabular-nums text-[20px] font-bold leading-none text-[var(--sg-blue-deep)]">
                      {stats.adjustedScore}
                    </span>
                    <span className="whitespace-nowrap text-[12px] font-medium text-[var(--sg-ink-1)]">
                      {stats.tier.label} · 胜率 {stats.winRate}%
                    </span>
                  </div>
                  <div className="flex shrink-0 -space-x-1.5">
                    {cachedMatches.slice(0, 4).map((m, i) => (
                      <ChampionAvatar key={`${m.championId}-${i}`} champRef={m.championId} name={m.championName} size="xs" />
                    ))}
                  </div>
                </div>
                <div className="mt-1 flex h-4 items-center text-[12px] tabular-nums text-[var(--sg-ink-2)]">
                  场均 KDA {stats.avgKda} · 样本 {stats.validCount} 场
                </div>
              </>
            )}
          </div>

          <div className="rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-3.5">
            <div className="flex h-6 items-center justify-between text-[12px] text-[var(--sg-ink-2)]">
              <span>功能状态</span>
              <StatusPill tone="blue">{enabledCount}/{FEATURE_REGISTRY.length} 已开启</StatusPill>
            </div>
            <div className="mt-1.5 flex h-8 items-center text-[16px] font-semibold text-[var(--sg-ink-0)]">
              {hostContext.connected ? `已联接：${hostContext.roomName}` : "独立模式运行正常"}
            </div>
            <div className="mt-1 flex h-4 items-center gap-3 text-[12px] text-[var(--sg-ink-2)]">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--sg-success)]" /> 本地运行正常
              </span>
              <button
                type="button"
                onClick={() => navigate("tools")}
                className="inline-flex items-center gap-1 font-medium text-[var(--sg-blue-deep)] hover:underline"
              >
                路径与诊断 <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        {clientStatus.phase === "not-installed" ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[14px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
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

      <SectionCard
        title="常用置顶功能"
        headerAction={
          <Button size="sm" variant="ghost" onClick={() => navigate("featureManager")}>
            管理全部 {FEATURE_REGISTRY.length} 项功能 →
          </Button>
        }
      >
        {pinnedDefs.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="暂无置顶功能"
            description="在「功能管理」中点击图钉即可固定常用能力到首页。"
          />
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {pinnedDefs.map((f) => {
              const enabled = Boolean(account.featureToggles[f.id]);
              const state = resolveFeatureRuntimeState(f, enabled, clientStatus.phase, hostContext.connected);
              const badge = runtimeStateLabel(state);
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-[14px] border border-transparent bg-[var(--sg-glass-bg-soft)] px-3.5 py-3 transition-all hover:border-[var(--sg-blue)]/25 hover:bg-[var(--sg-row-hover)]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-[13px] font-semibold text-[var(--sg-ink-0)]">
                      {f.name}
                    </span>
                    <InfoHint text={f.shortDescription} />
                    <StatusPill tone={badge.tone} dot>{badge.text}</StatusPill>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => navigate(f.pageId)}>
                    进入
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <div className="grid gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => navigate("automation")}
          className="sg-glass-panel flex items-center gap-3 rounded-[18px] px-4 py-3.5 text-left transition-colors hover:border-[var(--sg-blue)]/45 hover:bg-[var(--sg-glass-bg-strong)]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]">
            <Zap className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold">BP 与智能协同</div>
            <div className="truncate text-[11.5px] text-[var(--sg-ink-2)]">选人预设 · 团队快捷话术</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("specialModes")}
          className="sg-glass-panel flex items-center gap-3 rounded-[18px] px-4 py-3.5 text-left transition-colors hover:border-[var(--sg-blue)]/45 hover:bg-[var(--sg-glass-bg-strong)]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sg-success-soft)] text-[var(--sg-success)]">
            <BookOpen className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold">乱斗与出装宝典</div>
            <div className="truncate text-[11.5px] text-[var(--sg-ink-2)]">出装符文 · 海克斯强化图鉴</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("performance")}
          className="sg-glass-panel flex items-center gap-3 rounded-[18px] px-4 py-3.5 text-left transition-colors hover:border-[var(--sg-blue)]/45 hover:bg-[var(--sg-glass-bg-strong)]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]">
            <Activity className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold">性能与电源切换</div>
            <div className="truncate text-[11.5px] text-[var(--sg-ink-2)]">
              <span className="inline-flex items-center gap-1"><Wifi className="h-3 w-3" /> 负载观测与高性能还原</span>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
