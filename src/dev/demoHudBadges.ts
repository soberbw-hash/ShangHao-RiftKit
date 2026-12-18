/** 选人 HUD 徽章预览用的示例规格，直接喂给真实的 teamCard / badge 绘制函数。 */
import { benchBox, benchCornerBox, benchCorner, benchRate, cardBox, teamBox, type TeamCardSpec } from "@/features/augments/hudBadge";
import { benchGradeOf, benchToneOf, rateToneOf } from "@/features/augments/benchGrade";
import { demoNote, type TabNotePart } from "@/features/augments/tabNotes";

/** 2560×1440 选人画面 */
export const DEMO_BOUNDS = { width: 2560, height: 1440, draft: true };
/** 三张海克斯候选卡的中心（归一化），与真实 OCR 返回一致 */
const DEMO_CARD_ANCHORS = [
  { centerX: 0.2, centerY: 0.5 },
  { centerX: 0.5, centerY: 0.5 },
  { centerX: 0.8, centerY: 0.5 },
];

const TEAM_ROWS = [
  { floor: 1, games: 11, rate: "58.4%", tone: "gold" as const, dots: [true, true, false, true, true], kda: "6.2" },
  { floor: 2, games: 11, rate: "54.1%", tone: "aqua" as const, dots: [true, false, true, true, false], kda: "4.8" },
  { floor: 3, games: 8, rate: "49.8%", tone: "slate" as const, dots: [false, true, false, true, false], kda: "3.8" },
  { floor: 4, games: 13, rate: "61.2%", tone: "gold" as const, dots: [true, true, true, false, true], kda: "7.4" },
  { floor: 5, games: 10, rate: "52.6%", tone: "aqua" as const, dots: [true, false, true, true, true], kda: "4.1" },
];

export function demoTTeamCards(): TeamCardSpec[] {
  return TEAM_ROWS.map((r) => ({
    ...teamBox(DEMO_BOUNDS, r.floor),
    tone: r.tone,
    games: r.games,
    rate: r.rate,
    dots: r.dots,
    kda: r.kda,
  }));
}

// 覆盖 T1~T5 五档，便于预览确认每档配色与字形
const BENCH_RATES = [58.3, 53.2, 50.8, 47.6, 44.2, 56.8, 51.7, 49.1, 61.5, 45.4];
/** 备战席：每个头像返回「左上角档位角标 + 下方小胜率」两个绘制结果。 */
export function demoBenchBadges() {
  return BENCH_RATES.flatMap((rate, i) => [
    benchCorner({ ...benchCornerBox(DEMO_BOUNDS, i), grade: benchGradeOf(rate), color: benchToneOf(rate) }),
    benchRate({ ...benchBox(DEMO_BOUNDS, i), rate, color: rateToneOf(rate) }),
  ]);
}

const CARD_DATA = [
  { grade: "S", rate: "57.6%", color: "gold" },
  { grade: "A", rate: "53.1%", color: "aqua" },
  { grade: "T1", rate: "59.8%", color: "gold" },
];
export function demoCardBadges() {
  return CARD_DATA.map((c, i) => ({
    ...cardBox(DEMO_BOUNDS, DEMO_CARD_ANCHORS, i),
    color: c.color,
    first: `${c.grade} · 胜率 ${c.rate}`,
  }));
}

/** 局内按住计分板键：计分板左右两侧、对齐每一行的文字注释示例（几何与实机一致） */
export function demoTabNotes() {
  const left: TabNotePart[][] = [
    [{ text: "我 · ", color: "sub" }, { text: "纯大腿", color: "gold" }, { text: " 58%", color: "aqua" }, { text: " · 近5场4胜1负", color: "sub" }],
    [{ text: "上等马", color: "aqua" }, { text: " 54%", color: "aqua" }, { text: " · 近5场3胜2负", color: "sub" }],
    [{ text: "中等马", color: "slate" }, { text: " 49%", color: "danger" }, { text: " · 近5场2胜3负", color: "sub" }],
    [{ text: "下等马", color: "danger" }, { text: " 46%", color: "danger" }, { text: " · 近5场1胜4负", color: "sub" }],
    [{ text: "上等马", color: "aqua" }, { text: " 52%", color: "aqua" }, { text: " · 近5场3胜2负", color: "sub" }],
  ];
  const right: TabNotePart[][] = [
    [{ text: "通天代", color: "gold" }, { text: " 62%", color: "aqua" }, { text: " · 近5场5胜0负", color: "sub" }, { text: " · 重点盯防", color: "gold" }],
    [{ text: "上等马", color: "aqua" }, { text: " 55%", color: "aqua" }, { text: " · 近5场3胜2负", color: "sub" }],
    [{ text: "中等马", color: "slate" }, { text: " 50%", color: "aqua" }, { text: " · 近5场2胜3负", color: "sub" }],
    [{ text: "下等马", color: "danger" }, { text: " 47%", color: "danger" }, { text: " · 近5场2胜3负", color: "sub" }],
    [{ text: "中等马", color: "slate" }, { text: " 51%", color: "aqua" }, { text: " · 近5场3胜2负", color: "sub" }],
  ];
  const build = (side: "left" | "right", rowIndex: number, parts: TabNotePart[]) => {
    const note = demoNote(DEMO_BOUNDS, side, rowIndex, parts);
    return note ? { ...note, label: parts.map((p) => p.text).join("") } : null;
  };
  const out = [
    ...left.map((parts, i) => build("left", i, parts)),
    ...right.map((parts, i) => build("right", i, parts)),
  ];
  return out.filter((x): x is NonNullable<typeof x> => x !== null);
}
