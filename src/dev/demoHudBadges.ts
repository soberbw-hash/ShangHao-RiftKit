/** 选人 HUD 徽章预览用的示例规格，直接喂给真实的 teamCard / badge 绘制函数。 */
import { benchBox, benchCornerBox, benchCorner, benchRate, cardBox, teamBox, type TeamCardSpec } from "@/features/augments/hudBadge";
import { benchGradeOf, benchToneOf, rateToneOf } from "@/features/augments/benchGrade";
import { demoNote, demoTierTag, type TabNotePart } from "@/features/augments/tabNotes";
import { lobbyCard } from "@/features/augments/lobbyCard";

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

/** 局内按住计分板键：行外「胜率 + KD」小字与行内 ID 右侧的档位称号示例（几何与实机一致） */
export function demoTabNotes() {
  const rows: Array<{
    name: string;
    tier: string;
    rate: number;
    kd: string;
  }> = [
    { name: "不进女色", tier: "纯大腿", rate: 58, kd: "10.8" },
    { name: "Hide on bush", tier: "上等马", rate: 54, kd: "6.2" },
    { name: "上分机器", tier: "中等马", rate: 49, kd: "4.1" },
    { name: "小猫咪", tier: "下等马", rate: 46, kd: "2.6" },
    { name: "阿狸", tier: "上等马", rate: 52, kd: "5.4" },
  ];
  const enemies: Array<{
    name: string;
    tier: string;
    rate: number;
    kd: string;
  }> = [
    { name: "Faker", tier: "通天代", rate: 62, kd: "12.4" },
    { name: "T1 Gumayusi", tier: "上等马", rate: 55, kd: "7.1" },
    { name: "通天代玩家", tier: "中等马", rate: 50, kd: "4.8" },
    { name: "敌方辅助", tier: "下等马", rate: 47, kd: "2.9" },
    { name: "中路选手", tier: "中等马", rate: 51, kd: "5.0" },
  ];
  const noteOf = (r: { rate: number; kd: string }): TabNotePart[] => [
    { text: "胜率 ", color: "sub" },
    { text: `${r.rate}%`, color: r.rate >= 50 ? "aqua" : "danger" },
    { text: " · KD ", color: "sub" },
    { text: r.kd, color: "ink" },
  ];
  const build = (side: "left" | "right", rowIndex: number, r: { name: string; tier: string; rate: number; kd: string }) => {
    const note = demoNote(DEMO_BOUNDS, side, rowIndex, noteOf(r));
    const tag = demoTierTag(DEMO_BOUNDS, side, rowIndex, r.name, r.tier);
    const out = [];
    if (note) out.push({ ...note, label: `${r.name} · 外侧：胜率 ${r.rate}% · KD ${r.kd}` });
    if (tag) out.push({ ...tag, label: `${r.name} · 称号：${r.tier}` });
    return out;
  };
  return [
    ...rows.flatMap((r, i) => build("left", i, r)),
    ...enemies.flatMap((r, i) => build("right", i, r)),
  ];
}

/** 客户端匹配大厅：自己玩家卡牌下方的战绩卡（胜率 / KD / 最近 5 场红绿点） */
export function demoLobbyCard() {
  return [
    {
      ...lobbyCard(DEMO_BOUNDS, { winRate: 58.4, kd: 6.2, dots: [true, true, false, true, true] }),
      label: "大厅战绩卡 · 胜率 58% · KD 6.2 · 近 5 场 4 胜 1 负",
    },
  ];
}
