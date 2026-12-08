import { useState } from "react";
import { ShieldAlert, Star, Tag, Trash2 } from "lucide-react";
import { Button, EmptyState, Input, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import { MatchHistoryPage } from "@/pages/MatchHistoryPage";
import { SquadArchivePage } from "@/pages/SquadArchivePage";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

const BlacklistManagerPanel = () => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const [playerKey, setPlayerKey] = useState("");
  const [alias, setAlias] = useState("");
  const [tagKind, setTagKind] = useState<"避坑" | "大腿" | "关注">("避坑");

  const entries = Object.entries(account.playerNotes);

  const addNote = () => {
    const key = playerKey.trim();
    if (!key) {
      pushToast({ tone: "warning", title: "请输入 召唤师名称#Tag" });
      return;
    }
    updateActiveAccount((acc) => ({
      ...acc,
      playerNotes: {
        ...acc.playerNotes,
        [key]: {
          alias: alias.trim() || tagKind,
          tags: [tagKind],
          pinned: tagKind === "大腿",
        },
      },
    }));
    setPlayerKey("");
    setAlias("");
    pushToast({ tone: "success", title: `已添加${tagKind}标记：${key}` });
  };

  return (
    <SectionCard
      title="避坑与大腿名单"
      description="排到已标记玩家时将在「战局洞察」卡片自动弹出温和提醒；所有记录仅保存在本机。"
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          value={playerKey}
          onChange={(e) => setPlayerKey(e.target.value)}
          placeholder="召唤师名称#Tag"
          className="w-48"
        />
        <Input
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          placeholder="简短备注（如：二级抓下节奏好 / 频繁挂机）"
          className="min-w-[220px] flex-1"
        />
        <SegmentedControl
          value={tagKind}
          onChange={setTagKind}
          options={[
            { value: "避坑", label: "避坑" },
            { value: "大腿", label: "大腿" },
            { value: "关注", label: "关注" },
          ]}
        />
        <Button variant="primary" onClick={addNote}>
          保存标记
        </Button>
      </div>

      {entries.length === 0 ? (
        <EmptyState title="暂无玩家标记" description="对局结束或战绩中可随时记录大腿与避坑名单。" />
      ) : (
        <div className="space-y-2">
          {entries.map(([key, info]) => {
            const isDanger = info.tags.includes("避坑");
            const isAce = info.tags.includes("大腿");
            return (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--sg-divider)] bg-[var(--sg-glass-bg-soft)] px-3.5 py-2.5 text-[12.5px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {isDanger ? (
                    <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--sg-danger)]" />
                  ) : isAce ? (
                    <Star className="h-4 w-4 shrink-0 text-[var(--sg-success)]" />
                  ) : (
                    <Tag className="h-4 w-4 shrink-0 text-[var(--sg-blue)]" />
                  )}
                  <span className="truncate font-semibold text-[var(--sg-ink-0)]">{key}</span>
                  <span className="truncate text-[var(--sg-ink-1)]">{info.alias}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {info.tags.map((t) => (
                    <StatusPill
                      key={t}
                      tone={t === "避坑" ? "danger" : t === "大腿" ? "success" : "blue"}
                    >
                      {t}
                    </StatusPill>
                  ))}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`删除 ${key}`}
                    onClick={() =>
                      updateActiveAccount((acc) => {
                        const nextNotes = { ...acc.playerNotes };
                        delete nextNotes[key];
                        return { ...acc, playerNotes: nextNotes };
                      })
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
};

export const RecordsWorkspace = () => {
  const activeTab = useAppStore((s) => s.subTabs.records);
  const setPrimaryAndTab = useAppStore((s) => s.setPrimaryAndTab);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <SegmentedControl
          value={activeTab}
          onChange={(tab) => setPrimaryAndTab("records", tab)}
          options={[
            { value: "matches", label: "个人战绩" },
            { value: "squadArchive", label: "车队默契档案" },
            { value: "blacklist", label: "避坑名单" },
          ]}
        />
      </div>
      {activeTab === "matches" ? (
        <MatchHistoryPage />
      ) : activeTab === "squadArchive" ? (
        <SquadArchivePage />
      ) : (
        <BlacklistManagerPanel />
      )}
    </div>
  );
};
