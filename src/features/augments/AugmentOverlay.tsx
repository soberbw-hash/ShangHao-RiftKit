import { useCallback, useEffect, useRef, useState } from "react";
import { GameHud, useGameHud } from "./GameHud";
import { listen } from "@tauri-apps/api/event";
import { Camera, X, Eye, EyeOff, RefreshCw, Settings2, Sparkles } from "lucide-react";
import { type OcrCapture, desktopBridge, isTauriRuntime } from "@/services/bridge";
import { applyThemeToDocument } from "@/design-system/tokens";
import { useAppStore } from "@/stores/appStore";
import { buildAugmentOcrResult, type AugmentOcrResult } from "./augmentOcrMatch";

/** 识别区域配置：屏幕物理像素，存 localStorage。默认一个常见 1080p 三选一横排区域。 */
interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}
const REGION_KEY = "riftkit-augment-ocr-region-v1";
const DEFAULT_REGION: Region = { x: 300, y: 420, width: 1320, height: 260 };
/** 自动刷新间隔：三选一界面是静态的，2 秒足够，避免高频截屏吃 CPU */
const AUTO_INTERVAL_MS = 2000;

const GRADE_VAR: Record<string, string> = {
  S: "var(--sg-danger)",
  A: "var(--sg-warning)",
  B: "var(--sg-blue)",
  C: "var(--sg-ink-2)",
};

function loadRegion(): Region {
  try {
    const raw = localStorage.getItem(REGION_KEY);
    if (!raw) return DEFAULT_REGION;
    const parsed = JSON.parse(raw) as Partial<Region>;
    if (
      [parsed.x, parsed.y, parsed.width, parsed.height].every(
        (v) => typeof v === "number" && Number.isFinite(v),
      )
    ) {
      return parsed as Region;
    }
  } catch {
    // 坏数据回退默认值
  }
  return DEFAULT_REGION;
}

function GradeBadge({ grade }: { grade?: string }) {
  if (!grade) return null;
  const color = GRADE_VAR[grade] ?? "var(--sg-ink-2)";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 22,
        height: 22,
        borderRadius: 6,
        background: `color-mix(in srgb, ${color} 20%, transparent)`,
        color,
        border: `1px solid color-mix(in srgb, ${color} 55%, transparent)`,
        fontSize: 13,
        fontWeight: 800,
      }}
    >
      {grade}
    </span>
  );
}

export const AugmentOverlay = () => {
  const { frame, cards } = useGameHud();
  const [view, setView] = useState<"result" | "settings">("result");
  const [region, setRegion] = useState<Region>(loadRegion);
  // 默认可点击：先让用户能点「立即识别」并校准区域，之后再手动切穿透
  const [passthrough, setPassthrough] = useState(false);
  const [auto, setAuto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rawCapture, setRawCapture] = useState<OcrCapture | null>(null);
  const [lastAt, setLastAt] = useState<string | null>(null);
  const busyRef = useRef(false);

  const themeMode = useAppStore((s) => s.themeMode);
  const accentHex = useAppStore((s) => s.accentHex);
  const glassOpacity = useAppStore((s) => s.glassOpacity);

  useEffect(() => {
    applyThemeToDocument(themeMode, undefined, accentHex, glassOpacity);
  }, [themeMode, accentHex, glassOpacity]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const off = listen<boolean>("riftkit://manual-ocr", () => {
      setPassthrough(false);
      setAuto(false);
      setRawCapture(null);
    });
    return () => { void off.then((fn) => fn()); };
  }, []);

  useEffect(() => {
    if (frame) { setAuto(false); setPassthrough(false); }
    if (!frame && isTauriRuntime()) {
      void import("@tauri-apps/api/window").then(({ getCurrentWindow, LogicalSize }) => {
        void getCurrentWindow().setSize(new LogicalSize(380, view === "settings" ? 378 : rawCapture ? 320 : 168));
      });
    }
  }, [view, rawCapture, frame]);

  const self = useAppStore((s) => s.liveLobbySlots.find((slot) => slot.isSelf));
  const result: AugmentOcrResult | null = rawCapture
    ? buildAugmentOcrResult(rawCapture, self?.championId)
    : null;

  const capture = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const cap = await desktopBridge.ocrCaptureRegion(
        region.x,
        region.y,
        region.width,
        region.height,
      );
      setRawCapture(cap);
      setLastAt(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [region]);

  useEffect(() => {
    if (!auto || frame || document.hidden) return;
    void capture();
    const id = window.setInterval(() => { if (!document.hidden) void capture(); }, AUTO_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [auto, capture, frame]);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    if (!frame) void desktopBridge.setAugmentOverlayPassthrough(passthrough);
  }, [passthrough, frame]);

  const saveRegion = (next: Region) => {
    setRegion(next);
    try {
      localStorage.setItem(REGION_KEY, JSON.stringify(next));
    } catch {
      // localStorage 不可用时仅内存生效
    }
  };

  if (frame) return <GameHud frame={frame} cards={cards} />;

  return (
    <div
      style={{
        width: "100%",
        height: "100vh",
        boxSizing: "border-box",
        padding: 10,
        fontFamily: "var(--sg-font-sans, system-ui)",
        color: "var(--sg-ink-0)",
        background: `color-mix(in srgb, var(--sg-bg-0) ${view === "result" ? 72 : 92}%, transparent)`,
        border: "1px solid var(--sg-hairline)",
        borderRadius: 14,
        backdropFilter: "blur(8px)",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        overflow: "auto",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Sparkles size={15} color="var(--sg-blue)" />
        <span data-tauri-drag-region style={{ fontSize: 13, fontWeight: 700, flex: 1 }}>海克斯三选一评级</span>
        <button style={iconBtn} title="关闭" onClick={() => void desktopBridge.toggleAugmentOverlay(false)}><X size={14} /></button>
        <button
          onClick={() => setPassthrough(!passthrough)}
          title={passthrough ? "当前鼠标穿透，点此锁定以便操作" : "当前可点击，点此恢复鼠标穿透"}
          style={iconBtn}
        >
          {passthrough ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
        <button
          onClick={() => setView(view === "result" ? "settings" : "result")}
          title="识别区域设置"
          style={iconBtn}
        >
          <Settings2 size={14} />
        </button>
      </div>

      {view === "settings" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 12 }}>
          <div style={{ opacity: 0.7, lineHeight: 1.5 }}>
            填入游戏里三选一卡片所在的屏幕区域（物理像素）。可用截图工具量一下；默认按 1080p
            横排三卡设置。调好后点右上角眼睛图标开启鼠标穿透，点击就会落到游戏窗口。
          </div>
          {(["x", "y", "width", "height"] as const).map((key) => (
            <label key={key} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 56, opacity: 0.8 }}>
                {{ x: "左 X", y: "上 Y", width: "宽度", height: "高度" }[key]}
              </span>
              <input
                type="number"
                value={region[key]}
                onChange={(e) => saveRegion({ ...region, [key]: Number(e.target.value) })}
                style={numberInput}
              />
            </label>
          ))}
          <button onClick={() => saveRegion(DEFAULT_REGION)} style={textBtn}>
            恢复默认区域
          </button>
          <div style={{ opacity: 0.55, fontSize: 11, lineHeight: 1.5 }}>
            识别完全在本地进行：只读屏幕像素 + Windows 系统中文 OCR，不读内存、不模拟按键。
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button onClick={() => void capture()} disabled={busy} style={primaryBtn}>
              <Camera size={14} /> {busy ? "识别中…" : "立即识别"}
            </button>
            <button
              onClick={() => setAuto(!auto)}
              style={{ ...textBtn, color: auto ? "var(--sg-blue)" : "var(--sg-ink-1)" }}
            >
              <RefreshCw size={13} /> 自动 {auto ? "开" : "关"}
            </button>
            {lastAt ? (
              <span style={{ marginLeft: "auto", fontSize: 11, opacity: 0.55 }}>{lastAt}</span>
            ) : null}
          </div>

          {!result ? (
            <div style={{ fontSize: 12, opacity: 0.6, lineHeight: 1.6 }}>
              点「立即识别」，或开启自动。三选一卡片出现时，浮层会显示每个选项的 S/A/B/C 评级和胜率。
            </div>
          ) : !result.available ? (
            <div style={{ fontSize: 12, color: "var(--sg-warning)", lineHeight: 1.6 }}>
              OCR 不可用：{result.message || "系统未安装中文识别语言包"}
            </div>
          ) : result.matches.length === 0 ? (
            <div style={{ fontSize: 12, opacity: 0.6, lineHeight: 1.6 }}>
              没识别到文字。请检查「设置」里的识别区域是否框住了三张卡片。
              {result.message ? `（${result.message}）` : ""}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, overflowY: "auto" }}>
              {result.matches.map((m, i) => (
                <div
                  key={`${m.raw}-${i}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "7px 9px",
                    borderRadius: 9,
                    background:
                      i === result.recommendedIndex
                        ? "color-mix(in srgb, var(--sg-blue) 12%, transparent)"
                        : "var(--sg-fill-1)",
                    border:
                      i === result.recommendedIndex
                        ? "1px solid var(--sg-blue)"
                        : "1px solid transparent",
                  }}
                >
                  {m.icon ? (
                    <img
                      src={m.icon}
                      alt=""
                      style={{ width: 30, height: 30, borderRadius: 6, objectFit: "cover" }}
                    />
                  ) : null}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {m.matched ? m.name : m.raw}
                      {i === result.recommendedIndex ? (
                        <span style={{ marginLeft: 6, fontSize: 10, color: "var(--sg-blue)" }}>
                          首选
                        </span>
                      ) : null}
                    </div>
                    {m.matched ? (
                      <div style={{ fontSize: 11, opacity: 0.65 }}>
                        {m.trap ? "避坑" : m.caution ?? (self?.championId ? "英雄胜率" : "全英雄胜率")} {typeof m.winRate === "number" ? `${m.winRate.toFixed(1)}%` : "--"}
                        {m.confidence < 0.85
                          ? ` · 匹配度 ${Math.round(m.confidence * 100)}%`
                          : ""}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, opacity: 0.55 }}>未匹配到海克斯库</div>
                    )}
                  </div>
                  <GradeBadge grade={m.grade} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

const iconBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 26,
  height: 26,
  borderRadius: 6,
  border: "1px solid var(--sg-hairline)",
  background: "var(--sg-fill-1)",
  color: "var(--sg-ink-1)",
  cursor: "pointer",
};

const primaryBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "5px 10px",
  borderRadius: 7,
  border: "1px solid var(--sg-blue)",
  background: "var(--sg-blue-soft)",
  color: "var(--sg-blue-deep)",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
};

const textBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  padding: "5px 8px",
  borderRadius: 7,
  border: "1px solid transparent",
  background: "transparent",
  color: "var(--sg-ink-1)",
  fontSize: 12,
  cursor: "pointer",
};

const numberInput: React.CSSProperties = {
  flex: 1,
  background: "var(--sg-bg-0)",
  border: "1px solid var(--sg-hairline)",
  borderRadius: 6,
  color: "var(--sg-ink-0)",
  padding: "4px 8px",
};
