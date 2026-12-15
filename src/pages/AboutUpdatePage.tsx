import { useEffect, useState } from "react";
import { CheckCircle2, Coffee, Copy, Download, Heart, RefreshCw, Sparkles, X } from "lucide-react";
import { BrandMark, Button, SectionCard, StatusPill } from "@/design-system/components";
import { gameDataStatus } from "@/data/gameDataPackage";
import { desktopBridge, isTauriRuntime, type UpdateStatus } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

const FEATURE_HIGHLIGHTS = [
  {
    title: "5v5 战局洞察",
    detail: "进选人自动查看双方近期战绩、位置习惯、开黑队伍与综合评分，一键发送队内战报。",
  },
  {
    title: "智能选禁与秒接",
    detail: "自动接受对局；选人支持首选/备选与防误禁队友，大乱斗支持替补席自动抢英雄。",
  },
  {
    title: "游戏内悬浮窗",
    detail: "选人实时看队友胜率评分；海克斯大乱斗自动识别强化卡片并推荐强力搭配。",
  },
  {
    title: "战绩查询与 AI 复盘",
    detail: "默认拉取近 30 场（可扩查至 100 场），支持避坑/大腿标记和单局 AI 战术复盘。",
  },
  {
    title: "全量英雄攻略与图鉴",
    detail: "内置英雄 T 级榜、主流出装符文、合成路径图以及海克斯大乱斗组合胜率查询。",
  },
  {
    title: "全局快捷搜索",
    detail: "随时按 Ctrl + K 快速搜索英雄、装备、符文、海克斯或直接跳转功能页面。",
  },
] as const;

const SPONSOR_MOODS = [
  {
    id: "potion",
    label: "50 金 · 红药水",
    buff: "生命回复 +150：作者连夜修 Bug 更有精神了",
  },
  {
    id: "refill",
    label: "150 金 · 复用药水",
    buff: "每次回城补给：下次更新再多塞一个好用功能",
  },
  {
    id: "codex",
    label: "恶魔法典 · +10 急速",
    buff: "开发技能急速拉满：新版本与新模式适配更快上线",
  },
  {
    id: "hex",
    label: "任意心意 · 棱彩海克斯",
    buff: "触发「灵感涌现」：感谢支持，祝你把把连胜上大分",
  },
] as const;

const REPO_URL = "https://github.com/soberbw-hash/ShangHao-RiftKit";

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
  const [sponsorMoodId, setSponsorMoodId] = useState<(typeof SPONSOR_MOODS)[number]["id"]>("potion");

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
  const activeMood = SPONSOR_MOODS.find((m) => m.id === sponsorMoodId) ?? SPONSOR_MOODS[0];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <SectionCard
        title="上号 · 峡谷工具箱"
        description="英雄联盟国服对局助手，聚焦实战战局分析、自动选禁与大乱斗辅助。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSponsorOpen(true)}>
              <Coffee className="h-3.5 w-3.5 text-[var(--sg-warning)]" /> 请作者喝红药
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
        description="常用能力汇总，方便快速了解软件能做什么。"
        headerAction={
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--sg-ink-2)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 实战常用
          </span>
        }
      >
        <div className="grid gap-2.5 md:grid-cols-2">
          {FEATURE_HIGHLIGHTS.map((item) => (
            <div
              key={item.title}
              className="rounded-[12px] bg-[var(--sg-fill-1)] px-3.5 py-2.5"
            >
              <div className="text-[13px] font-semibold text-[var(--sg-ink-0)]">{item.title}</div>
              <div className="mt-0.5 text-[12px] leading-[18px] text-[var(--sg-ink-2)]">{item.detail}</div>
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="grid gap-3 md:grid-cols-2">
        <SectionCard title="项目主页与反馈">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="min-w-0">
              <div className="text-[var(--sg-ink-1)]">
                更新日志与问题反馈请前往 GitHub 查看：
              </div>
              <div className="mt-0.5 truncate font-mono text-[12px] text-[var(--sg-blue-deep)]">
                github.com/soberbw-hash/ShangHao-RiftKit
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(REPO_URL);
                pushToast({ tone: "success", title: "已复制项目地址" });
              }}
            >
              <Copy className="h-3.5 w-3.5" /> 复制链接
            </Button>
          </div>
        </SectionCard>

        <SectionCard title="赞赏与支持">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="min-w-0">
              <div className="text-[var(--sg-ink-1)]">
                工具箱完全免费开源，觉得顺手可以给作者加个小 Buff
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--sg-ink-2)]">
                点击右侧打开微信赞赏码 · 感谢每一份支持
              </div>
            </div>
            <Button size="sm" variant="primary" onClick={() => setSponsorOpen(true)}>
              <Heart className="h-3.5 w-3.5" /> 投喂作者
            </Button>
          </div>
        </SectionCard>
      </div>

      {sponsorOpen ? (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="赞赏开发者"
          onClick={() => setSponsorOpen(false)}
        >
          <div
            className="sg-liquid-card sg-liquid-rim relative w-full max-w-[390px] rounded-[20px] p-5 shadow-[0_24px_60px_rgba(15,23,42,0.22)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[var(--sg-warning-soft)] text-[var(--sg-warning)]">
                  <Coffee className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-[15px] font-bold text-[var(--sg-ink-0)]">请作者喝一瓶峡谷红药</div>
                  <div className="text-[11px] text-[var(--sg-ink-2)]">开源免费 · 金额随意 · 全凭心意</div>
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

            <div className="mt-3 flex flex-wrap gap-1.5">
              {SPONSOR_MOODS.map((mood) => {
                const active = mood.id === activeMood.id;
                return (
                  <button
                    key={mood.id}
                    type="button"
                    onClick={() => setSponsorMoodId(mood.id)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "bg-[var(--sg-blue-soft)] text-[var(--sg-blue-deep)] ring-1 ring-[var(--sg-blue)]/35"
                        : "bg-[var(--sg-fill-1)] text-[var(--sg-ink-1)] hover:bg-[var(--sg-fill-2)]"
                    }`}
                  >
                    {mood.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-3.5 flex flex-col items-center rounded-[16px] bg-white/95 p-4 shadow-[inset_0_0_0_1px_rgba(15,23,42,0.06)]">
              <img
                src="/sponsor-qr.jpg"
                alt="微信赞赏收款码"
                className="h-[224px] w-[224px] rounded-[10px] object-contain"
              />
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[var(--sg-success-soft)] px-3 py-0.5 text-[11px] font-semibold text-[var(--sg-success)]">
                微信扫一扫 · 立即生效 Buff
              </div>
              <p className="mt-1.5 text-center text-[12px] text-[var(--sg-ink-1)]">{activeMood.buff}</p>
            </div>

            <div className="mt-3.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--sg-ink-2)]">祝你把把 SVP，排位大乱斗连胜不停</span>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setSponsorOpen(false);
                  pushToast({
                    tone: "success",
                    title: "收到你的心意啦！",
                    detail: "神秘 Buff 已挂载：下把顺风顺水、状态拉满。",
                  });
                }}
              >
                <Heart className="h-3.5 w-3.5" /> 已赞赏 / 沾沾欧气
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
