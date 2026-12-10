import { useEffect, useState } from "react";
import { EmptyState, SectionCard, StatusPill } from "@/design-system/components";
import { ChampionAvatar } from "@/components/LoLAssets";
import { desktopBridge } from "@/services/bridge";
import { useAppStore } from "@/stores/appStore";

interface TeammateRow {
  displayName: string;
  encounters: number;
  lastSeen: string;
  championId: number | null;
}

/**
 * 开黑档案。
 *
 * 数据来源只有两类，都不做推测：
 * 1. 本机在选人阶段记录到的同队玩家（真实快照，存 SQLite）
 * 2. 上号授权后的语音房成员与对局会话关联（未接入时如实说明）
 *
 * 因此这里展示的是「同队遇到次数」，不是胜率 —— 本地并没有对手/队友的胜负归属数据。
 */
export const SquadArchivePage = () => {
  const hostContext = useAppStore((s) => s.hostContext);
  const [rows, setRows] = useState<TeammateRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let disposed = false;
    void desktopBridge
      .listTeammates()
      .then((list) => {
        if (!disposed) setRows(list);
      })
      .finally(() => {
        if (!disposed) setLoading(false);
      });
    return () => {
      disposed = true;
    };
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SectionCard
        title="同队记录"
        description="本机在选人阶段自动记录的同队玩家；只保存昵称与英雄，不上传任何数据。"
        headerAction={
          <StatusPill tone={hostContext.connected ? "success" : "neutral"}>
            {hostContext.connected ? `上号已连接 · ${hostContext.hostVersion}` : "上号未连接"}
          </StatusPill>
        }
        className="min-h-0 flex-1"
      >
        {loading ? (
          <p className="py-6 text-center text-[12px] text-[var(--sg-ink-2)]">读取中…</p>
        ) : rows.length === 0 ? (
          <div className="flex min-h-[200px] items-center justify-center">
            <EmptyState
              title="还没有同队记录"
              description="进入选人阶段且客户端已连接后会自动记录一次同队玩家。语音房成员与共同胜率需要上号授权，未接入时不会生成推测数据。"
            />
          </div>
        ) : (
          <div className="sg-scroll min-h-0 flex-1 overflow-y-auto">
            <div className="space-y-1">
              {rows.map((row) => (
                <div
                  key={`${row.displayName}-${row.lastSeen}`}
                  className="flex items-center gap-3 rounded-[6px] px-2 py-1.5 text-[12px] hover:bg-[var(--sg-row-hover)]"
                >
                  {row.championId ? <ChampionAvatar champRef={row.championId} size="xs" /> : null}
                  <span className="min-w-0 flex-1 truncate text-[var(--sg-ink-0)]">{row.displayName}</span>
                  <span className="w-[70px] shrink-0 text-right tabular-nums text-[var(--sg-ink-1)]">
                    同队 {row.encounters} 次
                  </span>
                  <span className="w-[120px] shrink-0 text-right tabular-nums text-[var(--sg-ink-2)]">
                    {row.lastSeen.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
};
