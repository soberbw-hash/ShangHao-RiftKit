import { SegmentedControl } from "@/design-system/components";
import { CollectionNewsPage } from "@/pages/CollectionNewsPage";
import { HostLinkPage } from "@/pages/HostLinkPage";
import { ToolsPage } from "@/pages/ToolsPage";
import { useAppStore } from "@/stores/appStore";

/** 客户端：所有「和本机客户端打交道」的能力都收在这里 */
export const ClientWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.client);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeTab}
          onChange={(tab) => setPrimaryAndTab("client", tab)}
          options={[
            { value: "hostLink", label: "上号联动" },
            { value: "collection", label: "皮肤与生涯背景" },
            { value: "tools", label: "路径与保险箱" },
          ]}
        />
      </div>
      {activeTab === "collection" ? (
        <CollectionNewsPage />
      ) : activeTab === "tools" ? (
        <ToolsPage />
      ) : (
        <HostLinkPage />
      )}
    </div>
  );
};
