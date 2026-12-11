/**
 * 海克斯强化档位的视觉配色。
 *
 * 这是「内容配色」而不是「界面主题色」：三种档位各有固定观感，
 * 换深色/浅色主题也不该改变棱彩的粉紫渐变。
 * 放在数据层，组件只消费，不再在 JSX 里内联一堆 hex。
 */
interface AugmentTierStyle {
  /** Tailwind 渐变类 */
  bg: string;
  /** Tailwind 描边类 */
  ring: string;
  /** SVG 描边/填充色（Tailwind 类无法覆盖 SVG 属性） */
  inner: string;
}

const AUGMENT_TIER_STYLES: Record<"银色" | "金色" | "棱彩", AugmentTierStyle> = {
  棱彩: {
    bg: "from-[#f472b6]/30 via-[#a78bfa]/25 to-[#38bdf8]/30",
    ring: "border-[#c084fc]/60",
    inner: "#f5d0fe",
  },
  金色: {
    bg: "from-[#fde68a]/25 via-[#eab308]/20 to-[#b45309]/25",
    ring: "border-[#eab308]/55",
    inner: "#fef08a",
  },
  银色: {
    bg: "from-[#cbd5e1]/20 via-[#94a3b8]/15 to-[#475569]/25",
    ring: "border-[#94a3b8]/45",
    inner: "#e2e8f0",
  },
};

export function augmentTierStyle(tier: "银色" | "金色" | "棱彩"): AugmentTierStyle {
  return AUGMENT_TIER_STYLES[tier] ?? AUGMENT_TIER_STYLES.银色;
}
