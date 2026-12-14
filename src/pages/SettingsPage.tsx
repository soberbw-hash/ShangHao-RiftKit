import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Button, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import type { ThemeMode } from "@/design-system/tokens";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

/**
 * 通用：窗口行为 + 主题。
 *
 * 原来「通用」只有窗口行为、「外观」只有主题，两个标签各一张卡，点进去像空页面。
 * 合并成一页两列：宽度用满，少一个半空的标签。
 * 壁纸/自定义强调色/玻璃透明度等装饰项已按产品决策移除，品牌色由 Token 统一管理。
 */
export const SettingsPage = () => {
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const setCloseBehavior = useAppStore((s) => s.setCloseBehavior);
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeConfig = useAppStore((s) => s.setThemeConfig);
  const hostContext = useAppStore((s) => s.hostContext);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);
  const [appVersion, setAppVersion] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    // 只读版本号：更新与隐私细节留在「关于」页，不在这里重复一套
    void desktopBridge.getRuntimeInfo().then((info) => setAppVersion(info?.appVersion ?? null));
  }, []);

  return (
    <div className="grid min-h-0 flex-1 content-start gap-3 lg:grid-cols-2">
      <SectionCard
        title="窗口行为"
        description="独立安装目录与上号主程序完全隔离；关闭行为由你明确指定。"
      >
        <div className="space-y-3 text-[13px]">
          <div>
            <div className="font-medium text-[var(--sg-ink-0)]">点击右上角关闭按钮</div>
            <div className="mt-0.5 text-[12px] leading-[18px] text-[var(--sg-ink-2)]">
              无论选哪种，彻底退出时都会清理后台任务并恢复临时系统优化。
            </div>
          </div>
          <SegmentedControl
            value={closeBehavior}
            onChange={setCloseBehavior}
            options={[
              { value: "minimize-to-tray", label: "最小化到托盘" },
              { value: "exit", label: "直接退出" },
            ]}
          />
        </div>
      </SectionCard>

      <SectionCard
        title="主题"
        description="深色与浅色共用同一套层级规则；连接上号后可跟随宿主主题。"
        headerAction={
          <StatusPill tone={hostContext.connected ? "success" : "neutral"}>
            {hostContext.connected ? "上号已连接" : "独立运行"}
          </StatusPill>
        }
      >
        <SegmentedControl
          value={themeMode}
          onChange={(next) => setThemeConfig({ themeMode: next as ThemeMode })}
          options={[
            { value: "dark", label: "深色" },
            { value: "light", label: "浅色" },
            { value: "system", label: "跟随系统" },
            { value: "host", label: "跟随上号" },
          ]}
        />
        <p className="mt-2 text-[11px] leading-[17px] text-[var(--sg-ink-2)]">
          切换立即生效并同步到悬浮窗。自定义强调色与壁纸已移除，避免不同窗口各有一套配色。
        </p>
      </SectionCard>

      <SectionCard
        className="lg:col-span-2"
        title="版本与更新"
        description="安装版与便携版是同一个程序；更新包走 Ed25519 签名 + SHA-256 校验。"
        headerAction={
          <Button size="sm" variant="secondary" onClick={() => setPrimaryAndTab("settings", "about")}>
            <Info className="h-3.5 w-3.5" /> 更新与隐私
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px]">
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">当前版本</div>
            <div className="mt-0.5 font-mono font-semibold text-[var(--sg-ink-0)]">
              v{appVersion ?? "—"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">运行形态</div>
            <div className="mt-0.5 text-[var(--sg-ink-0)]">
              {hostContext.connected ? "上号内启动" : "独立运行"}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--sg-ink-2)]">数据存储</div>
            <div className="mt-0.5 text-[var(--sg-ink-0)]">本机 SQLite · 不上传</div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
};
