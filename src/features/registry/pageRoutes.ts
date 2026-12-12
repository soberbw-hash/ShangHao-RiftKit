import type { NavPageId } from "@/features/registry/featureRegistry";
import type { PrimaryNavId, RecordsTabId, GuidesTabId, SettingsTabId } from "@/stores/appStore";

/**
 * 页面 id → 一级导航 + 二级标签的唯一映射表。
 *
 * 原来这段是 uiSlice 里一条 30 行的 if/else 链：新增页面要记得改分支、
 * 忘了改就会「点了没反应」，而且没有任何检查能发现。
 * 现在它是一张表：类型上要求覆盖每一个 NavPageId，测试里校验每个功能指向的页面都存在。
 */
interface PageRoute {
  primary: PrimaryNavId;
  records?: RecordsTabId;
  guides?: GuidesTabId;
  settings?: SettingsTabId;
}

/**
 * 二级标签的合法取值集合。
 *
 * 用 Record<…, true> 而不是数组：以后给 GuidesTabId 加了新标签却忘了登记，
 * 这里会直接类型报错。之前「海斗数据」就是因为名单里漏了一项，
 * 点标签完全没反应——这类 bug 靠肉眼审查很难发现。
 */
export const GUIDES_TAB_SET: Record<GuidesTabId, true> = {
  heroes: true,
  items: true,
  runes: true,
  augments: true,
};

export const PAGE_ROUTES: Record<NavPageId, PageRoute> = {
  prophet: { primary: "prophet" },
  autoRules: { primary: "autoRules" },
  automation: { primary: "autoRules" },
  matches: { primary: "records", records: "matches" },
  players: { primary: "records", records: "players" },
  analysis: { primary: "records", records: "analysis" },
  squad: { primary: "records", records: "squad" },
  squadArchive: { primary: "records", records: "squad" },
  // 旧链接兼容：AI 复盘已并入单局详情
  aiCoach: { primary: "records", records: "matches" },
  guides: { primary: "library", guides: "heroes" },
  specialModes: { primary: "library", guides: "augments" },
  collection: { primary: "library", guides: "heroes" },
  hostLink: { primary: "settings", settings: "host" },
  tools: { primary: "settings", settings: "data" },
  personalization: { primary: "settings", settings: "general" },
  featureManager: { primary: "settings", settings: "general" },
  settings: { primary: "settings", settings: "general" },
  about: { primary: "settings", settings: "about" },
  funTraining: { primary: "prophet" },
};
