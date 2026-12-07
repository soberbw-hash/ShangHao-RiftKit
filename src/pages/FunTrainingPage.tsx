import { useEffect, useRef, useState } from "react";
import { Dices, HelpCircle, Swords, Target } from "lucide-react";
import { Button, SectionCard, SegmentedControl, StatusPill } from "@/design-system/components";
import { CompactFeatureControl } from "@/components/FeatureToggleRow";
import { CHAMPIONS_DB } from "@/data/knowledgeBase";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";

export const FunTrainingPage = () => {
  const [tab, setTab] = useState<"wheel" | "smite" | "quiz" | "bp">("wheel");
  const [wheelChamp, setWheelChamp] = useState(CHAMPIONS_DB[0]);

  // 独立惩戒反应训练状态（完全本地模拟，绝不向游戏发任何按键）
  const [smiteState, setSmiteState] = useState<"idle" | "dropping" | "success" | "early">("idle");
  const [dragonHp, setDragonHp] = useState(2400);
  const [smiteDamage] = useState(1200);
  const [reactionHistory, setReactionHistory] = useState<number[]>([]);
  const timerRef = useRef<number | null>(null);
  const readyAtRef = useRef<number>(0);

  // 技能/背景猜谜
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState<string>("");

  // BP 模拟
  const [bluePicks, setBluePicks] = useState<string[]>(["阿狸", "盲僧"]);
  const [redBans, setRedBans] = useState<string[]>(["金克丝", "锤石"]);

  const fFun = FEATURE_REGISTRY.find((f) => f.id === "fun.training")!;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const spinWheel = () => {
    const idx = Math.floor(Math.random() * CHAMPIONS_DB.length);
    setWheelChamp(CHAMPIONS_DB[idx]);
  };

  const startSmiteDrill = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    setDragonHp(2600);
    setSmiteState("dropping");
    readyAtRef.current = 0;

    timerRef.current = window.setInterval(() => {
      setDragonHp((hp) => {
        const drop = 45 + Math.floor(Math.random() * 145);
        const next = Math.max(0, hp - drop);
        if (next <= smiteDamage && readyAtRef.current === 0) {
          readyAtRef.current = performance.now();
        }
        if (next === 0 && timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
          setSmiteState("early");
        }
        return next;
      });
    }, 80);
  };

  const triggerSmite = () => {
    if (smiteState !== "dropping") return;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (dragonHp <= smiteDamage && dragonHp > 0) {
      const ms = Math.round(performance.now() - readyAtRef.current);
      setReactionHistory((prev) => [ms, ...prev].slice(0, 8));
      setSmiteState("success");
    } else {
      setSmiteState("early");
    }
  };

  const quizTarget = CHAMPIONS_DB[quizIdx % CHAMPIONS_DB.length];

  return (
    <div className="space-y-3">
      <SectionCard
        title="娱乐互动与独立反应训练场"
        description="所有小游戏与训练完全在助手内独立模拟，不向正式对局发送任何键盘/鼠标输入。"
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: "wheel", label: "随机转盘" },
                { value: "smite", label: "惩戒反应" },
                { value: "quiz", label: "技能猜谜" },
                { value: "bp", label: "BP 模拟" },
              ]}
            />
            <CompactFeatureControl feature={fFun} />
          </div>
        }
      />

      {tab === "wheel" ? (
        <SectionCard title="随机英雄 / 分路娱乐转盘">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-5">
            <div>
              <div className="text-[12px] text-[var(--sg-ink-2)]">本次抽中英雄</div>
              <div className="mt-1 text-[22px] font-bold text-[var(--sg-blue-deep)]">
                {wheelChamp.name} · {wheelChamp.title}
              </div>
              <div className="mt-1 text-[12px] text-[var(--sg-ink-1)]">
                推荐位置：{wheelChamp.roles.join(" / ")} · 核心思路：{wheelChamp.recommendedBuilds.core.join(" + ")}
              </div>
            </div>
            <Button variant="primary" onClick={spinWheel}>
              <Dices className="h-4 w-4" /> 随机摇一个
            </Button>
          </div>
        </SectionCard>
      ) : null}

      {tab === "smite" ? (
        <SectionCard
          title="独立惩戒斩杀反应训练（目标血量 ≤ 1200 时按下惩戒）"
          description="纯客户端外练习反应速度，绝不与正式游戏进程交互。"
        >
          <div className="space-y-3 rounded-[16px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-4">
            <div className="flex items-center justify-between text-[13px]">
              <span>模拟史诗野怪当前生命值</span>
              <span className="tabular-nums text-[20px] font-bold text-[var(--sg-danger)]">
                {dragonHp} / 2600（惩戒线 1200）
              </span>
            </div>
            <div className="h-4 w-full overflow-hidden rounded-full bg-black/10">
              <div
                className="h-full bg-[linear-gradient(90deg,#ef4444,#f59e0b)] transition-all duration-75"
                style={{ width: `${(dragonHp / 2600) * 100}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={startSmiteDrill}>
                开始 / 重置演练
              </Button>
              <Button variant="primary" disabled={smiteState !== "dropping"} onClick={triggerSmite}>
                <Target className="h-4 w-4" /> 立即惩戒 (1200 真伤)
              </Button>
              {smiteState === "success" ? (
                <StatusPill tone="success">成功拿下！最近一次反应：{reactionHistory[0]} ms</StatusPill>
              ) : smiteState === "early" ? (
                <StatusPill tone="danger">未踩中 1~1200 斩杀区间（过早或被抢）</StatusPill>
              ) : null}
            </div>
            {reactionHistory.length > 0 ? (
              <div className="text-[12px] text-[var(--sg-ink-2)]">
                最近记录（ms）：{reactionHistory.join(" · ")}
              </div>
            ) : null}
          </div>
        </SectionCard>
      ) : null}

      {tab === "quiz" ? (
        <SectionCard title="英雄技能与定位猜谜">
          <div className="space-y-3">
            <div className="rounded-[14px] border border-[var(--sg-glass-stroke)] bg-[var(--sg-glass-bg-soft)] p-4 text-[13px]">
              <div className="flex items-center gap-2 font-semibold text-[var(--sg-blue-deep)]">
                <HelpCircle className="h-4 w-4" /> 线索：终极技能 [R] — {quizTarget.spells[4]?.name}
              </div>
              <p className="mt-1.5 text-[var(--sg-ink-1)]">{quizTarget.spells[4]?.summary}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {CHAMPIONS_DB.slice(0, 6).map((c) => (
                <Button
                  key={c.id}
                  variant="secondary"
                  onClick={() => {
                    if (c.id === quizTarget.id) {
                      setQuizFeedback(`回答正确！正是「${c.name} · ${c.title}」`);
                      setQuizIdx((i) => i + 1);
                    } else {
                      setQuizFeedback(`不对哦，${c.name} 的 R 不是这个效果，再试试`);
                    }
                  }}
                >
                  {c.name}
                </Button>
              ))}
            </div>
            {quizFeedback ? <StatusPill tone="blue">{quizFeedback}</StatusPill> : null}
          </div>
        </SectionCard>
      ) : null}

      {tab === "bp" ? (
        <SectionCard title="BP 禁用与阵容搭配模拟白板">
          <div className="grid gap-3 md:grid-cols-2 text-[13px]">
            <div className="rounded-[14px] border border-[var(--sg-blue)]/35 bg-[var(--sg-blue-soft)] p-3.5">
              <div className="flex items-center gap-2 font-semibold text-[var(--sg-blue-deep)]">
                <Swords className="h-4 w-4" /> 蓝方已选阵容
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {bluePicks.map((p) => <StatusPill key={p} tone="blue">{p}</StatusPill>)}
              </div>
            </div>
            <div className="rounded-[14px] border border-[var(--sg-danger)]/35 bg-[var(--sg-danger-soft)] p-3.5">
              <div className="font-semibold text-[var(--sg-danger)]">红方已禁用池</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {redBans.map((p) => <StatusPill key={p} tone="danger">{p}</StatusPill>)}
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {CHAMPIONS_DB.map((c) => (
              <Button
                key={c.id}
                size="sm"
                variant="secondary"
                onClick={() =>
                  setBluePicks((prev) =>
                    prev.includes(c.name) ? prev.filter((x) => x !== c.name) : [...prev.slice(0, 4), c.name],
                  )
                }
              >
                加入/移除蓝方：{c.name}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setRedBans(["亚索", "劫"])}>
              重置禁用示例
            </Button>
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
};
