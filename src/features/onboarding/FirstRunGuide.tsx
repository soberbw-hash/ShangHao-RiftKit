import { useEffect, useState } from "react";
import { Bot, CheckCircle2, Hand, ShieldCheck } from "lucide-react";
import { Button } from "@/design-system/components";
import { loadConfig, saveConfig } from "@/services/configStore";
import { useAppStore } from "@/stores/appStore";

const ONBOARDING_KEY = "onboarding";

/** 已为你打开的（只读或不替你做选择） */
const DEFAULT_ON = [
  "自动接受对局：准备确认时替你点一下，人不在也不会漏局",
  "查询队友段位：选人时拉取双方近期战绩，纯读取",
  "自动播报：选人后向队内发一条战力速览，可随时关闭",
  "进对局自动唤醒面板：开局把悬浮窗叫出来",
  "战报附带自身战力标签：让队友看到你的档位",
];

/** 需要你自己开的（会替你做选择） */
const MANUAL_ON = [
  "自动预选 / 锁定：先配好首选、备选英雄",
  "自动禁选：配好禁用名单，且不会误禁队友已亮英雄",
  "大乱斗替补秒抢：配好候选池与换人延迟",
];

/**
 * 首次启动引导。
 *
 * 目的很具体：自动化是这个软件最值钱的部分，但默认值藏在二级页面里，
 * 新用户不知道要去哪、也不知道哪些已经开了、哪些还得自己开。
 * 这里把它摆到首屏，并且明确区分「已开」与「需手动」——后者涉及替玩家做选择。
 */
export const FirstRunGuide = () => {
  const [open, setOpen] = useState(false);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const saved = await loadConfig<{ completedAt?: string }>(ONBOARDING_KEY);
      if (!alive) return;
      // 浏览器预览 / 首次运行都会看到；完成过一次就不再打扰
      if (!saved?.completedAt) setOpen(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const finish = (gotoAutomation: boolean) => {
    setOpen(false);
    void saveConfig(ONBOARDING_KEY, { completedAt: new Date().toISOString() });
    if (gotoAutomation) setPrimaryAndTab("autoRules");
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6">
      <div className="w-full max-w-[560px] rounded-[16px] border border-[var(--sg-hairline)] bg-[var(--sg-content-surface)] p-5 shadow-[var(--sg-content-shadow)]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[var(--sg-blue)]" />
          <h2 className="text-[15px] font-semibold text-[var(--sg-ink-0)]">先花 30 秒，把自动化配好</h2>
        </div>
        <p className="mt-1 text-[12px] leading-[18px] text-[var(--sg-ink-2)]">
          自动化在「自动化」页。下面这些<strong className="text-[var(--sg-ink-0)]">已经替你打开</strong>，
          随时可以关；带手形图标的必须你自己开，因为会替你做选择。
        </p>

        <div className="mt-3 grid gap-2">
          <div className="rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--sg-ink-0)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--sg-success)]" /> 默认已开启
            </div>
            <ul className="mt-1 space-y-0.5 text-[11px] leading-[17px] text-[var(--sg-ink-1)]">
              {DEFAULT_ON.map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-[10px] bg-[var(--sg-fill-1)] px-3 py-2">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--sg-ink-0)]">
              <Hand className="h-3.5 w-3.5 text-[var(--sg-warning)]" /> 需要你手动开启
            </div>
            <ul className="mt-1 space-y-0.5 text-[11px] leading-[17px] text-[var(--sg-ink-1)]">
              {MANUAL_ON.map((item) => (
                <li key={item}>· {item}</li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-2 text-[11px] leading-[16px] text-[var(--sg-ink-2)]">
          所有自动化只走客户端公开接口，不模拟键鼠；未配置候选英雄时不会替你选或禁。
        </p>

        <div className="mt-4 flex items-center justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => finish(false)}>
            稍后自己看
          </Button>
          <Button size="sm" variant="primary" onClick={() => finish(true)}>
            <Bot className="h-3.5 w-3.5" /> 去自动化设置
          </Button>
        </div>
      </div>
    </div>
  );
};
