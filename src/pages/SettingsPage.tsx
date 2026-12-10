import { SectionCard, SegmentedControl } from "@/design-system/components";
import { useAppStore } from "@/stores/appStore";

export const SettingsPage = () => {
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const setCloseBehavior = useAppStore((s) => s.setCloseBehavior);

  return (
    <div className="space-y-4">
      <SectionCard
        title="窗口行为与托盘设置"
        description="独立安装目录与上号主程序完全隔离；关闭按钮行为可由用户明确指定。"
      >
        <div className="space-y-4 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-medium text-[var(--sg-ink-0)]">点击右上角关闭按钮时的行为</div>
              <div className="text-[12px] text-[var(--sg-ink-2)]">
                无论选择哪种方式，彻底退出时均会自动清理后台任务并恢复临时系统优化。
              </div>
            </div>
            <SegmentedControl
              value={closeBehavior}
              onChange={setCloseBehavior}
              options={[
                { value: "minimize-to-tray", label: "最小化到系统托盘" },
                { value: "exit", label: "直接退出并清理服务" },
              ]}
            />
          </div>

        </div>
      </SectionCard>


    </div>
  );
};
