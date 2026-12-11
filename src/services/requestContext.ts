/**
 * 异步结果的「上下文指纹」。
 *
 * 任何跨账号/跨局的异步请求，返回时都要拿它再比一次：不一致就丢弃结果。
 * 这里是纯函数，便于用属性测试验证「不同上下文必然得出不同指纹」——
 * 早期版本用 `${puuid}|${gen}|${lobby}` 拼接，一旦 lobby 里出现分隔符
 * 就可能和另一组 (puuid, gen) 撞成同一个字符串，静默放行过期结果。
 */

interface AsyncContext {
  puuid?: string | null;
  sessionGeneration?: number | null;
  lobbySessionId?: string | null;
}

/**
 * 用 JSON 序列化而不是分隔符拼接：字段边界由引号与逗号保证，
 * 任意字符串内容都不会与另一组字段混淆。
 */
export function contextFingerprint(ctx: AsyncContext): string {
  return JSON.stringify([
    ctx.puuid ?? "",
    ctx.sessionGeneration ?? 0,
    ctx.lobbySessionId ?? "",
  ]);
}

/** 从 store 状态里取指纹（只依赖这三个字段，避免整棵树参与比较） */
export function fingerprintOf(state: {
  clientStatus: {
    puuid?: string | null;
    sessionGeneration?: number | null;
    lobbySessionId?: string | null;
  };
}): string {
  return contextFingerprint(state.clientStatus);
}

/** 异步结果是否仍然属于发起时的上下文 */
export function isSameContext(before: string, after: string): boolean {
  return before === after;
}
