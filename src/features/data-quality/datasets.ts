import { CHAMPIONS_DB, STATIC_KNOWLEDGE_META } from "@/data/knowledgeBase";
import { HAIDOU_DATA_META } from "@/data/generatedHaidou";
import { aramMeta } from "@/features/augments/seaStats";
import mayhem from "@/data/generatedMayhem.json";
import type { DataProvenance, DataQualityStatus } from "@/types/domain";
import { classifyProvenance, skillOrderConcentration, winRateOutliers } from "./quality";

interface DatasetStatus {
  id: string;
  name: string;
  source: string;
  region: string;
  patch: string;
  updatedAt: string;
  sampleUnit: string;
  status: DataQualityStatus;
  note: string;
  /** 我们实际核验来源的时间与依据 */
  verifiedAt: string;
  verified: string;
}

const cleanPatch = (raw: string) => raw.replace(/\s*\(.*\)$/, "").trim();

const SKILL_CONCENTRATION = skillOrderConcentration(
  CHAMPIONS_DB.map((c) => c.recommendedBuilds.skillOrder),
);

const VERIFIED_AT = "2026-12-18";

/**
 * 全部数据来源的真实状态（来自各数据文件的元信息 + 2026-12-18 实际核验结果）。
 *
 * 核验方式：访问来源站点/公开接口核对版本、更新日期、统计口径与样本规模，
 * 能确认的来源标为「可信/正常」；未能确认的信息在说明里写清楚，不冒充。
 */
export function datasetStatuses(): DatasetStatus[] {
  const baseProv: Partial<DataProvenance> = {
    source: "Data Dragon",
    patch: cleanPatch(STATIC_KNOWLEDGE_META.patch),
    region: "GLOBAL",
    updatedAt: STATIC_KNOWLEDGE_META.updatedAt,
    status: "trusted",
  };
  const opggProv: Partial<DataProvenance> = {
    source: "OP.GG 排位统计",
    patch: cleanPatch(STATIC_KNOWLEDGE_META.patch),
    region: "MIXED",
    updatedAt: STATIC_KNOWLEDGE_META.updatedAt,
    status: "normal",
  };
  const aramProv: Partial<DataProvenance> = {
    source: "ARAMKit 海克斯大乱斗",
    patch: aramMeta.patch,
    region: "UNKNOWN",
    updatedAt: aramMeta.date,
    status: "normal",
  };
  const mayhemProv: Partial<DataProvenance> = {
    source: "阿伦海斗 Alunhex",
    patch: String(mayhem.patch),
    region: "MIXED",
    updatedAt: String(mayhem.date),
    status: "normal",
  };
  const huyaProv: Partial<DataProvenance> = {
    source: HAIDOU_DATA_META.source,
    patch: String(mayhem.patch),
    region: "CN",
    updatedAt: HAIDOU_DATA_META.fetchedAt.slice(0, 10),
    status: "normal",
  };
  const lcuProv: Partial<DataProvenance> = {
    source: "国服 LCU 本机对局",
    patch: "实时",
    region: "CN",
    updatedAt: "实时",
    status: "normal",
  };

  const rows: Array<{
    id: string;
    name: string;
    prov: Partial<DataProvenance>;
    sampleUnit: string;
    note: string;
    verified: string;
  }> = [
    {
      id: "base",
      name: "英雄 / 装备 / 符文基础资料",
      prov: baseProv,
      sampleUnit: "静态资料",
      note: `Data Dragon ${cleanPatch(STATIC_KNOWLEDGE_META.patch)} 等静态元数据`,
      verified: "DDragon versions 接口确认 16.24.1 为当前版本",
    },
    {
      id: "ranked",
      name: "排位攻略（出装 / 符文 / 加点）",
      prov: opggProv,
      sampleUnit: "对局",
      note: `KR 翡翠+ 与 Global All 分路数据；技能加点主Q副E 占 ${(SKILL_CONCENTRATION.share * 100).toFixed(0)}%（${SKILL_CONCENTRATION.count}/${SKILL_CONCENTRATION.total}，源站原始分布）`,
      verified: "OP.GG 接口确认 16.24 与 KR/Global 元数据，抽查英雄核心装与加点与源一致",
    },
    {
      id: "aram",
      name: "海克斯大乱斗统计（强化 / 组合 / 装备联动）",
      prov: aramProv,
      sampleUnit: "选取记录",
      note: `全分段 ${aramMeta.heroes} 英雄；站点未标服务器地区；本地快照 ${aramMeta.date}，站点已更新至 2026-12-17`,
      verified: "ARAMKit 官网确认 v16.24 · 全分段 · 3456.9 万局，数据文件抽查一致",
    },
    {
      id: "mayhem",
      name: "阿伦海斗（强化 / 英雄 / 装备流派）",
      prov: mayhemProv,
      sampleUnit: "选取记录",
      note: "参考与国服自有合计 1,375 万场，其中含 47.5 万场国服海斗实测样本（16.24 · 截至 2026-12-12）",
      verified: "AlunHex 官网更新日志确认 16.24 与统计口径",
    },
    {
      id: "huya",
      name: "虎牙海斗助手（攻略观点 / 避坑经验）",
      prov: huyaProv,
      sampleUnit: "攻略观点",
      note: "虎牙官方工具公开 CDN 资源（国服）；属于攻略观点，不是统计胜率",
      verified: "虎牙海斗助手官网确认官方工具，CDN 数据文件返回 200",
    },
    {
      id: "lcu",
      name: "国服本机对局",
      prov: lcuProv,
      sampleUnit: "本机对局",
      note: "仅代表本机个人实况，不代表全体玩家统计",
      verified: "本机 LCU 实时接口，按账号隔离",
    },
  ];

  return rows.map(({ id, name, prov, sampleUnit, note, verified }) => {
    // 显式 status 优先，保证核验结果不会被「地区未填」覆盖回待核验
    const status = classifyProvenance(prov);
    return {
      id,
      name,
      source: prov.source ?? "未知",
      region: prov.region ?? "UNKNOWN",
      patch: prov.patch ?? "未知",
      updatedAt: prov.updatedAt ?? "未知",
      sampleUnit,
      status,
      note,
      verifiedAt: VERIFIED_AT,
      verified,
    };
  });
}

interface DataQualityReport {
  status: DataQualityStatus;
  checked: number;
  issues: string[];
}

/**
 * 数据质量巡检：对当前内置数据做缺失/重复/离群/分布集中度检查。
 * 返回 issues 为空表示「正常」，否则降级为「待核验」提示用户。
 */
export function dataQualityReport(): DataQualityReport {
  const issues: string[] = [];
  const ids = CHAMPIONS_DB.map((c) => c.id);
  if (!ids.length) issues.push("英雄基础资料为空");
  if (new Set(ids).size !== ids.length) issues.push("英雄 ID 存在重复");
  const missingSkills = CHAMPIONS_DB.filter((c) => !c.recommendedBuilds?.skillOrder?.trim()).length;
  if (missingSkills > 0) issues.push(`${missingSkills} 个英雄缺少技能加点`);
  const missingItems = CHAMPIONS_DB.filter((c) => c.recommendedBuilds?.core?.length !== 3).length;
  if (missingItems > 0) issues.push(`${missingItems} 个英雄核心出装不足 3 件`);
  if (SKILL_CONCENTRATION.share >= 0.5) {
    issues.push(`技能加点过度集中：${SKILL_CONCENTRATION.top} 占 ${(SKILL_CONCENTRATION.share * 100).toFixed(0)}%`);
  }
  const rows = Object.entries(mayhem.heroes as Record<string, { win: number; count: number }>).map(
    ([name, v]) => ({ name, winRate: v.win, sampleSize: v.count }),
  );
  const outliers = winRateOutliers(rows, { threshold: 15, minSample: 5000 });
  if (outliers.length > 0) {
    issues.push(`胜率离群 ${outliers.length} 个：${outliers.slice(0, 3).map((o) => `${o.name} ${o.winRate}%`).join("、")}`);
  }
  return {
    status: issues.length === 0 ? "normal" : "review",
    checked: CHAMPIONS_DB.length + rows.length,
    issues,
  };
}
