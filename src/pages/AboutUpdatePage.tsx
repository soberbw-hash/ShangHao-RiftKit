import { useEffect, useState } from "react";
import { CheckCircle2, FileCheck2, Image as ImageIcon, RefreshCw, ShieldAlert } from "lucide-react";
import {
  ALLOWED_PAGE_IDS,
  DEFAULT_PIPE_NAME,
  TOOLBOX_PROTOCOL_VERSION,
  validateIncomingRequest,
  validateOpenPagePayload,
} from "@shanghao-lol/host-sdk";
import { BrandMark, Button, SectionCard, StatusPill } from "@/design-system/components";
import { getChampionIconUrl, getItemIconUrl } from "@/data/lolAssets";
import { gameDataStatus } from "@/data/gameDataPackage";
import { formatPlayedAt } from "@/lib/format";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

export const AboutUpdatePage = () => {
  const pushToast = useAppStore((s) => s.pushToast);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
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
    "本地独立构建，未接入自动更新。",
  );
  const [assetCheckResult, setAssetCheckResult] = useState<string>("尚未检查本地图标资源。");
  const [feedUrlDraft, setFeedUrlDraft] = useState("");
  const [publicKeyDraft, setPublicKeyDraft] = useState("");
  const [savingUpdateConfig, setSavingUpdateConfig] = useState(false);

  /** 保存更新源与公钥；两者齐全才启用自动更新 */
  const saveUpdateConfig = async () => {
    setSavingUpdateConfig(true);
    try {
      const res = await desktopBridge.updateConfigure(
        feedUrlDraft.trim() || null,
        publicKeyDraft.trim() || null,
      );
      setUpdateCheckResult(res.message);
      pushToast({ tone: res.ok ? "success" : "warning", title: res.message });
    } finally {
      setSavingUpdateConfig(false);
    }
  };

  /** 逐个探测本地静态图片是否真的能加载，用于排查「图标全是方块」这类问题 */
  const runAssetCheck = async () => {
    const fixed = [
      "/lol-assets/champions/Sett.png",
      "/lol-assets/champions/Ahri.png",
      "/lol-assets/items/3078.png",
      "/lol-assets/items/6655.png",
      "/lol-assets/runes/8112.png",
      "/lol-assets/spells/4.png",
    ];

    // 把「最近对局里真实出现的装备/英雄」也拿来做探针，直接定位是哪些 id 加载不出来
    const itemIds = Array.from(
      new Set(cachedMatches.flatMap((m) => m.items ?? []).filter((id) => id > 0)),
    ).slice(0, 12);
    const champIds = Array.from(
      new Set(cachedMatches.map((m) => m.championId).filter((id) => id > 0)),
    ).slice(0, 6);

    const probes = Array.from(
      new Set(
        [
          ...fixed,
          ...itemIds.map((id) => getItemIconUrl(id)),
          ...champIds.map((id) => getChampionIconUrl(id)),
        ].filter((url): url is string => Boolean(url)),
      ),
    );

    const results = await Promise.all(
      probes.map(
        (url) =>
          new Promise<{ url: string; ok: boolean }>((resolve) => {
            const img = new Image();
            const timer = window.setTimeout(() => resolve({ url, ok: false }), 4000);
            img.onload = () => {
              window.clearTimeout(timer);
              resolve({ url, ok: img.naturalWidth > 0 });
            };
            img.onerror = () => {
              window.clearTimeout(timer);
              resolve({ url, ok: false });
            };
            img.src = url;
          }),
      ),
    );

    const failed = results.filter((r) => !r.ok).map((r) => r.url);
    const scope =
      itemIds.length + champIds.length > 0
        ? `（含最近 ${itemIds.length} 个装备、${champIds.length} 个英雄的真实图标）`
        : "";
    if (failed.length === 0) {
      setAssetCheckResult(`本地图标资源自检通过：${results.length}/${results.length} 可加载${scope}。`);
    } else {
      setAssetCheckResult(
        `本地图标 ${results.length - failed.length}/${results.length} 可加载${scope}。失败：${failed.slice(0, 6).join("、")}${failed.length > 6 ? ` 等 ${failed.length} 个` : ""}`,
      );
    }
    pushToast({
      tone: failed.length === 0 ? "success" : "warning",
      title: failed.length === 0 ? "图标资源自检通过" : `有 ${failed.length} 个图标加载失败`,
    });
  };

  /** 直接用真实宿主协议常量做自检，不再依赖任何模拟宿主 */
  /** 真实更新链路：检查 → （有新版则）下载校验 → 暂存，重启生效 */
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
    if (checked.phase === "failed") {
      setUpdateCheckResult(checked.message ?? "检查更新失败");
      return;
    }
    if (checked.phase !== "available") {
      setUpdateCheckResult(checked.message ?? `已是最新版本（${checked.currentVersion}）`);
      return;
    }
    setUpdateCheckResult(`发现 ${checked.latestVersion}，正在下载并校验签名…`);
    const staged = await desktopBridge.updateDownload();
    setUpdateCheckResult(staged?.message ?? "下载完成");
  };

  const runLocalContractProbe = () => {
    const hello = validateIncomingRequest(
      JSON.stringify({
        protocolVersion: TOOLBOX_PROTOCOL_VERSION,
        requestId: "ui-1",
        type: "request",
        method: "hello",
      }),
    );
    const badPage = validateOpenPagePayload({ pageId: "../evil" });
    const badVersion = validateIncomingRequest(
      JSON.stringify({ protocolVersion: "0.9", requestId: "ui-3", type: "request", method: "hello" }),
    );

    const passed =
      hello.ok &&
      !badPage.ok &&
      !badVersion.ok &&
      ALLOWED_PAGE_IDS.has("overview") &&
      DEFAULT_PIPE_NAME.endsWith("ShangHao.Toolbox.LoL.v1");

    if (passed) {
      setUpdateCheckResult(
        `协议自检通过：v${TOOLBOX_PROTOCOL_VERSION} 信封校验、页面白名单与管道名均符合预期。在线更新源尚未配置，当前为本地构建。`,
      );
      pushToast({ tone: "success", title: "协议自检通过" });
    } else {
      setUpdateCheckResult("协议自检未通过：宿主通信契约与预期不一致，请检查 host-sdk 版本。");
      pushToast({ tone: "warning", title: "协议自检未通过" });
    }
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="关于上号 · 峡谷工具箱"
        description="ShangHao RiftKit · 你的英雄联盟国服对局工具箱"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void runAssetCheck()}>
              <ImageIcon className="h-3.5 w-3.5" /> 图标资源自检
            </Button>
            <Button variant="primary" size="sm" onClick={() => void runUpdateCheck()}>
              <RefreshCw className="h-3.5 w-3.5" /> 检查更新
            </Button>
            <Button variant="secondary" size="sm" onClick={runLocalContractProbe}>
              协议自检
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

        <div className="grid gap-3 md:grid-cols-2 text-[12px]">
          <div className="rounded-[14px] bg-[var(--sg-fill-1)] p-3.5">
            <div className="font-semibold">架构与存储</div>
            <ul className="mt-1.5 space-y-1 text-[12px] text-[var(--sg-ink-1)]">
              <li>桌面内核：Tauri 2 (WebView2) + Rust 原生后端</li>
              <li>前端框架：React 19 + TypeScript + Tailwind CSS</li>
              <li>本地持久化：SQLite WAL + Windows DPAPI 凭据加密</li>
              <li>宿主通信：Named Pipe `\\.\pipe\ShangHao.Toolbox.LoL.v1`</li>
            </ul>
          </div>

          <div className="rounded-[14px] bg-[var(--sg-fill-1)] p-3.5">
            <div className="font-semibold">独立更新机制</div>
            <ul className="mt-1.5 space-y-1 text-[12px] text-[var(--sg-ink-1)]">
              <li>签名校验：Ed25519 发布签名 + SHA-256 校验与防降级</li>
              <li>路径安全：拦截非 HTTPS 来源与目录穿越路径</li>
              <li>升级保护：更新前自动回滚电源设置并备份 SQLite</li>
              <li>独立重启：仅更新与重启工具箱自身，不干扰上号主程序</li>
            </ul>
          </div>
        </div>

        <details className="mt-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2">
          <summary className="cursor-pointer text-[12px] text-[var(--sg-ink-1)]">
            更新源配置（填完才能自动更新）
          </summary>
          <div className="mt-2 space-y-2">
            <input
              value={feedUrlDraft}
              onChange={(e) => setFeedUrlDraft(e.target.value)}
              placeholder="清单地址，例如 https://example.com/latest.json"
              className="h-8 w-full rounded-[8px] border border-[var(--sg-glass-stroke)] bg-transparent px-2 text-[12px] text-[var(--sg-ink-0)] outline-none"
            />
            <input
              value={publicKeyDraft}
              onChange={(e) => setPublicKeyDraft(e.target.value)}
              placeholder="发布公钥（32 字节 hex，由 sign-update.mjs 打印）"
              className="h-8 w-full rounded-[8px] border border-[var(--sg-glass-stroke)] bg-transparent px-2 text-[12px] tabular-nums text-[var(--sg-ink-0)] outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--sg-ink-2)]">
                只接受 HTTPS 清单；未配置公钥时不会执行自动更新。
              </span>
              <Button size="sm" variant="secondary" disabled={savingUpdateConfig} onClick={() => void saveUpdateConfig()}>
                保存
              </Button>
            </div>
          </div>
        </details>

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
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--sg-success)]" />
          <ShieldAlert className="hidden" />
        </div>

        <div className="mt-2 flex items-center gap-2 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2.5 text-[12px]">
          <ImageIcon className="h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
          <div className="flex-1 text-[var(--sg-ink-1)]">{assetCheckResult}</div>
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
          <div className="mt-1.5 text-[11px] text-[var(--sg-ink-2)]">
            如果前端构建时间早于你最后一次改动，说明打开的仍是旧构建；重新编译并彻底退出后再次打开即可。
          </div>
        </div>
      </SectionCard>
    </div>
  );
};
