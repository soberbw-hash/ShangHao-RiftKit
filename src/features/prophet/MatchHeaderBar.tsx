import { Copy, Eye, EyeOff, PanelLeft, RefreshCw, Send } from "lucide-react";
import { Button, IconButton, SegmentedControl, StatusPill } from "@/design-system/components";
import { SCORING_RULE_VERSION } from "@/features/scoring/engine";

export const MatchHeaderBar = ({
  isRealLobbyActive,
  showDevPreview,
  onToggleDevPreview,
  teamTab,
  onTeamTabChange,
  sortByScore,
  onToggleSort,
  onCopySummary,
  onSendLobbySummary,
  onToggleOverlay,
  onRefresh,
  viewMode,
  onViewModeChange,
}: {
  isRealLobbyActive: boolean;
  showDevPreview: boolean;
  onToggleDevPreview: () => void;
  teamTab: "all" | "blue" | "red";
  onTeamTabChange: (tab: "all" | "blue" | "red") => void;
  sortByScore: boolean;
  onToggleSort: () => void;
  onCopySummary: () => void;
  onSendLobbySummary: () => void;
  onToggleOverlay: () => void;
  onRefresh: () => void;
  viewMode: "lobby" | "config";
  onViewModeChange: (v: "lobby" | "config") => void;
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--sg-divider)] pb-3">
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        value={viewMode}
        onChange={onViewModeChange}
        options={[
          { value: "lobby", label: "5v5 实况洞察" },
          { value: "config", label: "规则与战力配置" },
        ]}
      />
      <StatusPill tone={isRealLobbyActive ? "success" : showDevPreview ? "warning" : "neutral"} dot>
        {isRealLobbyActive ? "真实 LCU 对局" : showDevPreview ? "预览演示（非实机）" : "等待进入对局"}
      </StatusPill>
      <span className="hidden text-[11px] text-[var(--sg-ink-2)] lg:inline">{SCORING_RULE_VERSION}</span>
    </div>

    <div className="flex flex-wrap items-center gap-1.5">
      {viewMode === "lobby" ? (
        <>
          <SegmentedControl
            value={teamTab}
            onChange={onTeamTabChange}
            options={[
              { value: "all", label: "5v5" },
              { value: "blue", label: "己方" },
              { value: "red", label: "敌方" },
            ]}
          />
          <Button size="sm" variant={sortByScore ? "primary" : "secondary"} onClick={onToggleSort}>
            {sortByScore ? "评分排序" : "楼层顺序"}
          </Button>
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
          <Button
            size="sm"
            variant="primary"
            onClick={onSendLobbySummary}
            title="通过 LCU 选人聊天通道发送整齐队内摘要（仅在选人期有效）"
          >
            <Send className="h-3.5 w-3.5" /> 发送队内
          </Button>
          {!isRealLobbyActive ? (
            <IconButton
              size="sm"
              onClick={onToggleDevPreview}
              title={showDevPreview ? "关闭演示样本" : "加载 5v5 演示样本"}
              aria-label="切换演示样本"
              className={showDevPreview ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]" : undefined}
            >
              {showDevPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </IconButton>
          ) : null}
          <IconButton size="sm" onClick={onRefresh} title="刷新快照" aria-label="刷新快照">
            <RefreshCw className="h-3.5 w-3.5" />
          </IconButton>
        </>
      ) : null}
    </div>
  </div>
);
