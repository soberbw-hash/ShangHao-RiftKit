import { useState } from "react";
import { Button, EmptyState, IconButton, Input, SectionCard, SegmentedControl, StatusPill, Switch } from "@/design-system/components";
import { LiquidGlassDefs } from "@/design-system/LiquidGlassFilter";
import { RefreshCw } from "lucide-react";

/**
 * 设计系统检查页（仅开发环境）。
 *
 * 入口：`index.html?ds=1`（仅 `import.meta.env.DEV` 下挂载，正式构建不可达）。
 * 用途：新增组件或改 Token 时，一屏看完所有状态，避免逐页翻。
 */
const SWATCHES: Array<{ name: string; varName: string }> = [
  { name: "画布", varName: "--sg-bg-0" },
  { name: "侧栏", varName: "--sg-bg-1" },
  { name: "内容面", varName: "--sg-content-surface" },
  { name: "浮层", varName: "--sg-surface-elevated" },
  { name: "悬停", varName: "--sg-row-hover" },
  { name: "边框", varName: "--sg-hairline" },
  { name: "主文字", varName: "--sg-ink-0" },
  { name: "次文字", varName: "--sg-ink-1" },
  { name: "弱文字", varName: "--sg-ink-2" },
  { name: "品牌", varName: "--sg-blue" },
  { name: "成功", varName: "--sg-success" },
  { name: "警告", varName: "--sg-warning" },
  { name: "危险", varName: "--sg-danger" },
];

export const DesignSystemPage = () => {
  const [tg, setTg] = useState(true);
  const [tab, setTab] = useState("a");
  const [loading, setLoading] = useState(false);

  return (
    <div className="relative h-screen w-screen overflow-y-auto bg-[var(--sg-bg-0)] p-6 text-[var(--sg-ink-0)]">
      <LiquidGlassDefs />
      <div className="sg-ambient-mesh" aria-hidden="true" />
      <div className="relative z-10">
      <h1 className="text-[22px] font-semibold">设计系统检查</h1>
      <p className="mt-1 text-[12px] text-[var(--sg-ink-2)]">
        仅开发环境可见。切主题请用系统设置或 URL 参数，这里只验证组件状态。
      </p>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <SectionCard title="色板">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SWATCHES.map((s) => (
              <div key={s.varName} className="flex items-center gap-2">
                <span
                  className="h-6 w-6 shrink-0 rounded-[4px] border border-[var(--sg-hairline)]"
                  style={{ background: `var(${s.varName})` }}
                />
                <span className="min-w-0 text-[11px] text-[var(--sg-ink-1)]">{s.name}</span>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title="字号层级">
          <div className="space-y-1">
            <div className="text-[22px] font-semibold">22 页面标题</div>
            <div className="text-[17px] font-semibold">17 区域标题</div>
            <div className="text-[14px] font-medium">14 小标题</div>
            <div className="text-[13px]">13 正文</div>
            <div className="text-[12px] text-[var(--sg-ink-2)]">12 辅助</div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">11 元信息</div>
            <div className="text-[26px] font-semibold tabular-nums">26 关键数字</div>
          </div>
        </SectionCard>

        <SectionCard title="按钮">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm">主要</Button>
            <Button variant="secondary" size="sm">次要</Button>
            <Button variant="ghost" size="sm">幽灵</Button>
            <Button variant="danger" size="sm">危险</Button>
            <Button variant="secondary" size="sm" disabled>禁用</Button>
            <IconButton size="sm" aria-label="刷新"><RefreshCw className="h-3.5 w-3.5" /></IconButton>
          </div>
        </SectionCard>

        <SectionCard title="控件">
          <div className="flex flex-wrap items-center gap-3">
            <Switch checked={tg} onChange={setTg} ariaLabel="示例开关" />
            <SegmentedControl value={tab} onChange={setTab} options={[{ value: "a", label: "选项 A" }, { value: "b", label: "选项 B" }]} />
            <Input placeholder="输入框" className="h-8 w-[160px] text-[12px]" />
            <StatusPill tone="success">成功</StatusPill>
            <StatusPill tone="warning">警告</StatusPill>
            <StatusPill tone="danger">错误</StatusPill>
          </div>
        </SectionCard>

        <SectionCard title="状态">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-[8px] border border-dashed border-[var(--sg-hairline)] p-3">
              <EmptyState title="空状态" description="说明数据从哪来、下一步做什么。" />
            </div>
            <div className="flex flex-col gap-2 rounded-[8px] bg-[var(--sg-danger-soft)] p-3 text-[12px] text-[var(--sg-danger)]">
              错误状态：失败原因必须具体，不能只说「操作失败」。
            </div>
            <div className="rounded-[8px] bg-[var(--sg-fill-1)] p-3 text-[12px] text-[var(--sg-ink-2)]">
              {loading ? "加载中…" : "加载状态：局部骨架，不整页闪白"}
              <button type="button" className="ml-2 underline" onClick={() => setLoading((v) => !v)}>
                切换
              </button>
            </div>
          </div>
        </SectionCard>
      </div>
      </div>
    </div>
  );
};
