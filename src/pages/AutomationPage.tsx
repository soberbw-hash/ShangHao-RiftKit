import { useState } from "react";
import { Copy, MessageSquare, Send } from "lucide-react";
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
              className="flex items-center justify-between gap-3 rounded-[12px] bg-[var(--sg-fill-1)] px-3.5 py-2"
            >
              <div className="flex items-center gap-2 text-[13px]">
                <MessageSquare className="h-3.5 w-3.5 text-[var(--sg-blue)]" />
                <span>{msg}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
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
                  <Send className="h-3 w-3" /> 发送
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    void navigator.clipboard?.writeText(msg);
                    pushToast({ tone: "info", title: "已复制话术" });
                  }}
                >
                  <Copy className="h-3 w-3" /> 复制
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    updateActiveAccount((a) => ({
                      ...a,
                      quickMessages: a.quickMessages.filter((_, i) => i !== idx),
                    }))
                  }
                >
                  删除
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};
