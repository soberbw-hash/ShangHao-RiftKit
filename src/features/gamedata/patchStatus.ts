/**
 * 版本对齐状态：客户端补丁 vs 内置静态资料补丁。
 *
 * 静态资料（英雄 / 装备 / 符文 / 海克斯）是随包快照，客户端会自动更新到新补丁。
 * 两者不一致时，页面必须明确告诉用户「哪些数字已经不是当前版本的了」，
 * 而不是让人以为资料永远最新。
 */

type PatchRelation = "match" | "behind" | "ahead" | "unknown";

/**
 * 解析补丁号：接受 "16.23"、"16.23.1"、"16.23 (静态离线快照)" 等形态。
 * 只取主.次两段，因为客户端的补丁口径就是这两段。
 */
export function parsePatch(raw: string | null | undefined): { major: number; minor: number } | null {
  if (!raw) return null;
  const m = /(\d{1,3})\s*\.\s*(\d{1,3})/.exec(raw);
  if (!m) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  if (!Number.isFinite(major) || !Number.isFinite(minor)) return null;
  return { major, minor };
}

/** 规范化展示：16.9 → "16.9"，不补零（与客户端一致） */
function formatPatch(p: { major: number; minor: number }): string {
  return `${p.major}.${p.minor}`;
}

/**
 * 比较两个补丁。
 *
 * 注意必须按数字比，不能按字符串：16.10 比 16.9 新，字符串比较会得出反的结论。
 */
export function comparePatch(
  clientRaw: string | null | undefined,
  dataRaw: string | null | undefined,
): PatchRelation {
  const client = parsePatch(clientRaw);
  const data = parsePatch(dataRaw);
  if (!client || !data) return "unknown";
  if (client.major !== data.major) return client.major > data.major ? "behind" : "ahead";
  if (client.minor !== data.minor) return client.minor > data.minor ? "behind" : "ahead";
  return "match";
}

export function patchStatus(
  clientRaw: string | null | undefined,
  dataRaw: string | null | undefined,
): { client: string | null; data: string | null; relation: PatchRelation } {
  const client = parsePatch(clientRaw);
  const data = parsePatch(dataRaw);
  return {
    client: client ? formatPatch(client) : null,
    data: data ? formatPatch(data) : null,
    relation: comparePatch(clientRaw, dataRaw),
  };
}

/** 标签文案：一眼能看懂「谁落后、落后多少」 */
export function patchBadgeLabel(status: {
  client: string | null;
  data: string | null;
  relation: PatchRelation;
}): string {
  switch (status.relation) {
    case "behind":
      return `资料落后：客户端 ${status.client} · 资料 ${status.data}`;
    case "ahead":
      return `客户端 ${status.client} · 资料 ${status.data}（超前）`;
    case "match":
      return `补丁 ${status.data} · 已匹配`;
    default:
      return `补丁 ${status.data ?? "—"} · 静态资料`;
  }
}
