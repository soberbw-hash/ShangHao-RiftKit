import {
  buildErrorResponse,
  buildSuccessResponse,
  sanitizeSetThemePayload,
  TOOLBOX_PROTOCOL_VERSION,
  validateIncomingRequest,
  validateOpenPagePayload,
  type HostRoomContext,
  type ProtocolResponse,
} from "@shanghao-lol/host-sdk";

export interface MockHostSessionState {
  connected: boolean;
  hostVersion: string;
  currentTheme: "light" | "dark" | "system";
  currentAccent: string;
  currentPage: string;
  windowVisible: boolean;
  supportedCapabilities: Set<string>;
}

/**
 * 模拟宿主（仅用于契约测试与联调演练，不代表真实上号主程序）
 */
export class MockShangHaoHost {
  public state: MockHostSessionState;

  constructor(initial?: Partial<MockHostSessionState>) {
    this.state = {
      connected: true,
      hostVersion: "3.4.25-mock",
      currentTheme: "light",
      currentAccent: "#4DA3FF",
      currentPage: "overview",
      windowVisible: true,
      supportedCapabilities: new Set([
        "roomContext",
        "themeSync",
        "friendsStatus",
        "transcriptAlignment",
      ]),
      ...initial,
    };
  }

  public sendToAssistant(rawJson: string): ProtocolResponse {
    if (!this.state.connected) {
      return buildErrorResponse("offline", "TIMEOUT", "宿主连接已断开");
    }

    const validated = validateIncomingRequest(rawJson);
    if (!validated.ok) {
      return buildErrorResponse(validated.requestId ?? "unknown", validated.code, validated.message);
    }

    const { requestId, method, payload = {} } = validated.message;
    switch (method) {
      case "hello":
        return buildSuccessResponse(requestId, {
          protocolVersion: TOOLBOX_PROTOCOL_VERSION,
          assistantVersion: "0.1.0",
          productId: "com.shanghao.lol-assistant",
        });
      case "getVersion":
        return buildSuccessResponse(requestId, { version: "0.1.0", protocolVersion: TOOLBOX_PROTOCOL_VERSION });
      case "getCapabilities":
        return buildSuccessResponse(requestId, {
          capabilities: Array.from(this.state.supportedCapabilities),
        });
      case "getStatus":
        return buildSuccessResponse(requestId, {
          windowVisible: this.state.windowVisible,
          currentPage: this.state.currentPage,
          theme: this.state.currentTheme,
        });
      case "openPage": {
        const check = validateOpenPagePayload(payload);
        if (!check.ok || !check.pageId) {
          return buildErrorResponse(requestId, "PERMISSION_DENIED", check.error ?? "非法页面");
        }
        this.state.currentPage = check.pageId;
        return buildSuccessResponse(requestId, { navigated: check.pageId });
      }
      case "setTheme": {
        const check = sanitizeSetThemePayload(payload);
        if (!check.ok || !check.theme) {
          return buildErrorResponse(requestId, "INVALID_MESSAGE", check.error ?? "非法主题");
        }
        this.state.currentTheme = check.theme;
        if (check.accent) this.state.currentAccent = check.accent;
        return buildSuccessResponse(requestId, {
          theme: this.state.currentTheme,
          accent: this.state.currentAccent,
        });
      }
      case "showWindow":
      case "focusWindow":
        this.state.windowVisible = true;
        return buildSuccessResponse(requestId, { windowVisible: true });
      case "hideWindow":
        this.state.windowVisible = false;
        return buildSuccessResponse(requestId, { windowVisible: false });
      case "getUpdateStatus":
      case "checkUpdate":
        return buildSuccessResponse(requestId, { status: "up-to-date", version: "0.1.0" });
      case "requestShutdown":
        this.state.connected = false;
        return buildSuccessResponse(requestId, { shuttingDownAssistantOnly: true, hostUntouched: true });
      default:
        return buildErrorResponse(requestId, "UNKNOWN_METHOD", `未声明的方法: ${method}`);
    }
  }

  public requestAssistantCapability(capability: string): ProtocolResponse {
    if (!this.state.connected) {
      return buildErrorResponse("cap", "TIMEOUT", "宿主未运行");
    }
    if (!this.state.supportedCapabilities.has(capability)) {
      return buildErrorResponse("cap", "UNSUPPORTED_CAPABILITY", `宿主版本不支持能力: ${capability}`);
    }
    return buildSuccessResponse("cap", { granted: true, capability });
  }

  public buildDemoRoomContext(): HostRoomContext {
    return {
      connected: true,
      hostVersion: this.state.hostVersion,
      roomId: "mock-room-302",
      roomName: "下班五黑车队（模拟宿主）",
      members: [
        { id: "m1", nickname: "霜刃微凉", presence: "in-game", gamePhase: "选人中", isSelf: true },
        { id: "m2", nickname: "阿野不刷野", presence: "online", gamePhase: "组队中" },
        { id: "m3", nickname: "辅助不迷路", presence: "online", gamePhase: "组队中" },
      ],
      authorizedCapabilities: {
        roomContext: this.state.supportedCapabilities.has("roomContext"),
        friendsStatus: this.state.supportedCapabilities.has("friendsStatus"),
        recordingMetadata: false,
        transcriptAlignment: this.state.supportedCapabilities.has("transcriptAlignment"),
        themeSync: this.state.supportedCapabilities.has("themeSync"),
        audioPresetSync: false,
      },
    };
  }
}
