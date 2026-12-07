import { RotateCcw } from "lucide-react";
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

export const PersonalizationPage = () => {
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const entertainmentRank = useAppStore((s) => s.entertainmentRank);

  const setThemeConfig = useAppStore((s) => s.setThemeConfig);
  const pushToast = useAppStore((s) => s.pushToast);

  const themeFeature = FEATURE_REGISTRY.find((f) => f.id === "theme.personalization")!;

  const resetDefaults = () => {
    setThemeConfig({
      themeMode: "light",
      accentHex: "#4da3ff",
      glassOpacity: 78,
      minimalMode: true,
      wallpaperUrl: "",
      wallpaperKind: "none",
      nicknameGlow: true,
      entertainmentRank: "冰蓝领航员",
    });
    pushToast({ tone: "success", title: "已恢复上号默认冰蓝主题" });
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
    </div>
  );
};
