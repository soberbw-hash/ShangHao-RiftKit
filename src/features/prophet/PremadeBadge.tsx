import { Users } from "lucide-react";

const PREMADE_COLOR_MAP: Record<string, { bar: string; badge: string }> = {
  "双排 A": {
    bar: "bg-[#4da3ff]",
    badge: "bg-[rgba(77,163,255,0.14)] text-[#6cb4ff]",
  },
  "双排 B": {
    bar: "bg-[#e5a93b]",
    badge: "bg-[rgba(229,169,59,0.14)] text-[#e5a93b]",
  },
  "三排 C": {
    bar: "bg-[#22c58b]",
    badge: "bg-[rgba(34,197,139,0.14)] text-[#22c58b]",
  },
};

export function getPremadeStyle(group?: string) {
  if (!group) return null;
  return (
    PREMADE_COLOR_MAP[group] ?? {
      bar: "bg-[#a78bfa]",
      badge: "bg-[rgba(167,139,250,0.14)] text-[#c4b5fd]",
    }
  );
}

export const PremadeBadge = ({
  duoGroup,
  isShangHaoMate,
}: {
  duoGroup?: string;
  isShangHaoMate?: boolean;
}) => {
  const style = getPremadeStyle(duoGroup);
  return (
    <>
      {isShangHaoMate ? (
        <span className="inline-flex h-[18px] shrink-0 items-center gap-1 rounded px-1.5 text-[10px] font-medium bg-[var(--sg-success-soft)] text-[var(--sg-success)]">
          <Users className="h-2.5 w-2.5" /> 上号车队
        </span>
      ) : null}
      {duoGroup && style ? (
        <span
          className={`inline-flex h-[18px] shrink-0 items-center gap-1 rounded px-1.5 text-[10px] font-medium ${style.badge}`}
        >
          {duoGroup}
        </span>
      ) : null}
    </>
  );
};
