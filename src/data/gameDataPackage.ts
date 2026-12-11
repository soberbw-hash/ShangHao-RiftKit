/**
 * 游戏静态数据包（运行时可替换）。
 *
 * 设计要点：
 * - 数据仍随应用内置一份，作为**永远可用的兜底**；外部数据包只是覆盖。
 * - 外部包放在 `%LOCALAPPDATA%\ShangHao-LoL\game-data\`，由 Rust 校验每个文件的
 *   SHA-256 与条目数后才交给前端。
 * - 播种必须发生在 `knowledgeBase` 等模块**求值之前**（入口里用动态 import 保证），
 *   这样模块级派生索引（id→meta、名称→id）天然基于生效的数据，不需要重建。
 * - 本文件不能 import 任何数据模块，否则会形成循环依赖。
 */
export interface GameDataManifest {
  schemaVersion: number;
  version: string;
  patch: string;
  source: string;
  generatedAt: string;
  files: Record<string, { sha256: string; count: number }>;
}

export interface GameDataSeeded extends Partial<GameDataManifest> {
  champions?: unknown[];
  items?: unknown[];
  runes?: unknown[];
  augments?: unknown[];
  skins?: unknown;
}

let seed: GameDataSeeded | null = null;

export function setGameDataSeed(next: GameDataSeeded | null): void {
  seed = next;
}

export function gameDataSeed(): GameDataSeeded | null {
  return seed;
}

export type GameDataSource = "bundled" | "package";

export interface GameDataStatus {
  source: GameDataSource;
  version: string | null;
  patch: string | null;
  generatedAt: string | null;
  counts: Record<string, number>;
}

/**
 * 内置资料也有版本：不能把 `null` 当成「没有版本」展示成空白。
 * 版本号与生成时间由 scripts/generate-*.mjs 写进 `generated/gameDataMeta.json`，
 * 缺失时回落到语义化占位并明确标注来源。
 */
export const BUNDLED_GAME_DATA_VERSION = "bundled-2026.12";

/** 供界面显示「当前用的是内置数据还是外部包」 */
export function gameDataStatus(): GameDataStatus {
  if (!seed) {
    return {
      source: "bundled",
      version: BUNDLED_GAME_DATA_VERSION,
      patch: null,
      generatedAt: null,
      counts: {},
    };
  }
  return {
    source: "package",
    version: seed.version ?? null,
    patch: seed.patch ?? null,
    generatedAt: seed.generatedAt ?? null,
    counts: {
      champions: seed.champions?.length ?? 0,
      items: seed.items?.length ?? 0,
      runes: seed.runes?.length ?? 0,
      augments: seed.augments?.length ?? 0,
    },
  };
}
