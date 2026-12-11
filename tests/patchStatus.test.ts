import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { comparePatch, parsePatch, patchBadgeLabel, patchStatus } from "@/features/gamedata/patchStatus";

/**
 * 版本比较的不变量：必须按数字比，不能按字符串。
 * 16.10 比 16.9 新——字符串比较会得出反的结论，这正是「落后提醒」最容易错的地方。
 */
describe("补丁版本比较", () => {
  it("解析各种真实形态", () => {
    expect(parsePatch("16.23")).toEqual({ major: 16, minor: 23 });
    expect(parsePatch("16.23.1")).toEqual({ major: 16, minor: 23 });
    expect(parsePatch("16.23 (静态离线快照)")).toEqual({ major: 16, minor: 23 });
    expect(parsePatch("")).toBeNull();
    expect(parsePatch(null)).toBeNull();
  });

  it("16.10 比 16.9 新（字符串比较会错）", () => {
    expect(comparePatch("16.10", "16.9")).toBe("behind");
    expect(comparePatch("16.9", "16.10")).toBe("ahead");
  });

  it("主版本变化优先于次版本", () => {
    expect(comparePatch("17.0", "16.99")).toBe("behind");
  });

  it("缺失任一侧都判 unknown，不乱报警", () => {
    expect(comparePatch(null, "16.23")).toBe("unknown");
    expect(comparePatch("16.23", null)).toBe("unknown");
  });

  it("任意补丁对：比较结果与数值顺序一致（属性）", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 30 }),
        (a, b, c, d) => {
          const client = `${a}.${b}`;
          const data = `${c}.${d}`;
          const rel = comparePatch(client, data);
          const cmp = a !== c ? Math.sign(a - c) : Math.sign(b - d);
          if (cmp === 0) expect(rel).toBe("match");
          else if (cmp > 0) expect(rel).toBe("behind");
          else expect(rel).toBe("ahead");
        },
      ),
      { numRuns: 300 },
    );
  });

  it("落后时文案同时给出两个版本号", () => {
    const status = patchStatus("16.24", "16.23");
    expect(status.relation).toBe("behind");
    const label = patchBadgeLabel(status);
    expect(label).toContain("16.24");
    expect(label).toContain("16.23");
    expect(label).toContain("落后");
  });

  it("一致时文案不出现「落后」", () => {
    const label = patchBadgeLabel(patchStatus("16.23.1", "16.23"));
    expect(label).not.toContain("落后");
    expect(label).toContain("已匹配");
  });
});

/**
 * 回归：客户端「已启动但未登录」时 lockfile 是空的，不能因此提示「需要管理员重启」。
 * 真正的权限隔离只有一种证据：文件存在但读不了。
 */
describe("客户端可读性判定", () => {
  it("空文件 / 文件不存在 都不算权限问题", async () => {
    const fs = await import("node:fs");
    const discover = fs.readFileSync("src-tauri/src/game/discovery.rs", "utf8");
    // 只有 PermissionDenied 分支才返回 Denied
    expect(discover).toContain("std::io::ErrorKind::PermissionDenied");
    expect(discover).toContain("LockfileState::Denied");

    const game = fs.readFileSync("src-tauri/src/game/mod.rs", "utf8");
    // need_admin 只能由 Denied 推导，不能由「客户端在跑」推导
    expect(game).toContain("matches!(read_lockfile_state(&install_dir), LockfileState::Denied)");
  });

  it("前端不再调用「以管理员重启」；Rust 提示不再要求用户去点", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (fs.statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|tsx|rs)$/.test(entry)) files.push(full);
      }
    };
    ["src", "src-tauri/src"].forEach(walk);

    // 1) 前端不允许再出现这个调用（bridge 里的定义会因此变成死代码，被死导出预算盯上）
    const callers = files.filter(
      (f) => f.startsWith("src") && f.endsWith(".tsx") && fs.readFileSync(f, "utf8").includes("relaunchAsAdmin("),
    );
    expect(callers).toEqual([]);

    // 2) Rust 侧不能出现「请点击「管理员重启…」」这种要求用户操作的文案
    const nagging = files.filter(
      (f) => f.endsWith(".rs") && /请点击「[^」]*管理员/.test(fs.readFileSync(f, "utf8")),
    );
    expect(nagging).toEqual([]);
  });
});
