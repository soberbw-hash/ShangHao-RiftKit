import { SegmentedControl } from "@/design-system/components";
import { AboutUpdatePage } from "@/pages/AboutUpdatePage";
import { ConnectionSettingsPage } from "@/pages/ConnectionSettingsPage";
import { DataSettingsPage } from "@/pages/DataSettingsPage";
import { HostLinkPage } from "@/pages/HostLinkPage";
import { PersonalizationPage } from "@/pages/PersonalizationPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useAppStore } from "@/stores/appStore";

/** 设置：通用 / 连接 / 外观 / 上号联动 / 数据 / 关于 */
export const SettingsWorkspace = () => {
  const section = useAppStore((s) => s.subTabs.settings);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={section}
          onChange={(next) => setPrimaryAndTab("settings", next)}
          options={[
            { value: "general", label: "通用" },
            { value: "connection", label: "连接" },
            { value: "appearance", label: "外观" },
            { value: "host", label: "上号联动" },
            { value: "data", label: "数据" },
            { value: "about", label: "关于" },
          ]}
        />
      </div>

      {section === "connection" ? (
        <ConnectionSettingsPage />
      ) : section === "appearance" ? (
        <PersonalizationPage />
      ) : section === "host" ? (
        <HostLinkPage />
      ) : section === "data" ? (
        <DataSettingsPage />
      ) : section === "about" ? (
        <AboutUpdatePage />
      ) : (
        <SettingsPage />
      )}
    </div>
  );
};
