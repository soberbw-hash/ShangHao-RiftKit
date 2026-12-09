import { useMemo, useState } from "react";
import { Heart, Image as ImageIcon, Monitor, RotateCcw, Search } from "lucide-react";
import { Button, Input, SectionCard, StatusPill } from "@/design-system/components";
import { ChampionPicker } from "@/components/ChampionPicker";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { ChampionAvatar } from "@/components/LoLAssets";
import { GENERATED_CHAMPION_SKINS } from "@/data/generatedSkins";
import { getSkinSplashUrl, getSkinTileUrl } from "@/data/lolAssets";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const CollectionNewsPage = () => {
  const [selectedChampId, setSelectedChampId] = useState<number>(103);
  const [search, setSearch] = useState("");
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);

  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const setThemeConfig = useAppStore((s) => s.setThemeConfig);
  const wallpaperKind = useAppStore((s) => s.wallpaperKind);
  const pushToast = useAppStore((s) => s.pushToast);

  const fCol = FEATURE_REGISTRY.find((f) => f.id === "collection.news")!;

  const totalSkinCount = useMemo(
    () =>
      Object.values(GENERATED_CHAMPION_SKINS).reduce(
        (acc, bundle) => acc + bundle.skins.length,
        0,
      ),
    [],
  );

  const displayedSkins = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: Array<{
      id: number;
      num: number;
      name: string;
      champId: number;
      champKey: string;
      champName: string;
    }> = [];

    if (q || showWishlistOnly) {
      for (const [cidStr, bundle] of Object.entries(GENERATED_CHAMPION_SKINS)) {
        const cid = Number(cidStr);
        for (const sk of bundle.skins) {
          const skIdStr = String(sk.id);
          if (showWishlistOnly && !account.wishlistSkins.includes(skIdStr)) continue;
          if (
            !q ||
            sk.name.toLowerCase().includes(q) ||
            bundle.name.toLowerCase().includes(q) ||
            bundle.title.toLowerCase().includes(q) ||
            bundle.key.toLowerCase().includes(q)
          ) {
            list.push({
              ...sk,
              champId: cid,
              champKey: bundle.key,
              champName: bundle.name,
            });
          }
          if (list.length >= 60) return list;
        }
      }
      return list;
    }

    const bundle = GENERATED_CHAMPION_SKINS[selectedChampId] ?? Object.values(GENERATED_CHAMPION_SKINS)[0];
    if (!bundle) return [];
    return bundle.skins.map((sk) => ({
      ...sk,
      champId: selectedChampId,
      champKey: bundle.key,
      champName: bundle.name,
    }));
  }, [account.wishlistSkins, search, selectedChampId, showWishlistOnly]);

  const applyProfileBg = async (skinId: number, skinName: string) => {
    const res = await desktopBridge.setLcuProfileBackground(skinId);
    pushToast({
      tone: res.ok ? "success" : "warning",
      title: res.ok ? `客户端生涯背景已设为「${skinName}」` : "未能更换客户端生涯背景",
      detail: res.message,
    });
  };

  return (
    <div className="space-y-3">
      <SectionCard
        title="全英雄皮肤图鉴与客户端生涯背景"
        description={`收录全英雄 ${totalSkinCount} 款官方非炫彩皮肤原画；支持通过合规 LCU 接口一键修改 LoL 客户端个人生涯主页背景，或设为工具箱自身壁纸。`}
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            {wallpaperKind !== "none" ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setThemeConfig({ wallpaperKind: "none", wallpaperUrl: "" });
                  pushToast({ tone: "info", title: "已恢复默认壁纸" });
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> 恢复默认壁纸
              </Button>
            ) : null}
            <CompactFeatureControl feature={fCol} />
          </div>
        }
      >
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-[230px]">
              <ChampionPicker
                ariaLabel="按英雄查看全部皮肤"
                value={selectedChampId}
                onChange={(id) => {
                  setSelectedChampId(id);
                  setSearch("");
                  setShowWishlistOnly(false);
                }}
              />
            </div>
            <div className="relative min-w-[210px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="全局搜索皮肤名称（如 灵魂莲华、至臻、源计划）..."
                className="pl-9"
              />
            </div>
            <Button
              size="sm"
              variant={showWishlistOnly ? "primary" : "secondary"}
              onClick={() => setShowWishlistOnly((v) => !v)}
            >
              <Heart className={`h-3.5 w-3.5 ${showWishlistOnly ? "fill-current" : ""}`} />
              心愿单 ({account.wishlistSkins.length})
            </Button>
          </div>
        </>
      </SectionCard>

      <>
        <SectionCard
          title={
            search.trim()
              ? `全局搜索结果（展示前 ${displayedSkins.length} 款）`
              : showWishlistOnly
                ? `我的皮肤心愿单 (${displayedSkins.length})`
                : `${GENERATED_CHAMPION_SKINS[selectedChampId]?.name ?? "英雄"} · 全部皮肤原画 (${displayedSkins.length})`
          }
          description="点击「设为客户端生涯背景」可直接调用官方 LCU 接口修改游戏个人主页背景；局内模型仅遵守游戏合规不作非法注入篡改。"
        >
          {displayedSkins.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-[var(--sg-ink-2)]">
              暂无匹配皮肤，请换个关键词或选择其他英雄。
            </div>
          ) : (
            <div className="sg-scroll grid max-h-[540px] gap-3 overflow-y-auto pr-1 md:grid-cols-3">
              {displayedSkins.map((sk) => {
                const skIdStr = String(sk.id);
                const wished = account.wishlistSkins.includes(skIdStr);
                const tileUrl = getSkinTileUrl(sk.champKey, sk.num);
                const splashUrl = getSkinSplashUrl(sk.champKey, sk.num);
                return (
                  <div
                    key={sk.id}
                    className="flex flex-col justify-between overflow-hidden rounded-[12px] bg-[var(--sg-fill-1)]"
                  >
                    <div className="relative h-32 w-full overflow-hidden bg-[#0e1522]">
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25">
                        <ChampionAvatar champRef={sk.champKey} name={sk.champName} size="xl" />
                      </div>
                      <img
                        src={tileUrl}
                        alt={sk.name}
                        loading="lazy"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fallbackTried !== "1") {
                            img.dataset.fallbackTried = "1";
                            img.src = splashUrl;
                          } else {
                            img.style.display = "none";
                          }
                        }}
                        className="relative z-[1] h-full w-full object-cover object-top transition duration-300 hover:scale-105"
                      />
                      <div className="absolute inset-x-0 bottom-0 z-[2] flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2.5 pb-1.5 pt-5">
                        <span className="truncate text-[12px] font-semibold text-white">
                          {sk.name}
                        </span>
                        <StatusPill tone={sk.num === 0 ? "neutral" : "blue"}>
                          {sk.champName}
                        </StatusPill>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5 p-2.5">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void applyProfileBg(sk.id, sk.name)}
                        title="通过官方 LCU 接口更换 LoL 客户端个人生涯主页背景"
                      >
                        <Monitor className="h-3 w-3" /> 设为生涯背景
                      </Button>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setThemeConfig({ wallpaperKind: "image", wallpaperUrl: splashUrl });
                            pushToast({
                              tone: "success",
                              title: `已设为工具箱壁纸：${sk.name}`,
                              detail: "如需还原，点击本页右上角「恢复默认壁纸」",
                            });
                          }}
                          title="将原画设为本工具箱窗口背景壁纸"
                        >
                          <ImageIcon className="h-3 w-3" /> 设为壁纸
                        </Button>
                        <Button
                          size="sm"
                          variant={wished ? "primary" : "ghost"}
                          onClick={() => {
                            updateActiveAccount((a) => ({
                              ...a,
                              wishlistSkins: wished
                                ? a.wishlistSkins.filter((id) => id !== skIdStr)
                                : [...a.wishlistSkins, skIdStr],
                            }));
                          }}
                          aria-label={wished ? "移出心愿单" : "加入心愿单"}
                        >
                          <Heart className={`h-3.5 w-3.5 ${wished ? "fill-current" : ""}`} />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </>
    </div>
  );
};
