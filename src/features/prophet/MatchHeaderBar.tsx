import { Copy, PanelLeft, RefreshCw } from "lucide-react";
import { Button, IconButton, StatusPill } from "@/design-system/components";
import { SCORING_RULE_VERSION } from "@/features/scoring/engine";

/**
 * 战局洞察标题下的工具条：只看快照与入口，不放「自动发战报」开关与手动发送按钮。
 * 自动发送战报在悬浮窗「队伍」页底部和「设置 → 自动化」里控制；手动发送在悬浮窗队伍页里。
 */
export const MatchHeaderBar = ({
  isRealLobbyActive,
  onCopySummary,
  onToggleOverlay,
  onRefresh,
}: {
  isRealLobbyActive: boolean;
  onCopySummary: () => void;
  onToggleOverlay: () => void;
  onRefresh: () => void;
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sg-divider)] pb-2">
    <div className="flex flex-wrap items-center gap-2">
      <StatusPill tone={isRealLobbyActive ? "success" : "neutral"} dot>
        {isRealLobbyActive ? "正在对局中" : "等待进入对局"}
      </StatusPill>
      <span className="hidden text-[11px] text-[var(--sg-ink-2)] xl:inline">{SCORING_RULE_VERSION}</span>
    </div>

    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        size="sm"
        variant="secondary"
        onClick={onCopySummary}
        title="复制整齐 1楼~5楼 战力摘要到剪贴板"
      >
        <Copy className="h-3.5 w-3.5" /> 复制简报
      </Button>
      <Button
        size="sm"
        variant="secondary"
        onClick={onToggleOverlay}
        title="呼出桌面左侧独立悬浮窗（查看队友战绩与英雄推荐海克斯）"
      >
        <PanelLeft className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 悬浮窗
      </Button>
      <IconButton size="sm" onClick={onRefresh} title="刷新快照" aria-label="刷新快照">
        <RefreshCw className="h-3.5 w-3.5" />
      </IconButton>
    </div>
  </div>
);
