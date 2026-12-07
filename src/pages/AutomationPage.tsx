import { useState } from "react";
import { AlertTriangle, Bell, Copy, MessageSquare, ShieldAlert, Zap } from "lucide-react";
import { Button, Input, SectionCard, Select, StatusPill } from "@/design-system/components";
import { FeatureToggleRow } from "@/components/FeatureToggleRow";
import { ChampionAvatar } from "@/components/LoLAssets";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const AutomationPage = () => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const [selectedLane, setSelectedLane] = useState("MID");
  const [newMessage, setNewMessage] = useState("");
  const [candidateAutoAccept, setCandidateAutoAccept] = useState(false);

  const fNotify = FEATURE_REGISTRY.find((f) => f.id === "auto.matchNotify")!;
  const fPresets = FEATURE_REGISTRY.find((f) => f.id === "auto.presets")!;
  const fCandidate = FEATURE_REGISTRY.find((f) => f.id === "auto.candidateActions")!;

  const lanePreset = account.lanePresets[selectedLane] ?? { primary: [103], backup: [777], bans: [777] };
  const candidateEnabled = Boolean(account.featureToggles[fCandidate.id]);

  return (
    <div className="space-y-4">
      <SectionCard
        title="预设与自动化"
        description="配置开局提醒、分路选人预设与局内快捷消息模板"
      >
        <div className="space-y-2.5">
          <FeatureToggleRow feature={fNotify} icon={<Bell className="h-4 w-4" />} />
          <FeatureToggleRow feature={fPresets} icon={<Zap className="h-4 w-4" />}>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-medium">按分路配置首选 / 备选 / Ban 预设：</span>
                <Select value={selectedLane} onChange={(e) => setSelectedLane(e.target.value)} className="h-8 text-[12px]">
                  <option value="TOP">上单 (TOP)</option>
                  <option value="JUNGLE">打野 (JUNGLE)</option>
                  <option value="MID">中单 (MID)</option>
                  <option value="ADC">下路 (ADC)</option>
                  <option value="SUPPORT">辅助 (SUPPORT)</option>
                </Select>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] p-3">
                  <div className="mb-1.5 flex items-center gap-2 text-[12px] font-semibold">
                    <ChampionAvatar champRef={lanePreset.primary[0] ?? 103} size="xs" />
                    <span>首选英雄</span>
                  </div>
                  <Select
                    value={String(lanePreset.primary[0] ?? 103)}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      updateActiveAccount((a) => ({
                        ...a,
                        lanePresets: { ...a.lanePresets, [selectedLane]: { ...lanePreset, primary: [id] } },
                      }));
                    }}
                    className="w-full"
                  >
                    {CHAMPIONS_DB.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} · {c.title}</option>
                    ))}
                  </Select>
                </div>
                <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] p-3">
                  <div className="mb-1.5 flex items-center gap-2 text-[12px] font-semibold">
                    <ChampionAvatar champRef={lanePreset.backup[0] ?? 777} size="xs" />
                    <span>备选英雄</span>
                  </div>
                  <Select
                    value={String(lanePreset.backup[0] ?? 777)}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      updateActiveAccount((a) => ({
                        ...a,
                        lanePresets: { ...a.lanePresets, [selectedLane]: { ...lanePreset, backup: [id] } },
                      }));
                    }}
                    className="w-full"
                  >
                    {CHAMPIONS_DB.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} · {c.title}</option>
                    ))}
                  </Select>
                </div>
                <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] p-3">
                  <div className="mb-1.5 flex items-center gap-2 text-[12px] font-semibold">
                    <ChampionAvatar champRef={lanePreset.bans[0] ?? 777} size="xs" />
                    <span>优先 Ban 位（遇队友预选自动跳过）</span>
                  </div>
                  <Select
                    value={String(lanePreset.bans[0] ?? 777)}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      updateActiveAccount((a) => ({
                        ...a,
                        lanePresets: { ...a.lanePresets, [selectedLane]: { ...lanePreset, bans: [id] } },
                      }));
                    }}
                    className="w-full"
                  >
                    {CHAMPIONS_DB.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} · {c.title}</option>
                    ))}
                  </Select>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-[10px] border border-[var(--sg-blue)]/25 bg-[var(--sg-blue-soft)] px-3 py-2 text-[12px] text-[var(--sg-blue-deep)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>队友预选保护已生效：若队友亮出你预设的 Ban 位英雄，助手会立即提示并阻止自动禁用。</span>
              </div>
            </div>
          </FeatureToggleRow>
          <FeatureToggleRow feature={fCandidate} icon={<ShieldAlert className="h-4 w-4" />}>
            <div className="space-y-2 text-[12px]">
              <div className="flex items-center justify-between rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] p-3">
                <div>
                  <div className="font-semibold">匹配与选人准备确认</div>
                  <div className="mt-0.5 text-[11px] text-[var(--sg-ink-2)]">
                    匹配就绪时展示准备确认浮标；关闭此开关随时停止。
                  </div>
                </div>
                <StatusPill tone={candidateEnabled ? "success" : "neutral"}>
                  {candidateEnabled ? "已启用" : "已关闭"}
                </StatusPill>
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={candidateAutoAccept && candidateEnabled}
                  disabled={!candidateEnabled}
                  onChange={(e) => setCandidateAutoAccept(e.target.checked)}
                />
                <span>匹配就绪时自动弹出「准备确认」快捷按钮</span>
              </label>
            </div>
          </FeatureToggleRow>
        </div>
      </SectionCard>

      <SectionCard
        title="快捷消息模板"
        description="点击一键复制常用团队沟通短语"
      >
        <div className="mb-3 flex gap-2">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="新增一条友好沟通短语..."
          />
          <Button
            variant="primary"
            onClick={() => {
              if (!newMessage.trim()) return;
              updateActiveAccount((a) => ({
                ...a,
                quickMessages: [newMessage.trim(), ...a.quickMessages],
              }));
              setNewMessage("");
              pushToast({ tone: "success", title: "已保存快捷消息模板" });
            }}
          >
            添加模板
          </Button>
        </div>
        <div className="space-y-2">
          {account.quickMessages.map((msg, idx) => (
            <div
              key={`${msg}-${idx}`}
              className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2"
            >
              <div className="flex items-center gap-2 text-[13px]">
                <MessageSquare className="h-3.5 w-3.5 text-[var(--sg-blue)]" />
                <span>{msg}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard?.writeText(msg);
                    pushToast({ tone: "success", title: "已复制话术" });
                  }}
                >
                  <Copy className="h-3 w-3" /> 复制
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    updateActiveAccount((a) => ({
                      ...a,
                      quickMessages: a.quickMessages.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  删除
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
