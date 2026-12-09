import React from "react";
import ReactDOM from "react-dom/client";
import "@/design-system/tokens.css";
import { App } from "./App";
import { OverlayWindow } from "@/pages/OverlayWindow";

const isOverlayMode =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("mode") === "overlay";

// 悬浮窗需要透明窗口 + CSS 圆角，主界面保留不透明底色
if (isOverlayMode) {
  document.documentElement.setAttribute("data-shell", "overlay");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isOverlayMode ? <OverlayWindow /> : <App />}
  </React.StrictMode>,
);
