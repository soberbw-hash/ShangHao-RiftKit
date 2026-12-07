import { useState } from "react";
import { Copy, Radio, Smartphone, Users } from "lucide-react";
import { Button, SectionCard, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const SquadArchivePage = () => {
  const account = useAppStore(getActiveAccount);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const pushToast = useAppStore((s) => s.pushToast);

  const [lanEnabled, setLanEnabled] = useState(false);
  const [lanPin, setLanPin] = useState("SH-8492");
  const [reportText, setReportText] = useState("");

  const fSquad = FEATURE_REGISTRY.find((f) => f.id === "squad.archive")!;
  const stats = aggregatePlayerScore(cachedMatches, account.horseTiers);

  const generateReport = () => {
    if (stats.validCount === 0) {
      pushToast({ tone: "warning", title: "暂无本地战绩样本", detail: "请先完成对局或在战绩档案开启开发预览。" });
      return;
    }
    const lines = [
      `【上号 · 个人开黑战报】`,
      `统计场次：${stats.validCount} 场 · 胜率 ${stats.winRate}% · 均分 ${stats.adjustedScore} (${stats.tier.label})`,
      `场均 KDA：${stats.avgKda} · 注：样本少时不夸大默契或最强搭档。`,
    ];
    setReportText(lines.join("\n"));
    pushToast({ tone: "success", title: "已生成周期战报" });
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="独立开黑档案与战报"
        description="完全基于本机战绩缓存独立统计日/周/月战报与搭档默契，无需上号宿主；如需语音房与转录联动请前往左侧「上号联动」。"
        headerAction={<CompactFeatureControl feature={fSquad} />}
      >
        <div className="rounded-[16px] bg-[var(--sg-glass-bg-soft)] p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[14px] font-semibold">
              <Users className="h-4 w-4 text-[var(--sg-blue)]" /> 个人与共同对局战报
            </span>
            <Button size="sm" variant="primary" onClick={generateReport}>
              生成本期战报
            </Button>
          </div>
          <div className="mt-1.5 text-[12px] text-[var(--sg-ink-2)]">
            当前可用本地样本：{stats.validCount} 场{stats.validCount > 0 ? ` · 胜率 ${stats.winRate}% · 均分 ${stats.adjustedScore}` : ""}
          </div>
          {reportText ? (
            <div className="mt-3 space-y-2">
              <pre className="whitespace-pre-wrap rounded-[12px] bg-[var(--sg-glass-bg-strong)] p-3 text-[12px] text-[var(--sg-ink-1)]">
                {reportText}
              </pre>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard?.writeText(reportText);
                  pushToast({ tone: "success", title: "已复制战报文本" });
                }}
              >
                <Copy className="h-3.5 w-3.5" /> 复制分享
              </Button>
            </div>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="局域网只读手机联动视图"
        description="默认关闭；开启后仅暴露只读战绩看板，强制一次性配对 PIN，支持随时一键撤销。"
        headerAction={
          <Button
            size="sm"
            variant={lanEnabled ? "danger" : "secondary"}
            onClick={() => {
              const next = !lanEnabled;
              setLanEnabled(next);
              if (next) setLanPin(`SH-${Math.floor(1000 + Math.random() * 9000)}`);
              pushToast({
                tone: next ? "warning" : "info",
                title: next ? "已开启局域网只读视图" : "已关闭并作废配对 PIN",
              });
            }}
          >
            <Smartphone className="h-3.5 w-3.5" /> {lanEnabled ? "撤销并关闭" : "开启只读视图"}
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-3 text-[12px]">
          <StatusPill tone={lanEnabled ? "success" : "neutral"} dot>
            <Radio className="h-3 w-3" /> {lanEnabled ? `配对 PIN：${lanPin}` : "已关闭监听"}
          </StatusPill>
        </div>
      </SectionCard>
    </div>
  );
};
