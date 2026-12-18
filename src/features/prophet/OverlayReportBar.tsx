import { Switch } from "@/design-system/components";
import {
  LOBBY_REPORT_PRESETS,
  resolveEffectiveReportFormat,
  type LobbyReportFormatConfig,
} from "@/features/prophet/chatReportFormatter";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

type ReportPreset = Exclude<LobbyReportFormatConfig["preset"], "custom">;

const FORMAT_OPTIONS: Array<{ id: ReportPreset; label: string; hint: string }> = [
  { id: "standard", label: "极简战报", hint: "极简单行：每人一行（楼层 · 战力/档位 · 胜率 · KDA）" },
  { id: "detail", label: "详细战报", hint: "双行战绩：单行下方再加一行最近几场胜负" },
];

/**
 * 悬浮窗底部的队内战报控制条：
 * - 右侧「自动发送战报」开关，默认开启，进入选人后自动把队内战报发到选人聊天室（每局一次）；
 * - 开关左边是下划线式格式切换：极简战报（默认，极简单行）/ 详细战报（双行战绩）。
 * 直接读写账号的 prophetConfig，与主界面「自动化 → 队内战报」双向实时同步。
 */
export function OverlayReportBar() {
  const cfg = useAppStore((s) => getActiveAccount(s).prophetConfig);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);
  const preset = resolveEffectiveReportFormat(cfg.lobbyReportFormat).preset;

  const toggleAutoSend = (next: boolean) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        autoSendLobbyMsg: next,
        // 自动战报需要队友段位数据，开启播报时顺手打开查询（与主界面设置一致）
        ...(next ? { rankLookupEnabled: true } : {}),
      },
    }));
    pushToast({
      tone: next ? "success" : "info",
      title: next ? "已开启自动发送战报" : "已关闭自动发送战报",
      detail: next ? "进入选人后自动把队内战报发到选人聊天室（每局一次）" : undefined,
    });
  };

  const chooseFormat = (id: ReportPreset) => {
    const found = LOBBY_REPORT_PRESETS.find((p) => p.id === id);
    if (!found) return;
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        lobbyReportFormat: resolveEffectiveReportFormat({ preset: id, ...found.config }),
      },
    }));
  };

  return (
    <div className="flex items-center justify-between gap-2 px-1 text-[12px] text-[var(--sg-ink-1)]">
      <span
        className="min-w-0 truncate font-medium"
        title="进入英雄选择后，自动把上面这份队内战报发到选人聊天室（每局一次）；连接上号后同一频道同一局只会由一个人发送，不会重复刷屏"
      >
        自动发送战报
      </span>
      <div className="flex shrink-0 items-center gap-3">
        <div className="overlay-format-tabs" role="tablist" aria-label="战报格式">
          {FORMAT_OPTIONS.map((opt) => {
            const active = preset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={opt.hint}
                onClick={() => chooseFormat(opt.id)}
                className={`overlay-format-tab${active ? " is-active" : ""}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <Switch checked={cfg.autoSendLobbyMsg} onChange={toggleAutoSend} ariaLabel="自动发送战报" />
      </div>
    </div>
  );
}
