import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AugmentCrest, ChampionAvatar, ItemIcon } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB, ITEMS_DB } from "@/data/knowledgeBase";
import { getChampionDisplayName } from "@/data/lolAssets";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { parseLiveGame, findSelfPlayer, type LiveGame } from "@/features/prophet/liveTactics";
import { buildPresets } from "@/features/augments/shop";
import { suggestGear } from "@/features/augments/suggestGear";
import { cleanItemName, formatNeedGold, pickRoute, shortRouteName } from "@/features/augments/followBuild";
import { mergeRewards, type Choice } from "@/features/augments/owned";
import { normalizeOcrText } from "@/features/augments/augmentOcrMatch";
import { useOverlayCanvas } from "@/lib/overlayScale";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const augByName = new Map(
  AUGMENTS_DB.filter((a) => a.mode === "海克斯大乱斗").map((a) => [normalizeOcrText(a.name), a]),
);
type Rewards = { hero: number; rewards: Choice[]; match: string; generation: number };

/** 设计稿尺寸（CSS 像素），窗口实际大小由 hud.rs 决定，内容再整体 zoom 铺满。
 *  只加高不加宽：纵向多出来的空间用来放大文字与图标，避免压到左右其它 UI。 */
const DESIGN_W = 320;
const DESIGN_H = 188;

/**
 * 局内「出装跟随」浮窗：默认隐藏；回城完成、阵亡期间、打开商店、复活后 15 秒内自动弹出，
 * 离开对局自动收起；也可按 F8 手动开关。
 * 顶部泉水提醒只在复活/回城后原地待满 5 秒才淡入，且该行高度始终预留，出现时不引起面板跳动。
 * 位置由 hud::place_build_panel 放在左侧中部空区，不挡顶部计时、队友栏、技能栏与小地图。
 *
 * 与商店里写好的配装方案互不冲突：这里不改客户端任何东西，只是把
 * 「你正在走哪条路线 → 已买到哪几件 → 下一件买什么、还差多少金币 → 已拿哪些海克斯」
 * 实时算出来摆在屏幕上，按已购装备与海克斯自动切换路线。
 *
 * 可见状态与对局数据都带轮询兜底（隐藏的 WebView 偶发收不到事件时，
 * 以前会一直停在「对局数据同步中…」）。
 */
export const BuildFollowOverlay = ({ demo = false }: { demo?: boolean } = {}) => {
  const [live, setLive] = useState<LiveGame | null>(null);
  /** 泉水提醒：复活/回城后在原地待满 5 秒才由后端置位（提前占好文字行高度，不撑开面板） */
  const [fountainHint, setFountainHint] = useState(false);
  /** 当前是否处于显示状态：内容画好后用它回调后端显示窗口 */
  const [shown, setShown] = useState(demo);
  /** 本局已拿海克斯（由选人浮层里的 OCR 识别后通过事件广播过来） */
  const [owned, setOwned] = useState<{ match: string; hero: number; choices: Choice[] }>({
    match: "",
    hero: 0,
    choices: [],
  });
  const canvas = useOverlayCanvas(DESIGN_H, DESIGN_W);

  useEffect(() => {
    if (demo) {
      void import("@/dev/demoPanels").then(({ DEMO_LIVE_RAW, DEMO_OWNED }) => {
        const parsed = parseLiveGame(DEMO_LIVE_RAW);
        if (parsed) setLive(parsed);
        const me = parsed ? findSelfPlayer(parsed) : null;
        const cn = getChampionDisplayName(me?.championName ?? "");
        const champ = CHAMPIONS_DB.find((c) => c.name === cn);
        setOwned({ match: "demo", hero: champ?.id ?? 0, choices: DEMO_OWNED });
      });
      return;
    }
    if (!isTauriRuntime()) return;
    let alive = true;
    let visible = false;
    const loadLive = async () => {
      try {
        const parsed = parseLiveGame(await desktopBridge.liveGameData());
        if (alive && parsed) setLive(parsed);
      } catch {
        // 单次失败等下一次轮询
      }
    };
    const applyShow = (show: boolean) => {
      if (!alive || visible === show) return;
      visible = show;
      setShown(show);
      if (show) void loadLive();
    };
    const unsubs = [
      // 后端进对局后就会推送公开数据，面板一打开即用
      listen<unknown>("riftkit://live-game", ({ payload }) => {
        if (!alive) return;
        const parsed = parseLiveGame(payload);
        if (parsed) setLive(parsed);
      }),
      listen<{ show: boolean }>("riftkit://build-show", (e) => applyShow(Boolean(e.payload?.show))),
      listen<Rewards>("riftkit://owned", ({ payload }) => {
        setOwned((prev) => {
          const base = prev.match === payload.match && prev.hero === payload.hero ? prev.choices : [];
          return { match: payload.match, hero: payload.hero, choices: mergeRewards(base, payload.rewards) };
        });
      }),
    ];
    type BuildStatePayload = { show?: boolean; fountainHint?: boolean } | boolean;
    const applyState = (state: BuildStatePayload) => {
      if (!alive) return;
      if (typeof state === "boolean") {
        applyShow(state);
        return;
      }
      applyShow(Boolean(state?.show));
      setFountainHint(Boolean(state?.fountainHint));
    };
    // 可见状态 + 泉水提醒轮询（200ms）：事件在 WebView 挂起期间丢了也能及时补上
    const stateTimer = window.setInterval(() => {
      void invoke<BuildStatePayload>("build_state")
        .then(applyState)
        .catch(() => {});
    }, 250);
    // 面板可见时每 1 秒刷新一次对局数据，金币/装备/等级保持实时
    const liveTimer = window.setInterval(() => {
      if (visible && !document.hidden) void loadLive();
    }, 1000);
    void invoke<BuildStatePayload>("build_state")
      .then(applyState)
      .catch(() => {});
    return () => {
      alive = false;
      window.clearInterval(stateTimer);
      window.clearInterval(liveTimer);
      for (const off of unsubs) void off.then((fn) => fn());
    };
  }, [demo]);

  // 内容就绪后再让后端显示窗口（双 rAF 确保这一帧已经提交到屏幕）
  useLayoutEffect(() => {
    if (demo || !shown) return;
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    const ack = () => {
      if (!cancelled) void invoke("build_ready").catch(() => {});
    };
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(ack);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [demo, shown]);

  const view = useMemo(() => {
    if (!live) return null;
    const me = findSelfPlayer(live);
    if (!me) return { error: "未识别到你的英雄数据" } as const;
    const cn = getChampionDisplayName(me.championName);
    const champ = CHAMPIONS_DB.find((c) => c.name === cn);
    if (!champ) return { error: "该英雄暂无出装资料" } as const;
    const preferSea = live.gameMode === "KIWI" || live.gameMode === "ARAM";
    const presets = buildPresets(champ, preferSea);
    const costOf = (name: string) => ITEMS_DB.find((i) => i.name === cleanItemName(name))?.gold ?? 0;
    const choices = owned.hero === champ.id ? owned.choices : [];
    // 拿到海克斯后：若它推荐某件装备，同分时优先切到包含该装备的路线
    const preferred = choices.length ? suggestGear(champ.id, choices).map((s) => cleanItemName(s.name)) : [];
    // 玩家在出装面板明确选过的流派：进游戏后优先按它算下一件，不会在几个流派之间乱猜
    const savedBuildId = getActiveAccount(useAppStore.getState()).championLoadouts?.[champ.id]?.buildId;
    const pinned = savedBuildId && presets.some((p) => p.id === savedBuildId) ? savedBuildId : undefined;
    const route = pickRoute(presets, me.items, live.activeGold, costOf, preferred, pinned);
    if (!route) return { error: "该英雄暂无可用出装" } as const;
    return {
      me,
      champ,
      route,
      skillOrder: champ.recommendedBuilds.skillOrder,
      choices,
      preferSea,
    };
  }, [live, owned]);

  const errorText = view && "error" in view ? view.error : "正在读取对局数据…";
  const body = (() => {
    if (!view || "error" in view) {
      return (
        <div className="flex min-h-0 flex-1 items-center justify-center px-4 text-center text-[13px] text-[var(--hud-sub)]">
          {live ? errorText : "正在读取对局数据…"}
        </div>
      );
    }
    const { me, champ, route, skillOrder, choices } = view;
    const routeItems = route.preset.items.map(cleanItemName);
    const ownedSet = new Set(me.items.map(cleanItemName));
    const goldText = route.next ? (route.nextCost > 0 ? formatNeedGold(route) : "价格待补") : "路线已完成";
    return (
      <>
        {/* 英雄 + 玩法 + 加点：一行说清 */}
        <div className="flex items-center gap-2">
          <ChampionAvatar champRef={champ.id} name={champ.name} size="md" rounded="square" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[16px] font-bold leading-[20px] text-[var(--hud-ink)]">{champ.name}</div>
            <div className="truncate text-[12px] leading-[15px] text-[var(--hud-sub)]">{shortRouteName(route.preset.label)}</div>
          </div>
          {skillOrder && (
            <span className="shrink-0 text-[13px] font-semibold text-[var(--hud-gold)]" title="技能加点">
              {skillOrder}
            </span>
          )}
        </div>

        {/* 路线顺序：图标放大一眼看完 */}
        <div className="flex items-center gap-1">
          {routeItems.map((name, i) => {
            const got = ownedSet.has(name);
            const isNext = route.next === name;
            return (
              <div
                key={`${name}-${i}`}
                title={got ? `${name} · 已拥有` : isNext ? `${name} · 下一件` : name}
                className={`relative rounded-[8px] ${
                  isNext ? "ring-2 ring-[var(--hud-gold)]" : got ? "ring-1 ring-[var(--hud-aqua)]" : "opacity-45"
                }`}
              >
                <ItemIcon itemRef={name} size="md" />
              </div>
            );
          })}
        </div>

        {/* 下一件 + 还差多少金币 */}
        <div className="flex items-center gap-2 rounded-[8px] border border-[var(--hud-divider)] bg-[var(--hud-end)] px-2 py-1">
          <ItemIcon
            itemRef={route.next ?? routeItems[routeItems.length - 1]}
            size="md"
            className={route.next ? "" : "opacity-40"}
          />
          <div className="min-w-0 flex-1 truncate text-[15px] font-bold leading-[18px] text-[var(--hud-ink)]">
            {route.next ?? "六神已齐"}
          </div>
          <div
            className={`shrink-0 text-right text-[14px] font-semibold tabular-nums ${
              route.next && route.needGold === 0 ? "text-[var(--hud-aqua)]" : "text-[var(--hud-gold)]"
            }`}
          >
            {goldText}
          </div>
        </div>

        {/* 已拿海克斯：有才显示，不占位 */}
        {choices.length > 0 && (
          <div className="flex items-center gap-1.5">
            {choices.map((c) => {
              const meta = augByName.get(normalizeOcrText(c.name));
              return meta ? (
                <span key={c.name} title={c.name}>
                  <AugmentCrest
                    augmentId={meta.id}
                    name={meta.name}
                    tier={meta.tier}
                    iconUrl={meta.iconUrl}
                    cdnFallbackUrl={meta.cdnFallbackUrl}
                    size="sm"
                  />
                </span>
              ) : null;
            })}
          </div>
        )}
      </>
    );
  })();

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--hud-base)]">
      <div
        style={{ zoom: canvas.zoom, width: canvas.width, height: DESIGN_H }}
        className="flex flex-col justify-center gap-1.5 overflow-hidden border border-[var(--hud-divider)] bg-[var(--hud-start)] px-3 py-1.5 text-[var(--hud-muted)]"
      >
        {/* 高度固定为 h-4：未触发时仅透明隐藏，不改变布局，避免提示出现时框体跳动 */}
        <div
          className={`flex h-4 items-center gap-1.5 text-[12px] font-semibold leading-4 text-[var(--hud-gold)] transition-opacity duration-200 ${
            demo || fountainHint ? "opacity-100" : "opacity-0"
          }`}
          aria-hidden={!(demo || fountainHint)}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--hud-gold)]" />
          买好装备就出发，别在泉水久留
        </div>
        {body}
      </div>
    </div>
  );
};
