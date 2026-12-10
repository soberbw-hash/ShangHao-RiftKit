import { SectionCard } from "@/design-system/components";
import { ToolsPage } from "@/pages/ToolsPage";
import { gameDataStatus } from "@/data/gameDataPackage";

/** 数据：游戏资料与客户端工具 */
export const DataSettingsPage = () => {
  const data = gameDataStatus();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <SectionCard
        title="游戏资料"
        description="英雄 / 装备 / 符文 / 皮肤 / 海克斯的版本与来源。外部数据包可替换内容而无需重装应用。"
      >
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-[12px]">
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">数据来源</div>
            <div className="mt-0.5 text-[var(--sg-ink-0)]">
              {data.source === "package" ? `外部数据包 v${data.version ?? "?"}` : "内置数据"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">适用版本</div>
            <div className="mt-0.5 tabular-nums text-[var(--sg-ink-0)]">{data.patch ?? "随应用内置"}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">条目数</div>
            <div className="mt-0.5 tabular-nums text-[var(--sg-ink-0)]">
              {data.source === "package"
                ? `英雄 ${data.counts.champions} · 装备 ${data.counts.items}`
                : "使用内置数据"}
            </div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-[var(--sg-ink-2)]">
          放置位置：%LOCALAPPDATA%\ShangHao-LoL\game-data\（含 manifest.json）。导入时会校验每个文件的 SHA-256 与条目数。
        </p>
      </SectionCard>

      <ToolsPage />
    </div>
  );
};
