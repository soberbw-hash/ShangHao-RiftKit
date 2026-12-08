import { useEffect } from "react";
import { applyThemeToDocument } from "@/design-system/tokens";
import { AppShell } from "@/layouts/AppShell";
import { OverviewPage } from "@/pages/OverviewPage";
import { ProphetPage } from "@/pages/ProphetPage";
import { EncyclopediaWorkspace } from "@/pages/workspaces/EncyclopediaWorkspace";
import { RecordsWorkspace } from "@/pages/workspaces/RecordsWorkspace";
import { SettingsWorkspace } from "@/pages/workspaces/SettingsWorkspace";
import { ToolboxWorkspace } from "@/pages/workspaces/ToolboxWorkspace";
import { isTauriRuntime } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const App = () => {
  const activePrimaryNav = useAppStore((s) => s.activePrimaryNav);
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const clientPhase = useAppStore((s) => s.clientStatus.phase);
  const autoOpenOverview = useAppStore((s) => getActiveAccount(s).prophetConfig.autoOpenOverview);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const refreshMatches = useAppStore((s) => s.refreshMatches);
  const refreshLiveLobbyScout = useAppStore((s) => s.refreshLiveLobbyScout);
  const refreshFriendsLive = useAppStore((s) => s.refreshFriendsLive);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  useEffect(() => {
    applyThemeToDocument(themeMode, "dark", accentHex, glassOpacity);
  }, [accentHex, glassOpacity, themeMode]);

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
      clientPhase === "champ-select" || clientPhase === "ready-check"
        ? 2500
        : clientPhase === "in-game"
          ? 8000
          : 5000;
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
    if (autoOpenOverview && clientPhase === "champ-select") {
      setPrimaryAndTab("prophet");
    }
  }, [autoOpenOverview, clientPhase, setPrimaryAndTab]);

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
