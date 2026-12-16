import { useEffect, useState } from "react";
import { CheckCircle2, Coffee, Download, RefreshCw, Sparkles, X } from "lucide-react";
import { BrandMark, Button, SectionCard, StatusPill } from "@/design-system/components";
import { gameDataStatus } from "@/data/gameDataPackage";
import { desktopBridge, isTauriRuntime, type UpdateStatus } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

const FEATURE_HIGHLIGHTS = [
  {
    title: "5v5 战局洞察",
    detail: "选人自动评估双方战力、常用与车队，一键发送队内简报。",
  },
  {
    title: "智能选禁与秒接",
    detail: "秒接对局、按分路选禁（避让队友预选）与大乱斗替补秒抢。",
  },
  {
    title: "轻量化游戏悬浮窗",
    detail: "队伍战绩速览、海克斯强化评级胜率及出装符文一键写入。",
  },
  {
    title: "战绩档案与 AI 复盘",
    detail: "30~100 场战绩追踪、避坑/大腿笔记与单局 AI 战术复盘。",
  },
  {
    title: "全英雄攻略与图鉴",
    detail: "峡谷与海斗多流派出装符文、海克斯组合与大法师计算器。",
  },
  {
    title: "全局快捷搜索",
    detail: "按 Ctrl + K 直达任意英雄、装备、符文、海克斯与设置。",
  },
] as const;

const AUTHOR_LICENSE_NOTICE = "AGPL-3.0 · 上号 · 峡谷工具箱 (soberbw-hash/ShangHao-RiftKit)";
const SPONSOR_QR_ASSET = "/sponsor-qr.jpg";

export const AboutUpdatePage = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [updateCheckResult, setUpdateCheckResult] = useState<string>(
    "启动后会自动检查新版本，下载完成后重启即可生效。",
  );
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [sponsorOpen, setSponsorOpen] = useState(false);

  useEffect(() => {
    void desktopBridge.getRuntimeInfo().then((info) => {
      setAppVersion(info?.appVersion ?? null);
    });
  }, []);

  useEffect(() => {
    if (!sponsorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSponsorOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sponsorOpen]);

  const runUpdateCheck = async () => {
    if (!isTauriRuntime()) {
      setUpdateCheckResult("浏览器预览模式无法检查更新，请在桌面客户端中使用。");
      return;
    }
    setChecking(true);
    setUpdateCheckResult("正在检查更新…");
    try {
      const checked = await desktopBridge.updateCheck();
      if (!checked) {
        setUpdateCheckResult("暂时无法获取版本信息，请稍后重试。");
        return;
      }
      setUpdateStatus(checked);
      if (checked.phase === "failed") {
        setUpdateCheckResult(checked.message ?? "检查更新失败，请检查网络后重试。");
        return;
      }
      if (checked.phase !== "available") {
        setUpdateCheckResult(checked.message ?? `当前已是最新版本（v${checked.currentVersion}）`);
        return;
      }
      setUpdateCheckResult(`发现新版本 ${checked.latestVersion}，正在后台下载…`);
      const staged = await desktopBridge.updateDownload();
      if (staged) setUpdateStatus(staged);
      setUpdateCheckResult(staged?.message ?? "新版本已下载完成，点击右侧重启生效。");
    } finally {
      setChecking(false);
    }
  };

  /** 应用已下载的更新：重启工具箱 */
  const applyStagedUpdate = async () => {
    setRestarting(true);
    const res = await desktopBridge.updateRestart();
    pushToast({ tone: res.ok ? "success" : "warning", title: res.message });
    if (!res.ok) setRestarting(false);
  };

  const data = gameDataStatus();

  return (
    <div className="sg-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <SectionCard
        title="上号 · 峡谷工具箱"
        description="英雄联盟国服对局助手，聚焦实战战局分析、自动选禁与大乱斗辅助。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSponsorOpen(true)}>
              <Coffee className="h-3.5 w-3.5 text-[var(--sg-warning)]" /> 请作者喝一瓶红药水
            </Button>
            {updateStatus?.phase === "staged" ? (
              <Button size="sm" variant="primary" disabled={restarting} onClick={() => void applyStagedUpdate()}>
                <RefreshCw className="h-3.5 w-3.5" /> 立即重启更新
              </Button>
            ) : (
              <Button variant="primary" size="sm" disabled={checking} onClick={() => void runUpdateCheck()}>
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} /> 检查更新
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] bg-[var(--sg-fill-1)] p-3.5">
          <div className="flex items-center gap-3.5">
            <BrandMark size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[16px] font-bold tracking-tight text-[var(--sg-ink-0)]">
                  上号 · 峡谷工具箱
                </span>
                <StatusPill tone="blue">v{appVersion ?? "—"}</StatusPill>
                <StatusPill tone="neutral">
                  资料 {data.patch ?? "内置版"}
                </StatusPill>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[var(--sg-ink-1)]">
                {updateStatus?.phase === "staged" ? (
                  <Download className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--sg-success)]" />
                )}
                <span>{updateCheckResult}</span>
              </div>
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="核心功能一览"
        description="高频实战能力汇总。"
        headerAction={
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--sg-ink-2)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 实战常用
          </span>
        }
      >
        <div className="grid gap-2 md:grid-cols-2">
          {FEATURE_HIGHLIGHTS.map((item) => (
            <div
              key={item.title}
              className="rounded-[12px] bg-[var(--sg-fill-1)] px-3.5 py-2"
            >
              <div className="text-[13px] font-semibold text-[var(--sg-ink-0)]">{item.title}</div>
              <div className="mt-0.5 text-[12px] leading-[17px] text-[var(--sg-ink-2)]">{item.detail}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="赞赏与支持"
        description={`完全开源免费；遵循 ${AUTHOR_LICENSE_NOTICE}。`}
        headerAction={
          <Button variant="primary" size="sm" onClick={() => setSponsorOpen(true)}>
            <Coffee className="h-3.5 w-3.5" /> 请作者喝一瓶红药水
          </Button>
        }
      >
        <p className="text-[12px] leading-[18px] text-[var(--sg-ink-1)]">
          软件开源免费，觉得顺手可以请作者喝一瓶红药水；任何二改与再分发均须保留原作者署名、开源协议及内置致谢信息。
        </p>
      </SectionCard>

      {sponsorOpen ? (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/12 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="请作者喝一瓶红药水"
          onClick={() => setSponsorOpen(false)}
        >
          <div
            className="relative w-full max-w-[348px]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 仅在弹窗小区域外缘做自然羽化高斯模糊，不整屏糊化软件界面 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-6 rounded-[40px] bg-white/45 backdrop-blur-[20px] [mask-image:radial-gradient(closest-side,rgba(0,0,0,0.96)_72%,transparent_100%)]"
            />
            <div className="rk-local-blur-card relative rounded-[22px] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]">
                    <Coffee className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-[15px] font-bold text-[var(--sg-ink-0)]">请作者喝一瓶红药水</div>
                    <div className="text-[11px] text-[var(--sg-ink-2)]">开源免费 · 感谢支持</div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="关闭赞赏弹窗"
                  onClick={() => setSponsorOpen(false)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--sg-ink-2)] transition-colors hover:bg-[var(--sg-fill-2)] hover:text-[var(--sg-ink-0)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-col items-center rounded-[16px] bg-white/95 p-4 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]">
                <img
                  src={SPONSOR_QR_ASSET}
                  alt="微信赞赏收款码 · 请作者喝一瓶红药水"
                  className="h-[220px] w-[220px] rounded-[10px] object-contain"
                />
                <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--sg-success-soft)] px-3 py-0.5 text-[11px] font-semibold text-[var(--sg-success)]">
                  微信扫一扫 · 感谢投喂
                </div>
              </div>
              <div className="mt-2.5 text-center text-[10px] text-[var(--sg-ink-2)]">
                {AUTHOR_LICENSE_NOTICE}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
