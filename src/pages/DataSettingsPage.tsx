import { Button, SectionCard } from "@/design-system/components";
import { ToolsPage } from "@/pages/ToolsPage";
import { gameDataStatus } from "@/data/gameDataPackage";
import { AiModelSettingsCard } from "@/features/ai/AiModelSettingsCard";
import { DataUpdateBlock } from "@/features/gamedata/DataUpdateBlock";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

/** 数据：游戏资料、AI 模型配置、客户端工具 */
export const DataSettingsPage = () => {
  const data = gameDataStatus();
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <SectionCard
        title="游戏资料"
        description="英雄 / 装备 / 符文的版本与来源；外部数据包可替换内容而无需重装。"
      >
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-[12px]">
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">数据来源</div>
            <div className="mt-0.5 whitespace-nowrap text-[var(--sg-ink-0)]">
              {data.source === "package" ? "外部数据包" : "内置数据"}
              {data.version ? ` v${data.version}` : ""}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">适用版本</div>
            <div className="mt-0.5 whitespace-nowrap tabular-nums text-[var(--sg-ink-0)]">
              {data.patch ?? "随应用内置"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">条目数</div>
            <div className="mt-0.5 whitespace-nowrap tabular-nums text-[var(--sg-ink-0)]">
              {data.source === "package"
                ? `英雄 ${data.counts.champions} · 装备 ${data.counts.items}`
                : "使用内置数据"}
            </div>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--sg-ink-2)]">
          <span className="min-w-0 truncate">
            放置位置：%LOCALAPPDATA%\ShangHao-LoL\game-data\（含 manifest.json），导入时校验 SHA-256。
          </span>
          <Button
            size="sm"
            variant="secondary"
            className="shrink-0"
            onClick={() =>
              void desktopBridge.gameDataDir().then((dir) => {
                if (dir) {
                  pushToast({ tone: "info", title: "资料目录", detail: dir });
                }
              })
            }
          >
            打开数据目录
          </Button>
        </div>
        <DataUpdateBlock />
      </SectionCard>

      <AiModelSettingsCard />

      <ToolsPage />
    </div>
  );
};
