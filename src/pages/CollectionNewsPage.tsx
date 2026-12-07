import { useMemo, useState } from "react";
import { Award, Calendar, Heart, Newspaper, Search } from "lucide-react";
import { Button, Input, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const CollectionNewsPage = () => {
  const [tab, setTab] = useState<"skins" | "news">("skins");
  const [search, setSearch] = useState("");
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const fCol = FEATURE_REGISTRY.find((f) => f.id === "collection.news")!;
  const newsEnabled = Boolean(account.featureToggles[fCol.id]);

  const allSkins = useMemo(
    () =>
      CHAMPIONS_DB.flatMap((c) =>
        c.skins.map((sk) => ({ ...sk, champName: c.name })),
      ).filter(
        (s) =>
          !search.trim() ||
          s.name.includes(search) ||
          s.series.includes(search) ||
          s.champName.includes(search),
      ),
    [search],
  );

  return (
    <div className="space-y-3">
      <SectionCard
        title="收藏百科与国服资讯"
        description="皮肤心愿单支持离线使用；官方公告与赛事仅在启用联网开关后按需同步。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: "skins", label: "皮肤与心愿单", badge: allSkins.length },
                { value: "news", label: "周免与官方资讯" },
              ]}
            />
            <CompactFeatureControl feature={fCol} />
          </div>
        }
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--sg-ink-2)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索皮肤名称、系列或英雄..."
            className="pl-9"
          />
        </div>
      </SectionCard>

      {tab === "skins" ? (
        <SectionCard title="皮肤系列图鉴（纯本地心愿单，不篡改客户端已拥有状态）">
          <div className="grid gap-3 md:grid-cols-3">
            {allSkins.map((sk) => {
              const wished = account.wishlistSkins.includes(sk.id);
              return (
                <div
                  key={sk.id}
                  className="flex flex-col justify-between rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold">{sk.name}</span>
                      <StatusPill tone={sk.rarity === "限定" ? "danger" : sk.rarity === "传说" ? "warning" : "blue"}>
                        {sk.rarity}
                      </StatusPill>
                    </div>
                    <div className="mt-1 text-[12px] text-[var(--sg-ink-2)]">
                      系列：{sk.series} · 英雄：{sk.champName}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] text-[var(--sg-ink-2)]">拥有状态：需连接实机校验</span>
                    <Button
                      size="sm"
                      variant={wished ? "primary" : "secondary"}
                      onClick={() => {
                        updateActiveAccount((a) => ({
                          ...a,
                          wishlistSkins: wished
                            ? a.wishlistSkins.filter((id) => id !== sk.id)
                            : [...a.wishlistSkins, sk.id],
                        }));
                      }}
                    >
                      <Heart className={`h-3.5 w-3.5 ${wished ? "fill-current" : ""}`} />
                      {wished ? "已在心愿单" : "加入心愿单"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      ) : (
        <SectionCard
          title="国服公告与赛事日程"
          headerAction={
            <Button
              size="sm"
              variant="secondary"
              disabled={!newsEnabled}
              onClick={() =>
                pushToast({
                  tone: "info",
                  title: "资讯刷新受限说明",
                  detail: "本地未内置绕过跨域或第三方抓取代理，请点击官网直达入口查看最新国服维护时间与 LPL 赛程。",
                })
              }
            >
              <Newspaper className="h-3.5 w-3.5" /> 同步官网摘要
            </Button>
          }
        >
          <div className="grid gap-3 md:grid-cols-2 text-[13px]">
            <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
              <div className="flex items-center gap-2 font-semibold">
                <Calendar className="h-4 w-4 text-[var(--sg-blue)]" /> 英雄联盟国服官方公告入口
              </div>
              <p className="mt-1 text-[12px] text-[var(--sg-ink-2)]">
                停机维护、版本改动说明、神话商店轮换与周免英雄以官方发布为准，助手不编造日期与价格。
              </p>
              <a
                href="https://lol.qq.com/news/index.shtml"
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-[12px] font-medium text-[var(--sg-blue-deep)] hover:underline"
              >
                打开 lol.qq.com 官方公告 →
              </a>
            </div>
            <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-3.5">
              <div className="flex items-center gap-2 font-semibold">
                <Award className="h-4 w-4 text-[var(--sg-success)]" /> LPL / 全球总决赛官方赛程
              </div>
              <p className="mt-1 text-[12px] text-[var(--sg-ink-2)]">
                状态：{newsEnabled ? "已允许联网访问官方赛程摘要" : "联网资讯开关默认关闭（离线节流）"}
              </p>
              <a
                href="https://lpl.qq.com/"
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-[12px] font-medium text-[var(--sg-blue-deep)] hover:underline"
              >
                打开 lpl.qq.com 官方赛程 →
              </a>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
};
