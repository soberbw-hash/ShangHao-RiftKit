import type { ClientPhase } from "@/types/domain";

export const CLIENT_PHASE_LABELS: Record<ClientPhase | string, { label: string; dotClass: string }> = {
  "not-installed": { label: "未识别安装目录", dotClass: "bg-[var(--sg-ink-2)]" },
  stopped: { label: "客户端待机", dotClass: "bg-[var(--sg-ink-2)]" },
  launching: { label: "启动中", dotClass: "bg-[var(--sg-blue)]" },
  login: { label: "等待登录", dotClass: "bg-[var(--sg-warning)]" },
  lobby: { label: "大厅在线", dotClass: "bg-[var(--sg-success)]" },
  matchmaking: { label: "匹配队列中", dotClass: "bg-[var(--sg-blue)]" },
  "ready-check": { label: "对局就绪", dotClass: "bg-[var(--sg-warning)]" },
  "champ-select": { label: "选人中", dotClass: "bg-[var(--sg-blue)]" },
  loading: { label: "载入对局中", dotClass: "bg-[var(--sg-blue)]" },
  "in-game": { label: "对局中", dotClass: "bg-[var(--sg-success)]" },
  "post-game": { label: "对局结算", dotClass: "bg-[var(--sg-success)]" },
  reconnecting: { label: "重连中", dotClass: "bg-[var(--sg-warning)]" },
};

export function formatClientPhaseLabel(phase: ClientPhase | string): string {
  return CLIENT_PHASE_LABELS[phase]?.label ?? "客户端待机";
}
