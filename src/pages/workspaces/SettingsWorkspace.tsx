import { SegmentedControl } from "@/design-system/components";
import { AboutUpdatePage } from "@/pages/AboutUpdatePage";
import { FeatureManagerPage } from "@/pages/FeatureManagerPage";
import { PersonalizationPage } from "@/pages/PersonalizationPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useAppStore } from "@/stores/appStore";

export const SettingsWorkspace = () => {
  const activeSection = useAppStore((s) => s.subTabs.settings);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeSection}
          onChange={(sec) => setPrimaryAndTab("settings", sec)}
          options={[
            { value: "general", label: "通用与账号" },
            { value: "personalization", label: "外观个性化" },
            { value: "featureManager", label: "功能总览" },
            { value: "about", label: "关于与更新" },
          ]}
        />
      </div>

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
  );
};
