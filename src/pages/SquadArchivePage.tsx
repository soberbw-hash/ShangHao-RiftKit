import { useEffect, useState } from "react";
import { EmptyState, SectionCard, StatusPill } from "@/design-system/components";
import { ChampionAvatar } from "@/components/LoLAssets";
import { desktopBridge, type TeammateRecord } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

/**
 * 开黑档案。
 *
 * 三种关系不混用，页面分开说明：
 * 1. 同队记录：真实比赛里确认过是己方的玩家（本机 SQLite，按账号隔离）
 * 2. 组队记录：需要可靠的组队依据（上号房间 / 客户端 lobby）
 * 3. 上号开黑：需要上号语音房会话与比赛关联
 *
 * 后两类未接入时如实说明：不把随机匹配的路人称作开黑好友，也不编造共同胜率。
 */
export const SquadArchivePage = () => {
  const hostContext = useAppStore((s) => s.hostContext);
  const accountPuuid = useAppStore((s) => s.clientStatus.puuid ?? null);
  const [rows, setRows] = useState<TeammateRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let disposed = false;
    setLoading(true);
    void desktopBridge
      .listTeammates(accountPuuid)
      .then((list) => {
        if (!disposed) setRows(list);
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, [accountPuuid]);

  const partyLinked = hostContext.connected && hostContext.authorizedCapabilities.roomContext;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SectionCard
        title="同队记录"
        description="真实比赛里确认过是己方的玩家；只保存昵称与英雄，不上传任何数据。"
        headerAction={
          <StatusPill tone={partyLinked ? "success" : "neutral"}>
            {partyLinked ? `上号已连接 · ${hostContext.hostVersion}` : "上号未连接"}
          </StatusPill>
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        {loading ? (
          <p className="py-6 text-center text-[12px] text-[var(--sg-ink-2)]">读取中…</p>
        ) : rows.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
            <EmptyState
              title="还没有同队记录"
              description="进入选人阶段且客户端已连接后会自动记录。"
            />
            {/* 空状态把「怎么来、怎么算、存在哪」讲清楚，避免一大片无信息留白 */}
            <ul className="space-y-1 text-[11px] leading-[18px] text-[var(--sg-ink-2)]">
              <li>· 每场选人只记一次：同一场重复刷新不会重复计数</li>
              <li>· 只记确认在同一队的玩家，敌方不会被写入</li>
              <li>· 数据只存本机 SQLite，按账号隔离</li>
            </ul>
          </div>
        ) : (
          <>
            <div className="flex shrink-0 items-center gap-3 border-b border-[var(--sg-divider)] pb-1.5 text-[11px] text-[var(--sg-ink-2)]">
              <span className="w-[18px]" />
              <span className="min-w-0 flex-1">玩家</span>
              <span className="w-[86px] shrink-0 text-right">同队次数</span>
              <span className="w-[86px] shrink-0 text-right">共同场次</span>
              <span className="w-[112px] shrink-0 text-right">最近同队</span>
            </div>
            <div className="sg-scroll min-h-0 flex-1 overflow-y-auto">
              <div className="space-y-1">
                {rows.map((row) => (
                  <div
                    key={`${row.displayName}-${row.lastSeen}`}
                    className="flex items-center gap-3 rounded-[6px] px-0 py-1.5 text-[12px] hover:bg-[var(--sg-row-hover)]"
                  >
                    {row.championId ? (
                      <ChampionAvatar champRef={row.championId} size="xs" />
                    ) : (
                      <span className="w-[18px]" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[var(--sg-ink-0)]">
                      {row.displayName}
                    </span>
                    <span className="w-[86px] shrink-0 whitespace-nowrap text-right tabular-nums text-[var(--sg-ink-1)]">
                      {row.encounters} 次
                    </span>
                    <span className="w-[86px] shrink-0 whitespace-nowrap text-right tabular-nums text-[var(--sg-ink-1)]">
                      {row.completed ?? 0} 场
                    </span>
                    <span className="w-[112px] shrink-0 whitespace-nowrap text-right tabular-nums text-[var(--sg-ink-2)]">
                      {row.lastSeen.slice(0, 16).replace("T", " ")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </SectionCard>

      <div className="shrink-0 rounded-[12px] border border-[var(--sg-hairline)] bg-[var(--sg-content-surface)] px-3 py-2 text-[11px] leading-[18px] text-[var(--sg-ink-2)]">
        <span className="text-[var(--sg-ink-1)]">组队记录 / 上号开黑：</span>
        {partyLinked
          ? "已授权房间上下文，逐步关联真实组队与语音房会话。"
          : "需要上号授权房间上下文，未连接时不生成推测数据。"}
        <span className="ml-1">同队记录不等同于开黑好友，也不会据此推算共同胜率。</span>
      </div>
    </div>
  );
};
