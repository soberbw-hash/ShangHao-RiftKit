/**
 * 局内按住计分板键（Tab）时叠加在官方计分板上的两类原生分层标签：
 * 1. 每行外侧的小字：只写「胜率 + KD」，贴着计分板对应行的外侧；
 * 2. 每行玩家 ID 右侧的档位称号（如「上等马」）：跟着 ID 走，敌方行左右镜像。
 *
 * 都由原生分层小窗口（present_hud kind="tab"）绘制，不弹独立窗口。
 *
 * 几何按实战截图校准（3840×2160）：计分板水平居中、宽 1.07H；行高 0.058H、
 * 首行中心 0.323H、面板底 0.645H。行内玩家 ID 在行的上半行、居中于整行内容区上方
 * （ID 中心距外侧边 0.2242×面板宽，实测 4 字 ID 宽 ≈ 0.0128H/字）。
 */
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { mayhem } from "@/data/haidouData";
import { findSelfPlayer, type LiveGame, type LiveTeam } from "@/features/prophet/liveTactics";
import type { LobbySlotAnalysis } from "@/features/prophet/types";
import type { HorseTierRule } from "@/types/domain";

type TabColor = "gold" | "aqua" | "danger" | "slate" | "ink" | "sub";

export interface TabNotePart {
  text: string;
  color: TabColor;
}

interface HudLabel {
  x: number;
  y: number;
  w: number;
  h: number;
  pixels: string;
}

interface TabGeometry {
  panelLeft: number;
  panelRight: number;
  panelW: number;
  panelTop: number;
  panelBottom: number;
  rowH: number;
  gap: number;
  /** 五行中心（相对游戏画面高度） */
  rows: number[];
}

const PANEL_W_RATIO = 1.07;
const PANEL_TOP_RATIO = 0.228;
const HEADER_RATIO = 0.066;
const ROW_RATIO = 0.058;
const PANEL_BOTTOM_RATIO = 0.645;
/**
 * 玩家 ID 文字中心距计分板外侧边的比例（相对整块面板宽度）。
 * 实机截图里 ID 居中在整行内容区（装备栏～英雄头像）上方：4 字 ID 中心 ≈ 0.224×面板宽。
 */
const ID_CENTER_RATIO = 0.2242;
/** ID 文字中心相对行中心的上移量（相对行高；ID 在行内上半行） */
const ID_LINE_OFFSET = -0.277;
/** 称号字号相对行高 */
const TIER_FONT_RATIO = 0.22;

export function tabGeometry(width: number, height: number): TabGeometry {
  const panelW = Math.round(height * PANEL_W_RATIO);
  const panelLeft = Math.round((width - panelW) / 2);
  const rowH = height * ROW_RATIO;
  const first = height * (PANEL_TOP_RATIO + HEADER_RATIO + ROW_RATIO / 2);
  const rows = Array.from({ length: 5 }, (_, i) => Math.round(first + i * rowH));
  return {
    panelLeft,
    panelRight: panelLeft + panelW,
    panelW,
    panelTop: Math.round(height * PANEL_TOP_RATIO),
    panelBottom: Math.round(height * PANEL_BOTTOM_RATIO),
    rowH,
    gap: Math.max(8, Math.round(height * 0.008)),
    rows,
  };
}

/** 详细战况框：紧贴计分板下沿、比计分板略窄，高度收在底部技能栏上方。 */
export function tabDetailRect(width: number, height: number) {
  const geo = tabGeometry(width, height);
  const w = Math.round(height * 0.965);
  return {
    x: Math.round((width - w) / 2),
    y: geo.panelBottom - 2,
    w,
    h: Math.max(220, Math.round(height * 0.21)),
  };
}

function tierColor(tier: string): TabColor {
  if (/通天|大腿/.test(tier)) return "gold";
  if (/上等/.test(tier)) return "aqua";
  if (/中等/.test(tier)) return "slate";
  return "danger";
}

interface TabScout {
  tier: string;
  winRate: number;
  kd: number;
}

/**
 * 行外小字：只说「胜率 + KD」（近 N 场综合 KD）。
 * 没有选人期战绩时退回海斗英雄胜率；完全没有数据时给「暂无战绩」而不是空白。
 */
export function tabNoteParts(scout: TabScout | null, heroWin: number | undefined): TabNotePart[] {
  if (scout) {
    const rate = Math.round(scout.winRate);
    const kd = scout.kd > 99.9 ? "99+" : scout.kd.toFixed(1);
    return [
      { text: "胜率 ", color: "sub" },
      { text: `${rate}%`, color: rate >= 50 ? "aqua" : "danger" },
      { text: " · KD ", color: "sub" },
      { text: kd, color: "ink" },
    ];
  }
  if (typeof heroWin === "number" && Number.isFinite(heroWin)) {
    const rate = Math.round(heroWin);
    return [
      { text: "英雄胜率 ", color: "sub" },
      { text: `${rate}%`, color: rate >= 50 ? "aqua" : "danger" },
    ];
  }
  return [{ text: "暂无战绩", color: "sub" }];
}

const NOTE_FONT = '"HarmonyOS Sans SC", "Microsoft YaHei UI", sans-serif';
const GAME_FONT = '"HarmonyOS Sans SC", "Microsoft YaHei UI", "Segoe UI", sans-serif';

function encodePixels(canvas: HTMLCanvasElement): string {
  const ctx = canvas.getContext("2d")!;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let raw = "";
  for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(raw);
}

function measureParts(ctx: CanvasRenderingContext2D, parts: TabNotePart[], size: number): number[] {
  ctx.font = `500 ${size}px ${NOTE_FONT}`;
  return parts.map((p) => ctx.measureText(p.text).width);
}

function fitLastPart(ctx: CanvasRenderingContext2D, parts: TabNotePart[], maxW: number, size: number): TabNotePart[] {
  ctx.font = `500 ${size}px ${NOTE_FONT}`;
  let total = ctx.measureText(parts.map((p) => p.text).join("")).width;
  if (total <= maxW || parts.length === 0) return parts;
  const out = parts.map((p) => ({ ...p }));
  let guard = 0;
  while (total > maxW && guard++ < 40) {
    const last = out[out.length - 1];
    if (last.text.length <= 1) {
      if (out.length > 1) out.pop();
      else break;
    } else {
      last.text = last.text.slice(0, -1);
    }
    total = ctx.measureText(out.map((p) => p.text).join("")).width + ctx.measureText("…").width;
  }
  if (out.length > 0) out[out.length - 1].text += "…";
  return out;
}

/**
 * 画一条文字注释：透明底 + 深色细描边，按侧边左/右对齐。
 * side=left 贴在计分板左侧（文字右对齐），side=right 贴在右侧（文字左对齐）。
 */
function tabNote(
  bounds: { width: number; height: number },
  geo: TabGeometry,
  side: "left" | "right",
  rowIndex: number,
  parts: TabNotePart[],
): HudLabel | null {
  const yCenter = geo.rows[rowIndex];
  if (yCenter === undefined || parts.length === 0) return null;
  const h = Math.max(16, Math.round(geo.rowH * 0.54));
  const size = Math.max(11, Math.round(h * 0.44));
  const pad = Math.max(4, Math.round(h * 0.08));
  const maxAvail = side === "left"
    ? geo.panelLeft - geo.gap
    : bounds.width - geo.panelRight - geo.gap;
  if (maxAvail <= pad * 2 + 20) return null;

  const probe = document.createElement("canvas");
  const measure = probe.getContext("2d")!;
  const fitted = fitLastPart(measure, parts, maxAvail - pad * 2, size);
  const widths = measureParts(measure, fitted, size);
  const total = widths.reduce((a, b) => a + b, 0);
  const w = Math.min(maxAvail, Math.ceil(total) + pad * 2);
  const x = side === "left" ? geo.panelLeft - geo.gap - w : geo.panelRight + geo.gap;
  const y = Math.round(yCenter - h / 2);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.font = `500 ${size}px ${NOTE_FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  let cx = side === "left" ? w - pad - total : pad;
  const cy = h * 0.52;
  const theme = getComputedStyle(document.documentElement);
  for (let i = 0; i < fitted.length; i++) {
    const color = theme.getPropertyValue(`--hud-${fitted[i].color}`).trim() || theme.getPropertyValue("--hud-ink").trim();
    if (!color) continue;
    // 先描深色边再填字：压在明亮游戏画面上也读得清
    ctx.lineWidth = Math.max(1.5, Math.round(size * 0.16));
    ctx.strokeStyle = "rgba(3, 12, 18, 0.88)";
    ctx.strokeText(fitted[i].text, cx, cy);
    ctx.fillStyle = color;
    ctx.fillText(fitted[i].text, cx, cy);
    cx += widths[i];
  }
  return { x, y, w, h, pixels: encodePixels(canvas) };
}

/**
 * 称号标签的位置：紧贴玩家 ID 右侧（左侧面板 ID 左对齐向右长，右侧面板镜像为右对齐向左长，
 * 所以右侧面板的称号落在 ID 左侧）。
 */
export function tierTagBox(
  bounds: { width: number; height: number },
  side: "left" | "right",
  rowIndex: number,
  nameWidth: number,
  tagWidth: number,
): { x: number; y: number; w: number; h: number } | null {
  const geo = tabGeometry(bounds.width, bounds.height);
  const yCenter = geo.rows[rowIndex];
  if (yCenter === undefined) return null;
  const font = Math.max(12, Math.round(geo.rowH * TIER_FONT_RATIO));
  const padX = Math.max(5, Math.round(font * 0.5));
  const gap = Math.max(4, Math.round(font * 0.42));
  const h = Math.max(18, Math.round(font * 1.5));
  const w = Math.ceil(tagWidth) + padX * 2;
  const y = Math.round(yCenter + geo.rowH * ID_LINE_OFFSET - h / 2);
  const centerOffset = geo.panelW * ID_CENTER_RATIO;
  const nameHalf = nameWidth / 2;
  const mid = geo.panelLeft + geo.panelW / 2;
  let x: number;
  if (side === "left") {
    x = Math.round(geo.panelLeft + centerOffset + nameHalf + gap);
    x = Math.max(geo.panelLeft + 4, Math.min(x, Math.round(mid - gap - w)));
  } else {
    x = Math.round(geo.panelRight - centerOffset - nameHalf - gap - w);
    x = Math.min(geo.panelRight - 4 - w, Math.max(x, Math.round(mid + gap)));
  }
  return { x, y, w, h };
}

interface TierTagSpec {
  name: string;
  tier: string;
  tone: TabColor;
}

/** 玩家 ID 右侧的称号小胶囊：深色半透明底 + 档位色描边与字色。 */
function tierTag(
  bounds: { width: number; height: number },
  geo: TabGeometry,
  side: "left" | "right",
  rowIndex: number,
  spec: TierTagSpec,
): HudLabel | null {
  const font = Math.max(12, Math.round(geo.rowH * TIER_FONT_RATIO));
  const probe = document.createElement("canvas");
  const measure = probe.getContext("2d")!;
  measure.font = `600 ${font}px ${GAME_FONT}`;
  const nameWidth = measure.measureText(spec.name).width;
  measure.font = `700 ${font}px ${NOTE_FONT}`;
  const tagWidth = Math.ceil(measure.measureText(spec.tier).width);
  const box = tierTagBox(bounds, side, rowIndex, nameWidth, tagWidth);
  if (!box) return null;
  const { w, h } = box;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const theme = getComputedStyle(document.documentElement);
  const color = theme.getPropertyValue(`--hud-${spec.tone}`).trim() || theme.getPropertyValue("--hud-ink").trim();
  if (!color) return null;
  const r = Math.max(4, Math.round(h * 0.32));
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, w - 1, h - 1, r);
  ctx.fillStyle = "rgba(4, 12, 20, 0.74)";
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, Math.round(h * 0.06));
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.font = `700 ${font}px ${NOTE_FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = color;
  ctx.fillText(spec.tier, w / 2, h * 0.53);
  return { ...box, pixels: encodePixels(canvas) };
}

interface TabLabelOptions {
  slots: LobbySlotAnalysis[];
  queueId: number | null | undefined;
  tiers?: HorseTierRule[];
  mirrored?: boolean;
}

function noteTeam(
  team: LiveTeam,
  side: "left" | "right",
  live: LiveGame,
  opts: TabLabelOptions,
  geo: TabGeometry,
  bounds: { width: number; height: number },
  out: HudLabel[],
) {
  const players = live.players.filter((p) => p.team === team).slice(0, 5);
  players.forEach((p, i) => {
    const slot =
      opts.slots.find((s) => s.championName === p.championCn && s.team === (p.team === "ORDER" ? "blue" : "red")) ??
      opts.slots.find((s) => s.championName === p.championCn);
    let scout: TabScout | null = null;
    if (slot) {
      const agg = aggregateScoutScore(selectQueueMatches(slot.matches, opts.queueId), opts.tiers);
      if (agg.validCount > 0) {
        scout = { tier: agg.tier.label, winRate: agg.winRate, kd: agg.kdaRatio };
      }
    }
    const heroWin = mayhem(p.championName)?.win;
    const parts = tabNoteParts(scout, heroWin);
    const label = tabNote(bounds, geo, side, i, parts);
    if (label) out.push(label);
    if (scout) {
      const tag = tierTag(bounds, geo, side, i, { name: p.name, tier: scout.tier, tone: tierColor(scout.tier) });
      if (tag) out.push(tag);
    }
  });
}

/**
 * 生成整局 10 人的 Tab 注释 + 档位称号（原生 label 列表）。
 * ORDER / CHAOS 各占一列；mirrored 时左右互换（与游戏内「计分板左右镜像」一致）。
 */
export function buildTabLabels(
  bounds: { width: number; height: number },
  live: LiveGame,
  opts: TabLabelOptions,
): HudLabel[] {
  const geo = tabGeometry(bounds.width, bounds.height);
  const selfPlayer =
    findSelfPlayer(live) ??
    live.players.find((p) => opts.slots.some((s) => s.isSelf && s.championName === p.championCn));
  const allyTeam: LiveTeam = selfPlayer?.team ?? "ORDER";
  const enemyTeam: LiveTeam = allyTeam === "ORDER" ? "CHAOS" : "ORDER";
  // 计分板默认把「自己这边」放在左列（开启左右镜像时相反）
  const allySide: "left" | "right" = opts.mirrored ? "right" : "left";
  const enemySide: "left" | "right" = opts.mirrored ? "left" : "right";
  const out: HudLabel[] = [];
  noteTeam(allyTeam, allySide, live, opts, geo, bounds, out);
  noteTeam(enemyTeam, enemySide, live, opts, geo, bounds, out);
  return out;
}

/** 供预览中心渲染示例注释（真实几何 + 真实画字函数） */
export function demoNote(
  bounds: { width: number; height: number },
  side: "left" | "right",
  rowIndex: number,
  parts: TabNotePart[],
): HudLabel | null {
  return tabNote(bounds, tabGeometry(bounds.width, bounds.height), side, rowIndex, parts);
}

/** 供预览中心渲染示例称号标签（真实几何 + 真实画字函数） */
export function demoTierTag(
  bounds: { width: number; height: number },
  side: "left" | "right",
  rowIndex: number,
  name: string,
  tier: string,
): HudLabel | null {
  return tierTag(bounds, tabGeometry(bounds.width, bounds.height), side, rowIndex, {
    name,
    tier,
    tone: tierColor(tier),
  });
}
