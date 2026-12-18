/**
 * 局内按住计分板键（Tab）时贴在官方计分板每行外侧的文字注释。
 *
 * 不再弹独立窗口：每名玩家一行短文字，位置贴着官方计分板对应行的外侧，
 * 由原生分层小窗口（present_hud kind="tab"）绘制，不挡召唤师技能、不挡计分板本体。
 *
 * 几何按实战截图校准（3840×2160）：计分板水平居中、宽 1.07H；表头 0.066H、
 * 行高 0.058H、首行中心 0.323H、面板底 0.645H。分辨率变化时按 H 等比缩放。
 */
import { aggregateScoutScore, selectQueueMatches } from "@/features/scoring/engine";
import { recentDots } from "@/features/augments/hudText";
import { mayhem } from "@/data/haidouData";
import { findSelfPlayer, type LiveGame, type LivePlayer, type LiveTeam } from "@/features/prophet/liveTactics";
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
  dots: boolean[];
}

/**
 * 单行注释文案：档位 + 胜率 + 近 5 场胜负；
 * 没有选人期战绩时退回海斗英雄胜率；阵亡追加复活倒计时；敌方大腿加「重点盯防」。
 */
export function tabNoteParts(
  player: LivePlayer,
  scout: TabScout | null,
  isSelf: boolean,
  isEnemy: boolean,
  heroWin: number | undefined,
): TabNotePart[] {
  const parts: TabNotePart[] = [];
  if (isSelf) parts.push({ text: "我 · ", color: "sub" });
  if (scout) {
    parts.push({ text: scout.tier, color: tierColor(scout.tier) });
    const rate = Math.round(scout.winRate);
    parts.push({ text: ` ${rate}%`, color: rate >= 50 ? "aqua" : "danger" });
    if (scout.dots.length > 0) {
      const wins = scout.dots.filter(Boolean).length;
      parts.push({ text: ` · 近${scout.dots.length}场${wins}胜${scout.dots.length - wins}负`, color: "sub" });
    }
    if (isEnemy && /通天|大腿/.test(scout.tier)) {
      parts.push({ text: " · 重点盯防", color: "gold" });
    }
  } else if (typeof heroWin === "number" && Number.isFinite(heroWin)) {
    const rate = Math.round(heroWin);
    parts.push({ text: player.championCn || player.name, color: "ink" });
    parts.push({ text: ` ${rate}%`, color: rate >= 50 ? "aqua" : "danger" });
  } else {
    parts.push({ text: player.championCn || player.name, color: "ink" });
    parts.push({ text: " · 暂无战绩", color: "sub" });
  }
  if (player.isDead) {
    parts.push({ text: ` · 阵亡${Math.ceil(player.respawnTimer)}s`, color: "danger" });
  }
  return parts;
}

const NOTE_FONT = '"HarmonyOS Sans SC", "Microsoft YaHei UI", sans-serif';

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
  const data = ctx.getImageData(0, 0, w, h).data;
  let raw = "";
  for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192));
  return { x, y, w, h, pixels: btoa(raw) };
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
  allyTeam: LiveTeam,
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
        scout = { tier: agg.tier.label, winRate: agg.winRate, dots: recentDots(slot.matches, 5) };
      }
    }
    const heroWin = mayhem(p.championName)?.win;
    const self = findSelfPlayer(live);
    const isSelf = Boolean(slot?.isSelf) || (self !== null && self === p);
    const parts = tabNoteParts(p, scout, isSelf, p.team !== allyTeam, heroWin);
    const label = tabNote(bounds, geo, side, i, parts);
    if (label) out.push(label);
  });
}

/**
 * 生成整局 10 人的 Tab 文字注释（原生 label 列表）。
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
  noteTeam(allyTeam, allySide, live, allyTeam, opts, geo, bounds, out);
  noteTeam(enemyTeam, enemySide, live, allyTeam, opts, geo, bounds, out);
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
