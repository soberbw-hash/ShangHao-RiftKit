import { Sparkles } from "lucide-react";
import { ChampionAvatar } from "@/components/LoLAssets";
import { cn } from "@/design-system/components";
import type { ChampionGrowthProfile } from "@/features/growth/profile";

/**
 * 个人英雄表现雷达图。
 *
 * 形态参考产品设计稿：左侧英雄 + 标题，右上角综合评分，中间六维雷达，
 * 底部样本量 / 胜率 / KDA，最下方说明数据口径。
 * 颜色全部走设计系统变量，深色与浅色主题都成立。
 */
const CENTER = { x: 150, y: 108 };
const RADIUS = 73;
const LABEL_RADIUS = 97;

const axisPoint = (index: number, radius: number) => {
  const angle = (Math.PI * 2 * index) / 6 - Math.PI / 2;
  return {
    x: CENTER.x + Math.cos(angle) * radius,
    y: CENTER.y + Math.sin(angle) * radius,
  };
};

const polygonPoints = (ratios: number[]) =>
  ratios
    .map((ratio, i) => {
      const p = axisPoint(i, RADIUS * Math.max(0.06, ratio));
      return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
    })
    .join(" ");

const gridPoints = (scale: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const p = axisPoint(i, RADIUS * scale);
    return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  }).join(" ");

const CONFIDENCE_TEXT: Record<ChampionGrowthProfile["confidence"], string> = {
  low: "样本不足，仅供参考",
  medium: "样本一般",
  high: "样本充足",
};

export const GrowthRadarCard = ({
  profile,
  className,
}: {
  profile: ChampionGrowthProfile;
  className?: string;
}) => {
  const ratios = profile.dims.map((d) => d.ratio);
  const isAccount = profile.scope === "account";

  return (
    <div
      className={cn(
        "flex flex-col rounded-[12px] border border-[var(--sg-hairline)] bg-[var(--sg-content-surface)] px-3.5 py-3 shadow-[var(--sg-content-shadow)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {isAccount ? (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]">
              <Sparkles className="h-4 w-4" />
            </span>
          ) : (
            <ChampionAvatar champRef={profile.championId} size="sm" />
          )}
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-[var(--sg-ink-0)]">
              {isAccount ? "综合能力画像" : "个人英雄表现"}
            </div>
            <div className="truncate text-[11px] text-[var(--sg-ink-2)]">
              {isAccount
                ? `近 ${profile.sample} 场 · 全部英雄 · ${CONFIDENCE_TEXT[profile.confidence]}`
                : `${profile.championName} · 近 ${profile.sample} 场 · ${CONFIDENCE_TEXT[profile.confidence]}`}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[20px] font-semibold leading-none tabular-nums text-[var(--sg-success)]">
            {profile.overall.toFixed(1)}
          </div>
          <div className="mt-0.5 text-[10px] text-[var(--sg-ink-2)]">综合评分</div>
        </div>
      </div>

      <svg
        viewBox="0 0 300 216"
        className="mt-0.5 min-h-0 w-full flex-1"
        role="img"
        aria-label={`${isAccount ? "账号" : profile.championName} 六维表现：${profile.dims
          .map((d) => `${d.label} ${Math.round(d.ratio * 100)}`)
          .join("，")}`}
      >
        {/* 网格：三圈 + 轴线 */}
        {[0.33, 0.66, 1].map((scale) => (
          <polygon
            key={scale}
            points={gridPoints(scale)}
            fill="none"
            stroke="var(--sg-divider)"
            strokeWidth={1}
          />
        ))}
        {Array.from({ length: 6 }, (_, i) => {
          const p = axisPoint(i, RADIUS);
          return (
            <line
              key={i}
              x1={CENTER.x}
              y1={CENTER.y}
              x2={p.x}
              y2={p.y}
              stroke="var(--sg-divider)"
              strokeWidth={1}
            />
          );
        })}

        {/* 数据多边形 */}
        <polygon
          points={polygonPoints(ratios)}
          fill="var(--sg-blue)"
          fillOpacity={0.14}
          stroke="var(--sg-blue)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {ratios.map((ratio, i) => {
          const p = axisPoint(i, RADIUS * Math.max(0.06, ratio));
          return <circle key={i} cx={p.x} cy={p.y} r={2.6} fill="var(--sg-blue)" />;
        })}

        {/* 轴标签 */}
        {profile.dims.map((dim, i) => {
          const p = axisPoint(i, LABEL_RADIUS);
          const anchor =
            Math.abs(p.x - CENTER.x) < 6 ? "middle" : p.x > CENTER.x ? "start" : "end";
          return (
            <text
              key={dim.key}
              x={p.x}
              y={p.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              fontSize={12}
              fill="var(--sg-ink-1)"
            >
              {dim.label}
            </text>
          );
        })}
      </svg>

      <div className="mt-0.5 grid grid-cols-3 gap-2 border-t border-[var(--sg-divider)] pt-2 text-center">
        {[
          { label: "样本数量", value: `${profile.sample} 场` },
          { label: "近期胜率", value: `${profile.winRate}%` },
          { label: "平均 KDA", value: profile.avgKda.toFixed(1) },
        ].map((item) => (
          <div key={item.label}>
            <div className="text-[10px] text-[var(--sg-ink-2)]">{item.label}</div>
            <div className="mt-0.5 text-[13px] font-semibold tabular-nums text-[var(--sg-ink-0)]">
              {item.value}
            </div>
          </div>
        ))}
      </div>

    </div>
  );
};
