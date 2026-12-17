import type { ReactNode } from "react";
import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { Button, StatusPill } from "@/design-system/components";
import { STATIC_KNOWLEDGE_META } from "@/data/knowledgeBase";
import { patchStatus } from "@/features/gamedata/patchStatus";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

type RemoteInfo = { version: string; patch: string; generatedAt: string };

/**
 * 资料包远程更新。
 *
 * 之前「资料落后」只能提示，不能解决；这里接上真实来源（项目自己的 release 资产），
 * 下载后逐文件校验 SHA-256 与条目数，全部通过才替换，装完自动重载页面生效。
 */
export const DataUpdateBlock = ({ extraAction }: { extraAction?: ReactNode } = {}) => {
  const clientPatch = useAppStore((s) => s.clientStatus.patch);
  const phase = useAppStore((s) => s.clientStatus.phase);
  const pushToast = useAppStore((s) => s.pushToast);
  const [busy, setBusy] = useState<"idle" | "checking" | "applying" | "done">("idle");
  const [remote, setRemote] = useState<RemoteInfo | null>(null);

  const connected = !["stopped", "not-installed", "login", "launching"].includes(phase);
  const relation = patchStatus(connected ? clientPatch : null, STATIC_KNOWLEDGE_META.patch).relation;
  const behind = relation === "behind";

  const check = async () => {
    if (!isTauriRuntime()) {
      pushToast({ tone: "info", title: "浏览器预览不联网检查", detail: "桌面客户端里可用" });
      return;
    }
    setBusy("checking");
    try {
      const info = await desktopBridge.checkGameDataUpdate();
      if (!info) {
        pushToast({ tone: "warning", title: "没拿到资料清单" });
        return;
      }
      setRemote(info);
      pushToast({
        tone: info.patch === STATIC_KNOWLEDGE_META.patch.replace(/\s*\(.*\)$/, "") ? "info" : "success",
        title: `远端资料 ${info.patch}`,
        detail: `生成于 ${info.generatedAt.slice(0, 10)}`,
      });
    } catch (err) {
      pushToast({ tone: "warning", title: "检查资料更新失败", detail: String(err).slice(0, 120) });
    } finally {
      setBusy("idle");
    }
  };

  const apply = async () => {
    setBusy("applying");
    try {
      const res = await desktopBridge.applyGameDataUpdate();
      if (!res) {
        pushToast({ tone: "warning", title: "资料包安装失败" });
        setBusy("idle");
        return;
      }
      setBusy("done");
      pushToast({ tone: "success", title: `资料已更新到 ${res.patch}`, detail: "正在重载界面…" });
      // 数据在入口处播种，重载一次即可让新数据生效，不需要用户重启
      window.setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      pushToast({ tone: "warning", title: "资料包安装失败", detail: String(err).slice(0, 140) });
      setBusy("idle");
    }
  };

  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--sg-divider)] pt-2">
      <div className="flex items-center gap-2 text-[11px] text-[var(--sg-ink-2)]">
        {behind ? (
          <StatusPill tone="danger">资料落后于客户端 {patchStatus(clientPatch, STATIC_KNOWLEDGE_META.patch).client}</StatusPill>
        ) : null}
        <span>
          当前资料 {STATIC_KNOWLEDGE_META.patch.replace(/\s*\(.*\)$/, "")}
          {remote ? ` · 远端 ${remote.patch}` : ""}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {extraAction}
        <Button size="sm" variant="secondary" onClick={() => void check()} disabled={busy === "checking"}>
          <RefreshCw className={`h-3.5 w-3.5 ${busy === "checking" ? "animate-spin" : ""}`} /> 检查资料更新
        </Button>
        {remote ? (
          <Button size="sm" variant="primary" onClick={() => void apply()} disabled={busy === "applying" || busy === "done"}>
            <Download className="h-3.5 w-3.5" />
            {busy === "applying" ? "正在更新…" : busy === "done" ? "已安装" : "下载并应用"}
          </Button>
        ) : null}
      </div>
    </div>
  );
};
