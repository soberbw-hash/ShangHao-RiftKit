import React, { useState } from "react";
import { ChevronDown, ChevronUp, Pin, RotateCcw, ShieldAlert } from "lucide-react";
import {
  Button,
  FeatureHoverPopover,
  IconButton,
  StatusPill,
  Switch,
} from "@/design-system/components";
import {
  resolveFeatureRuntimeState,
  runtimeStateLabel,
  type FeatureDefinition,
} from "@/features/registry/featureRegistry";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const FeatureToggleRow = ({
  feature,
  icon,
  children,
}: {
  feature: FeatureDefinition;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}) => {
  const [expanded, setExpanded] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const pinnedFeatures = useAppStore((s) => s.pinnedFeatures);
  const toggleFeature = useAppStore((s) => s.toggleFeature);
  const togglePinFeature = useAppStore((s) => s.togglePinFeature);
  const pushToast = useAppStore((s) => s.pushToast);

  const enabled = Boolean(account.featureToggles[feature.id]);
  const runtime = resolveFeatureRuntimeState(feature, enabled, clientStatus.phase, hostContext.connected);
  const badge = runtimeStateLabel(runtime);
  const pinned = pinnedFeatures.includes(feature.id);

  const handleToggle = (next: boolean) => {
    if (next && feature.requiresConfirmationToEnable) {
      setConfirmOpen(true);
      return;
    }
    toggleFeature(feature.id, next);
    pushToast({
      tone: next ? "success" : "info",
      title: `${feature.name}已${next ? "开启" : "关闭"}`,
      detail: next ? feature.triggerTiming : feature.disableRecovery,
    });
  };

  return (
    <div className="rounded-[14px] border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2 transition-colors hover:bg-[var(--sg-row-hover)]">
      <div className="flex items-center justify-between gap-3">
        <FeatureHoverPopover
          title={feature.name}
          summary={feature.shortDescription}
          sections={[
            { label: "生效时机", value: feature.triggerTiming },
            {
              label: "运行条件",
              value: `${feature.requiresGameClient ? "需游戏客户端" : "可独立使用"} · ${feature.requiresNetwork ? "需联网" : "离线可用"}`,
            },
          ]}
        >
          <div
            tabIndex={0}
            className="flex cursor-default items-center gap-3 rounded-[10px] py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] text-[var(--sg-blue-deep)]">
              {icon}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[13px] font-semibold text-[var(--sg-ink-0)]">
                  {feature.name}
                </span>
                <StatusPill tone={badge.tone} dot>
                  {badge.text}
                </StatusPill>
              </div>
              <div className="mt-0.5 truncate text-[12px] text-[var(--sg-ink-2)]">
                {feature.shortDescription}
              </div>
            </div>
          </div>
        </FeatureHoverPopover>

        <div className="flex shrink-0 items-center gap-1.5">
          <IconButton
            title={pinned ? "取消置顶" : "置顶到概览"}
            aria-label={pinned ? "取消置顶" : "置顶到概览"}
            onClick={() => togglePinFeature(feature.id)}
            className={pinned ? "text-[var(--sg-blue-deep)]" : undefined}
          >
            <Pin className="h-3.5 w-3.5" />
          </IconButton>
          {children ? (
            <IconButton
              title={expanded ? "收起配置" : "展开配置"}
              aria-label={expanded ? "收起配置" : "展开配置"}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </IconButton>
          ) : null}
          <IconButton
            title="恢复此项默认开关"
            aria-label="恢复此项默认开关"
            onClick={() => toggleFeature(feature.id, feature.defaultEnabled)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </IconButton>
          <Switch
            checked={enabled}
            onChange={handleToggle}
            ariaLabel={`开关 ${feature.name}`}
          />
        </div>
      </div>

      {confirmOpen ? (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--sg-warning)]/40 bg-[var(--sg-warning-soft)] px-3 py-2 text-[12px]">
          <div className="flex items-center gap-2 text-[var(--sg-ink-0)]">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--sg-warning)]" />
            <span>
              <strong>确认启用「{feature.name}」？</strong> {feature.complianceNote}（{feature.modifiesGameOrSystem}）
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirmOpen(false)}>
              取消
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                toggleFeature(feature.id, true);
                setConfirmOpen(false);
                pushToast({
                  tone: "warning",
                  title: `已授权启用 ${feature.name}`,
                  detail: "可随时点击开关立即停止并恢复。",
                });
              }}
            >
              确认启用
            </Button>
          </div>
        </div>
      ) : null}

      {expanded && children ? (
        <div className="mt-3 border-t border-[var(--sg-divider)] pt-3">{children}</div>
      ) : null}
    </div>
  );
};

/**
 * 紧凑页面内联开关：悬停标题仍弹出完整 360ms 结构化说明，消除页面顶部“框套框”冗余高度
 */
export const CompactFeatureControl = ({ feature }: { feature: FeatureDefinition }) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const account = useAppStore(getActiveAccount);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const hostContext = useAppStore((s) => s.hostContext);
  const toggleFeature = useAppStore((s) => s.toggleFeature);
  const pushToast = useAppStore((s) => s.pushToast);

  const enabled = Boolean(account.featureToggles[feature.id]);
  const runtime = resolveFeatureRuntimeState(feature, enabled, clientStatus.phase, hostContext.connected);
  const badge = runtimeStateLabel(runtime);

  const handleToggle = (next: boolean) => {
    if (next && feature.requiresConfirmationToEnable) {
      setConfirmOpen(true);
      return;
    }
    toggleFeature(feature.id, next);
    pushToast({
      tone: next ? "success" : "info",
      title: `${feature.name}已${next ? "开启" : "关闭"}`,
      detail: next ? feature.triggerTiming : feature.disableRecovery,
    });
  };

  return (
    <div className="relative flex items-center gap-2.5">
      <FeatureHoverPopover
        title={feature.name}
        summary={feature.shortDescription}
        sections={[
          { label: "生效时机", value: feature.triggerTiming },
          {
            label: "运行条件",
            value: `${feature.requiresGameClient ? "需游戏客户端" : "可独立使用"} · ${feature.requiresNetwork ? "需联网" : "离线可用"}`,
          },
        ]}
      >
        <div tabIndex={0} className="inline-flex cursor-default items-center gap-1.5 outline-none">
          <StatusPill tone={badge.tone} dot>
            {badge.text}
          </StatusPill>
        </div>
      </FeatureHoverPopover>
      <Switch checked={enabled} onChange={handleToggle} ariaLabel={`开关 ${feature.name}`} />
      {confirmOpen ? (
        <div className="sg-glass-panel-strong absolute right-0 top-[calc(100%+8px)] z-50 w-[320px] rounded-[16px] p-3 text-[12px]">
          <div className="font-semibold text-[var(--sg-ink-0)]">确认启用「{feature.name}」？</div>
          <p className="mt-1 text-[var(--sg-ink-1)]">{feature.complianceNote}</p>
          <div className="mt-2.5 flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setConfirmOpen(false)}>取消</Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                toggleFeature(feature.id, true);
                setConfirmOpen(false);
              }}
            >
              确认启用
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
