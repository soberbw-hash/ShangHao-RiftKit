import { useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { AugmentCrest, ChampionAvatar, ItemIcon } from "@/components/LoLAssets";
import { AUGMENTS_DB, CHAMPIONS_DB, ITEMS_DB } from "@/data/knowledgeBase";
import { mayhem } from "@/data/haidouData";
import { getChampionDisplayName } from "@/data/lolAssets";
import { desktopBridge, isTauriRuntime } from "@/services/bridge";
import { parseLiveGame, type LiveGame } from "@/features/prophet/liveTactics";
import { buildPresets } from "@/features/augments/shop";
import { cleanItemName, formatNeedGold, pickRoute, shortRouteName } from "@/features/augments/followBuild";
import { mergeRewards, type Choice } from "@/features/augments/owned";
import { suggestGear } from "@/features/augments/BuildLab";
import { normalizeOcrText } from "@/features/augments/augmentOcrMatch";

const POLL_MS = 1200;
const augByName = new Map(
  AUGMENTS_DB.filter((a) => a.mode === "海克斯大乱斗").map((a) => [normalizeOcrText(a.name), a]),
);
type Rewards = { hero: number; rewards: Choice[]; match: string; generation: number };

/**
 * 局内「出装跟随」浮窗：默认隐藏；打开商店自动弹出，关商店/Esc 自动收起；也可按 F8 手动开关。
 *
 * 与商店里写好的配装方案互不冲突：这里不改客户端任何东西，只是把
 * 「你正在走哪条路线 → 已买到哪几件 → 下一件买什么、还差多少金币 → 已拿哪些海克斯」
 * 实时算出来摆在屏幕上，按已购装备与海克斯自动切换路线。
 */
export const BuildFollowOverlay = () => {
  const [live, setLive] = useState<LiveGame | null>(null);
  const [failed, setFailed] = useState(false);
  /** 本局已拿海克斯（由选人浮层里的 OCR 识别后通过事件广播过来） */
  const [owned, setOwned] = useState<{ match: string; hero: number; choices: Choice[] }>({
    match: "",
    hero: 0,
    choices: [],
  });

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let alive = true;
    let timer: number | null = null;

    const tick = async () => {
      const parsed = parseLiveGame(await desktopBridge.liveGameData());
      if (!alive) return;
      setLive(parsed);
      setFailed(!parsed);
    };
    const start = () => {
      if (timer !== null) return;
      void tick();
      timer = window.setInterval(() => {
        if (!document.hidden) void tick();
      }, POLL_MS);
    };
    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    const offShow = listen<{ show: boolean }>("riftkit://build-show", (e) => {
      if (e.payload.show) start();
      else {
        stop();
        setLive(null);
      }
    });
    const offOwned = listen<Rewards>("riftkit://owned", ({ payload }) => {
      setOwned((prev) => {
        const base = prev.match === payload.match && prev.hero === payload.hero ? prev.choices : [];
        return { match: payload.match, hero: payload.hero, choices: mergeRewards(base, payload.rewards) };
      });
    });
    return () => {
      alive = false;
      stop();
      void offShow.then((fn) => fn());
      void offOwned.then((fn) => fn());
    };
  }, []);

  const view = useMemo(() => {
    if (!live) return null;
    const me = live.players.find((p) => p.name === live.activeName);
    if (!me) return null;
    const cn = getChampionDisplayName(me.championName);
    const champ = CHAMPIONS_DB.find((c) => c.name === cn);
    if (!champ) return null;
    const preferSea = live.gameMode === "KIWI" || live.gameMode === "ARAM";
    const presets = buildPresets(champ, preferSea);
    const costOf = (name: string) => ITEMS_DB.find((i) => i.name === cleanItemName(name))?.gold ?? 0;
    const route = pickRoute(presets, me.items, live.activeGold, costOf);
    if (!route) return null;
    const choices = owned.hero === champ.id ? owned.choices : [];
    const ownedSet = new Set(me.items.map(cleanItemName));
    const extra =
      choices.length > 0
        ? suggestGear(champ.id, choices)
            .filter((s) => !ownedSet.has(cleanItemName(s.name)) && cleanItemName(s.name) !== route.next)
            .slice(0, 1)
        : [];
    return {
      me,
      champ,
      route,
      winRate: mayhem(champ.id)?.win,
      skillOrder: champ.recommendedBuilds.skillOrder,
      choices,
      extra,
      preferSea,
    };
  }, [live, owned]);

  if (!live || !view) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--hud-start)] text-[12px] text-[var(--hud-muted)]">
        {failed ? "暂时读不到对局数据" : "正在读取装备与金币…"}
      </div>
    );
  }

  const { me, champ, route, winRate, skillOrder, choices, extra } = view;
  const routeItems = route.preset.items.map(cleanItemName);
  const ownedSet = new Set(me.items.map(cleanItemName));
  const goldText = route.next ? (route.nextCost > 0 ? formatNeedGold(route) : "价格待补") : "路线已完成";

  return (
    <div className="flex h-screen flex-col gap-2 overflow-hidden border border-[var(--hud-divider)] bg-[var(--hud-start)] px-3 py-2.5 text-[var(--hud-muted)]">
      {/* 英雄 + 胜率 */}
      <div className="flex items-center gap-2">
        <ChampionAvatar champRef={champ.id} name={champ.name} size="md" rounded="square" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-bold text-[var(--hud-ink)]">{champ.name}</div>
          <div className="text-[10px] text-[var(--hud-sub)]">当前金币 {Math.round(live.activeGold).toLocaleString("zh-CN")}</div>
        </div>
        {winRate !== undefined && (
          <div className="rounded-[4px] bg-[var(--hud-end)] px-1.5 py-0.5 text-[10px] text-[var(--hud-aqua)]">
            胜率 {winRate.toFixed(1)}%
          </div>
        )}
      </div>

      {/* 加点 */}
      <div className="flex items-center gap-2 text-[11px]">
        <span className="text-[var(--hud-sub)]">加点</span>
        <span className="font-semibold tracking-wide text-[var(--hud-gold)]">{skillOrder || "—"}</span>
      </div>

      <div className="h-px bg-[var(--hud-divider)]" />

      {/* 出装 · 路线顺序 */}
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--hud-sub)]">路线顺序</span>
        <span className="font-semibold text-[var(--hud-gold)]">{shortRouteName(route.preset.label)}</span>
      </div>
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

      {/* 下一件 */}
      <div className="flex items-center gap-2 rounded-[8px] border border-[var(--hud-divider)] bg-[var(--hud-end)] px-2 py-1.5">
        <ItemIcon itemRef={route.next ?? routeItems[routeItems.length - 1]} size="md" className={route.next ? "" : "opacity-40"} />
        <div className="min-w-0 flex-1">
          <div className="text-[10px] text-[var(--hud-sub)]">下一件</div>
          <div className="truncate text-[12px] font-bold text-[var(--hud-ink)]">{route.next ?? "六神已齐"}</div>
        </div>
        <div
          className={`shrink-0 text-right text-[11px] font-semibold tabular-nums ${
            route.next && route.needGold === 0 ? "text-[var(--hud-aqua)]" : "text-[var(--hud-gold)]"
          }`}
        >
          {goldText}
          {route.next && route.nextCost > 0 && (
            <div className="text-[9px] font-normal text-[var(--hud-sub)]">总价 {route.nextCost.toLocaleString("zh-CN")}</div>
          )}
        </div>
      </div>

      {/* 已拿海克斯 */}
      <div className="flex items-center gap-2">
        <span className="w-8 shrink-0 text-[10px] text-[var(--hud-sub)]">已拿</span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
          {choices.length === 0 ? (
            <span className="text-[10px] text-[var(--hud-sub)] opacity-70">等待识别海克斯…</span>
          ) : (
            choices.map((c) => {
              const meta = augByName.get(normalizeOcrText(c.name));
              return meta ? (
                <span key={c.name} title={c.name}>
                  <AugmentCrest
                    augmentId={meta.id}
                    name={meta.name}
                    tier={meta.tier}
                    iconUrl={meta.iconUrl}
                    cdnFallbackUrl={meta.cdnFallbackUrl}
                    size="xs"
                  />
                </span>
              ) : null;
            })
          )}
        </div>
      </div>

      {/* 玩法 + 海克斯带来的路线提示 */}
      <div className="mt-auto flex items-center gap-2 text-[11px]">
        <span className="text-[var(--hud-sub)]">玩法</span>
        <span className="font-semibold text-[var(--hud-gold)]">{shortRouteName(route.preset.label)}</span>
        <span className="ml-auto text-[10px] text-[var(--hud-sub)]">打开商店自动显示 · F8 手动开关</span>
      </div>
      {extra[0] && (
        <div className="rounded-[6px] bg-[var(--hud-end)] px-2 py-1 text-[10px] leading-[14px] text-[var(--hud-aqua)]">
          海克斯建议：{extra[0].name} — {extra[0].reason}
        </div>
      )}
    </div>
  );
};
