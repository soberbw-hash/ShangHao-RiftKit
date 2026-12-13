import { useRef } from "react";
import { CircleHelp, X } from "lucide-react";
import type { aggregatePlayerScore } from "./engine";

type Sample = Pick<ReturnType<typeof aggregatePlayerScore>,
  "validCount" | "sampleCount" | "adjustedScore" | "power" | "calculation">;

export function PowerNote({ sample }: { sample?: Sample }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const calc = sample?.calculation;
  return <>
    <button type="button" className="power-note" onClick={() => dialog.current?.showModal()}
      aria-label="查看战力计算说明" title="战力怎么算">
      <CircleHelp size={14} />战力说明
    </button>
    <dialog ref={dialog} className="power-dialog" aria-label="战力怎么算">
      <header><strong>战力怎么算</strong>
        <button aria-label="关闭战力说明" onClick={() => dialog.current?.close()}><X size={16} /></button>
      </header>
      <div className="power-equation">
        <b>战力 =（加权总分 + 65 × 3）÷（有效权重和 + 3）</b>
        {calc && sample ? <>
          <div>（{Number(calc.sum.toFixed(3))} + 195）÷（{Number(calc.weight.toFixed(2))} + 3）≈ {sample.adjustedScore}</div>
          <strong>{sample.validCount} 场有效 · 排除 {sample.sampleCount - sample.validCount} 场短局 · 战力 {sample.power}</strong>
        </> : <div>每场评分乘以时间权重后相加，得到加权总分。</div>}
      </div>
      <p><b>时间权重</b> 单局评分乘权重后相加。6 小时内 100%，超过 6 至 24 小时 75%，超过 24 至 72 小时 45%，更早 25%，时间未知 50%。</p>
      <p><b>单局评分</b> 基础 38 分，加上综合表现 × 46。按模式、分路和英雄职责考虑 KDA、参团、输出、承伤、治疗与控制、经济和视野。胜利加 5.5 分，失败扣 2 分，零死参团、一血和多杀另有加分。</p>
      <p><b>样本修正</b> 排除短局后，权重和最低取 1。加入 3 场 65 分的基准，减少少量对局的波动。保留一位小数定档，再四舍五入展示整数。仅供参考。</p>
    </dialog>
  </>;
}
