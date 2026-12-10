import { useState } from "react";
import { Copy, MessageSquare, Send, Trash2 } from "lucide-react";
import { Button, Input, SectionCard } from "@/design-system/components";
import { desktopBridge } from "@/services/bridge";
import { getActiveAccount, useAppStore } from "@/stores/appStore";

export const AutomationPage = () => {
  const account = useAppStore(getActiveAccount);
  const updateActiveAccount = useAppStore((s) => s.updateActiveAccount);
  const pushToast = useAppStore((s) => s.pushToast);

  const [newMessage, setNewMessage] = useState("");

  return (
    <div className="space-y-4">
      <SectionCard
        title="快捷消息模板"
        description="选人阶段一键发送到队内聊天；大厅外会自动复制到剪贴板"
      >
        <div className="mb-3 flex gap-2">
          <Input
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="新增一条友好沟通短语..."
          />
          <Button
            variant="primary"
            onClick={() => {
              if (!newMessage.trim()) return;
              updateActiveAccount((a) => ({
                ...a,
                quickMessages: [newMessage.trim(), ...a.quickMessages],
              }));
              setNewMessage("");
              pushToast({ tone: "success", title: "已保存快捷消息模板" });
            }}
          >
            添加模板
          </Button>
        </div>
        <div className="space-y-2">
          {account.quickMessages.map((msg, idx) => (
            <div
              key={`${msg}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--sg-fill-1)] px-2.5 py-1.5"
            >
              <div className="flex min-w-0 items-center gap-1.5 text-[12px]">
                <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--sg-blue)]" />
                <span className="truncate" title={msg}>{msg}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="primary"
                  title="发送到选人聊天"
                  aria-label="发送"
                  onClick={() => {
                    void (async () => {
                      const res = await desktopBridge.sendLcuLobbyChat([msg]);
                      pushToast({
                        tone: res.ok ? "success" : "warning",
                        title: res.ok ? "已发送到选人聊天" : "发送未成功",
                        detail: res.ok ? undefined : res.message,
                      });
                    })();
                  }}
                >
                  <Send className="h-3 w-3" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title="复制"
                  aria-label="复制"
                  onClick={() => {
                    void navigator.clipboard?.writeText(msg);
                    pushToast({ tone: "info", title: "已复制话术" });
                  }}
                >
                  <Copy className="h-3 w-3" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title="删除"
                  aria-label="删除"
                  onClick={() =>
                    updateActiveAccount((a) => ({
                      ...a,
                      quickMessages: a.quickMessages.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
