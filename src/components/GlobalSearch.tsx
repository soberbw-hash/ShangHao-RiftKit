import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { CHAMPIONS_DB, ITEMS_DB, RUNES_DB, AUGMENTS_DB } from "@/data/knowledgeBase";
import { useAppStore } from "@/stores/appStore";
import type { NavPageId } from "@/features/registry/featureRegistry";

type Group = "英雄" | "装备" | "符文" | "海克斯" | "页面";

interface Result {
  id: string;
  group: Group;
  title: string;
  subtitle: string;
  run: () => void;
}

const PAGE_TARGETS: Array<{ title: string; keywords: string; page: NavPageId }> = [
  { title: "对局", keywords: "对局 战局 队伍 选人", page: "prophet" },
  { title: "我的战绩", keywords: "战绩 对局记录", page: "matches" },
  { title: "玩家查询", keywords: "查人 玩家 搜索召唤师", page: "players" },
  { title: "个人分析", keywords: "分析 画像 成长", page: "analysis" },
  { title: "开黑档案", keywords: "开黑 好友 车队", page: "squad" },
  { title: "英雄", keywords: "攻略 英雄", page: "guides" },
  { title: "装备", keywords: "装备 出装", page: "guides" },
  { title: "符文", keywords: "符文", page: "guides" },
  { title: "海克斯", keywords: "海克斯 强化 augment", page: "specialModes" },
  { title: "自动化", keywords: "自动化 自动接受 选人 大乱斗", page: "autoRules" },
  { title: "设置", keywords: "设置 连接 外观 数据 关于", page: "settings" },
];

/**
 * 全局搜索（Ctrl+K）。
 *
 * 只检索本地静态资料与页面，不发任何网络请求；玩家远程查询仍在「战绩 → 玩家查询」里显式提交。
 */
export const GlobalSearch = () => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useAppStore((s) => s.navigate);
  const setFocusChampionId = useAppStore((s) => s.setFocusChampionId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        setQuery("");
        setActiveIndex(0);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const results = useMemo<Result[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const list: Result[] = [];

    const match = (haystack: string[]) => haystack.some((h) => h.toLowerCase().includes(q));

    for (const c of CHAMPIONS_DB) {
      if (list.length > 60) break;
      if (match([c.name, c.title ?? "", String(c.id)])) {
        list.push({
          id: `champ-${c.id}`,
          group: "英雄",
          title: c.name,
          subtitle: c.title ?? "",
          run: () => {
            setFocusChampionId(c.id);
            navigate("guides");
          },
        });
      }
    }
    for (const item of ITEMS_DB) {
      if (match([item.name])) {
        list.push({
          id: `item-${item.id}`,
          group: "装备",
          title: item.name,
          subtitle: `${item.tier} · ${item.gold} 金`,
          run: () => navigate("guides"),
        });
      }
    }
    for (const r of RUNES_DB) {
      if (match([r.name, r.tree])) {
        list.push({
          id: `rune-${r.id}`,
          group: "符文",
          title: r.name,
          subtitle: r.tree,
          run: () => navigate("guides"),
        });
      }
    }
    for (const a of AUGMENTS_DB) {
      if (match([a.name, a.mode])) {
        list.push({
          id: `aug-${a.id}`,
          group: "海克斯",
          title: a.name,
          subtitle: `${a.mode} · ${a.tier}`,
          run: () => navigate("specialModes"),
        });
      }
    }
    for (const p of PAGE_TARGETS) {
      if (match([p.title, p.keywords])) {
        list.push({
          id: `page-${p.title}`,
          group: "页面",
          title: p.title,
          subtitle: "跳转",
          run: () => navigate(p.page),
        });
      }
    }
    return list.slice(0, 40);
  }, [navigate, query, setFocusChampionId]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const grouped = results.reduce<Record<string, Result[]>>((acc, item) => {
    (acc[item.group] ??= []).push(item);
    return acc;
  }, {});

  const flat = Object.values(grouped).flat();

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/45 pt-[12vh]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[min(720px,92vw)] overflow-hidden rounded-[12px] border border-[var(--sg-hairline)] bg-[var(--sg-surface-elevated)] shadow-[var(--sg-shadow-popover)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--sg-divider)] px-3 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--sg-ink-2)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(flat.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                const target = flat[activeIndex];
                if (target) {
                  target.run();
                  setOpen(false);
                }
              }
            }}
            placeholder="搜索英雄、装备、符文、海克斯或页面…"
            className="h-8 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--sg-ink-0)] outline-none placeholder:text-[var(--sg-ink-2)]"
          />
          <kbd className="shrink-0 rounded border border-[var(--sg-hairline)] px-1.5 py-0.5 text-[10px] text-[var(--sg-ink-2)]">
            Esc
          </kbd>
        </div>

        <div className="sg-scroll max-h-[58vh] overflow-y-auto p-1.5">
          {query.trim() && flat.length === 0 ? (
            <p className="px-3 py-6 text-center text-[12px] text-[var(--sg-ink-2)]">
              没有匹配结果。只检索本地资料与页面，玩家战绩请到「战绩 → 玩家查询」。
            </p>
          ) : null}

          {Object.entries(grouped).map(([group, items]) => (
            <div key={group} className="mb-1">
              <div className="px-2 py-1 text-[10px] uppercase tracking-wide text-[var(--sg-ink-2)]">{group}</div>
              {items.map((item) => {
                const index = flat.indexOf(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => {
                      item.run();
                      setOpen(false);
                    }}
                    className={
                      index === activeIndex
                        ? "flex w-full items-center justify-between gap-2 rounded-[6px] bg-[var(--sg-row-hover)] px-2.5 py-1.5 text-left"
                        : "flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-left hover:bg-[var(--sg-row-hover)]"
                    }
                  >
                    <span className="truncate text-[12.5px] text-[var(--sg-ink-0)]">{item.title}</span>
                    <span className="shrink-0 truncate text-[11px] text-[var(--sg-ink-2)]">{item.subtitle}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
