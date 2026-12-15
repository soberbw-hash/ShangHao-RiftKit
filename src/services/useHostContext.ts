import { useEffect } from "react";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

export function useHostContext(main=false) {
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let pending = false;
    const probeHost = async () => {
      if (disposed || pending) return;
      pending = true;
      try {
        const ctx = await desktopBridge.getHostRoomContext();
        const store = useAppStore.getState();
        if (!disposed && JSON.stringify(store.hostContext) !== JSON.stringify(ctx)) store.setHostContext(ctx);
      } catch { /* 下一轮重试 */ }
      finally { pending = false; }
    };
    if (main) {
      const enabled = localStorage.getItem("rk.alignTranscript") !== "false";
      void desktopBridge.setTranscriptAlignment(enabled).catch(() => undefined);
    }
    void probeHost();
    const id = window.setInterval(probeHost, 3500);
    window.addEventListener("focus", probeHost);
    return () => { disposed = true; window.clearInterval(id); window.removeEventListener("focus", probeHost); };
  }, [main]);
}
