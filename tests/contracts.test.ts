import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { FEATURE_REGISTRY } from "@/features/registry/featureRegistry";
import { PAGE_ROUTES } from "@/features/registry/pageRoutes";

/**
 * 契约测试：把原来写在 AGENTS.md / FEATURE_MATRIX.md / DESIGN_SYSTEM.md 里的约定
 * 变成会失败的断言。文档可以过时，测试不会。
 */

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (["node_modules", "dist", "target", "artifacts", ".git"].includes(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const sourceFiles = walk(join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
const sourceText = sourceFiles.map((f) => readFileSync(f, "utf8")).join("\n");

describe("功能注册表（替代 FEATURE_MATRIX.md）", () => {
  it("功能 id 唯一：重复 id 会让开关互相覆盖", () => {
    const ids = FEATURE_REGISTRY.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("每个功能的 pageId 都能落到一个真实页面（映射表覆盖全部页面 id）", () => {
    // PAGE_ROUTES 是 Record<NavPageId, ...>，缺项会被类型系统拦住；
    // 这里再确认「表里有的，功能也确实指得到」——两边不能各说一套。
    const orphans = FEATURE_REGISTRY.filter((f) => !(f.pageId in PAGE_ROUTES));
    expect(orphans.map((f) => `${f.id}->${f.pageId}`)).toEqual([]);
  });

  it("映射表至少覆盖注册表里出现过的所有页面 id", () => {
    const used = new Set(FEATURE_REGISTRY.map((f) => f.pageId));
    const missing = [...used].filter((p) => !(p in PAGE_ROUTES));
    expect(missing).toEqual([]);
  });

  it("验证等级只能是已知枚举，不允许「看着像完成」的含糊状态", () => {
    const allowed = new Set([
      "planned",
      "implemented-unverified",
      "verified-local",
      "verified-cn-live",
      "blocked",
      "excluded",
    ]);
    for (const f of FEATURE_REGISTRY) {
      expect(allowed.has(f.verification), `${f.id} 的验证等级非法：${f.verification}`).toBe(true);
    }
  });

  it("声明的验证等级不能高于实测：verified-cn-live 必须写明依据", () => {
    for (const f of FEATURE_REGISTRY.filter((x) => x.verification === "verified-cn-live")) {
      expect(f.complianceNote?.length ?? 0, `${f.id} 缺合规依据`).toBeGreaterThan(8);
    }
  });
});

describe("首次启动默认值（产品定义，改这里等于改产品承诺）", () => {
  it("默认开启：接受对局 / 查询队友 / 自动播报 / 自身标签 / 进对局唤醒", async () => {
    const { DEFAULT_ACCOUNT_CONFIG } = await import("@/stores/slices/automationSlice");
    const cfg = DEFAULT_ACCOUNT_CONFIG.prophetConfig;
    expect(cfg.autoAccept).toBe(true);
    expect(cfg.rankLookupEnabled).toBe(true);
    expect(cfg.autoSendLobbyMsg).toBe(true);
    expect(cfg.includeSelfHorse).toBe(true);
    expect(cfg.autoOpenOverview).toBe(true);
  });

  it("会替玩家做选择的，必须默认关闭", async () => {
    const { DEFAULT_ACCOUNT_CONFIG } = await import("@/stores/slices/automationSlice");
    const cfg = DEFAULT_ACCOUNT_CONFIG.prophetConfig;
    expect(cfg.autoPick).toBe(false);
    expect(cfg.autoBan).toBe(false);
    expect(cfg.aramAutoGrab).toBe(false);
    expect(cfg.autoApplyLoadout).toBe(false);
  });

  it("注册表里的自动接受功能与默认配置口径一致", () => {
    const accept = FEATURE_REGISTRY.find((f) => f.id === "auto.accept");
    expect(accept?.defaultEnabled).toBe(true);
    for (const id of ["auto.pickBan", "auto.aramGrab"]) {
      expect(FEATURE_REGISTRY.find((f) => f.id === id)?.defaultEnabled).toBe(false);
    }
  });
});

describe("AI 模型默认值（少让用户做选择）", () => {
  it("默认预设是 DeepSeek，且地址/模型都齐全", async () => {
    const { DEFAULT_AI_PRESET, AI_MODEL_PRESETS } = await import("@/features/ai/modelPresets");
    expect(DEFAULT_AI_PRESET.id).toBe("deepseek");
    expect(DEFAULT_AI_PRESET.endpoint.startsWith("https://api.deepseek.com")).toBe(true);
    expect(DEFAULT_AI_PRESET.model.length).toBeGreaterThan(0);
    // 所有远程预设必须 https；本地预设允许 http 回环
    for (const p of AI_MODEL_PRESETS) {
      if (p.needsKey) expect(p.endpoint.startsWith("https://")).toBe(true);
    }
    // 推荐零成本方案：智谱 GLM-4-Flash 免费版
    const glm = AI_MODEL_PRESETS.find((p) => p.id === "glm");
    expect(glm?.model).toBe("glm-4-flash");
    expect(glm?.endpoint).toBe("https://open.bigmodel.cn/api/paas/v4/chat/completions");
  });

  it("账号默认配置与 DeepSeek 预设保持一致（不会一个说 DeepSeek、一个填 Ollama）", async () => {
    const { DEFAULT_ACCOUNT_CONFIG } = await import("@/stores/slices/automationSlice");
    const { DEFAULT_AI_PRESET } = await import("@/features/ai/modelPresets");
    expect(DEFAULT_ACCOUNT_CONFIG.aiReview.endpoint).toBe(DEFAULT_AI_PRESET.endpoint);
    expect(DEFAULT_ACCOUNT_CONFIG.aiReview.model).toBe(DEFAULT_AI_PRESET.model);
  });
});

describe("设计 Token（替代 DESIGN_SYSTEM.md）", () => {
  const css = readFileSync(join(ROOT, "src/design-system/tokens.css"), "utf8");
  const declared = new Set([...css.matchAll(/--sg-[a-z0-9-]+(?=:)/g)].map((m) => m[0]));

  it("源码里用到的每个 --sg-* 变量都必须已在 tokens.css 声明", () => {
    const used = new Set([...sourceText.matchAll(/var\((--sg-[a-z0-9-]+)\)/g)].map((m) => m[1]));
    const missing = [...used].filter((v) => !declared.has(v));
    expect(missing).toEqual([]);
  });

  it("内联 hex 颜色只减不增（历史债务有账本）", () => {
    // 一次性把所有内联色换成 Token 会带来视觉回归风险，因此改成「棘轮」：
    // 每个文件的字面量数量都记在 scripts/color-debt.json 里，只能降不能升。
    // 新增文件如果写了 hex，会因为不在账本里而直接失败。
    const debt = JSON.parse(
      readFileSync(join(ROOT, "scripts/color-debt.json"), "utf8"),
    ) as Record<string, number>;

    const actual: Record<string, number> = {};
    for (const file of sourceFiles) {
      const rel = file.replace(ROOT, "").replace(/\\/g, "/").replace(/^\//, "");
      if (rel.includes("/data/") || rel.endsWith("engine.ts") || rel.endsWith("tokens.ts")) continue;
      const n = (readFileSync(file, "utf8").match(/#[0-9a-fA-F]{6}\b/g) ?? []).length;
      if (n > 0) actual[rel] = n;
    }

    const regressions = Object.entries(actual)
      .filter(([file, n]) => n > (debt[file] ?? 0))
      .map(([file, n]) => `${file}: ${debt[file] ?? 0} → ${n}`);

    expect(regressions, "内联颜色增加了，请改用 --sg-* Token").toEqual([]);
  });
});

describe("文档预算（替代「保持文档整洁」这类无法执行的要求）", () => {
  const tokenOf = (text: string) => {
    let cjk = 0;
    let other = 0;
    for (const ch of text) {
      if (/[\u3400-\u9fff\u3040-\u30ff\uff00-\uffef]/.test(ch)) cjk++;
      else other++;
    }
    return cjk + Math.ceil(other / 4);
  };

  it("活跃文档总 token 不超过预算（新增文字必须删掉等量的旧文字）", () => {
    const dir = join(ROOT, "docs");
    const files = readdirSync(dir).filter((n) => n.endsWith(".md"));
    const total = files.reduce((s, n) => s + tokenOf(readFileSync(join(dir, n), "utf8")), 0);
    const agents = tokenOf(readFileSync(join(ROOT, "AGENTS.md"), "utf8"));
    expect(total + agents).toBeLessThanOrEqual(12000);
  });

  it("AGENTS.md 只留红线，不承载可执行规范", () => {
    const agents = readFileSync(join(ROOT, "AGENTS.md"), "utf8");
    expect(tokenOf(agents)).toBeLessThanOrEqual(700);
    // 索引类内容已经由代码与测试承接，文档里不该再复述
    expect(agents).not.toMatch(/docs\/FEATURE_MATRIX\.md/);
    expect(agents).not.toMatch(/docs\/DESIGN_SYSTEM\.md/);
  });

  it("已被代码/测试承接的文档不得复活", () => {
    const gone = [
      "PROGRESS.md",
      "FEATURE_MATRIX.md",
      "DESIGN_SYSTEM.md",
      "IMPLEMENTATION_PLAN.md",
      "RESEARCH.md",
      "ACCEPTANCE.md",
    ];
    for (const name of gone) {
      expect(existsSync(join(ROOT, "docs", name)), `${name} 应已被测试/代码取代`).toBe(false);
    }
  });
});

describe("仓库卫生", () => {
  it("源码里不得出现明文密钥", () => {
    const patterns = [/sk-[A-Za-z0-9]{20,}/, /AIza[0-9A-Za-z_-]{20,}/, /-----BEGIN (?:RSA )?PRIVATE KEY-----/];
    for (const p of patterns) expect(sourceText).not.toMatch(p);
  });

  it("死导出数量不超过预算（只减不增）", () => {
    // 预算来自 scripts/dead-code.mjs --json 的实测值（本轮从 64 降到 28）；
    // 新增死代码会让这条失败，只能继续往下调
    const out = execFileSync(process.execPath, [join(ROOT, "scripts/dead-code.mjs"), "--json"], {
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
    const { deadCount } = JSON.parse(out) as { deadCount: number };
    expect(deadCount).toBeLessThanOrEqual(28);
  });

  it("作者赞赏二维码与 AGPL-3.0 开源署名保护不可被静默移除或篡改", () => {
    expect(existsSync(join(ROOT, "LICENSE"))).toBe(true);
    expect(existsSync(join(ROOT, "NOTICE"))).toBe(true);
    expect(readFileSync(join(ROOT, "LICENSE"), "utf8")).toContain("GNU AFFERO GENERAL PUBLIC LICENSE");

    const qrPath = join(ROOT, "public/sponsor-qr.jpg");
    expect(existsSync(qrPath)).toBe(true);
    const qrHash = createHash("sha256").update(readFileSync(qrPath)).digest("hex").toUpperCase();
    expect(qrHash).toBe("B7635202E541317983D1A96EB386B9CED34C9D4EB44E4E6EA2CBBFD174A9C45A");

    const aboutSource = readFileSync(join(ROOT, "src/pages/AboutUpdatePage.tsx"), "utf8");
    expect(aboutSource).toContain("SPONSOR_QR_ASSET");
    expect(aboutSource).toContain("/sponsor-qr.jpg");
    expect(aboutSource).toContain("请作者喝一瓶红药水");
  });

  it("全英雄克制/搭档/出装为真实来源统计，不存在大面积占位或 AP 出 AD 装错配", async () => {
    const { CHAMPIONS_DB } = await import("@/data/knowledgeBase");
    const names = new Set(CHAMPIONS_DB.map((c) => c.name));
    const counterGroups = new Map<string, number>();
    const synergyGroups = new Map<string, number>();

    for (const champ of CHAMPIONS_DB) {
      const ck = JSON.stringify(champ.counters);
      const sk = JSON.stringify(champ.synergies);
      counterGroups.set(ck, (counterGroups.get(ck) ?? 0) + 1);
      synergyGroups.set(sk, (synergyGroups.get(sk) ?? 0) + 1);

      for (const ref of [...champ.counters, ...champ.synergies]) {
        expect(names.has(ref), `${champ.name} 引用了未知英雄 ${ref}`).toBe(true);
      }
      if (champ.damageType === "AP") {
        expect(champ.recommendedBuilds.core, `${champ.name} AP 错配 AD 装`).not.toContain("星蚀");
        expect(champ.recommendedBuilds.core, `${champ.name} AP 错配 AD 装`).not.toContain("三相之力");
      }
    }
    expect(Math.max(...counterGroups.values())).toBeLessThanOrEqual(8);
    expect(Math.max(...synergyGroups.values())).toBeLessThanOrEqual(8);
  });
});
