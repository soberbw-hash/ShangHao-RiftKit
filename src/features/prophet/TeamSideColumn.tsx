import type { ComputedScoutSlot } from "./chatReportFormatter";
import { PlayerScoutCard, type PlayerNoteEntry } from "./PlayerScoutCard";

export const TeamSideColumn = ({
  team,
  items,
  playerNotes,
  selectedSlotId,
  onSelectSlot,
}: {
  team: "blue" | "red";
  items: ComputedScoutSlot[];
  playerNotes: Record<string, PlayerNoteEntry>;
  selectedSlotId: string | null;
  onSelectSlot: (item: ComputedScoutSlot) => void;
}) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between px-1 text-[11.5px] font-semibold">
      <span className={team === "blue" ? "text-[#4da3ff]" : "text-[#e25c69]"}>
        {team === "blue" ? `己方阵营 · ${items.length} 人` : `敌方阵营 · ${items.length} 人`}
      </span>
      <span className="text-[var(--sg-ink-2)] font-normal">点击卡片查看 10 场战绩与避坑标记</span>
    </div>
    <div className="space-y-1.5">
      {items.map((item) => (
        <PlayerScoutCard
          key={item.slot.slotId}
          item={item}
          note={playerNotes[item.slot.displayName]}
          selected={selectedSlotId === item.slot.slotId}
          onSelect={() => onSelectSlot(item)}
        />
      ))}
    </div>
  </div>
);
