import { invoke, isTauri } from "@tauri-apps/api/core";

/** 读取外部游戏数据包；无包或校验失败时返回 null（继续用内置数据） */
export async function loadGameDataPackage(): Promise<{
  manifest: Record<string, unknown>;
  datasets: Record<string, unknown>;
} | null> {
  if (!isTauri()) return null;
  try {
    return await invoke<{
      manifest: Record<string, unknown>;
      datasets: Record<string, unknown>;
    } | null>("load_game_data_package");
  } catch {
    return null;
  }
}
