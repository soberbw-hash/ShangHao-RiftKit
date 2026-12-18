import { AlertTriangle, CheckCircle2, Database } from "lucide-react";
import { STATIC_KNOWLEDGE_META } from "@/data/knowledgeBase";
import { patchBadgeLabel, patchStatus } from "@/features/gamedata/patchStatus";
import { useAppStore } from "@/stores/appStore";

/**
 * 资料版本徽章。
 *
 * 三态：
 * - 与客户端一致 → 中性「补丁 16.23 · 已匹配」
 * - 客户端更新了而资料没跟上 → 黄色警示，点一下直接去「设置 → 数据」换数据包
 * - 拿不到客户端版本（未连接）→ 中性显示资料版本
 */
export const DataPatchBadge = () => {
  const clientPatch = useAppStore((s) => s.clientStatus.patch);
  const phase = useAppStore((s) => s.clientStatus.phase);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);
  // 没有真正连上客户端时，后端会回一个兜底 patch：那种情况下不能宣称「已匹配」
  const connected = !["stopped", "not-installed", "login", "launching"].includes(phase);
  const status = patchStatus(connected ? clientPatch : null, STATIC_KNOWLEDGE_META.patch);
  const label = patchBadgeLabel(status);

  const tone =
    status.relation === "behind" ? "danger" : status.relation === "match" ? "success" : "neutral";
  const Icon =
    status.relation === "behind" ? AlertTriangle : status.relation === "match" ? CheckCircle2 : Database;

  const title =
    status.relation === "behind"
      ? `客户端已更新到 ${status.client}，内置资料仍是 ${status.data}（整理于 ${STATIC_KNOWLEDGE_META.updatedAt}）。\n英雄数值、装备与推荐出装可能已过期；点此前往「设置 → 数据」导入新数据包。`
      : `静态资料版本 ${status.data ?? STATIC_KNOWLEDGE_META.patch}，整理于 ${STATIC_KNOWLEDGE_META.updatedAt}。T 级与推荐出装来自已同步的排位统计快照（OP.GG，非官方）；来源与地区口径见「设置 → 数据」。`;

  const content = (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <Icon className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );

  if (status.relation === "behind") {
    return (
      <button
        type="button"
        title={title}
        onClick={() => setPrimaryAndTab("settings", "data")}
        className="inline-flex items-center gap-1 rounded-full border border-[var(--sg-danger)] bg-[var(--sg-danger-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--sg-danger)] transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-danger)]/40"
      >
        {content}
      </button>
    );
  }

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] ${
        tone === "success"
          ? "border-[var(--sg-success)]/40 bg-[var(--sg-success-soft)] text-[var(--sg-success)]"
          : "border-[var(--sg-hairline)] bg-[var(--sg-fill-1)] text-[var(--sg-ink-2)]"
      }`}
    >
      {content}
    </span>
  );
};
