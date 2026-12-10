import { GENERATED_CHAMPION_SKINS } from "./generatedSkins";
import { gameDataSeed } from "./gameDataPackage";

export type ChampionSkinsBundle = (typeof GENERATED_CHAMPION_SKINS)[number];

/**
 * 皮肤图鉴：优先使用外部数据包里的 skins，否则用内置生成结果。
 * 与 knowledgeBase 一样，播种必须在模块求值前完成（入口动态 import 保证）。
 */
export const CHAMPION_SKINS: Record<number, ChampionSkinsBundle> =
  (gameDataSeed()?.skins as Record<number, ChampionSkinsBundle> | undefined) ??
  GENERATED_CHAMPION_SKINS;
