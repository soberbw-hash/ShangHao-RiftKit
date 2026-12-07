import { useState } from "react";
import { KeyRound, Monitor, ShieldCheck, UserCheck } from "lucide-react";
import {
  Button,
  Input,
  SectionCard,
  SegmentedControl,
  StatusPill,
  Switch,
} from "@/design-system/components";
import { CN_REGIONS } from "@/data/knowledgeBase";
import { useAppStore } from "@/stores/appStore";

export const SettingsPage = () => {
  const closeBehavior = useAppStore((s) => s.closeBehavior);
  const alwaysOnTop = useAppStore((s) => s.alwaysOnTop);
  const activeAccountKey = useAppStore((s) => s.activeAccountKey);
  const accounts = useAppStore((s) => s.accounts);
  const setCloseBehavior = useAppStore((s) => s.setCloseBehavior);
  const setAlwaysOnTop = useAppStore((s) => s.setAlwaysOnTop);
  const switchAccount = useAppStore((s) => s.switchAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const [newAccountKey, setNewAccountKey] = useState("");

  return (
    <div className="space-y-4">
      <SectionCard
        title="窗口行为与托盘设置"
        description="独立安装目录与上号主程序完全隔离；关闭按钮行为可由用户明确指定。"
      >
        <div className="space-y-4 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-medium text-[var(--sg-ink-0)]">点击右上角关闭按钮时的行为</div>
              <div className="text-[12px] text-[var(--sg-ink-2)]">
                无论选择哪种方式，彻底退出时均会自动清理后台任务并恢复临时系统优化。
              </div>
            </div>
            <SegmentedControl
              value={closeBehavior}
              onChange={setCloseBehavior}
              options={[
                { value: "minimize-to-tray", label: "最小化到系统托盘" },
                { value: "exit", label: "直接退出并清理服务" },
              ]}
            />
          </div>

          <div className="flex items-center justify-between border-t border-[var(--sg-divider)] pt-3">
            <div>
              <div className="font-medium text-[var(--sg-ink-0)]">窗口始终置顶</div>
              <div className="text-[12px] text-[var(--sg-ink-2)]">便于双屏或窗口化选人时查阅攻略。</div>
            </div>
            <Switch checked={alwaysOnTop} onChange={setAlwaysOnTop} ariaLabel="窗口置顶开关" />
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="多账号独立配置隔离"
        description="不同游戏账号/大区拥有独立的开关方案、战力评级标签与 BP 预设，切换即自动保存。"
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {Object.keys(accounts).map((key) => (
            <Button
              key={key}
              size="sm"
              variant={key === activeAccountKey ? "primary" : "secondary"}
              onClick={() => {
                switchAccount(key);
                pushToast({ tone: "info", title: `已切换至账号配置：${key}` });
              }}
            >
              <UserCheck className="h-3.5 w-3.5" /> {key}
            </Button>
          ))}
        </div>
        <div className="flex gap-2">
          <Input
            value={newAccountKey}
            onChange={(e) => setNewAccountKey(e.target.value)}
            placeholder="新建配置槽位（如：艾欧尼亚-大号 / 峡谷之巅）"
          />
          <Button
            variant="secondary"
            onClick={() => {
              if (!newAccountKey.trim()) return;
              switchAccount(newAccountKey.trim());
              setNewAccountKey("");
              pushToast({ tone: "success", title: "已创建并切换新账号配置槽位" });
            }}
          >
            新增并切换
          </Button>
        </div>
      </SectionCard>

      <SectionCard title="安全、隐私与隔离承诺">
        <div className="grid gap-3 md:grid-cols-3 text-[12px]">
          <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--sg-success)]">
              <ShieldCheck className="h-4 w-4" /> 主程序零修改
            </div>
            <p className="mt-1 text-[var(--sg-ink-2)]">
              数据目录位于 %LOCALAPPDATA%\ShangHao-LoL，不读取或写入原上号目录、SQLite 或音频文件。
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--sg-blue-deep)]">
              <KeyRound className="h-4 w-4" /> 凭据最小化
            </div>
            <p className="mt-1 text-[var(--sg-ink-2)]">
              AI 密钥经 Windows DPAPI 加密保存，LCU 会话凭据仅驻留内存并自动从日志脱敏。
            </p>
          </div>
          <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--sg-ink-0)]">
              <Monitor className="h-4 w-4" /> 默认不传遥测
            </div>
            <p className="mt-1 text-[var(--sg-ink-2)]">
              已适配 {CN_REGIONS.length} 个国服大区标识；未经用户授权绝不向第三方上传个人战绩与语音。
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <StatusPill tone="neutral">安装 ID: com.shanghao.lol-assistant</StatusPill>
          <StatusPill tone="blue">宿主协议: ShangHao Toolbox Protocol v1.0</StatusPill>
        </div>
      </SectionCard>
    </div>
  );
};
