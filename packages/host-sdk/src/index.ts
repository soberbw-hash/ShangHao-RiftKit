export const TOOLBOX_PROTOCOL_VERSION = "1.0" as const;
export const DEFAULT_PIPE_NAME = "\\\\.\\pipe\\ShangHao.Toolbox.LoL.v1";
export const MAX_IPC_MESSAGE_BYTES = 1024 * 1024; // 1 MiB

export type ProtocolErrorCode =
  | "INVALID_MESSAGE"
  | "PAYLOAD_TOO_LARGE"
  | "UNAUTHORIZED"
  | "UNKNOWN_METHOD"
  | "UNSUPPORTED_CAPABILITY"
  | "PERMISSION_DENIED"
  | "RATE_LIMITED"
  | "TIMEOUT"
  | "INTERNAL_ERROR";

export type HostToAssistantMethod =
  | "hello"
  | "getVersion"
  | "getCapabilities"
  | "getStatus"
  | "showWindow"
  | "hideWindow"
  | "focusWindow"
  | "openPage"
  | "setTheme"
  | "setHostContext"
  | "getUpdateStatus"
  | "checkUpdate"
  | "requestUpdate"
  | "requestShutdown"
  | "subscribeEvents"
  | "unsubscribeEvents";

export type AssistantToHostMethod =
  | "getRoomContext"
  | "getAuthorizedFriends"
  | "getAuthorizedGameStatus"
  | "publishGameStatus"
  | "getAuthorizedRecordingMetadata"
  | "getAuthorizedTranscript"
  | "publishGameSessionSummary";

export type AllowedPageId =
  | "prophet"
  | "autoRules"
  | "matches"
  | "players"
  | "analysis"
  | "squad"
  | "automation"
  | "guides"
  | "specialModes"
  | "tools"
  | "personalization"
  | "collection"
  | "aiCoach"
  | "funTraining"
  | "squadArchive"
  | "hostLink"
  | "featureManager"
  | "settings"
  | "about";

/**
 * 与 src/features/registry/featureRegistry.ts 的 NavPageId 保持一致。
 * 宿主只能跳到这份白名单内的页面，Rust 侧还有一份同样的白名单做二次校验。
 */
export const ALLOWED_PAGE_IDS: ReadonlySet<string> = new Set<AllowedPageId>([
  "prophet",
  "autoRules",
  "matches",
  "players",
  "analysis",
  "squad",
  "automation",
  "guides",
  "specialModes",
  "tools",
  "personalization",
  "collection",
  "aiCoach",
  "funTraining",
  "squadArchive",
  "hostLink",
  "featureManager",
  "settings",
  "about",
]);

/** 已实现并可被宿主调用的能力（与 Rust `capabilities_list` 对齐） */
export const IMPLEMENTED_CAPABILITIES: ReadonlySet<string> = new Set([
  "hello",
  "showWindow",
  "hideWindow",
  "focusWindow",
  "openPage",
  "setTheme",
  "setHostContext",
  "getStatus",
  "getVersion",
  "getCapabilities",
  "getUpdateStatus",
  "checkUpdate",
  "requestUpdate",
  "subscribeEvents",
  "unsubscribeEvents",
  "requestShutdown",
]);

export interface HelloResult {
  productId: string;
  appVersion: string;
  protocolVersion: typeof TOOLBOX_PROTOCOL_VERSION;
  protocolRange: { min: string; max: string };
  hostId: string;
  standalone: boolean;
  capabilities: string[];
}

export interface ProtocolRequest<T = Record<string, unknown>> {
  protocolVersion: typeof TOOLBOX_PROTOCOL_VERSION;
  requestId: string;
  type: "request";
  method: HostToAssistantMethod | AssistantToHostMethod | string;
  payload?: T;
}

export interface ProtocolResponse<T = unknown> {
  protocolVersion: typeof TOOLBOX_PROTOCOL_VERSION;
  requestId: string;
  type: "response";
  success: boolean;
  result?: T;
  error?: {
    code: ProtocolErrorCode;
    message: string;
  };
}

export interface ProtocolEvent<T = unknown> {
  protocolVersion: typeof TOOLBOX_PROTOCOL_VERSION;
  type: "event";
  subscription: string;
  seq: number;
  event: string;
  payload: T;
}

export interface HostCapabilitySet {
  roomContext: boolean;
  friendsStatus: boolean;
  recordingMetadata: boolean;
  transcriptAlignment: boolean;
  themeSync: boolean;
  audioPresetSync: boolean;
}

export interface HostRoomContext {
  detected?: boolean;
  connected: boolean;
  hostVersion: string;
  roomId: string;
  roomName: string;
  members: Array<{
    id: string;
    nickname: string;
    presence: "online" | "away" | "in-game";
    gamePhase?: string;
    isSelf?: boolean;
  }>;
  authorizedCapabilities: HostCapabilitySet;
  /** 宿主当前界面主题（themeMode=host 时 RiftKit 跟随它） */
  theme?: "light" | "dark" | "system" | null;
  transcript?: Array<{ matchId: string; offsetSec: number; text: string }>;
}

export interface AuthorizedTranscriptSegment {
  recordingId: string;
  startedAt: string;
  endedAt: string;
  speaker: string;
  text: string;
  tags: string[];
}

export interface ToolboxManifest {
  schemaVersion: number;
  id: string;
  name: string;
  englishName: string;
  category: string;
  summary: string;
  publisher: string;
  appVersion: string;
  platform: "windows";
  arch: "x86_64";
  minHostProtocolVersion: string;
  maxHostProtocolVersion: string;
  productId: string;
  pipeName: string;
  updateFeedUrl: string;
  declaredCapabilities: string[];
  requiredPermissions: string[];
  signatureAlg: "Ed25519";
  publicKeyHint: string;
}

export function validateIncomingRequest(raw: string):
  | { ok: true; message: ProtocolRequest }
  | { ok: false; code: ProtocolErrorCode; message: string; requestId?: string } {
  if (new TextEncoder().encode(raw).byteLength > MAX_IPC_MESSAGE_BYTES) {
    return { ok: false, code: "PAYLOAD_TOO_LARGE", message: "消息超过 1 MiB 上限" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, code: "INVALID_MESSAGE", message: "JSON 解析失败" };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, code: "INVALID_MESSAGE", message: "消息体必须是对象" };
  }
  const obj = parsed as Record<string, unknown>;
  const requestId = typeof obj.requestId === "string" ? obj.requestId : undefined;
  if (obj.protocolVersion !== TOOLBOX_PROTOCOL_VERSION) {
    return {
      ok: false,
      code: "INVALID_MESSAGE",
      message: `不支持的协议版本: ${String(obj.protocolVersion)}`,
      requestId,
    };
  }
  if (obj.type !== "request" || typeof obj.method !== "string" || !requestId) {
    return {
      ok: false,
      code: "INVALID_MESSAGE",
      message: "缺少 requestId / type / method",
      requestId,
    };
  }
  return {
    ok: true,
    message: {
      protocolVersion: TOOLBOX_PROTOCOL_VERSION,
      requestId,
      type: "request",
      method: obj.method,
      payload: (obj.payload && typeof obj.payload === "object"
        ? (obj.payload as Record<string, unknown>)
        : {}) as Record<string, unknown>,
    },
  };
}

export function buildErrorResponse(
  requestId: string,
  code: ProtocolErrorCode,
  message: string,
): ProtocolResponse {
  return {
    protocolVersion: TOOLBOX_PROTOCOL_VERSION,
    requestId,
    type: "response",
    success: false,
    error: { code, message },
  };
}

export function buildSuccessResponse<T>(requestId: string, result: T): ProtocolResponse<T> {
  return {
    protocolVersion: TOOLBOX_PROTOCOL_VERSION,
    requestId,
    type: "response",
    success: true,
    result,
  };
}

export function sanitizeSetThemePayload(payload: Record<string, unknown>): {
  ok: boolean;
  theme?: "light" | "dark" | "system";
  accent?: string;
  error?: string;
} {
  const theme = payload.theme;
  if (theme !== "light" && theme !== "dark" && theme !== "system") {
    return { ok: false, error: "theme 仅允许 light / dark / system" };
  }
  let accent: string | undefined;
  if (payload.accent !== undefined) {
    if (typeof payload.accent !== "string" || !/^#[0-9a-fA-F]{6}$/.test(payload.accent.trim())) {
      return { ok: false, error: "accent 必须是 6 位 Hex 颜色值" };
    }
    accent = payload.accent.trim();
  }
  return { ok: true, theme, accent };
}

export function validateOpenPagePayload(payload: Record<string, unknown>): {
  ok: boolean;
  pageId?: AllowedPageId;
  error?: string;
} {
  const pageId = payload.pageId;
  if (typeof pageId !== "string" || !ALLOWED_PAGE_IDS.has(pageId)) {
    return { ok: false, error: `pageId 不在白名单内: ${String(pageId)}` };
  }
  return { ok: true, pageId: pageId as AllowedPageId };
}
