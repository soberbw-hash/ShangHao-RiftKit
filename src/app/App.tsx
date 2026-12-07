import { useEffect } from "react";
import { applyThemeToDocument } from "@/design-system/tokens";
import { AppShell } from "@/layouts/AppShell";
import { HostLinkPage } from "@/pages/HostLinkPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { EncyclopediaWorkspace } from "@/pages/workspaces/EncyclopediaWorkspace";
import { MatchPrepWorkspace } from "@/pages/workspaces/MatchPrepWorkspace";
import { RecordsWorkspace } from "@/pages/workspaces/RecordsWorkspace";
import { SettingsWorkspace } from "@/pages/workspaces/SettingsWorkspace";
import { ToolboxWorkspace } from "@/pages/workspaces/ToolboxWorkspace";
import { useAppStore } from "@/stores/appStore";

export const App = () => {
  const activePrimaryNav = useAppStore((s) => s.activePrimaryNav);
  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);
  const clientPhase = useAppStore((s) => s.clientStatus.phase);
  const refreshClientStatus = useAppStore((s) => s.refreshClientStatus);
  const refreshMatches = useAppStore((s) => s.refreshMatches);

  useEffect(() => {
    applyThemeToDocument(themeMode, "light", accentHex, glassOpacity);
  }, [accentHex, glassOpacity, themeMode]);

  useEffect(() => {
    void refreshClientStatus();
    void refreshMatches();
  }, [refreshClientStatus, refreshMatches]);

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
      case "matchPrep":
        return <MatchPrepWorkspace />;
      case "records":
        return <RecordsWorkspace />;
      case "encyclopedia":
        return <EncyclopediaWorkspace />;
      case "toolbox":
        return <ToolboxWorkspace />;
      case "hostLink":
        return <HostLinkPage />;
      case "settings":
        return <SettingsWorkspace />;
    }
  };

  return <AppShell>{renderPage()}</AppShell>;
};
