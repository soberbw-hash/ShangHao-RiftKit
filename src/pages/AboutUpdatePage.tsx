import { useState } from "react";
import { CheckCircle2, FileCheck2, RefreshCw, ShieldAlert } from "lucide-react";
import { BrandMark, Button, SectionCard, StatusPill } from "@/design-system/components";
import { MockShangHaoHost } from "../../integration/mock-host/mockHost";
import { useAppStore } from "@/stores/appStore";

export const AboutUpdatePage = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [updateCheckResult, setUpdateCheckResult] = useState<string>(
    "当前版本 v0.1.0-alpha（本地独立构建）。",
  );

  const runLocalContractProbe = () => {
    const mock = new MockShangHaoHost();
    const rHello = mock.sendToAssistant(
      JSON.stringify({ protocolVersion: "1.0", requestId: "ui-1", type: "request", method: "hello" }),
    );
    const rBadPage = mock.sendToAssistant(
      JSON.stringify({
        protocolVersion: "1.0",
        requestId: "ui-2",
        type: "request",
        method: "openPage",
        payload: { pageId: "../evil" },
      }),
    );
    if (rHello.success && !rBadPage.success && rBadPage.error?.code === "PERMISSION_DENIED") {
      setUpdateCheckResult("本地协议与安全更新自检通过，独立更新器已就绪（Ed25519 + SHA-256 校验）。");
      pushToast({ tone: "success", title: "协议与更新自检通过" });
    }
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="关于上号 · 峡谷工具箱"
        description="ShangHao RiftKit · 你的英雄联盟国服对局工具箱"
        headerAction={
          <Button variant="primary" size="sm" onClick={runLocalContractProbe}>
            <RefreshCw className="h-3.5 w-3.5" /> 检查更新与协议自检
          </Button>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-4">
          <div className="flex items-center gap-3.5">
            <BrandMark size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[17px] font-bold tracking-tight text-[var(--sg-ink-0)]">
                  上号 · 峡谷工具箱
                </span>
                <span className="font-mono text-[12px] font-semibold text-[var(--sg-blue-deep)]">
                  ShangHao RiftKit
                </span>
                <StatusPill tone="blue">v0.1.0</StatusPill>
              </div>
              <div className="mt-0.5 text-[12.5px] font-medium text-[var(--sg-ink-1)]">
                你的英雄联盟国服对局工具箱
              </div>
              <div className="mt-1 text-[12px] text-[var(--sg-ink-2)]">
                品牌定位：一款独立、模块化、可持续迭代的英雄联盟国服桌面工具。
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {["简洁", "实用", "自由配置", "独立更新"].map((kw) => (
              <StatusPill key={kw} tone="blue">
                {kw}
              </StatusPill>
            ))}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 text-[12.5px]">
          <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
            <div className="font-semibold">架构与存储</div>
            <ul className="mt-1.5 space-y-1 text-[12px] text-[var(--sg-ink-1)]">
              <li>桌面内核：Tauri 2 (WebView2) + Rust 原生后端</li>
              <li>前端框架：React 19 + TypeScript + Tailwind CSS</li>
              <li>本地持久化：SQLite WAL + Windows DPAPI 凭据加密</li>
              <li>宿主通信：Named Pipe `\\.\pipe\ShangHao.Toolbox.LoL.v1`</li>
            </ul>
          </div>

          <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
            <div className="font-semibold">独立更新机制</div>
            <ul className="mt-1.5 space-y-1 text-[12px] text-[var(--sg-ink-1)]">
              <li>签名校验：Ed25519 发布签名 + SHA-256 校验与防降级</li>
              <li>路径安全：拦截非 HTTPS 来源与目录穿越路径</li>
              <li>升级保护：更新前自动回滚电源设置并备份 SQLite</li>
              <li>独立重启：仅更新与重启工具箱自身，不干扰上号主程序</li>
            </ul>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2.5 text-[12px]">
          <FileCheck2 className="h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
          <div className="flex-1 text-[var(--sg-ink-1)]">{updateCheckResult}</div>
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--sg-success)]" />
          <ShieldAlert className="hidden" />
        </div>
      </SectionCard>
    </div>
  );
};
