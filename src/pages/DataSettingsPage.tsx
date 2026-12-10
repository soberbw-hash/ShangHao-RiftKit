import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { Button, SectionCard } from "@/design-system/components";
import { ToolsPage } from "@/pages/ToolsPage";
import { gameDataStatus } from "@/data/gameDataPackage";
import { useAppStore } from "@/stores/appStore";

/** 数据：游戏资料、键位备份、配置导入导出、AI 服务入口 */
export const DataSettingsPage = () => {
  const exportConfigJson = useAppStore((s) => s.exportConfigJson);
  const importConfigJson = useAppStore((s) => s.importConfigJson);
  const pushToast = useAppStore((s) => s.pushToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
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

      <SectionCard
        title="配置导入导出"
        description="导出包含主题、自动化预设、收藏与战力档位；不包含 API Key 与游戏凭据。"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const json = exportConfigJson();
              void navigator.clipboard?.writeText(json);
              pushToast({ tone: "success", title: "配置已复制到剪贴板" });
            }}
          >
            <Download className="h-3.5 w-3.5" /> 导出到剪贴板
          </Button>
          <Button size="sm" variant="secondary" disabled={importing} onClick={() => fileRef.current?.click()}>
            <Upload className="h-3.5 w-3.5" /> 从文件导入
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setImporting(true);
              void file
                .text()
                .then((text) => {
                  const res = importConfigJson(text);
                  pushToast({ tone: res.ok ? "success" : "warning", title: res.message });
                })
                .finally(() => setImporting(false));
            }}
          />
        </div>
        <p className="mt-2 text-[11px] text-[var(--sg-ink-2)]">
          导入会先校验 Schema 与版本，并把需二次确认的自动化项强制置为关闭。
        </p>
      </SectionCard>

      <ToolsPage />
    </div>
  );
};
