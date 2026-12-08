import React from "react";
import ReactDOM from "react-dom/client";
import "@/design-system/tokens.css";
import { App } from "./App";
import { OverlayWindow } from "@/pages/OverlayWindow";

const isOverlayMode =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("mode") === "overlay";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isOverlayMode ? <OverlayWindow /> : <App />}
  </React.StrictMode>,
);
