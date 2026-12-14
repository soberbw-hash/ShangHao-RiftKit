import { useState } from "react";
import { Link2, Mic, Palette, RefreshCw, ShieldCheck, Users } from "lucide-react";
import {
  Button,
  InfoHint,
  SectionCard,
  StatusPill,
  Switch,
  cn,
} from "@/design-system/components";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

const TEAM_SIZE = 5;

const PRESENCE_META: Record<string, { label: string; tone: "success" | "warning" | "blue" | "neutral" }> = {
  online: { label: "在线", tone: "success" },
  away: { label: "离开", tone: "warning" },
  "in-game": { label: "游戏中", tone: "blue" },
};

type HostMember = {
  id: string;
  nickname: string;
  presence: string;
  gamePhase?: string;
  isSelf?: boolean;
};

/** 单个席位：有人则展示头像/昵称/状态，无人则展示空位占位 */
const MemberSlot = ({ index, member }: { index: number; member?: HostMember }) => {
  const presence = member ? PRESENCE_META[member.presence] ?? { label: member.presence, tone: "neutral" as const } : null;
  const initial = member ? member.nickname.trim().slice(0, 1) || "?" : "";

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center gap-1.5 rounded-[14px] px-2 py-3 transition-colors",
        member
          ? "bg-[var(--sg-fill-1)]"
          : "border border-dashed border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)]/40",
      )}
    >
      <span className="text-[11px] font-semibold tabular-nums text-[var(--sg-ink-2)]">
        {index + 1} 号位
      </span>

      {member ? (
        <span
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-full text-[16px] font-semibold",
            member.presence === "in-game"
              ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
              : "bg-[var(--sg-glass-bg-strong)] text-[var(--sg-ink-1)]",
          )}
        >
          {initial}
        </span>
      ) : (
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--sg-glass-bg-strong)]/50">
          <Users className="h-4 w-4 text-[var(--sg-ink-2)]" />
        </span>
      )}

      <div className="w-full truncate text-center text-[12px] font-medium text-[var(--sg-ink-0)]">
        {member ? member.nickname : "空位"}
      </div>

      {member && presence ? (
        <StatusPill tone={presence.tone}>{member.gamePhase ?? presence.label}</StatusPill>
      ) : (
        <span className="text-[11px] text-[var(--sg-ink-2)]">等待成员</span>
      )}
    </div>
  );
};

export const HostLinkPage = () => {
  const hostContext = useAppStore((s) => s.hostContext);
  const themeMode = useAppStore((s) => s.themeMode);
  const setHostContext = useAppStore((s) => s.setHostContext);
  const setThemeConfig = useAppStore((s) => s.setThemeConfig);
  const [feedback, setFeedback] = useState("");
  const [saving,setSaving]=useState(false);

  const [transcriptAlignmentEnabled, setTranscriptAlignmentEnabled] = useState(() => localStorage.getItem("rk.alignTranscript") === "true");
  const [probing, setProbing] = useState(false);

  const members = (hostContext.members ?? []) as HostMember[];

  const connectRealHost = async () => {
    setProbing(true);
    try {
      const ctx = await desktopBridge.getHostRoomContext();
      setHostContext(ctx);
      setFeedback("已检测 · " + new Date().toLocaleTimeString());
    } catch {
      setFeedback("读取连接状态失败，请稍后重试");
    } finally {
      setProbing(false);
    }
  };

  const caps = [
    { key: "roomContext", label: "语音房成员与状态", granted: hostContext.authorizedCapabilities.roomContext },
    { key: "friendsStatus", label: "好友在线状态", granted: hostContext.authorizedCapabilities.friendsStatus },
    { key: "themeSync", label: "宿主主题同步", granted: hostContext.authorizedCapabilities.themeSync },
    { key: "transcriptAlignment", label: "语音转录对齐", granted: hostContext.authorizedCapabilities.transcriptAlignment },
    { key: "recordingMetadata", label: "录音元数据关联", granted: hostContext.authorizedCapabilities.recordingMetadata },
    { key: "audioPresetSync", label: "游戏场景音频预设", granted: hostContext.authorizedCapabilities.audioPresetSync },
  ];

  return (
    <div className="space-y-3">
      <SectionCard
        title="ShangHao 联动中心"
        description="与上号主程序配合的能力统一收纳于此；未连接时全部功能独立可用。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <span role="status" className="text-xs text-[var(--sg-ink-2)]">{feedback}</span>
            <StatusPill tone={hostContext.connected ? "success" : "neutral"} dot>
              {hostContext.connected ? `已连接 · ${hostContext.hostVersion}` : hostContext.detected ? "已检测 · 待配对" : "上号未启动"}
            </StatusPill>
            <Button size="sm" variant="secondary" onClick={() => void connectRealHost()} disabled={probing}>
              {probing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              重新检测
            </Button>
          </div>
        }
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
            <Users className="h-4 w-4 text-[var(--sg-blue)]" />
            语音房阵容
            <span className="text-[12px] font-normal text-[var(--sg-ink-2)]">
              {hostContext.connected ? hostContext.roomName || (hostContext.authorizedCapabilities.roomContext ? "未加入语音房" : "暂未共享") : "独立运行模式"}
            </span>
          </span>
          {hostContext.authorizedCapabilities.roomContext && <StatusPill tone="blue">
            {members.length} 人
          </StatusPill>}
        </div>

        {hostContext.authorizedCapabilities.roomContext && <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {Array.from({ length: Math.max(TEAM_SIZE,members.length) }, (_, index) => (
            <MemberSlot key={index} index={index} member={members[index]} />
          ))}
        </div>}

        {!hostContext.connected ? (
          <div className="mt-2.5 rounded-[10px] border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-3 py-2 text-[12px] text-[var(--sg-ink-2)]">
            {hostContext.detected ? "已检测到上号，在上号工具箱打开峡谷工具箱即可完成配对。" : "上号启动后自动检测，房间信息需另行授权。"}
          </div>
        ) : members.length === 0 ? (
          <div className="mt-2.5 rounded-[10px] border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-3 py-2 text-[12px] text-[var(--sg-ink-2)]">
            {hostContext.authorizedCapabilities.roomContext ? "等待语音房成员加入。" : "已完成配对。上号尚未共享房间信息，重新检测只刷新连接状态，无法替上号授权。"}
          </div>
        ) : null}
      </SectionCard>

      <SectionCard title="上号共享状态" description="上号按最小权限逐项授权，未授予的能力不会读取任何数据。">
        <div className="grid gap-1.5 sm:grid-cols-2 md:grid-cols-3">
          {caps.map((c) => (
            <div
              key={c.key}
              className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-2.5 py-1.5 text-[12px]"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <ShieldCheck
                  className={cn("h-3.5 w-3.5 shrink-0", c.granted ? "text-[var(--sg-success)]" : "text-[var(--sg-ink-2)]")}
                />
                <span className="truncate text-[var(--sg-ink-1)]">{c.label}</span>
              </span>
              <StatusPill tone={c.granted ? "success" : "neutral"}>{c.granted ? "已共享" : !hostContext.connected ? "待连接" : c.key === "themeSync" ? "等待主题" : "未共享"}</StatusPill>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="联动选项" description="连接上号后可同步外观主题与授权转录摘要">
        <div className="grid gap-3 text-[13px] md:grid-cols-2">
          <div className="flex items-center justify-between rounded-[14px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--sg-blue)]" />
              <span>跟随上号主题<small className="block text-[var(--sg-ink-2)]">{themeMode === "host" && hostContext.theme ? "已跟随上号" : "从上号工具箱打开时接收主题"}</small></span>
              <InfoHint text="连接上号后同步明暗主题与强调色。" />
            </span>
            <Switch
              checked={themeMode === "host"}
              onChange={(checked) => {
                if (checked) localStorage.setItem("rk.previousTheme",themeMode);
                const previous = localStorage.getItem("rk.previousTheme");
                setThemeConfig({themeMode: checked ? "host" : previous==="light" || previous==="system" ? previous : "dark"});
              }}
              ariaLabel="跟随 ShangHao 主题"
            />
          </div>

          <div className="flex items-center justify-between rounded-[14px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2">
              <Mic className="h-4 w-4 text-[var(--sg-blue)]" />
              <span>对局与语音转录对齐<small className="block text-[var(--sg-ink-2)]">{!transcriptAlignmentEnabled ? "仅关联上号授权的对局片段" : hostContext.authorizedCapabilities.transcriptAlignment ? "已授权 · 在个人战绩中查看" : "已记住偏好 · 等待上号共享转录"}</small></span>
              <InfoHint text="连接并授权后，在复盘中关联对应时刻的语音转录。" />
            </span>
            <Switch
              checked={transcriptAlignmentEnabled}
              disabled={saving}
              onChange={async enabled=>{
                setSaving(true);
                try {
                  await desktopBridge.setTranscriptAlignment(enabled);
                  setTranscriptAlignmentEnabled(enabled);
                  if (!enabled) setHostContext({...useAppStore.getState().hostContext,transcript:[]});
                } catch { setFeedback("偏好保存失败，请重试"); }
                finally { setSaving(false); }
              }}
              ariaLabel="对局与转录对齐"
            />
          </div>
        </div>
      </SectionCard>
    </div>
  );
};
