/**
 * AI 复盘模型的常用预设。
 *
 * 目的就一个：让用户少想。绝大多数国服用户会用 DeepSeek，
 * 所以默认值就是它，只需要自己贴一个 Key；想本地跑再切 Ollama。
 */
interface AiModelPreset {
  id: string;
  /** 展示名 */
  name: string;
  endpoint: string;
  model: string;
  /** 是否需要 API Key */
  needsKey: boolean;
  /** Key 在哪申请（一句话，够用就行） */
  keyHint?: string;
}

export const AI_MODEL_PRESETS: AiModelPreset[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    endpoint: "https://api.deepseek.com/v1/chat/completions",
    model: "deepseek-chat",
    needsKey: true,
    keyHint: "在 platform.deepseek.com → API Keys 创建，形如 sk-…",
  },
  {
    id: "ollama",
    name: "本地 Ollama",
    endpoint: "http://127.0.0.1:11434/v1/chat/completions",
    model: "qwen2.5:7b",
    needsKey: false,
    keyHint: "本地模型不需要 Key，先在本机跑 ollama serve",
  },
];

/** 默认选中 DeepSeek：地址与模型都填好，用户只差一个 Key */
export const DEFAULT_AI_PRESET = AI_MODEL_PRESETS[0];

/** 当前配置命中哪个预设（用于高亮） */
export function matchPreset(endpoint: string, model: string): AiModelPreset | null {
  const normalized = endpoint.trim().replace(/\/$/, "");
  return (
    AI_MODEL_PRESETS.find(
      (p) => p.endpoint.replace(/\/$/, "") === normalized && p.model === model.trim(),
    ) ?? null
  );
}

/** 判断是否为本地回环地址（本地模型不需要 Key） */
export function isLoopbackEndpoint(endpoint: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(endpoint.trim());
}
