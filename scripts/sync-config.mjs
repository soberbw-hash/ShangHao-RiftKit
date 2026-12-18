/**
 * 数据同步统一版本解析：优先环境变量，未指定时自动查各来源最新版本。
 * 供同步脚本与数据版本检查脚本共用，避免把补丁号写死在代码里。
 */
async function getJson(url, timeoutMs = 12000) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ShangHaoRiftKit data-sync" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

export async function resolveSyncVersions() {
  const out = {
    ddragon: process.env.DDRAGON_VER || null,
    patch: null,
    cdragonPatch: process.env.CDRAGON_PATCH || null,
    opggPatch: null,
    errors: [],
  };

  if (!out.ddragon) {
    try {
      const versions = await getJson("https://ddragon.leagueoflegends.com/api/versions.json");
      out.ddragon = Array.isArray(versions) && versions[0] ? versions[0] : "16.24.1";
    } catch (e) {
      out.ddragon = "16.24.1";
      out.errors.push(`Data Dragon 版本查询失败：${String(e).slice(0, 80)}`);
    }
  }
  out.patch = out.ddragon.split(".").slice(0, 2).join(".");
  if (!out.cdragonPatch) out.cdragonPatch = out.patch;

  try {
    const meta = await getJson("https://lol-api-champion.op.gg/api/kr/champions/ranked?tier=emerald_plus");
    out.opggPatch = meta?.meta?.version ?? out.patch;
  } catch (e) {
    out.opggPatch = null;
    out.errors.push(`OP.GG 版本查询失败：${String(e).slice(0, 80)}`);
  }

  return out;
}
