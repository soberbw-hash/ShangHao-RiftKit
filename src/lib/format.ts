/**
 * 把客户端返回的对局时间格式化成紧凑可读形式。
 * LCU 的 gameCreationDate 可能是 ISO（2026-12-08T13:58:36.304Z），也可能是其它字符串，
 * 直接 slice 会把 "T…Z" 也带出来，所以统一走这里。
 */
export function formatPlayedAt(raw: string | undefined | null): string {
  if (!raw) return "-";
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
  }
  // 解析不了就做最小清理：去掉 T / Z 与毫秒
  const trimmed = raw.replace(/\.\d+Z?$/, "").replace("T", " ");
  return trimmed.length > 16 ? trimmed.slice(5, 16) : trimmed;
}
