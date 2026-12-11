/**
 * 把一段长说明压成能放得下的短句。
 *
 * 规则（由「奈德丽技能说明显示成半句话」反推出来）：
 * 1. 能整段放下就整段放（≤ hardMax）
 * 2. 放不下时，优先在 softMax~hardMax 之间找**句末**标点（。！？）收尾
 * 3. 找不到句末，就退到逗号/分号并在末尾补「…」——不能留一个孤零零的「，」
 * 4. 完全没有标点才硬切，同样补「…」
 *
 * 完整原文由调用方放进 title，鼠标悬停可看。
 */
const SENTENCE_END = ["。", "！", "？"];
const CLAUSE_END = ["，", "；", "、"];

export function briefText(text: string, softMax = 46, hardMax = 68): string {
  const chars = [...text.trim()];
  if (chars.length <= hardMax) return chars.join("");

  const head = chars.slice(0, hardMax).join("");

  // 1) softMax 之后最近的句末标点：读起来是完整一句
  for (const mark of SENTENCE_END) {
    const idx = head.indexOf(mark, softMax - 1);
    if (idx >= 0) return head.slice(0, idx + 1);
  }

  // 2) 没有句末：取 softMax 之后最近的逗号/分号，去掉标点后补省略号
  let clause = -1;
  for (const mark of CLAUSE_END) {
    const idx = head.indexOf(mark, softMax - 1);
    if (idx >= 0 && (clause < 0 || idx < clause)) clause = idx;
  }
  if (clause >= 0) return `${head.slice(0, clause)}…`;

  // 3) 再退到空格/右括号处；实在没有才硬切
  const soft = Math.max(head.lastIndexOf(" "), head.lastIndexOf("）"), head.lastIndexOf("】"));
  if (soft >= softMax * 0.5) return `${head.slice(0, soft + 1).trimEnd()}…`;

  return `${chars.slice(0, softMax).join("")}…`;
}
