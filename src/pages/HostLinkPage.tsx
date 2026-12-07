import { useState } from "react";
import { Eye, Link2, Mic, Palette, RefreshCw, ShieldCheck, Unlink, Users } from "lucide-react";
import { Button, EmptyState, IconButton, InfoHint, SectionCard, StatusPill, Switch } from "@/design-system/components";
import { MockShangHaoHost } from "../../integration/mock-host/mockHost";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

export const HostLinkPage = () => {
  const hostContext = useAppStore((s) => s.hostContext);
  const themeMode = useAppStore((s) => s.themeMode);
  const setHostContext = useAppStore((s) => s.setHostContext);
  const setThemeConfig = useAppStore((s) => s.setThemeConfig);
  const pushToast = useAppStore((s) => s.pushToast);

  const [transcriptAlignmentEnabled, setTranscriptAlignmentEnabled] = useState(false);
  const [isDemoPreview, setIsDemoPreview] = useState(false);
  const [probing, setProbing] = useState(false);

  const connectRealHost = async () => {
    setProbing(true);
    try {
      const ctx = await desktopBridge.getHostRoomContext();
      if (ctx.connected) {
        setIsDemoPreview(false);
        setHostContext(ctx);
        pushToast({
          tone: "success",
          title: `已连接 ShangHao (${ctx.hostVersion})`,
          detail: `当前房间：${ctx.roomName}`,
        });
      } else {
        pushToast({
          tone: "warning",
          title: "未检测到运行中的 ShangHao",
          detail: "请先打开上号客户端并从工具箱唤起，或点击小眼睛查看模拟演示。",
        });
      }
    } finally {
      setProbing(false);
    }
  };

  const enterDemoPreview = () => {
    const mock = new MockShangHaoHost();
    setIsDemoPreview(true);
    setHostContext(mock.buildDemoRoomContext());
    pushToast({
      tone: "info",
      title: "已开启联动界面模拟演示",
      detail: "当前展示为示例数据，并非真实连接 ShangHao。",
    });
  };

  const disconnectHost = () => {
    setIsDemoPreview(false);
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
    pushToast({
      tone: "info",
      title: isDemoPreview ? "已退出模拟演示" : "已断开 ShangHao 联动",
    });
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
        description="需要与上号主程序配合的能力统一收纳于此；未连接时可点击「连接 ShangHao」探测主程序。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            {isDemoPreview ? (
              <StatusPill tone="warning" dot>模拟演示（非真实上号）</StatusPill>
            ) : (
              <StatusPill tone={hostContext.connected ? "success" : "neutral"} dot>
                {hostContext.connected ? `已连接 ShangHao (${hostContext.hostVersion})` : "未连接 ShangHao"}
              </StatusPill>
            )}
            {!hostContext.connected ? (
              <>
                <Button size="sm" variant="primary" onClick={() => void connectRealHost()} disabled={probing}>
                  {probing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  连接 ShangHao
                </Button>
                <IconButton
                  onClick={enterDemoPreview}
                  title="查看联动界面模拟演示（非真实连接）"
                  aria-label="模拟演示预览"
                >
                  <Eye className="h-4 w-4" />
                </IconButton>
              </>
            ) : (
              <Button size="sm" variant="secondary" onClick={disconnectHost}>
                <Unlink className="h-3.5 w-3.5" /> {isDemoPreview ? "退出演示" : "断开连接"}
              </Button>
            )}
          </div>
        }
      >
        {!hostContext.connected ? (
          <EmptyState
            icon={<Link2 className="h-5 w-5" />}
            title="暂未连接 ShangHao"
            description="点击「连接 ShangHao」探测本地运行中的上号主程序；不影响战局洞察、战绩、宝典等独立功能。"
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" variant="primary" onClick={() => void connectRealHost()} disabled={probing}>
                  <Link2 className="h-3.5 w-3.5" /> 连接 ShangHao
                </Button>
                <Button size="sm" variant="secondary" onClick={enterDemoPreview}>
                  <Eye className="h-3.5 w-3.5" /> 查看演示效果
                </Button>
              </div>
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[13px] font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[var(--sg-blue)]" /> 语音房成员 ({hostContext.roomName})
                </span>
                <StatusPill tone="success">{hostContext.members.length} 人</StatusPill>
              </div>
              <div className="space-y-1.5">
                {hostContext.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-[10px] bg-[var(--sg-glass-bg-strong)] px-3 py-1.5 text-[12px]"
                  >
                    <span className="font-medium">{m.nickname}</span>
                    <StatusPill tone="blue">{m.gamePhase ?? m.presence}</StatusPill>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[13px] font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[var(--sg-success)]" /> 能力授权状态
                </span>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {caps.map((c) => (
                  <div
                    key={c.key}
                    className="flex items-center justify-between rounded-[10px] bg-[var(--sg-glass-bg-strong)] px-2.5 py-1.5 text-[11.5px]"
                  >
                    <span className="truncate">{c.label}</span>
                    <StatusPill tone={c.granted ? "success" : "neutral"}>
                      {c.granted ? "已授权" : "未开启"}
                    </StatusPill>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="联动选项"
        description="连接 ShangHao 后可同步外观主题与授权转录摘要"
      >
        <div className="grid gap-3 md:grid-cols-2 text-[13px]">
          <div className="flex items-center justify-between rounded-[14px] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--sg-blue)]" />
              <span>跟随 ShangHao 主题</span>
              <InfoHint text="连接上号后同步明暗主题与强调色。" />
            </span>
            <Switch
              checked={themeMode === "host"}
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
