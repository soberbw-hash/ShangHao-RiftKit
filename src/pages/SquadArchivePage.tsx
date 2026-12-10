import { EmptyState, SectionCard, StatusPill } from "@/design-system/components";
import { useAppStore } from "@/stores/appStore";

/**
 * 开黑档案。
 *
 * 统计口径必须诚实：本地缓存只保存「本人」的行，无法据此推断与谁同队，
 * 因此这里不生成任何虚构的「共同对局」数据。真正的共同对局需要上号
 * 授权的语音房成员与对局会话关联，未接入时如实说明。
 */
export const SquadArchivePage = () => {
  const hostContext = useAppStore((s) => s.hostContext);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <SectionCard
        title="开黑档案"
        description="共同对局、好友组合胜率与语音房关联统计；数据来自授权后的上号会话。"
        headerAction={
          <StatusPill tone={hostContext.connected ? "success" : "neutral"}>
            {hostContext.connected ? `上号已连接 · ${hostContext.hostVersion}` : "上号未连接"}
          </StatusPill>
        }
      >
        <div className="flex min-h-[220px] items-center justify-center">
          <EmptyState
            title={hostContext.connected ? "等待会话数据" : "需要连接上号"}
            description={
              hostContext.connected
                ? "已连接到上号，但尚未收到授权的语音房与对局会话。开黑统计需要成员与对局两侧数据对齐后才会计入。"
                : "开黑档案依赖上号语音房的成员信息与对局会话关联。连接上号并授权后，这里会显示共同场次、组合胜率与常用英雄组合；未连接时不会生成任何推测数据。"
            }
          />
        </div>
      </SectionCard>
    </div>
  );
};
