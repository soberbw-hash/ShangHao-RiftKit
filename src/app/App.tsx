import { useEffect } from "react";
import { applyThemeToDocument } from "@/design-system/tokens";
import { AppShell } from "@/layouts/AppShell";
import { OverviewPage } from "@/pages/OverviewPage";
import { ProphetPage } from "@/pages/ProphetPage";
import { EncyclopediaWorkspace } from "@/pages/workspaces/EncyclopediaWorkspace";
import { RecordsWorkspace } from "@/pages/workspaces/RecordsWorkspace";
import { SettingsWorkspace } from "@/pages/workspaces/SettingsWorkspace";
import { ToolboxWorkspace } from "@/pages/workspaces/ToolboxWorkspace";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const App = () => {
  const activePrimaryNav = useAppStore((s) => s.activePrimaryNav);
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const clientPhase = useAppStore((s) => s.clientStatus.phase);
  const prophetConfig = useAppStore((s) => getActiveAccount(s).prophetConfig);
  const autoOpenOverview = prophetConfig.autoOpenOverview;
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const refreshMatches = useAppStore((s) => s.refreshMatches);
  const refreshLiveLobbyScout = useAppStore((s) => s.refreshLiveLobbyScout);
  const refreshFriendsLive = useAppStore((s) => s.refreshFriendsLive);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  useEffect(() => {
    applyThemeToDocument(themeMode, "dark", accentHex, glassOpacity);
  }, [accentHex, glassOpacity, themeMode]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void desktopBridge.syncAutomationRules({
      autoAccept: prophetConfig.autoAccept,
      autoPick: prophetConfig.autoPick,
      autoBan: prophetConfig.autoBan,
      pickCandidates: prophetConfig.autoPickPriorityIds,
      banCandidates: prophetConfig.autoBanPriorityIds,
      aramWishlist: prophetConfig.aramWishlist,
      aramSwapDelayMs: prophetConfig.aramSwapDelayMs,
    });
  }, [prophetConfig]);

  useEffect(() => {
    void refreshClientStatus();
    void refreshMatches();
    if (isTauriRuntime()) {
      void refreshFriendsLive();
    }
  }, [refreshClientStatus, refreshFriendsLive, refreshMatches]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const intervalMs =
      clientPhase === "champ-select" || clientPhase === "ready-check" || clientPhase === "matchmaking"
        ? 1000
        : clientPhase === "in-game"
          ? 6000
          : 2500;
    const timer = window.setInterval(() => {
      void refreshClientStatus();
      if (clientPhase === "champ-select" || clientPhase === "loading" || clientPhase === "in-game") {
        void refreshLiveLobbyScout();
      }
      if (clientPhase === "lobby" || clientPhase === "matchmaking") {
        void refreshFriendsLive();
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [clientPhase, refreshClientStatus, refreshFriendsLive, refreshLiveLobbyScout]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (clientPhase === "champ-select" || clientPhase === "loading" || clientPhase === "in-game") {
      void refreshLiveLobbyScout();
    }
    if (autoOpenOverview && clientPhase === "champ-select") {
      setPrimaryAndTab("prophet");
      void desktopBridge.toggleOverlayWindow(true);
    }
  }, [autoOpenOverview, clientPhase, refreshLiveLobbyScout, setPrimaryAndTab]);

  useEffect(() => {
    const root = document.documentElement;
    if (clientPhase === "in-game") {
      root.classList.add("is-low-power-mode");
    } else {
      root.classList.remove("is-low-power-mode");
    }
    const onVisibility = () => {
      root.classList.toggle("is-window-hidden", document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [clientPhase]);

  const renderPage = () => {
    switch (activePrimaryNav) {
      case "overview":
        return <OverviewPage />;
      case "prophet":
        return <ProphetPage />;
      case "records":
        return <RecordsWorkspace />;
      case "guides":
        return <EncyclopediaWorkspace />;
      case "toolbox":
        return <ToolboxWorkspace />;
      case "settings":
        return <SettingsWorkspace />;
    }
  };

  return <AppShell>{renderPage()}</AppShell>;
};
