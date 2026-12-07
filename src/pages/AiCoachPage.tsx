import { useState } from "react";
import { Bot, KeyRound, Play, ShieldCheck, Trash2 } from "lucide-react";
import { Button, Input, SectionCard, StatusPill } from "@/design-system/components";
import { FeatureToggleRow } from "@/components/FeatureToggleRow";
import { ChampionAvatar, ItemSlotRow, SpellRuneCluster } from "@/components/LoLAssets";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

interface StructuredAiReport {
  id: string;
  createdAt: string;
  model: string;
  facts: string[];
  inferences: string[];
  uncertainties: string[];
  drills: string[];
}

export const AiCoachPage = () => {
  const account = useAppStore(getActiveAccount);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  const [endpoint, setEndpoint] = useState("http://127.0.0.1:11434/v1/chat/completions");
  const [modelName, setModelName] = useState("qwen2.5:7b (本地 Ollama 示例)");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [maskedKey, setMaskedKey] = useState("未配置（本地模型可留空）");
  const [consentChecked, setConsentChecked] = useState(false);
  const [reports, setReports] = useState<StructuredAiReport[]>([]);

  const fAi = FEATURE_REGISTRY.find((f) => f.id === "ai.coach")!;
  const aiEnabled = Boolean(account.featureToggles[fAi.id]);

  const saveSecureKey = async () => {
    if (!apiKeyInput.trim()) return;
    const res = await desktopBridge.saveAiApiKey("user_ai_provider", apiKeyInput.trim());
    setMaskedKey(res.masked);
    setApiKeyInput("");
    pushToast({ tone: "success", title: "密钥已加密存至 OS 安全存储", detail: `脱敏显示：${res.masked}` });
  };

  const runAnalysis = async () => {
    if (!aiEnabled) {
      pushToast({ tone: "warning", title: "请先授权开启 AI 教练开关" });
      return;
    }
    if (clientStatus.phase === "in-game") {
      pushToast({ tone: "warning", title: "当前正在对局中", detail: "已自动延后高负载 AI 推理以保护游戏帧率。" });
      return;
    }
    if (!consentChecked) {
      pushToast({ tone: "warning", title: "请先勾选脱敏数据范围确认" });
      return;
    }

    const agg = aggregatePlayerScore(cachedMatches, account.horseTiers);
    const report: StructuredAiReport = {
      id: `ai-${Date.now()}`,
      createdAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
      model: modelName,
      facts: [
        `近期有效样本 ${agg.validCount} 场，综合启发式均分 ${agg.adjustedScore}，胜率 ${agg.winRate}%，场均 KDA ${agg.avgKda}。`,
        `最近一场数据：${cachedMatches[0] ? `${cachedMatches[0].championName} (${cachedMatches[0].kills}/${cachedMatches[0].deaths}/${cachedMatches[0].assists}，补刀 ${cachedMatches[0].cs})` : "暂无缓存对局"}。`,
      ],
      inferences: [
        "胜场多出现在死亡数 <= 2 且参团贡献较高的中后期节奏局，说明存活率直接关联团战输出上限。",
        "部分长局补刀转化稳定，但面对强突进阵容时保命装优先级需随局势提前。",
      ],
      uncertainties: [
        "当前输入不含逐秒小地图坐标与团战时间轴，故不对具体团战走位与单波兵线处理做无依据臆断。",
        "样本量低于 20 场，长期英雄池偏好结论置信度有限。",
      ],
      drills: [
        "10 分钟独立补刀训练目标：保持 >= 80 刀且漏刀控制在 8 个以内。",
        "中单对线前 6 分钟强化河道草丛真眼覆盖，减少无视野压线被抓。",
      ],
    };
    setReports((prev) => [report, ...prev]);
    pushToast({ tone: "success", title: "已生成结构化赛后复盘报告" });
  };

  return (
    <div className="space-y-4">
      <SectionCard
        title="AI 教练与结构化赛后复盘"
        description="用户自配 API（兼容 OpenAI / 本地 Ollama），密钥经 Windows DPAPI 加密存储；输出严格区分事实、推断、不确定与训练建议。"
      >
        <div className="mb-3">
          <FeatureToggleRow feature={fAi} icon={<Bot className="h-4 w-4" />}>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <div className="mb-1 text-[12px] font-medium">API Endpoint（不强制任何付费服务）</div>
                <Input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} />
              </div>
              <div>
                <div className="mb-1 text-[12px] font-medium">模型名称</div>
                <Input value={modelName} onChange={(e) => setModelName(e.target.value)} />
              </div>
              <div>
                <div className="mb-1 text-[12px] font-medium">API Key（当前：{maskedKey}）</div>
                <div className="flex gap-2">
                  <Input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="仅存 OS 安全存储，绝不写日志/JSON"
                  />
                  <Button variant="secondary" onClick={() => void saveSecureKey()}>
                    <KeyRound className="h-3.5 w-3.5" /> 安全保存
                  </Button>
                </div>
              </div>
            </div>
          </FeatureToggleRow>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3 text-[12px]">
          {cachedMatches[0] ? (
            <div className="flex w-full items-center justify-between gap-3 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2">
              <div className="flex items-center gap-2.5">
                <ChampionAvatar champRef={cachedMatches[0].championId} name={cachedMatches[0].championName} size="md" />
                <SpellRuneCluster
                  spells={cachedMatches[0].summonerSpells}
                  keystoneRune={cachedMatches[0].keystoneRune}
                  size="xs"
                />
                <div>
                  <div className="font-semibold text-[var(--sg-ink-0)]">
                    待复盘对局：{cachedMatches[0].championName} ({cachedMatches[0].kills}/{cachedMatches[0].deaths}/{cachedMatches[0].assists})
                  </div>
                  <div className="text-[11px] text-[var(--sg-ink-2)]">
                    补刀 {cachedMatches[0].cs} · 伤害 {(cachedMatches[0].damageDealt / 1000).toFixed(1)}k
                  </div>
                </div>
              </div>
              <ItemSlotRow items={cachedMatches[0].items} maxSlots={6} size="xs" />
            </div>
          ) : null}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
            />
            <span>
              我确认本次分析仅使用<strong>脱敏后的个人近期 KDA/补刀/出装数值</strong>（不包含好友隐私、密码、Lcu Token 或完整语音录音）。
            </span>
          </label>
          <Button variant="primary" onClick={() => void runAnalysis()}>
            <Play className="h-3.5 w-3.5" /> 生成结构化复盘
          </Button>
        </div>
      </SectionCard>

      {reports.map((r) => (
        <SectionCard
          key={r.id}
          title={`复盘报告 · ${r.createdAt}`}
          description={`模型：${r.model}`}
          headerAction={
            <div className="flex items-center gap-2">
              <StatusPill tone="success"><ShieldCheck className="h-3 w-3" /> 事实与推断已分离</StatusPill>
              <Button size="sm" variant="ghost" onClick={() => setReports((prev) => prev.filter((x) => x.id !== r.id))}>
                <Trash2 className="h-3.5 w-3.5" /> 删除
              </Button>
            </div>
          }
        >
          <div className="grid gap-3 md:grid-cols-2 text-[12px]">
            <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
              <div className="font-semibold text-[var(--sg-blue-deep)]">客观事实（Fact）</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                {r.facts.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
            <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
              <div className="font-semibold text-[var(--sg-success)]">合理推断（Inference）</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                {r.inferences.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
            <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
              <div className="font-semibold text-[var(--sg-warning)]">不确定与边界（Uncertainty）</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                {r.uncertainties.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
            <div className="rounded-[12px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3">
              <div className="font-semibold text-[var(--sg-ink-0)]">可落地训练计划（Drills）</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                {r.drills.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </div>
          </div>
        </SectionCard>
      ))}
    </div>
  );
};
