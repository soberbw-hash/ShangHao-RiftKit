import { useState } from "react";
import { InfoHint, Switch } from "@/design-system/components";
import { ChampionPicker } from "@/components/ChampionPicker";
import { getActiveAccount, useAppStore } from "@/stores/appStore";
import type { LaneRole } from "@/types/domain";

const LANE_OPTIONS: Array<{ id: LaneRole; label: string }> = [
  { id: "FLEX", label: "通用" },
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

function updateSlotList(current: number[], index: number, id: number): number[] {
  const slots = [current[0] ?? 0, current[1] ?? 0, current[2] ?? 0];
  if (id > 0) {
    // 同一英雄不会重复出现在两个顺位里；把原位清零再放到目标顺位
    for (let i = 0; i < 3; i += 1) {
      if (slots[i] === id) slots[i] = 0;
    }
  }
  slots[index] = id > 0 ? id : 0;
  while (slots.length > 0 && slots[slots.length - 1] === 0) {
    slots.pop();
  }
  return slots;
}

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
    inheritPick: false,
    customBan: false,
  };
  // 具体分路页签直接编辑本路配置（不再提供「通用 / 本路」切换）；只有「通用」页签编辑全局顺位
  const activePickIds = isLaneMode
    ? [lanePreset.primary[0] ?? 0, lanePreset.backup[0] ?? 0, lanePreset.backup[1] ?? 0]
    : cfg.autoPickPriorityIds;
  const activeBanIds = isLaneMode ? lanePreset.bans.slice(0, 3) : cfg.autoBanPriorityIds;

  // 旧配置里若该路仍标着跟随通用（inheritPick）或共用全局禁选（!customBan），后端并未启用本路配置，
  // 开关按实际未开启展示；用户一改本路内容或拨动开关就会把本路配置启用
  const autoPickEnabled = isLaneMode
    ? Boolean(lanePreset.autoPick) && !lanePreset.inheritPick
    : cfg.autoPick;
  const autoBanEnabled = isLaneMode
    ? Boolean(lanePreset.autoBan) && Boolean(lanePreset.customBan)
    : cfg.autoBan;
  const currentLaneLabel = LANE_OPTIONS.find((l) => l.id === editLane)?.label ?? "通用";

  const lobbyPrimary: LaneRole = cfg.preferredLane ?? "MID";
  const lobbySecondary: LaneRole = cfg.secondaryLane ?? "FLEX";
  const lobbyAutoEnabled = Boolean(cfg.autoSetLobbyPositions);

  const setSlot = (ban: boolean, index: number, id: number) => {
    const current = ban ? activeBanIds : activePickIds;
    const next = updateSlotList(current, index, id);

    if (ban) {
      if (isLaneMode) {
        updateActiveAccount((a) => {
          const prev = a.lanePresets[editLane] ?? {
            primary: [],
            backup: [],
            bans: [],
            autoPick: false,
            inheritPick: false,
            customBan: true,
          };
          return {
            ...a,
            lanePresets: {
              ...a.lanePresets,
              [editLane]: { ...prev, customBan: true, bans: next },
            },
          };
        });
        return;
      }
      updateActiveAccount((a) => ({
        ...a,
        prophetConfig: {
          ...a.prophetConfig,
          autoBanChampionId: next.find((x) => x > 0) ?? 0,
          autoBanPriorityIds: next,
        },
      }));
      return;
    }

    if (isLaneMode) {
      updateActiveAccount((a) => {
        const prev = a.lanePresets[editLane] ?? {
          primary: [],
          backup: [],
          bans: [],
          autoPick: false,
          inheritPick: false,
          customBan: false,
        };
        const backup = next.slice(1);
        while (backup.length > 0 && backup[backup.length - 1] === 0) backup.pop();
        return {
          ...a,
          lanePresets: {
            ...a.lanePresets,
            [editLane]: {
              ...prev,
              inheritPick: false,
              primary: next[0] ? [next[0]] : [],
              backup,
            },
          },
        };
      });
      return;
    }

    updateActiveAccount((a) => ({
      ...a,
      prophetConfig: {
        ...a.prophetConfig,
        autoPickChampionId: next.find((x) => x > 0) ?? 0,
        autoPickPriorityIds: next,
      },
    }));
  };

  const togglePickOrBan = (key: "autoPick" | "autoBan", next: boolean) => {
    const label = key === "autoPick" ? "自动选人" : "自动禁选";
    if (key === "autoPick" && isLaneMode) {
      updateActiveAccount((a) => {
        const prev = a.lanePresets[editLane] ?? {
          primary: [],
          backup: [],
          bans: [],
          autoPick: false,
          inheritPick: false,
          customBan: false,
        };
        // 本路还没配过英雄时，先用「通用」顺位垫底，开启即可生效，之后可再改
        const hasHeroes = prev.primary.some((id) => id > 0) || prev.backup.some((id) => id > 0);
        return {
          ...a,
          lanePresets: {
            ...a.lanePresets,
            [editLane]: {
              ...prev,
              inheritPick: false,
              autoPick: next,
              ...(hasHeroes
                ? {}
                : {
                    primary: a.prophetConfig.autoPickPriorityIds[0]
                      ? [a.prophetConfig.autoPickPriorityIds[0]]
                      : [],
                    backup: a.prophetConfig.autoPickPriorityIds.slice(1, 3),
                  }),
            },
          },
        };
      });
      pushToast({
        tone: next ? "success" : "info",
        title: `${currentLaneLabel}${label}已${next ? "开启" : "关闭"}`,
      });
      return;
    }

    if (key === "autoBan" && isLaneMode) {
      updateActiveAccount((a) => {
        const prev = a.lanePresets[editLane] ?? {
          primary: [],
          backup: [],
          bans: [],
          autoPick: false,
          inheritPick: false,
          customBan: true,
        };
        return {
          ...a,
          lanePresets: {
            ...a.lanePresets,
            [editLane]: {
              ...prev,
              customBan: true,
              autoBan: next,
              // 本路还没填过禁选时，先用「通用」禁选池垫底
              bans: prev.bans.some((id) => id > 0)
                ? prev.bans
                : a.prophetConfig.autoBanPriorityIds.slice(0, 3),
            },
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
    pushToast({
      tone: next ? "success" : "info",
      title: `${key === "autoBan" ? "排位通用" : "通用"}${label}已${next ? "开启" : "关闭"}`,
    });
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
      {/* 1. 独立固定的「进房间自动选位置」条：明显边框按钮区分可点区域，不随分路标签切换晃动 */}
      <div className="flex h-10 min-h-[40px] flex-nowrap items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-2.5 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--sg-ink-0)]">
            进房间自动选位置
            <InfoHint text="进入排位或征召模式组队房间时，自动向客户端设置首选与次选位置（匹配/大乱斗等无选路模式自动忽略）。" />
          </span>
          <div className={`flex items-center gap-1.5 transition-opacity ${lobbyAutoEnabled ? "opacity-100" : "opacity-75"}`}>
            <span className="text-[var(--sg-ink-2)]">首选</span>
            <select
              aria-label="进房间首选位置"
              value={lobbyPrimary}
              onChange={(e) => updateLobbyPosition(e.target.value as LaneRole, lobbySecondary)}
              className="h-7 min-w-[68px] cursor-pointer rounded-[8px] border border-[var(--sg-blue)]/25 bg-[var(--sg-surface-elevated)] px-2 py-0 text-[11px] font-semibold text-[var(--sg-ink-0)] shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition hover:border-[var(--sg-blue)]/55 focus:border-[var(--sg-blue)] focus:outline-none"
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
              className="h-7 min-w-[68px] cursor-pointer rounded-[8px] border border-[var(--sg-blue)]/25 bg-[var(--sg-surface-elevated)] px-2 py-0 text-[11px] font-semibold text-[var(--sg-ink-0)] shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition hover:border-[var(--sg-blue)]/55 focus:border-[var(--sg-blue)] focus:outline-none"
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

      {/* 2. 分路英雄预置标签栏（只切编辑面板，不动房间位置配置，确保零位移） */}
      <div className="flex h-9 min-h-[36px] flex-nowrap items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-glass-bg-soft)] px-2.5">
        <div className="flex min-w-0 flex-nowrap items-center gap-1">
          <span className="mr-1 inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[var(--sg-ink-1)]">
            分路预置
            <InfoHint text="「通用」作为匹配/无分路与排位兜底预设；排位各分路默认独立保护（不常打的分路保持关闭不会乱选），也可切到「通用」直接套用同一套顺位。" />
          </span>
          {LANE_OPTIONS.map((lane) => {
            const active = editLane === lane.id;
            const laneCfg = lane.id === "FLEX" ? null : account.lanePresets[lane.id];
            const hasActiveRule =
              lane.id === "FLEX"
                ? cfg.autoPick || cfg.autoBan
                : Boolean(
                    (!laneCfg?.inheritPick && laneCfg?.autoPick) ||
                      (laneCfg?.customBan && laneCfg?.autoBan),
                  );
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

      {/* 3. 自动选人与自动禁选 */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
              <span className="truncate">自动选人</span>
              <InfoHint
                text={
                  isLaneMode
                    ? `「${currentLaneLabel}」本路选人顺位：仅排位分到该分路且开启时生效；不常打的分路保持关闭就不会乱选。`
                    : "用于匹配/无分路模式（以及排位里各分路的兜底）；不填满可留空。"
                }
              />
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
                  allowClear
                  emptyLabel="留空（不选该顺位）"
                  onChange={(id) => setSlot(false, index, id)}
                  className="h-8 text-[12px]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-[12px] bg-[var(--sg-glass-bg-soft)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-[var(--sg-ink-0)]">
              <span className="truncate">自动禁选</span>
              <InfoHint
                text={
                  isLaneMode
                    ? `「${currentLaneLabel}」本路禁选顺位：仅分到该分路时生效；自动避让队友预选绝不误 Ban，不想填满可留空。`
                    : "用于匹配/无分路与排位兜底；自动避让队友预选绝不误 Ban，不想填满可留空。"
                }
              />
            </div>
            <Switch
              checked={autoBanEnabled}
              onChange={(v) => togglePickOrBan("autoBan", v)}
              ariaLabel={`${isLaneMode ? currentLaneLabel : "全局"}自动禁选开关`}
            />
          </div>

          <div className={`grid min-w-0 gap-1.5 transition-opacity ${autoBanEnabled ? "opacity-100" : "opacity-65"}`}>
            {["首选", "备选", "第三顺位"].map((label, index) => (
              <div key={label} className="grid min-w-0 grid-cols-[52px_minmax(0,1fr)] items-center gap-1">
                <span className="text-[11px] text-[var(--sg-ink-2)]">{label}</span>
                <ChampionPicker
                  ariaLabel={`${isLaneMode ? currentLaneLabel : "全局"}自动禁用${label}英雄`}
                  value={activeBanIds[index] ?? 0}
                  allowClear
                  emptyLabel="留空（不禁该顺位）"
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
