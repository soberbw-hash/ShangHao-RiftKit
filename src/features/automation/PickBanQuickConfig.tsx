import { useState } from "react";
import { InfoHint, Switch } from "@/design-system/components";
import { ChampionPicker } from "@/components/ChampionPicker";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { LaneRole } from "@/types/domain";

const LANE_OPTIONS: Array<{ id: LaneRole; label: string }> = [
  { id: "FLEX", label: "默认/自动" },
  { id: "TOP", label: "上单" },
  { id: "JUNGLE", label: "打野" },
  { id: "MID", label: "中单" },
  { id: "ADC", label: "下路" },
  { id: "SUPPORT", label: "辅助" },
];

const LOBBY_POSITIONS: Array<{ id: LaneRole; label: string }> = [
  { id: "TOP", label: "上单" },
  { id: "JUNGLE", label: "打野" },
  { id: "MID", label: "中单" },
  { id: "ADC", label: "下路" },
  { id: "SUPPORT", label: "辅助" },
  { id: "FLEX", label: "补位" },
];

export const PickBanQuickConfig = () => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const cfg = account.prophetConfig;
  const [editLane, setEditLane] = useState<LaneRole>("FLEX");
  const isLaneMode = editLane !== "FLEX";
  const lanePreset = account.lanePresets[editLane] ?? {
    primary: [],
    backup: [],
    bans: [],
    autoPick: false,
    autoBan: false,
  };

  const activePickIds = isLaneMode
    ? [...lanePreset.primary, ...lanePreset.backup].slice(0, 3)
    : cfg.autoPickPriorityIds;
  const activeBanIds = isLaneMode ? lanePreset.bans.slice(0, 3) : cfg.autoBanPriorityIds;

  const autoPickEnabled = isLaneMode ? Boolean(lanePreset.autoPick) : cfg.autoPick;
  const autoBanEnabled = isLaneMode ? Boolean(lanePreset.autoBan) : cfg.autoBan;
  const currentLaneLabel = LANE_OPTIONS.find((l) => l.id === editLane)?.label ?? "默认/自动";

  const lobbyPrimary: LaneRole = cfg.preferredLane ?? "MID";
  const lobbySecondary: LaneRole = cfg.secondaryLane ?? "FLEX";
  const lobbyAutoEnabled = Boolean(cfg.autoSetLobbyPositions);

  const setSlot = (ban: boolean, index: number, id: number) => {
    const current = isLaneMode
      ? ban
        ? activeBanIds
        : activePickIds
      : ban
        ? cfg.autoBanPriorityIds
        : cfg.autoPickPriorityIds;
    const slots = [current[0] ?? 0, current[1] ?? 0, current[2] ?? 0];
    slots[index] = id;
    const next = [...new Set(slots.filter((x) => x > 0))];

    if (isLaneMode) {
      updateActiveAccount((a) => {
        const prev = a.lanePresets[editLane] ?? {
          primary: [],
          backup: [],
          bans: [],
          autoPick: false,
          autoBan: false,
        };
        return {
          ...a,
          lanePresets: {
            ...a.lanePresets,
            [editLane]: ban
              ? { ...prev, bans: next }
              : { ...prev, primary: next.slice(0, 1), backup: next.slice(1) },
          },
        };
      });
      return;
    }

    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        ...(ban
          ? { autoBanChampionId: next[0] ?? 0, autoBanPriorityIds: next }
          : { autoPickChampionId: next[0] ?? 0, autoPickPriorityIds: next }),
      },
    }));
  };

  const togglePickOrBan = (key: "autoPick" | "autoBan", next: boolean) => {
    const label = key === "autoPick" ? "自动选人" : "自动禁选";
    if (isLaneMode) {
      updateActiveAccount((a) => {
        const prev = a.lanePresets[editLane] ?? {
          primary: [],
          backup: [],
          bans: [],
          autoPick: false,
          autoBan: false,
        };
        return {
          ...a,
          lanePresets: {
            ...a.lanePresets,
            [editLane]: { ...prev, [key]: next },
          },
        };
      });
      pushToast({
        tone: next ? "success" : "info",
        title: `${currentLaneLabel}${label}已${next ? "开启" : "关闭"}`,
      });
      return;
    }
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, [key]: next },
    }));
    pushToast({ tone: next ? "success" : "info", title: `默认${label}已${next ? "开启" : "关闭"}` });
  };

  const updateLobbyPosition = (primary: LaneRole, secondary: LaneRole) => {
    const cleanSecondary = primary !== "FLEX" && secondary === primary ? "FLEX" : secondary;
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        preferredLane: primary,
        secondaryLane: cleanSecondary,
      },
    }));
  };

  const toggleLobbyPos = (next: boolean) => {
    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: { ...a.prophetConfig, autoSetLobbyPositions: next },
    }));
    const pLabel = LOBBY_POSITIONS.find((p) => p.id === lobbyPrimary)?.label ?? "中单";
    const sLabel = LOBBY_POSITIONS.find((p) => p.id === lobbySecondary)?.label ?? "补位";
    pushToast({
      tone: next ? "success" : "info",
      title: next ? `进房自动选位置已开启（${pLabel} / ${sLabel}）` : "进房间自动选位置已关闭",
    });
  };

  return (
    <div className="space-y-2">
      {/* 1. 分路英雄预置标签栏（只切编辑面板，不动房间位置配置，确保零位移） */}
      <div className="flex h-9 min-h-[36px] flex-nowrap items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-2.5">
        <div className="flex min-w-0 flex-nowrap items-center gap-1">
          <span className="mr-1 inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[var(--sg-ink-1)]">
            分路预置
            <InfoHint text="每个分路的自动选人/自动禁选均可独立开关。只玩 1~2 个位置时，把不常打的分路保持关闭即可，补位到对应位置也不会强行乱选；标题小圆点表示该路已开启自动选禁。" />
          </span>
          {LANE_OPTIONS.map((lane) => {
            const active = editLane === lane.id;
            const laneCfg = lane.id === "FLEX" ? null : account.lanePresets[lane.id];
            const hasActiveRule =
              lane.id === "FLEX"
                ? cfg.autoPick || cfg.autoBan
                : Boolean(laneCfg?.autoPick || laneCfg?.autoBan);
            return (
              <button
                key={lane.id}
                type="button"
                onClick={() => setEditLane(lane.id)}
                className={`relative inline-flex h-[24px] shrink-0 items-center gap-1 whitespace-nowrap rounded-[7px] px-2 text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--sg-blue-soft)] font-semibold text-[var(--sg-blue-deep)]"
                    : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)]"
                }`}
              >
                <span>{lane.label}</span>
                {hasActiveRule ? (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sg-blue)]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. 独立固定的「进房间自动选位置」条：明确可选 首选 + 次选，不随分路标签切换晃动 */}
      <div className="flex h-9 min-h-[36px] flex-nowrap items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-2.5 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--sg-ink-0)]">
            进房间自动选位置
            <InfoHint text="进入排位或征召模式组队房间时，自动向客户端设置首选与次选位置（大乱斗等无选路模式自动忽略）。" />
          </span>
          <div className={`flex items-center gap-1.5 transition-opacity ${lobbyAutoEnabled ? "opacity-100" : "opacity-65"}`}>
            <span className="text-[var(--sg-ink-2)]">首选</span>
            <select
              aria-label="进房间首选位置"
              value={lobbyPrimary}
              onChange={(e) => updateLobbyPosition(e.target.value as LaneRole, lobbySecondary)}
              className="h-6 rounded-[6px] border border-[var(--sg-glass-stroke)] bg-white/85 px-1.5 py-0 text-[11px] font-medium text-[var(--sg-ink-0)]"
            >
              {LOBBY_POSITIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <span className="text-[var(--sg-ink-2)]">次选</span>
            <select
              aria-label="进房间次选位置"
              value={lobbySecondary}
              onChange={(e) => updateLobbyPosition(lobbyPrimary, e.target.value as LaneRole)}
              className="h-6 rounded-[6px] border border-[var(--sg-glass-stroke)] bg-white/85 px-1.5 py-0 text-[11px] font-medium text-[var(--sg-ink-0)]"
            >
              {LOBBY_POSITIONS.map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  disabled={lobbyPrimary !== "FLEX" && p.id === lobbyPrimary}
                >
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Switch
          checked={lobbyAutoEnabled}
          onChange={toggleLobbyPos}
          ariaLabel="进房间自动选位置"
        />
      </div>

      {/* 3. 自动选人与自动禁选 */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
              <span>自动选人锁定</span>
              <InfoHint text="仅在当前选定分路开启该开关时生效。进入选人回合随机延迟 0.4s–0.95s 锁定；不常打的位置保持关闭即可。" />
            </div>
            <Switch
              checked={autoPickEnabled}
              onChange={(v) => togglePickOrBan("autoPick", v)}
              ariaLabel={`${currentLaneLabel}自动选人开关`}
            />
          </div>

          <div className={`grid min-w-0 gap-1.5 transition-opacity ${autoPickEnabled ? "opacity-100" : "opacity-65"}`}>
            {["首选", "备选", "第三顺位"].map((label, index) => (
              <div key={label} className="grid min-w-0 grid-cols-[52px_minmax(0,1fr)] items-center gap-1">
                <span className="text-[11px] text-[var(--sg-ink-2)]">{label}</span>
                <ChampionPicker
                  ariaLabel={`${currentLaneLabel}自动选人${label}英雄`}
                  value={activePickIds[index] ?? 0}
                  onChange={(id) => setSlot(false, index, id)}
                  className="h-8 text-[12px]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
              <span>自动禁选<span className="hidden lg:inline">（仅排位/避让）</span></span>
              <InfoHint text="仅在有禁用阶段且本分路开启该开关时生效，随机延迟 0.35s–0.95s；若首选已被队友预选则自动跳过绝不误 Ban。" />
            </div>
            <Switch
              checked={autoBanEnabled}
              onChange={(v) => togglePickOrBan("autoBan", v)}
              ariaLabel={`${currentLaneLabel}自动禁选开关`}
            />
          </div>

          <div className={`grid min-w-0 gap-1.5 transition-opacity ${autoBanEnabled ? "opacity-100" : "opacity-65"}`}>
            {["首选", "备选", "第三顺位"].map((label, index) => (
              <div key={label} className="grid min-w-0 grid-cols-[52px_minmax(0,1fr)] items-center gap-1">
                <span className="text-[11px] text-[var(--sg-ink-2)]">{label}</span>
                <ChampionPicker
                  ariaLabel={`${currentLaneLabel}自动禁用${label}英雄`}
                  value={activeBanIds[index] ?? 0}
                  onChange={(id) => setSlot(true, index, id)}
                  className="h-8 text-[12px]"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
