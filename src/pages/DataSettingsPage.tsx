import { useEffect, useState } from "react";
import { Button, Input, SectionCard, StatusPill } from "@/design-system/components";
import { ToolsPage } from "@/pages/ToolsPage";
import { gameDataStatus } from "@/data/gameDataPackage";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const AI_PROVIDER = "user_ai_provider";

function isLoopback(endpoint: string) {
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(endpoint);
}

/** 数据：游戏资料、AI 模型配置、客户端工具 */
export const DataSettingsPage = () => {
  const data = gameDataStatus();
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const ai = account.aiReview;
  const [endpoint, setEndpoint] = useState(ai.endpoint);
  const [model, setModel] = useState(ai.model);
  const [apiKey, setApiKey] = useState("");
  const [keyState, setKeyState] = useState<{ configured: boolean; masked: string }>({
    configured: false,
    masked: "",
  });

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void desktopBridge.getAiKeyStatus(AI_PROVIDER).then(setKeyState);
  }, []);

  const saveModel = () => {
    updateActiveAccount((acc) => ({
      ...acc,
      aiReview: { ...acc.aiReview, endpoint: endpoint.trim(), model: model.trim() },
    }));
    pushToast({ tone: "success", title: "模型配置已保存", detail: "单局复盘会使用这份配置" });
  };

  const saveKey = async () => {
    const value = apiKey.trim();
    if (!value) {
      pushToast({ tone: "warning", title: "还没填写 API Key" });
      return;
    }
    const res = await desktopBridge.saveAiApiKey(AI_PROVIDER, value, endpoint.trim());
    if (!res.ok) {
      pushToast({ tone: "warning", title: "密钥未保存", detail: "需要桌面客户端才能写入系统安全存储" });
      return;
    }
    setKeyState({ configured: true, masked: res.masked });
    setApiKey("");
    pushToast({ tone: "success", title: "密钥已加密保存", detail: `脱敏显示：${res.masked}` });
  };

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
              pushToast({
                tone: "info",
                title: "远程资料源尚未配置",
                // 不编造下载地址：等正式资料服务上线再接自动检查
                detail: `当前使用${data.source === "package" ? "外部数据包" : "内置数据"} v${data.version ?? "-"}；可手动放入已校验的数据包。`,
              })
            }
          >
            检查更新
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="AI 复盘模型"
        description="单局复盘使用这里的配置；密钥只存系统安全存储，不写进配置文件。"
        headerAction={
          <StatusPill
            tone={
              keyState.configured ? "success" : isLoopback(ai.endpoint) ? "neutral" : "warning"
            }
          >
            {keyState.configured
              ? "密钥已保存"
              : isLoopback(ai.endpoint)
                ? "本地模型无需密钥"
                : "缺少密钥"}
          </StatusPill>
        }
      >
        <div className="grid gap-2 text-[12px] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <label className="flex items-center gap-2">
            <span className="w-[64px] shrink-0 whitespace-nowrap text-[var(--sg-ink-1)]">模型地址</span>
            <Input
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="http://127.0.0.1:11434/v1/chat/completions"
              className="h-8 text-[12px]"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="w-[64px] shrink-0 whitespace-nowrap text-[var(--sg-ink-1)]">模型名称</span>
            <Input
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="qwen2.5:7b"
              className="h-8 text-[12px]"
            />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
          <label className="flex min-w-0 flex-1 items-center gap-2">
            <span className="w-[64px] shrink-0 whitespace-nowrap text-[var(--sg-ink-1)]">API Key</span>
            <Input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={keyState.configured ? keyState.masked : "远程服务必填"}
              className="h-8 min-w-0 flex-1 text-[12px]"
            />
          </label>
          <Button size="sm" variant="secondary" onClick={() => void saveKey()}>
            安全保存
          </Button>
          <Button size="sm" variant="primary" onClick={saveModel}>
            保存模型
          </Button>
        </div>
      </SectionCard>

      <ToolsPage />
    </div>
  );
};
