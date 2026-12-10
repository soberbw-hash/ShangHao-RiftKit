import { SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import type { ThemeMode } from "@/design-system/tokens";
import { useAppStore } from "@/stores/appStore";

/**
 * 外观：只保留主题模式。
 *
 * 壁纸、自定义强调色、玻璃透明度、粒子与流光等装饰项已按产品决策移除；
 * 品牌色由设计 Token 统一管理，不开放给用户随意修改。
 */
export const PersonalizationPage = () => {
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeConfig = useAppStore((s) => s.setThemeConfig);
  const hostContext = useAppStore((s) => s.hostContext);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SectionCard
        title="主题模式"
        description="深色与浅色共用同一套层级规则；连接上号后可跟随宿主主题。"
        headerAction={
          <StatusPill tone={hostContext.connected ? "success" : "neutral"}>
            {hostContext.connected ? "上号已连接" : "独立运行"}
          </StatusPill>
        }
      >
        <SegmentedControl
          value={themeMode}
          onChange={(next) => setThemeConfig({ themeMode: next as ThemeMode })}
          options={[
            { value: "dark", label: "深色" },
            { value: "light", label: "浅色" },
            { value: "system", label: "跟随系统" },
          ]}
        />
        <p className="mt-2 text-[11px] text-[var(--sg-ink-2)]">
          主题切换立即生效并同步到悬浮窗。自定义强调色与壁纸已移除，避免不同窗口各有一套配色。
        </p>
      </SectionCard>
    </div>
  );
};
