import { useEffect, useState } from "react";
import { CheckCircle2, FileCheck2, Image as ImageIcon, KeyRound, Monitor, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { BrandMark, Button, SectionCard, StatusPill } from "@/design-system/components";
import { gameDataStatus } from "@/data/gameDataPackage";
import { formatPlayedAt } from "@/lib/format";
import { desktopBridge, isTauriRuntime, type UpdateStatus } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

export const AboutUpdatePage = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [runtime, setRuntime] = useState<{
    exePath: string;
    exeModifiedMs: number;
    appVersion: string;
  } | null>(null);

  useEffect(() => {
    void desktopBridge.getRuntimeInfo().then(setRuntime);
  }, []);
  // 版本号不写死：从运行时的 appVersion 取，避免每次发版要改两处
  const [updateCheckResult, setUpdateCheckResult] = useState<string>(
    "启动后会自动检查更新：签名有效的新版本会静默下载，退出或重启后生效。",
  );
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [restarting, setRestarting] = useState(false);

  const runUpdateCheck = async () => {
    if (!isTauriRuntime()) {
      setUpdateCheckResult("浏览器预览模式无法检查更新，请在桌面客户端中使用。");
      return;
    }
    setUpdateCheckResult("正在检查更新…");
    const checked = await desktopBridge.updateCheck();
    if (!checked) {
      setUpdateCheckResult("未取得更新状态。");
      return;
    }
    setUpdateStatus(checked);
    if (checked.phase === "failed") {
      setUpdateCheckResult(checked.message ?? "检查更新失败");
      return;
    }
    if (checked.phase !== "available") {
      setUpdateCheckResult(checked.message ?? `已是最新版本（${checked.currentVersion}）`);
      return;
    }
    setUpdateCheckResult(
      `发现 ${checked.latestVersion}，正在下载并校验发布者签名…`,
    );
    const staged = await desktopBridge.updateDownload();
    if (staged) setUpdateStatus(staged);
    setUpdateCheckResult(staged?.message ?? "下载完成");
  };

  /** 应用已暂存的更新：只有工具箱自己退出并重启 */
  const applyStagedUpdate = async () => {
    setRestarting(true);
    const res = await desktopBridge.updateRestart();
    pushToast({ tone: res.ok ? "success" : "warning", title: res.message });
    if (!res.ok) setRestarting(false);
  };



  return (
    <div className="space-y-3">
      <SectionCard
        title="关于上号 · 峡谷工具箱"
        description="ShangHao RiftKit · 你的英雄联盟国服对局工具箱"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => void runUpdateCheck()}>
              <RefreshCw className="h-3.5 w-3.5" /> 检查更新
            </Button>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-4 rounded-[16px] bg-[var(--sg-fill-1)] p-4">
          <div className="flex items-center gap-3.5">
            <BrandMark size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-bold tracking-tight text-[var(--sg-ink-0)]">
                  上号 · 峡谷工具箱
                </span>
                <span className="font-mono text-[12px] font-semibold text-[var(--sg-blue-deep)]">
                  ShangHao RiftKit
                </span>
                <StatusPill tone="blue">v{runtime?.appVersion ?? "—"}</StatusPill>
              </div>
              <div className="mt-0.5 text-[12px] font-medium text-[var(--sg-ink-1)]">
                你的英雄联盟国服对局工具箱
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

        <div className="rounded-[12px] bg-[var(--sg-fill-1)] px-3 py-2 text-[12px] text-[var(--sg-ink-1)]">
          Tauri 2 + React 19 · 本地 SQLite（WAL）· 独立更新（Ed25519 签名 + SHA-256 校验）
        </div>

        <div className="mt-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2.5 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--sg-ink-0)]">更新来源</span>
            <span className="font-mono text-[11px] text-[var(--sg-ink-2)]">
              github.com/soberbw-hash/ShangHao-RiftKit
            </span>
          </div>
          <div className="mt-1 text-[var(--sg-ink-1)]">
            只从固定 HTTPS 地址获取，内置公钥校验 Ed25519 签名；签名或摘要不符的包不会落盘。
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2.5 text-[12px]">
          <ImageIcon className="h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
          <div className="flex-1 text-[var(--sg-ink-1)]">
            {(() => {
              const data = gameDataStatus();
              return data.source === "package"
                ? `游戏数据：外部数据包 v${data.version ?? "?"}（Patch ${data.patch ?? "未知"}）· 英雄 ${data.counts.champions ?? 0} / 装备 ${data.counts.items ?? 0}`
                : "游戏数据：内置数据（未检测到外部数据包）";
            })()}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2.5 text-[12px]">
          <FileCheck2 className="h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
          <div className="flex-1 text-[var(--sg-ink-1)]">{updateCheckResult}</div>
          {updateStatus?.phase === "staged" ? (
            <Button size="sm" variant="primary" disabled={restarting} onClick={() => void applyStagedUpdate()}>
              <RefreshCw className="h-3.5 w-3.5" /> 重启峡谷工具箱
            </Button>
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--sg-success)]" />
          )}
          <ShieldAlert className="hidden" />
        </div>

        <div className="mt-2 rounded-[14px] bg-[var(--sg-fill-1)] p-3 text-[12px]">
          <div className="mb-1.5 font-semibold text-[var(--sg-ink-0)]">安全与隐私</div>
          <div className="space-y-1 text-[var(--sg-ink-1)]">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--sg-success)]" /> 只读写自己的数据目录，不碰原上号的文件与音频
            </div>
            <div className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> AI 密钥 DPAPI 加密，LCU 凭据只驻留内存
            </div>
            <div className="flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5 text-[var(--sg-ink-2)]" /> 默认不传遥测，未经授权不上传战绩与语音
            </div>
          </div>
        </div>

        {/* 构建信息：用于确认当前打开的到底是不是最新版本 */}
        <div className="mt-3 rounded-[14px] bg-[var(--sg-fill-1)] p-3.5 text-[12px]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--sg-ink-0)]">当前构建信息</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const text = [
                  `前端构建时间: ${__SH_BUILD_TIME__}`,
                  `运行程序: ${runtime?.exePath ?? "（网页环境）"}`,
                  `程序文件时间: ${runtime ? formatPlayedAt(new Date(runtime.exeModifiedMs).toISOString()) : "-"}`,
                  `版本: ${runtime?.appVersion ?? "-"}`,
                ].join("\n");
                void navigator.clipboard?.writeText(text);
                pushToast({ tone: "success", title: "已复制构建信息" });
              }}
            >
              复制
            </Button>
          </div>
          <div className="space-y-1 text-[var(--sg-ink-1)]">
            <div>
              前端构建时间：
              <span className="font-semibold text-[var(--sg-ink-0)]">
                {formatPlayedAt(__SH_BUILD_TIME__)}
              </span>
            </div>
            <div className="break-all">
              运行程序：
              <span className="font-mono text-[11px] text-[var(--sg-ink-1)]">
                {runtime?.exePath ?? "网页预览环境（非桌面客户端）"}
              </span>
            </div>
            <div>
              程序文件时间：
              <span className="font-semibold text-[var(--sg-ink-0)]">
                {runtime ? formatPlayedAt(new Date(runtime.exeModifiedMs).toISOString()) : "-"}
              </span>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
};
