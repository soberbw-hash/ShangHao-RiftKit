/* eslint-disable no-restricted-syntax -- 结构示意插画的集中色板，不参与产品 UI 配色 */
/**
 * 游戏界面「结构示意」底图专用色板。
 *
 * 这张底图是一幅用于说明叠加关系的插画（战场地形、计分板、小地图等），
 * 不是产品 UI 组件，因此不走 --sg-* 交互色板；颜色集中在此文件便于统一管理。
 */
export const STAGE_COLORS = {
  gold: "#c8aa6d",
  goldDim: "#5c4a2a",
  ink: "#e8dcc0",
  sub: "#7f8b8f",
  blue: "#3a7bd5",
  red: "#b5483f",
  bgTop: "#0d1b27",
  bgBottom: "#060f18",
  grid: "#1c2c38",
  black: "#000000",
  panel: "#0a1622",
  slot: "#122231",
  avatar: "#1c3242",
  avatarEdge: "#2c4859",
  barBg: "#1a2b38",
  terrain1: "#0e1d29",
  terrain2: "#132532",
  structure: "#162a38",
  structureEdge: "#24404f",
  mapBg: "#0b1a26",
  mapGrid: "#1c3040",
  green: "#3ab56a",
  item: "#142432",
  cardHead: "#1a2c3b",
  zone: "#0a1420",
} as const;
