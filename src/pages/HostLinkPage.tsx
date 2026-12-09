import { useState } from "react";
import { Link2, Mic, Palette, RefreshCw, ShieldCheck, Unlink, Users } from "lucide-react";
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
  const pushToast = useAppStore((s) => s.pushToast);

  const [transcriptAlignmentEnabled, setTranscriptAlignmentEnabled] = useState(false);
  const [probing, setProbing] = useState(false);

  const members = (hostContext.members ?? []) as HostMember[];

  const connectRealHost = async () => {
    setProbing(true);
    try {
      const ctx = await desktopBridge.getHostRoomContext();
      if (ctx.connected) {
        setHostContext(ctx);
        pushToast({
          tone: "success",
          title: `已连接 ShangHao (${ctx.hostVersion})`,
          detail: ctx.roomName,
        });
      } else {
        pushToast({
          tone: "warning",
          title: "未检测到运行中的 ShangHao",
          detail: "请先打开上号客户端，再回到这里重新探测。",
        });
      }
    } finally {
      setProbing(false);
    }
  };

  const disconnectHost = () => {
    setHostContext({
      connected: false,
      hostVersion: "未连接",
      roomId: "",
      roomName: "独立运行模式",
      members: [],
      authorizedCapabilities: {
        roomContext: false,
        friendsStatus: false,
        recordingMetadata: false,
        transcriptAlignment: false,
        themeSync: false,
        audioPresetSync: false,
      },
    });
    pushToast({ tone: "info", title: "已断开 ShangHao 联动" });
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
            <StatusPill tone={hostContext.connected ? "success" : "neutral"} dot>
              {hostContext.connected ? `已连接 · ${hostContext.hostVersion}` : "未连接 ShangHao"}
            </StatusPill>
            {hostContext.connected ? (
              <Button size="sm" variant="secondary" onClick={disconnectHost}>
                <Unlink className="h-3.5 w-3.5" /> 断开连接
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => void connectRealHost()} disabled={probing}>
                {probing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                连接 ShangHao
              </Button>
            )}
          </div>
        }
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
            <Users className="h-4 w-4 text-[var(--sg-blue)]" />
            语音房阵容
            <span className="text-[12px] font-normal text-[var(--sg-ink-2)]">
              {hostContext.connected ? hostContext.roomName : "独立运行模式"}
            </span>
          </span>
          <StatusPill tone={hostContext.connected ? "blue" : "neutral"}>
            {members.length} / {TEAM_SIZE} 人
          </StatusPill>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: TEAM_SIZE }, (_, index) => (
            <MemberSlot key={index} index={index} member={members[index]} />
          ))}
        </div>

        {!hostContext.connected ? (
          <div className="mt-2.5 rounded-[10px] border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-3 py-2 text-[12px] text-[var(--sg-ink-2)]">
            
          </div>
        ) : members.length === 0 ? (
          <div className="mt-2.5 rounded-[10px] border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-3 py-2 text-[12px] text-[var(--sg-ink-2)]">
            已连接上号，但宿主尚未推送房间成员。请在「能力授权」中确认「语音房成员与状态」已授予。
          </div>
        ) : null}
      </SectionCard>

      <SectionCard title="能力授权状态" description="上号按最小权限逐项授权，未授予的能力不会读取任何数据。">
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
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
              <StatusPill tone={c.granted ? "success" : "neutral"}>{c.granted ? "已授权" : "未开启"}</StatusPill>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="联动选项" description="连接上号后可同步外观主题与授权转录摘要">
        <div className="grid gap-3 text-[13px] md:grid-cols-2">
          <div className="flex items-center justify-between rounded-[14px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--sg-blue)]" />
              <span>跟随 ShangHao 主题</span>
              <InfoHint text="连接上号后同步明暗主题与强调色。" />
            </span>
            <Switch
              checked={themeMode === "host"}
              disabled={!hostContext.authorizedCapabilities.themeSync}
              onChange={(checked) => setThemeConfig({ themeMode: checked ? "host" : "light" })}
              ariaLabel="跟随 ShangHao 主题"
            />
          </div>

          <div className="flex items-center justify-between rounded-[14px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2">
              <Mic className="h-4 w-4 text-[var(--sg-blue)]" />
              <span>对局与语音转录对齐</span>
              <InfoHint text="连接并授权后，在复盘中关联对应时刻的语音转录。" />
            </span>
            <Switch
              checked={transcriptAlignmentEnabled}
              disabled={!hostContext.authorizedCapabilities.transcriptAlignment}
              onChange={setTranscriptAlignmentEnabled}
              ariaLabel="对局与转录对齐"
            />
          </div>
        </div>
      </SectionCard>
    </div>
  );
};
