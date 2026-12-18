import { AutoReportToggle } from "./AutoReportToggle";
import { Copy, PanelLeft, RefreshCw, Send } from "lucide-react";
import { Button, IconButton, StatusPill } from "@/design-system/components";
import { SCORING_RULE_VERSION } from "@/features/scoring/engine";

export const MatchHeaderBar = ({
  isRealLobbyActive,
  canSendLobbyChat,
  onCopySummary,
  onSendLobbySummary,
  onToggleOverlay,
  onRefresh,
}: {
  isRealLobbyActive: boolean;
  canSendLobbyChat: boolean;
  onCopySummary: () => void;
  onSendLobbySummary: () => void;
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
      <AutoReportToggle compact />
      <Button
        size="sm"
        variant="primary"
        disabled={!canSendLobbyChat}
        onClick={onSendLobbySummary}
        title={
          canSendLobbyChat
            ? "把上面这份队内战报发送到英雄联盟的选人聊天室，队友在选人界面就能看到"
            : "仅英雄选择阶段能发送到聊天室；当前不在选人阶段，点击会改为复制到剪贴板"
        }
      >
        <Send className="h-3.5 w-3.5" /> 发到选人聊天
      </Button>
      <IconButton size="sm" onClick={onRefresh} title="刷新快照" aria-label="刷新快照">
        <RefreshCw className="h-3.5 w-3.5" />
      </IconButton>
    </div>
  </div>
);
