import React, { useEffect, useState } from "react";
import { cn } from "@/design-system/components";
import {
  getAbilityCdnFallbackUrl,
  getAbilityIconUrl,
  getAugmentCdnFallbackUrl,
  getAugmentIconUrl,
  getChampionCdnFallbackUrl,
  getChampionIconUrl,
  getItemCdnFallbackUrl,
  getItemDisplayName,
  getItemIconUrl,
  getRankCrestUrl,
  getRuneCdnFallbackUrl,
  getRuneDisplayName,
  getRuneIconUrl,
  getSpellCdnFallbackUrl,
  getSpellDisplayName,
  getSpellIconUrl,
} from "@/data/lolAssets";

interface FallbackImgProps {
  primarySrc: string | null;
  fallbackSrc?: string | null;
  alt: string;
  title?: string;
  className?: string;
  fallbackNode?: React.ReactNode;
}

const VectorMonogramFallback = ({ alt, className }: { alt: string; className?: string }) => (
  <span
    className={cn(
      "inline-flex items-center justify-center bg-[var(--sg-glass-bg-strong)] text-[10px] font-semibold text-[var(--sg-ink-2)]",
      className,
    )}
    title={alt}
  >
    <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] opacity-75" fill="none">
      <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" stroke="currentColor" strokeWidth="1.6" />
      <text x="12" y="15.5" textAnchor="middle" fill="currentColor" fontSize="9.5" fontWeight="700">
        {alt.slice(0, 1)}
      </text>
    </svg>
  </span>
);

const AssetImage = ({ primarySrc, fallbackSrc, alt, title, className, fallbackNode }: FallbackImgProps) => {
  const [srcState, setSrcState] = useState<"primary" | "fallback" | "error">(
    primarySrc ? "primary" : fallbackSrc ? "fallback" : "error",
  );

  useEffect(() => {
    setSrcState(primarySrc ? "primary" : fallbackSrc ? "fallback" : "error");
  }, [primarySrc, fallbackSrc]);

  const activeSrc =
    srcState === "primary" ? primarySrc : srcState === "fallback" ? (fallbackSrc ?? null) : null;

  if (!activeSrc) {
    return <>{fallbackNode ?? <VectorMonogramFallback alt={alt} className={className} />}</>;
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      title={title ?? alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (srcState === "primary" && fallbackSrc) {
          setSrcState("fallback");
        } else {
          setSrcState("error");
        }
      }}
      className={className}
    />
  );
};

export const ChampionAvatar = ({
  champRef,
  name,
  size = "md",
  rounded = "circle",
  teamBorder,
  className,
}: {
  champRef: number | string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  rounded?: "circle" | "square";
  teamBorder?: "blue" | "red";
  className?: string;
}) => {
  const dimMap = {
    xs: "h-5 w-5",
    sm: "h-7 w-7",
    md: "h-9 w-9",
    lg: "h-11 w-11",
    xl: "h-14 w-14",
  };
  const borderClass =
    teamBorder === "blue"
      ? "ring-2 ring-[#3b82f6]/75"
      : teamBorder === "red"
        ? "ring-2 ring-[#ef4444]/75"
        : "border border-white/75 dark:border-white/20";

  const label = name ?? String(champRef);

  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden bg-[#0e1928] shadow-sm",
        rounded === "circle" ? "rounded-full" : "rounded-[10px]",
        borderClass,
        dimMap[size],
        className,
      )}
      title={label}
    >
      <AssetImage
        primarySrc={getChampionIconUrl(champRef)}
        fallbackSrc={getChampionCdnFallbackUrl(champRef)}
        alt={label}
        title={label}
        className="h-full w-full scale-[1.08] object-cover"
      />
    </div>
  );
};

export const AbilityIcon = ({
  champKey,
  slot,
  name,
  size = "sm",
}: {
  champKey: string;
  slot: "P" | "Q" | "W" | "E" | "R";
  name: string;
  size?: "sm" | "md";
}) => {
  const dim = size === "md" ? "h-8 w-8" : "h-6 w-6";
  return (
    <div className={cn("relative shrink-0 overflow-hidden rounded-[7px] border border-white/50 bg-[#0d192b] shadow-xs", dim)}>
      <AssetImage
        primarySrc={getAbilityIconUrl(champKey, slot)}
        fallbackSrc={getAbilityCdnFallbackUrl(champKey, slot)}
        alt={`${slot} · ${name}`}
        title={`${slot} · ${name}`}
        className="h-full w-full object-cover"
      />
      <span className="absolute bottom-0 right-0 rounded-tl-[4px] bg-black/75 px-1 text-[8.5px] font-bold leading-tight text-[#f4d786]">
        {slot}
      </span>
    </div>
  );
};

export const ItemIcon = ({
  itemRef,
  size = "sm",
  className,
}: {
  itemRef: number | string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) => {
  const dimMap = {
    xs: "h-5 w-5 rounded-[5px]",
    sm: "h-6 w-6 rounded-[6px]",
    md: "h-8 w-8 rounded-[8px]",
    lg: "h-10 w-10 rounded-[10px]",
  };
  const label = getItemDisplayName(itemRef);
  const src = getItemIconUrl(itemRef);

  if (!src) {
    return (
      <div
        className={cn(
          "shrink-0 border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)]/70 opacity-60",
          dimMap[size],
          className,
        )}
        title={label}
      />
    );
  }

  return (
    <div
      className={cn(
        "shrink-0 overflow-hidden border border-[#d6b364]/45 bg-[#0e1a2b] shadow-xs",
        dimMap[size],
        className,
      )}
      title={label}
    >
      <AssetImage
        primarySrc={src}
        fallbackSrc={getItemCdnFallbackUrl(itemRef)}
        alt={label}
        title={label}
        className="h-full w-full object-cover"
      />
    </div>
  );
};

export const ItemSlotRow = ({
  items,
  maxSlots = 6,
  size = "sm",
}: {
  items: Array<number | string>;
  maxSlots?: number;
  size?: "xs" | "sm" | "md";
}) => {
  const slots = Array.from({ length: maxSlots }, (_, idx) => items[idx] ?? 0);
  return (
    <div className="flex items-center gap-1">
      {slots.map((it, idx) => (
        <ItemIcon key={`${idx}-${it}`} itemRef={it} size={size} />
      ))}
    </div>
  );
};

export const SpellRuneCluster = ({
  spells,
  keystoneRune,
  size = "sm",
}: {
  spells: [number, number];
  keystoneRune?: number | string;
  size?: "xs" | "sm";
}) => {
  const dim = size === "xs" ? "h-4 w-4 rounded-[4px]" : "h-5 w-5 rounded-[5px]";
  const runeDim = size === "xs" ? "h-4 w-4" : "h-5 w-5";
  const runeSrc = keystoneRune ? getRuneIconUrl(keystoneRune) : null;
  const runeName = keystoneRune ? getRuneDisplayName(keystoneRune) : "";

  return (
    <div className="flex items-center gap-1">
      <div className="flex flex-col gap-0.5">
        {spells.map((spId, idx) => (
          <AssetImage
            key={`${spId}-${idx}`}
            primarySrc={getSpellIconUrl(spId)}
            fallbackSrc={getSpellCdnFallbackUrl(spId)}
            alt={getSpellDisplayName(spId)}
            title={getSpellDisplayName(spId)}
            className={cn("border border-white/30 bg-[#0d192b] object-cover", dim)}
          />
        ))}
      </div>
      {runeSrc ? (
        <div
          className={cn(
            "flex items-center justify-center rounded-full border border-[#d6b364]/45 bg-[#121f33] p-0.5 shadow-xs",
            runeDim,
          )}
          title={`基石符文 · ${runeName}`}
        >
          <AssetImage
            primarySrc={runeSrc}
            fallbackSrc={keystoneRune ? getRuneCdnFallbackUrl(keystoneRune) : null}
            alt={runeName}
            title={runeName}
            className="h-full w-full object-contain"
          />
        </div>
      ) : null}
    </div>
  );
};

export const RuneBadge = ({
  runeRef,
  size = "sm",
}: {
  runeRef: number | string;
  size?: "sm" | "md" | "lg";
}) => {
  const dim = size === "lg" ? "h-10 w-10 p-1.5" : size === "md" ? "h-8 w-8 p-1" : "h-6 w-6 p-0.5";
  const src = getRuneIconUrl(runeRef);
  const name = getRuneDisplayName(runeRef);
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border border-[#e0b861]/55 bg-[linear-gradient(155deg,#182a45_0%,#0c1728_100%)] shadow-xs",
        dim,
      )}
      title={name}
    >
      <AssetImage
        primarySrc={src}
        fallbackSrc={getRuneCdnFallbackUrl(runeRef)}
        alt={name}
        title={name}
        className="h-full w-full object-contain"
      />
    </div>
  );
};

export const RankCrestBadge = ({
  tierText,
  lp,
  compact = false,
}: {
  tierText?: string | null;
  lp?: number | null;
  compact?: boolean;
}) => {
  const label = tierText ?? "翡翠 II";
  const src = getRankCrestUrl(label);
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-2 py-0.5 text-[11px] font-medium text-[var(--sg-ink-1)]">
      <AssetImage
        primarySrc={src}
        alt={label}
        title={label}
        className={compact ? "h-3.5 w-3.5" : "h-4 w-4"}
      />
      <span>{label}</span>
      {lp !== null && lp !== undefined ? (
        <span className="tabular-nums text-[var(--sg-ink-2)]">· {lp} LP</span>
      ) : null}
    </span>
  );
};

export const AugmentCrest = ({
  augmentId,
  name,
  tier,
  iconUrl,
  cdnFallbackUrl,
}: {
  augmentId?: string;
  name?: string;
  tier: "银色" | "金色" | "棱彩";
  iconUrl?: string;
  cdnFallbackUrl?: string;
}) => {
  const styles =
    tier === "棱彩"
      ? {
          bg: "from-[#f472b6]/30 via-[#a78bfa]/25 to-[#38bdf8]/30",
          ring: "border-[#c084fc]/60",
          inner: "#f5d0fe",
        }
      : tier === "金色"
        ? {
            bg: "from-[#fde68a]/25 via-[#eab308]/20 to-[#b45309]/25",
            ring: "border-[#eab308]/55",
            inner: "#fef08a",
          }
        : {
            bg: "from-[#cbd5e1]/20 via-[#94a3b8]/15 to-[#475569]/25",
            ring: "border-[#94a3b8]/45",
            inner: "#e2e8f0",
          };

  const primarySrc = iconUrl ?? (augmentId ? getAugmentIconUrl(augmentId) : null);
  const fallbackSrc = cdnFallbackUrl ?? (augmentId ? getAugmentCdnFallbackUrl(augmentId) : null);

  return (
    <div
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border bg-gradient-to-br bg-[#0f1624] p-1",
        styles.bg,
        styles.ring,
      )}
      title={name ? `${name}（${tier}海克斯强化）` : `${tier}海克斯强化`}
    >
      <AssetImage
        primarySrc={primarySrc}
        fallbackSrc={fallbackSrc}
        alt={name ?? tier}
        title={name ?? `${tier}海克斯强化`}
        className="h-full w-full rounded-[6px] object-cover"
        fallbackNode={
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
            <polygon
              points="12,2.5 20,7 20,17 12,21.5 4,17 4,7"
              stroke={styles.inner}
              strokeWidth="1.9"
              fill="rgba(12,22,40,0.32)"
            />
            <polygon points="12,6.5 16,12 12,17.5 8,12" fill={styles.inner} />
          </svg>
        }
      />
    </div>
  );
};
