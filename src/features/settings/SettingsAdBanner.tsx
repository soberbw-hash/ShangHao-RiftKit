import { ExternalLink } from "lucide-react";
import { desktopBridge } from "@/services/bridge";

const SHANGHAO_URL = "https://github.com/soberbw/shanghao";
const SHANGHAO_ICON = "/shanghao-app.jpg";

/**
 * 设置页底部常驻推荐位：四个设置子页共用、固定在底部不随内容滚动。
 * 点击整条横幅在系统浏览器打开「上号」仓库。
 */
export const SettingsAdBanner = () => (
  <button
    type="button"
    aria-label="了解上号开黑语音房（在浏览器中打开）"
    onClick={() => void desktopBridge.openExternal(SHANGHAO_URL)}
    className="sg-ad-banner group flex w-full shrink-0 items-center gap-3 px-3.5 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sg-blue)]/40"
  >
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[12px] shadow-[var(--sg-shadow-control)]">
      <img
        src={SHANGHAO_ICON}
        alt=""
        draggable={false}
        className="h-full w-full scale-[1.18] object-cover"
      />
    </span>
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-semibold leading-[18px] tracking-tight text-[var(--sg-ink-0)]">
          上号 · 开黑语音房
        </span>
        <span className="rounded-full bg-[var(--sg-blue-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--sg-blue-deep)]">
          同作者出品
        </span>
      </span>
      <span className="mt-0.5 block truncate text-[11px] leading-[16px] text-[var(--sg-ink-1)]">
        给三五个朋友开黑用的 Windows 语音房 · 一键进房 · 游戏悬浮窗 · 一起听歌与复盘
      </span>
    </span>
    <span className="sg-ad-cta inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-semibold">
      了解上号
      <ExternalLink className="h-3.5 w-3.5" />
    </span>
  </button>
);
