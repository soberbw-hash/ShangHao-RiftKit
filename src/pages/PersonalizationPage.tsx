import React, { useRef, useState } from "react";
import { ImagePlus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import {
  Button,
  Input,
  SectionCard,
  SegmentedControl,
  Slider,
} from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { useAppStore } from "@/stores/appStore";

const PRESET_WALLPAPERS = [
  { label: "灵魂莲华 · 阿狸", url: "/lol-assets/wallpapers/ahri-sb.jpg" },
  { label: "灵魂莲华 · 永恩", url: "/lol-assets/wallpapers/yone-sb.jpg" },
  { label: "iG · 卡莎", url: "/lol-assets/wallpapers/kaisa-ig.jpg" },
  { label: "双城之战 · 金克丝", url: "/lol-assets/wallpapers/jinx-arcane.jpg" },
];

export const PersonalizationPage = () => {
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const entertainmentRank = useAppStore((s) => s.entertainmentRank);
  const wallpaperUrl = useAppStore((s) => s.wallpaperUrl);
  const wallpaperKind = useAppStore((s) => s.wallpaperKind);
  const [urlDraft, setUrlDraft] = useState(wallpaperUrl);
  const fileRef = useRef<HTMLInputElement>(null);

  const setThemeConfig = useAppStore((s) => s.setThemeConfig);
  const pushToast = useAppStore((s) => s.pushToast);

  const themeFeature = FEATURE_REGISTRY.find((f) => f.id === "theme.personalization")!;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      pushToast({ tone: "warning", title: "图片过大", detail: "请选择 4MB 以内的 PNG/JPG/WebP 背景图。" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setThemeConfig({ wallpaperKind: "image", wallpaperUrl: reader.result });
        setUrlDraft("本地上传壁纸");
        pushToast({ tone: "success", title: "已应用自定义助手背景壁纸" });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const resetDefaults = () => {
    setThemeConfig({
      themeMode: "dark",
      accentHex: "#4da3ff",
      glassOpacity: 90,
      minimalMode: true,
      wallpaperUrl: "",
      wallpaperKind: "none",
      nicknameGlow: true,
      entertainmentRank: "冰蓝领航员",
    });
    setUrlDraft("");
    pushToast({ tone: "success", title: "已恢复默认夜航深色主题" });
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="外观个性化"
        description="调整浅色/深色主题、液态玻璃不透明度与强调色（默认开启极简专注与流光标题）"
        headerAction={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={resetDefaults}>
              <RotateCcw className="h-3.5 w-3.5" /> 恢复上号默认
            </Button>
            <CompactFeatureControl feature={themeFeature} />
          </div>
        }
      >
        <div className="grid gap-3.5 md:grid-cols-2">
          <div className="space-y-3 rounded-[16px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-4">
            <div className="text-[13px] font-semibold">主题模式</div>
            <SegmentedControl
              value={themeMode === "host" ? "light" : themeMode}
              onChange={(mode) => setThemeConfig({ themeMode: mode })}
              options={[
                { value: "light", label: "上号浅色" },
                { value: "dark", label: "夜航深色" },
                { value: "system", label: "跟随系统" },
              ]}
            />

            <div className="pt-1">
              <div className="mb-1.5 flex justify-between text-[12px]">
                <span>毛玻璃面板不透明度</span>
                <span className="tabular-nums font-semibold">{glassOpacity}%</span>
              </div>
              <Slider
                value={glassOpacity}
                min={50}
                max={95}
                onChange={(v) => setThemeConfig({ glassOpacity: v })}
                ariaLabel="毛玻璃不透明度"
              />
            </div>
          </div>

          <div className="space-y-4 rounded-[16px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-4">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold">强调色</span>
              <div className="flex items-center gap-2">
                {["#4da3ff", "#2f6fcc", "#18b66a", "#f59e0b"].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`选择强调色 ${hex}`}
                    onClick={() => setThemeConfig({ accentHex: hex })}
                    className="h-6 w-6 rounded-full border-2 border-white shadow"
                    style={{ backgroundColor: hex, outline: accentHex === hex ? `2px solid ${hex}` : "none" }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[12px] font-medium text-[var(--sg-ink-1)]">个人娱乐称号（仅本机展示）</div>
              <Input
                value={entertainmentRank}
                onChange={(e) => setThemeConfig({ entertainmentRank: e.target.value })}
                placeholder="例如：冰蓝领航员 / 夜航指挥官"
              />
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="工具箱背景壁纸与皮肤联动"
        description="为助手窗口设置自定义背景图（毛玻璃面板自动透底），或前往「工具箱 -> 皮肤与生涯背景」一键同步 LoL 客户端生涯背景。"
        headerAction={
          wallpaperKind !== "none" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setThemeConfig({ wallpaperKind: "none", wallpaperUrl: "" });
                setUrlDraft("");
                pushToast({ tone: "info", title: "已清除助手自定义壁纸" });
              }}
            >
              <Trash2 className="h-3.5 w-3.5" /> 清除壁纸
            </Button>
          ) : null
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleFileUpload}
            />
            <Button size="sm" variant="primary" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="h-3.5 w-3.5" /> 上传本地壁纸图片
            </Button>
            <Input
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              placeholder="或输入图片地址（支持在藏品页面一键设英雄原画为壁纸）..."
              className="h-8 min-w-[240px] flex-1 text-[12px]"
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                const next = urlDraft.trim();
                if (!next || next === "本地上传壁纸") return;
                setThemeConfig({ wallpaperKind: "image", wallpaperUrl: next });
                pushToast({ tone: "success", title: "已应用自定义壁纸链接" });
              }}
            >
              应用链接
            </Button>
          </div>

          <div>
            <div className="mb-2 flex items-center gap-1.5 text-[12px] text-[var(--sg-ink-2)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 官方精选皮肤壁纸一键应用：
            </div>
            <div className="grid gap-2 md:grid-cols-4">
              {PRESET_WALLPAPERS.map((wp) => {
                const active = wallpaperKind === "image" && wallpaperUrl === wp.url;
                return (
                  <button
                    key={wp.url}
                    type="button"
                    onClick={() => {
                      setThemeConfig({ wallpaperKind: "image", wallpaperUrl: wp.url });
                      setUrlDraft(wp.url);
                      pushToast({ tone: "success", title: `已切换背景：${wp.label}` });
                    }}
                    className={`group overflow-hidden rounded-[10px] border text-left transition ${
                      active
                        ? "border-[var(--sg-blue)] ring-2 ring-[var(--sg-blue)]/30"
                        : "border-[var(--sg-glass-stroke)] hover:border-[var(--sg-blue)]/50"
                    }`}
                  >
                    <div className="h-20 w-full overflow-hidden bg-[var(--sg-surface-panel)]">
                      <img src={wp.url} alt={wp.label} className="h-full w-full object-cover transition group-hover:scale-105" />
                    </div>
                    <div className="truncate bg-[var(--sg-glass-bg-strong)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--sg-ink-0)]">
                      {wp.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
};
