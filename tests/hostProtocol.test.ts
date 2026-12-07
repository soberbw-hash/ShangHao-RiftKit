import { describe, expect, it } from "vitest";
import { MockShangHaoHost } from "../integration/mock-host/mockHost";
import { MAX_IPC_MESSAGE_BYTES, TOOLBOX_PROTOCOL_VERSION } from "@shanghao-lol/host-sdk";

describe("ShangHao Toolbox Protocol v1 契约与安全测试", () => {
  it("正常握手、版本与能力查询", () => {
    const host = new MockShangHaoHost();
    const res = host.sendToAssistant(
      JSON.stringify({
        protocolVersion: TOOLBOX_PROTOCOL_VERSION,
        requestId: "r-1",
        type: "request",
        method: "hello",
      }),
    );
    expect(res.success).toBe(true);
  });

  it("拦截非法页面跳转与 CSS 注入式主题参数", () => {
    const host = new MockShangHaoHost();
    const badPage = host.sendToAssistant(
      JSON.stringify({
        protocolVersion: TOOLBOX_PROTOCOL_VERSION,
        requestId: "r-2",
        type: "request",
        method: "openPage",
        payload: { pageId: "javascript:alert(1)" },
      }),
    );
    expect(badPage.success).toBe(false);
    expect(badPage.error?.code).toBe("PERMISSION_DENIED");

    const badTheme = host.sendToAssistant(
      JSON.stringify({
        protocolVersion: TOOLBOX_PROTOCOL_VERSION,
        requestId: "r-3",
        type: "request",
        method: "setTheme",
        payload: { theme: "light", accent: "#4DA3FF; background:red" },
      }),
    );
    expect(badTheme.success).toBe(false);
    expect(badTheme.error?.code).toBe("INVALID_MESSAGE");
  });

  it("拦截超长消息、未知方法、不支持能力及断线降级", () => {
    const host = new MockShangHaoHost();
    const huge = "x".repeat(MAX_IPC_MESSAGE_BYTES + 128);
    expect(host.sendToAssistant(huge).error?.code).toBe("PAYLOAD_TOO_LARGE");

    const unknown = host.sendToAssistant(
      JSON.stringify({
        protocolVersion: TOOLBOX_PROTOCOL_VERSION,
        requestId: "r-4",
        type: "request",
        method: "runShell",
      }),
    );
    expect(unknown.error?.code).toBe("UNKNOWN_METHOD");

    expect(host.requestAssistantCapability("audioPresetSync").error?.code).toBe(
      "UNSUPPORTED_CAPABILITY",
    );

    host.state.connected = false;
    expect(host.requestAssistantCapability("roomContext").error?.code).toBe("TIMEOUT");
  });
});
