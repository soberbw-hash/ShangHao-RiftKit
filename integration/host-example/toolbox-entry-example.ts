import {
  TOOLBOX_PROTOCOL_VERSION,
  type ProtocolRequest,
  type ToolboxManifest,
} from "@shanghao-lol/host-sdk";

/**
 * 宿主侧最小调用示例（仅示意接口契约，不依赖上号内部实现）
 */
export function createHostHelloPacket(requestId: string): ProtocolRequest {
  return {
    protocolVersion: TOOLBOX_PROTOCOL_VERSION,
    requestId,
    type: "request",
    method: "hello",
    payload: {
      hostId: "shanghao-desktop",
      hostVersion: "3.4.25",
    },
  };
}

export function isCompatibleManifest(manifest: ToolboxManifest): boolean {
  return (
    manifest.schemaVersion === 1 &&
    manifest.id === "com.shanghao.lol-assistant" &&
    manifest.arch === "x86_64" &&
    manifest.minHostProtocolVersion === "1.0"
  );
}
