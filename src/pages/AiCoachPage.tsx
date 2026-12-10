import { useEffect, useRef, useState } from "react";
import { isFeatureEnabled } from "@/features/registry/featureState";
import { Bot, KeyRound, Play, Settings2, ShieldCheck, Trash2 } from "lucide-react";
import {
  Button,
  CollapsibleCard,
  EmptyState,
  Input,
  SectionCard,
  StatusPill,
} from "@/design-system/components";
import { FeatureToggleRow } from "@/components/FeatureToggleRow";
import { ChampionAvatar, ItemSlotRow, SpellRuneCluster } from "@/components/LoLAssets";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { aggregatePlayerScore } from "@/features/scoring/engine";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const AI_PROVIDER = "user_ai_provider";

const ENDPOINT_ID = "ai-endpoint-input";
const MODEL_ID = "ai-model-input";
const KEY_ID = "ai-key-input";

interface StructuredAiReport {
  id: string;
  createdAt: string;
  model: string;
  /** 本地统计事实：完全来自本机数据，不经过模型 */
  facts: string[];
  inferences: string[];
  uncertainties: string[];
  drills: string[];
  /** 模型没有返回可解析 JSON 时的原始文本 */
  raw?: string;
}

/** 模型可能带 ```json 围栏，先剥离再解析 */
function parseModelJson(raw: string): {
  inferences: string[];
  uncertainties: string[];
  drills: string[];
} | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    const pick = (key: string): string[] => {
      const value = parsed[key];
      return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
    };
    const result = {
      inferences: pick("inferences"),
      uncertainties: pick("uncertainties"),
      drills: pick("drills"),
    };
    if (result.inferences.length + result.uncertainties.length + result.drills.length === 0) {
      return null;
    }
    return result;
  } catch {
    return null;
  }
}

const isLoopbackEndpoint = (endpoint: string) => {
  const lower = endpoint.trim().toLowerCase();
  return (
    lower.startsWith("http://127.0.0.1") ||
    lower.startsWith("http://localhost") ||
    lower.startsWith("http://[::1]")
  );
};

export const AiCoachPage = () => {
  const account = useAppStore(getActiveAccount);
  const cachedMatches = useAppStore((s) => s.cachedMatches);
  const clientStatus = useAppStore((s) => s.clientStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  const [endpoint, setEndpoint] = useState("http://127.0.0.1:11434/v1/chat/completions");
  const [modelName, setModelName] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [maskedKey, setMaskedKey] = useState("");
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [running, setRunning] = useState(false);
  const [reports, setReports] = useState<StructuredAiReport[]>([]);
  const [highlightField, setHighlightField] = useState<string | null>(null);

  const configRef = useRef<HTMLDivElement>(null);

  const fAi = FEATURE_REGISTRY.find((f) => f.id === "ai.coach")!;
  const aiEnabled = isFeatureEnabled(account, fAi.id);

  useEffect(() => {
    void (async () => {
      const status = await desktopBridge.getAiKeyStatus(AI_PROVIDER);
      setKeyConfigured(status.configured);
      setMaskedKey(status.masked);
    })();
  }, []);

  /** 从任意提示跳回配置区，滚动 + 高亮 + 聚焦到具体字段 */
  const goToConfig = (field: "endpoint" | "model" | "key" | "enable") => {
    configRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightField(field);
    window.setTimeout(() => setHighlightField(null), 2400);
    window.setTimeout(() => {
      const id = field === "endpoint" ? ENDPOINT_ID : field === "model" ? MODEL_ID : field === "key" ? KEY_ID : null;
      if (id) document.getElementById(id)?.focus();
    }, 280);
  };

  const fieldRing = (field: string) =>
    highlightField === field ? "ring-2 ring-[var(--sg-warning)] border-[var(--sg-warning)]" : "";

  const saveSecureKey = async () => {
    const value = apiKeyInput.trim();
    if (!value) {
      pushToast({
        tone: "warning",
        title: "还没填写 API Key",
        detail: "在「模型接入配置」的密钥输入框里填入后点击「安全保存」。",
        action: { label: "去填写", onClick: () => goToConfig("key") },
      });
      return;
    }
    // 带上当前地址：密钥会与它绑定，换地址后再调用会被要求重新保存
    const res = await desktopBridge.saveAiApiKey(AI_PROVIDER, value, endpoint);
    if (!res.ok) {
      pushToast({ tone: "warning", title: "密钥未保存", detail: "需要桌面客户端才能写入系统安全存储" });
      return;
    }
    setKeyConfigured(true);
    setMaskedKey(res.masked);
    setApiKeyInput("");
    pushToast({ tone: "success", title: "密钥已加密存至系统安全存储", detail: `脱敏显示：${res.masked}` });
  };

  const runAnalysis = async () => {
    // 每一步缺失都给出「去填写」直达入口，而不是只说"没有模型"
    if (!aiEnabled) {
      pushToast({
        tone: "warning",
        title: "AI 教练还没开启",
        detail: "先在上方「AI 教练」开关里授权启用，再生成复盘。",
        action: { label: "去开启", onClick: () => goToConfig("enable") },
      });
      return;
    }
    if (!endpoint.trim()) {
      pushToast({
        tone: "warning",
        title: "还没有填写模型地址",
        detail: "本地 Ollama 填 http://127.0.0.1:11434/v1/chat/completions；远程服务必须用 https。",
        action: { label: "去填写", onClick: () => goToConfig("endpoint") },
      });
      return;
    }
    if (!modelName.trim()) {
      pushToast({
        tone: "warning",
        title: "还没有填写模型名称",
        detail: "填你要用的模型名即可，如 qwen2.5:7b、gpt-4o-mini。",
        action: { label: "去填写", onClick: () => goToConfig("model") },
      });
      return;
    }
    if (!keyConfigured && !isLoopbackEndpoint(endpoint)) {
      pushToast({
        tone: "warning",
        title: "还没有配置 API Key",
        detail: "远程服务需要密钥，填好后点「安全保存」再生成复盘。",
        action: { label: "去填写", onClick: () => goToConfig("key") },
      });
      return;
    }
    if (clientStatus.phase === "in-game") {
      pushToast({ tone: "warning", title: "当前正在对局中", detail: "已自动延后高负载推理以保护游戏帧率。" });
      return;
    }
    if (!consentChecked) {
      pushToast({ tone: "warning", title: "请先勾选脱敏数据范围确认" });
      return;
    }
    if (cachedMatches.length === 0) {
      pushToast({
        tone: "warning",
        title: "没有可分析的本地对局",
        detail: "请先在客户端完成一场对局，或到「战绩」页重新读取本地缓存。",
      });
      return;
    }

    const agg = aggregatePlayerScore(cachedMatches, account.horseTiers);
    const latest = cachedMatches[0];
    const facts = [
      `近期有效样本 ${agg.validCount} 场，综合启发式均分 ${agg.adjustedScore}，胜率 ${agg.winRate}%，场均 KDA ${agg.avgKda}。`,
      `最近一场：${latest.championName}，${latest.kills}/${latest.deaths}/${latest.assists}，补刀 ${latest.cs}，伤害 ${latest.damageDealt}，承伤 ${latest.damageTaken}，${latest.win ? "胜" : "负"}。`,
      "评分规则版本 sh-lol-score-v1.2.0，该分数是本地启发式估算，不代表官方隐藏分。",
    ];

    setRunning(true);
    const res = await desktopBridge.analyzeMatchWithAi(endpoint, modelName, facts.join("\n"));

    if (!res.ok || !res.content) {
      setRunning(false);
      pushToast({
        tone: "warning",
        title: "模型调用失败",
        detail: res.message ?? "未获得模型响应",
        action: { label: "检查配置", onClick: () => goToConfig("endpoint") },
      });
      return;
    }

    const parsed = parseModelJson(res.content);
    const report: StructuredAiReport = {
      id: `ai-${Date.now()}`,
      createdAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
      model: modelName.trim() || "未命名模型",
      facts,
      inferences: parsed?.inferences ?? [],
      uncertainties: parsed?.uncertainties ?? [],
      drills: parsed?.drills ?? [],
      raw: parsed ? undefined : res.content,
    };
    setReports((prev) => [report, ...prev]);
    setRunning(false);
    pushToast({
      tone: parsed ? "success" : "info",
      title: parsed ? "已生成结构化复盘报告" : "模型返回的不是标准结构，已按原文展示",
    });
  };

  return (
    <div className="space-y-4">
      {/* 1. 模型接入配置：常驻可见，不再折叠在开关面板里 */}


      {/* 2. 复盘开关与触发 */}
      <SectionCard
        title="AI 教练与结构化赛后复盘"
        description="复盘内容由你配置的模型生成；事实部分由本地计算，不经过模型。"
      >
        <div className="mb-3">
          <FeatureToggleRow feature={fAi} icon={<Bot className="h-4 w-4" />} />
        </div>

        {cachedMatches.length === 0 ? (
          <EmptyState
            icon={<Bot className="h-5 w-5" />}
            title="暂无本地对局可复盘"
            description="AI 复盘只使用本机已缓存的对局数据；完成一局后再回来，或到「战绩」页重新读取本地缓存。"
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--sg-fill-1)] p-3 text-[12px]">
            <div className="flex w-full items-center justify-between gap-3 rounded-[10px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-strong)] px-3 py-2">
              <div className="flex items-center gap-2.5">
                <ChampionAvatar
                  champRef={cachedMatches[0].championId}
                  name={cachedMatches[0].championName}
                  size="md"
                />
                <SpellRuneCluster
                  spells={cachedMatches[0].summonerSpells}
                  keystoneRune={cachedMatches[0].keystoneRune}
                  size="xs"
                />
                <div>
                  <div className="font-semibold text-[var(--sg-ink-0)]">
                    待复盘对局：{cachedMatches[0].championName}（{cachedMatches[0].kills}/
                    {cachedMatches[0].deaths}/{cachedMatches[0].assists}）
                  </div>
                  <div className="text-[11px] text-[var(--sg-ink-2)]">
                    补刀 {cachedMatches[0].cs} · 伤害 {(cachedMatches[0].damageDealt / 1000).toFixed(1)}k
                  </div>
                </div>
              </div>
              <ItemSlotRow items={cachedMatches[0].items} maxSlots={6} size="xs" />
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              <span>
                我确认本次分析仅上传<strong>脱敏后的个人近期 KDA / 补刀 / 出装数值</strong>
                （不包含好友隐私、密码、LCU Token 或语音录音）。
              </span>
            </label>
            <Button variant="primary" onClick={() => void runAnalysis()} disabled={running}>
              <Play className="h-3.5 w-3.5" /> {running ? "正在请求模型…" : "生成结构化复盘"}
            </Button>
          </div>
        )}
      </SectionCard>

      <CollapsibleCard
        defaultOpen={!endpoint.trim()}
        title="模型接入"
        description="填写一次即可复用。本地 Ollama 一般无需密钥；远程服务必须用 https，密钥经 Windows DPAPI 加密存储。"
        headerAction={
          keyConfigured ? (
            <StatusPill tone="success" dot>
              密钥已配置
            </StatusPill>
          ) : (
            <StatusPill tone="neutral" dot>
              密钥未配置
            </StatusPill>
          )
        }
      >
        <div ref={configRef} className="grid gap-3 md:grid-cols-2">
          <div className={highlightField === "endpoint" ? "rounded-[14px] ring-2 ring-[var(--sg-warning)] ring-offset-2 ring-offset-transparent" : ""}>
            <div className="mb-1 flex items-center gap-1.5 text-[12px] font-medium">
              <Settings2 className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 模型地址 Endpoint
              {!endpoint.trim() ? <span className="text-[var(--sg-danger)]">未填写</span> : null}
            </div>
            <Input
              id={ENDPOINT_ID}
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="http://127.0.0.1:11434/v1/chat/completions"
              className={fieldRing("endpoint")}
            />
            <div className="mt-1 text-[11px] text-[var(--sg-ink-2)]">
              远程服务必须是 https://；http:// 仅允许 127.0.0.1 / localhost。
            </div>
          </div>

          <div className={highlightField === "model" ? "rounded-[14px] ring-2 ring-[var(--sg-warning)] ring-offset-2 ring-offset-transparent" : ""}>
            <div className="mb-1 flex items-center gap-1.5 text-[12px] font-medium">
              <Bot className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> 模型名称
              {!modelName.trim() ? <span className="text-[var(--sg-danger)]">未填写</span> : null}
            </div>
            <Input
              id={MODEL_ID}
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              placeholder="例如 qwen2.5:7b / gpt-4o-mini"
              className={fieldRing("model")}
            />
          </div>

          <div
            className={`md:col-span-2 ${highlightField === "key" ? "rounded-[14px] ring-2 ring-[var(--sg-warning)] ring-offset-2 ring-offset-transparent" : ""}`}
          >
            <div className="mb-1 flex items-center gap-1.5 text-[12px] font-medium">
              <KeyRound className="h-3.5 w-3.5 text-[var(--sg-blue)]" /> API Key
              <span className="text-[11px] font-normal text-[var(--sg-ink-2)]">
                {keyConfigured ? `已配置：${maskedKey}` : "本地模型可留空"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                id={KEY_ID}
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="仅存系统安全存储，绝不写日志 / JSON"
                className={`min-w-[220px] flex-1 ${fieldRing("key")}`}
              />
              <Button variant="secondary" onClick={() => void saveSecureKey()}>
                <KeyRound className="h-3.5 w-3.5" /> 安全保存
              </Button>
            </div>
          </div>
        </div>
      </CollapsibleCard>

      {reports.map((r) => (
        <SectionCard
          key={r.id}
          title={`复盘报告 · ${r.createdAt}`}
          description={`模型：${r.model}`}
          headerAction={
            <div className="flex items-center gap-2">
              <StatusPill tone={r.raw ? "warning" : "success"}>
                <ShieldCheck className="h-3 w-3" />
                {r.raw ? "模型原始输出" : "事实与推断已分离"}
              </StatusPill>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setReports((prev) => prev.filter((x) => x.id !== r.id))}
              >
                <Trash2 className="h-3.5 w-3.5" /> 删除
              </Button>
            </div>
          }
        >
          {r.raw ? (
            <pre className="whitespace-pre-wrap rounded-[12px] bg-[var(--sg-fill-1)] p-3 text-[12px] leading-relaxed text-[var(--sg-ink-1)]">
              {r.raw}
            </pre>
          ) : (
            <div className="grid gap-3 text-[12px] md:grid-cols-2">
              <div className="rounded-[12px] bg-[var(--sg-fill-1)] p-3">
                <div className="font-semibold text-[var(--sg-blue-deep)]">客观事实（Fact · 本地计算）</div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                  {r.facts.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[12px] bg-[var(--sg-fill-1)] p-3">
                <div className="font-semibold text-[var(--sg-success)]">合理推断（Inference · 模型生成）</div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                  {r.inferences.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[12px] bg-[var(--sg-fill-1)] p-3">
                <div className="font-semibold text-[var(--sg-warning)]">不确定与边界（Uncertainty）</div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                  {r.uncertainties.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-[12px] bg-[var(--sg-fill-1)] p-3">
                <div className="font-semibold text-[var(--sg-ink-0)]">可落地训练计划（Drills）</div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[var(--sg-ink-1)]">
                  {r.drills.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </SectionCard>
      ))}
    </div>
  );
};
