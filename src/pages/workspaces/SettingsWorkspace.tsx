import { Info, MonitorCog, Palette, Sliders } from "lucide-react";
import { cn, GlassPanel } from "@/design-system/components";
import { AboutUpdatePage } from "@/pages/AboutUpdatePage";
import { FeatureManagerPage } from "@/pages/FeatureManagerPage";
import { PersonalizationPage } from "@/pages/PersonalizationPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useAppStore } from "@/stores/appStore";

const SETTING_SECTIONS = [
  { id: "general" as const, label: "通用与账号", icon: MonitorCog },
  { id: "personalization" as const, label: "外观个性化", icon: Palette },
  { id: "featureManager" as const, label: "功能开关矩阵", icon: Sliders },
  { id: "about" as const, label: "关于与更新", icon: Info },
];

export const SettingsWorkspace = () => {
  const activeSection = useAppStore((s) => s.subTabs.settings);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="grid gap-3.5 md:grid-cols-[190px_1fr]">
      {/* 对齐上号 SettingsNavigation 的独立玻璃设置子栏 */}
      <GlassPanel className="h-fit p-2">
        <div className="px-2.5 pb-1 pt-1 text-[11px] font-semibold tracking-wide text-[var(--sg-ink-2)]">
          系统设置
        </div>
        <div className="space-y-0.5">
          {SETTING_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setPrimaryAndTab("settings", sec.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2 text-left text-[13px] font-semibold transition-all duration-150",
                  active
                    ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)]"
                    : "text-[var(--sg-ink-1)] hover:bg-[var(--sg-row-hover)] hover:text-[var(--sg-ink-0)]",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>
      </GlassPanel>

      <div className="min-w-0">
        {activeSection === "general" ? (
          <SettingsPage />
        ) : activeSection === "personalization" ? (
          <PersonalizationPage />
        ) : activeSection === "featureManager" ? (
          <FeatureManagerPage />
        ) : (
          <AboutUpdatePage />
        )}
      </div>
    </div>
  );
};
