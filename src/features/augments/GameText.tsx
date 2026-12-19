// 仅渲染文本片段，不解释外部 HTML。
const cue =
  /(魔法伤害|法术强度|法强|技能急速|物理伤害|攻击力|攻击特效|暴击伤害|暴击|生命值|护盾|治疗|减速|眩晕|冷却|[0-9]+(?:[.][0-9]+)?%)/g;

/** 把海克斯 / 装备说明里的关键词按类型着色，独立成轻量模块，避免首页为了一个文本高亮加载整套配装弹窗。 */
export function GameText({ text }: { text: string }) {
  return (
    <>
      {text.split(cue).map((part, i) => {
        if (i % 2 === 0) return part;
        const tag = /魔法|法强|法术|急速|冷却/.test(part)
          ? "magic"
          : /生命|护盾|治疗/.test(part)
            ? "health"
            : /攻击|暴击|物理/.test(part)
              ? "attack"
              : "effect";
        return (
          <span key={i} className={"rk-text-" + tag}>
            {part}
          </span>
        );
      })}
    </>
  );
}
