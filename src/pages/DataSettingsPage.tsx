import { Button, SectionCard } from "@/design-system/components";
import { gameDataStatus } from "@/data/gameDataPackage";
import { AiModelSettingsCard } from "@/features/ai/AiModelSettingsCard";
import { DataUpdateBlock } from "@/features/gamedata/DataUpdateBlock";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

/** 数据：游戏资料更新 + AI 复盘模型配置 */
export const DataSettingsPage = () => {
  const data = gameDataStatus();
  const pushToast = useAppStore((s) => s.pushToast);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <SectionCard
        title="游戏资料"
        description="管理英雄、装备、符文与海克斯图鉴数据版本，支持在线更新或放入离线资料包。"
      >
        <div className="grid grid-cols-2 gap-3 rounded-[12px] bg-[var(--sg-fill-1)] px-3.5 py-2.5 text-[12px] sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">数据来源</div>
            <div className="mt-0.5 whitespace-nowrap font-medium text-[var(--sg-ink-0)]">
              {data.source === "package" ? "外部资料包" : "内置数据"}
              {data.version ? ` v${data.version}` : ""}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">适用版本</div>
            <div className="mt-0.5 whitespace-nowrap font-medium tabular-nums text-[var(--sg-ink-0)]">
              {data.patch ?? "随应用内置"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">收录内容</div>
            <div className="mt-0.5 whitespace-nowrap font-medium tabular-nums text-[var(--sg-ink-0)]">
              {data.source === "package"
                ? `英雄 ${data.counts.champions} · 装备 ${data.counts.items}`
                : "全英雄 / 装备 / 符文 / 海克斯"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">离线导入</div>
            <div className="mt-0.5 whitespace-nowrap font-medium text-[var(--sg-ink-0)]">支持本地目录</div>
          </div>
        </div>
        <DataUpdateBlock
          extraAction={
            <Button
              size="sm"
              variant="secondary"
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
          }
        />
      </SectionCard>

      <AiModelSettingsCard />
    </div>
  );
};
