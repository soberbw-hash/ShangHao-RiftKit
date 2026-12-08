import type { ClientPhase, FeatureRuntimeState, VerificationLevel } from "@/types/domain";

export type FeatureCategoryId = "common" | "assistant" | "extensions" | "system";

export type NavPageId =
  | "overview"
  | "prophet"
  | "matches"
  | "automation"
  | "guides"
  | "specialModes"
  | "tools"
  | "performance"
  | "personalization"
  | "collection"
  | "aiCoach"
  | "funTraining"
  | "squadArchive"
  | "hostLink"
  | "featureManager"
  | "settings"
  | "about";

export interface FeatureDefinition {
  id: string;
  pageId: NavPageId;
  category: FeatureCategoryId;
  name: string;
  aliases: string[];
  shortDescription: string;
  whatItDoes: string;
  purpose: string;
  triggerTiming: string;
  applicableConditions: string;
  requiresNetwork: boolean;
  requiresGameClient: boolean;
  requiresHost: boolean;
  permissionScope: string;
  resourceCost: "极低" | "低" | "中" | "按需";
  modifiesGameOrSystem: string;
  disableRecovery: string;
  defaultEnabled: boolean;
  requiresConfirmationToEnable?: boolean;
  sharedDependencies: string[];
  applicablePhases?: ClientPhase[];
  verification: VerificationLevel;
  complianceNote: string;
  hasConfigDrawer?: boolean;
}

export const FEATURE_REGISTRY: readonly FeatureDefinition[] = [
  {
    id: "overview.clientMonitor",
    pageId: "overview",
    category: "common",
    name: "召唤师信号",
    aliases: ["连接", "状态机", "LCU", "大区"],
    shortDescription: "自动识别当前大区、账号与对局状态",
    whatItDoes: "感知客户端登录、大厅、选人与对局阶段。",
    purpose: "实时同步客户端状态。",
    triggerTiming: "软件运行后自动检测客户端。",
    applicableConditions: "启动英雄联盟客户端后自动连接。",
    requiresNetwork: false,
    requiresGameClient: true,
    requiresHost: false,
    permissionScope: "本地只读进程",
    resourceCost: "极低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后停止检测。",
    defaultEnabled: true,
    sharedDependencies: ["client-bus"],
    verification: "verified-local",
    complianceNote: "仅只读客户端状态。",
  },
  {
    id: "prophet.panel",
    pageId: "prophet",
    category: "common",
    name: "战局洞察",
    aliases: ["战局洞察", "对局分析", "马匹评级", "红蓝方", "开黑识别"],
    shortDescription: "选人时展示双方近期战绩、段位与评分评级",
    whatItDoes: "汇总近期 KDA、胜率、常用英雄与车队标识。",
    purpose: "快速了解队友与对手近期状态。",
    triggerTiming: "进入选人或加载阶段自动拉取，支持手动刷新。",
    applicableConditions: "选人/对局阶段可用，匿名队友单独保留匿名。",
    requiresNetwork: false,
    requiresGameClient: true,
    requiresHost: false,
    permissionScope: "公开可见战绩",
    resourceCost: "低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后清空当前对局列表。",
    defaultEnabled: true,
    sharedDependencies: ["client-bus", "scoring-engine"],
    applicablePhases: ["champ-select", "loading", "in-game", "post-game"],
    verification: "verified-local",
    complianceNote: "仅展示公开资料。",
    hasConfigDrawer: true,
  },
  {
    id: "prophet.shareSummary",
    pageId: "prophet",
    category: "common",
    name: "战局简报卡",
    aliases: ["分享", "复制摘要", "战绩卡片"],
    shortDescription: "一键生成并复制对局评分摘要",
    whatItDoes: "将对局评分整理成简洁文本卡片。",
    purpose: "方便发送给队友交流阵容与近期表现。",
    triggerTiming: "点击「复制摘要」按钮时生成。",
    applicableConditions: "存在对局数据时可用。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "剪贴板写入",
    resourceCost: "极低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后隐藏分享按钮。",
    defaultEnabled: false,
    sharedDependencies: ["scoring-engine"],
    verification: "verified-local",
    complianceNote: "仅手动点击时复制。",
  },
  {
    id: "matches.center",
    pageId: "matches",
    category: "common",
    name: "战绩档案",
    aliases: ["战绩查询", "记分板", "画像", "导出"],
    shortDescription: "查询历史战绩、出装详情、玩家备注与导出",
    whatItDoes: "支持按玩家与大区检索，查看每局装备、符文与评分。",
    purpose: "随时回顾近期对局明细。",
    triggerTiming: "随时可查，对局结束后自动收录。",
    applicableConditions: "未启动游戏时可查看本地已缓存对局。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "本地数据库",
    resourceCost: "低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后保留本地历史记录。",
    defaultEnabled: true,
    sharedDependencies: ["scoring-engine", "sqlite-store"],
    verification: "verified-local",
    complianceNote: "仅读取本地缓存及公开战绩。",
  },
  {
    id: "auto.matchNotify",
    pageId: "automation",
    category: "assistant",
    name: "秒排提醒",
    aliases: ["ReadyCheck", "提醒", "声音提示"],
    shortDescription: "排到对局或对局结算时桌面弹窗提醒",
    whatItDoes: "在匹配成功、轮到选人与结算时发送系统通知。",
    purpose: "切屏休息时不错过准备确认。",
    triggerTiming: "排到对局、选人或对局结束时触发。",
    applicableConditions: "游戏客户端运行中。",
    requiresNetwork: false,
    requiresGameClient: true,
    requiresHost: false,
    permissionScope: "系统通知",
    resourceCost: "极低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后取消桌面提醒。",
    defaultEnabled: true,
    sharedDependencies: ["client-bus"],
    applicablePhases: ["matchmaking", "ready-check", "champ-select", "post-game"],
    verification: "verified-local",
    complianceNote: "仅作桌面提示。",
  },
  {
    id: "auto.presets",
    pageId: "automation",
    category: "assistant",
    name: "BP 策略预设",
    aliases: ["选人预设", "Ban预设", "符文记忆", "快捷消息"],
    shortDescription: "按分路配置首选、备选、Ban 位与快捷话术",
    whatItDoes: "设置常用英雄与禁用列表，队友已亮英雄时自动避让。",
    purpose: "加快选人节奏，避免误 Ban 队友。",
    triggerTiming: "进入选人阶段自动生效，随时可修改。",
    applicableConditions: "可离线编辑，选人阶段关联客户端。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "本地配置",
    resourceCost: "极低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后保留配置。",
    defaultEnabled: true,
    sharedDependencies: ["sqlite-store"],
    verification: "verified-local",
    complianceNote: "优先避让队友预选。",
    hasConfigDrawer: true,
  },
  {
    id: "auto.candidateActions",
    pageId: "automation",
    category: "assistant",
    name: "准备阶段辅助",
    aliases: ["自动接受", "自动选禁", "自动配置符文"],
    shortDescription: "匹配自动接受与选人确认辅助（默认关闭）",
    whatItDoes: "通过客户端标准接口完成准备确认，可随时关闭。",
    purpose: "减少等待期间的重复点击。",
    triggerTiming: "匹配就绪或选人确认倒计时阶段。",
    applicableConditions: "需手动开启开关后生效。",
    requiresNetwork: false,
    requiresGameClient: true,
    requiresHost: false,
    permissionScope: "客户端会话确认",
    resourceCost: "极低",
    modifiesGameOrSystem: "仅控制对局准备状态",
    disableRecovery: "关闭后立即取消待执行动作。",
    defaultEnabled: false,
    requiresConfirmationToEnable: true,
    sharedDependencies: ["client-bus"],
    applicablePhases: ["ready-check", "champ-select"],
    verification: "blocked",
    complianceNote: "关闭开关后立即停止自动确认。",
    hasConfigDrawer: true,
  },
  {
    id: "guides.encyclopedia",
    pageId: "guides",
    category: "assistant",
    name: "出装宝典",
    aliases: ["出装", "符文", "克制", "装备合成"],
    shortDescription: "查询英雄技能、推荐出装路径、符文与克制搭档",
    whatItDoes: "提供英雄图鉴、出装图标路径、装备属性与基石符文查询。",
    purpose: "赛前快速查阅出装思路与克制关系。",
    triggerTiming: "随时打开查阅。",
    applicableConditions: "离线即可直接浏览。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "本地图鉴库",
    resourceCost: "极低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后保留个人出装备忘。",
    defaultEnabled: true,
    sharedDependencies: ["sqlite-store"],
    verification: "verified-local",
    complianceNote: "支持保存个人出装备注。",
  },
  {
    id: "modes.special",
    pageId: "specialModes",
    category: "assistant",
    name: "乱斗实验室",
    aliases: ["大乱斗", "海克斯", "斗魂", "无限火力", "ARAM"],
    shortDescription: "海克斯/斗魂强化图鉴与大乱斗英雄增减伤数据",
    whatItDoes: "按棱彩/金色/银色检索强化效果，查看大乱斗平衡修正。",
    purpose: "了解娱乐模式强化定位与英雄数值改动。",
    triggerTiming: "随时打开查阅与收藏。",
    applicableConditions: "离线可用。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "本地读取与收藏",
    resourceCost: "极低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后保留个人强化收藏。",
    defaultEnabled: true,
    sharedDependencies: ["sqlite-store"],
    verification: "verified-local",
    complianceNote: "静态图鉴与强化收藏。",
  },
  {
    id: "tools.utilities",
    pageId: "tools",
    category: "assistant",
    name: "键位保险箱",
    aliases: ["启动器", "按键备份", "好友提醒", "置顶小窗"],
    shortDescription: "自动识别游戏目录，一键备份/恢复按键与设置",
    whatItDoes: "支持手动指定安装目录、快速诊断以及多存档备份。",
    purpose: "换号或重装时保留个人按键习惯。",
    triggerTiming: "手动点击探测或备份时执行。",
    applicableConditions: "本机 Windows 环境。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "游戏配置目录读写",
    resourceCost: "极低",
    modifiesGameOrSystem: "仅在点击恢复时还原按键配置",
    disableRecovery: "恢复前会自动保留原存档快照。",
    defaultEnabled: true,
    sharedDependencies: ["sqlite-store"],
    verification: "verified-local",
    complianceNote: "不会修改主程序以外文件。",
  },
  {
    id: "perf.monitor",
    pageId: "performance",
    category: "extensions",
    name: "性能仪表盘",
    aliases: ["CPU", "内存", "延迟", "FPS", "卡顿"],
    shortDescription: "查看 CPU、物理内存、游戏进程占用与当前电源方案",
    whatItDoes: "读取系统实时负载与 Windows 电源计划。",
    purpose: "排查后台高占用与电源降频导致的卡顿。",
    triggerTiming: "开启后查看页面或点击「立即采样」时更新。",
    applicableConditions: "本机 Windows 环境。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "系统只读采样",
    resourceCost: "低",
    modifiesGameOrSystem: "只读监控，不改动系统",
    disableRecovery: "关闭后停止采集采样。",
    defaultEnabled: false,
    sharedDependencies: ["perf-sampler"],
    verification: "verified-local",
    complianceNote: "仅统计本地硬件与电源信息。",
  },
  {
    id: "perf.reversibleOpt",
    pageId: "performance",
    category: "extensions",
    name: "极速模式切换",
    aliases: ["电源方案", "游戏模式", "优化回滚"],
    shortDescription: "一键切换高性能电源计划，支持一键还原",
    whatItDoes: "切换前自动保存原电源 GUID，可随时一键恢复或退出自动还原。",
    purpose: "减少游戏过程中的电源节能降频。",
    triggerTiming: "点击「应用高性能电源方案」时执行。",
    applicableConditions: "需开启开关并确认执行。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "Windows 电源方案",
    resourceCost: "极低",
    modifiesGameOrSystem: "临时切换为高性能电源计划",
    disableRecovery: "关闭开关或退出软件自动恢复原电源方案。",
    defaultEnabled: false,
    requiresConfirmationToEnable: true,
    sharedDependencies: ["perf-sampler", "sqlite-store"],
    verification: "verified-local",
    complianceNote: "可随时一键还原原始设置。",
  },
  {
    id: "theme.personalization",
    pageId: "personalization",
    category: "extensions",
    name: "视觉定制",
    aliases: ["主题", "透明度", "强调色", "娱乐称号"],
    shortDescription: "自定义助手主题色与毛玻璃透明度",
    whatItDoes: "调整浅色/夜航深色主题、强调色与磨砂透明度。",
    purpose: "定制顺眼的个人桌面风格。",
    triggerTiming: "修改后即时生效。",
    applicableConditions: "仅作用于助手窗口本身。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "本地界面设置",
    resourceCost: "按需",
    modifiesGameOrSystem: "不影响游戏客户端",
    disableRecovery: "支持一键恢复默认冰蓝主题。",
    defaultEnabled: false,
    sharedDependencies: [],
    verification: "verified-local",
    complianceNote: "仅调整助手外观。",
  },
  {
    id: "collection.news",
    pageId: "collection",
    category: "extensions",
    name: "藏品与速递",
    aliases: ["皮肤", "周免", "公告", "LPL", "赛事"],
    shortDescription: "浏览英雄皮肤收藏、心愿单与周免资讯",
    whatItDoes: "记录喜欢的皮肤系列，查看周免与更新动态。",
    purpose: "方便查阅收藏皮肤与近期公告。",
    triggerTiming: "随时查看。",
    applicableConditions: "本地心愿单离线可用。",
    requiresNetwork: true,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "公开资讯只读",
    resourceCost: "极低",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后停止拉取资讯。",
    defaultEnabled: false,
    sharedDependencies: ["sqlite-store"],
    verification: "verified-local",
    complianceNote: "仅管理本地皮肤心愿单。",
  },
  {
    id: "ai.coach",
    pageId: "aiCoach",
    category: "extensions",
    name: "AI 战术复盘",
    aliases: ["复盘", "训练计划", "Ollama", "OpenAI"],
    shortDescription: "接入大模型或本地 Ollama 生成单局复盘与改进建议",
    whatItDoes: "根据单局 KDA、补刀与出装生成结构化复盘分析。",
    purpose: "快速定位对线、发育与出装改进点。",
    triggerTiming: "点击「生成复盘」时运行。",
    applicableConditions: "需配置本地 Ollama 或自有 API Key。",
    requiresNetwork: true,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "加密存储 API Key",
    resourceCost: "按需",
    modifiesGameOrSystem: "不修改游戏设置",
    disableRecovery: "关闭后停止分析请求。",
    defaultEnabled: false,
    requiresConfirmationToEnable: true,
    sharedDependencies: ["sqlite-store"],
    verification: "verified-local",
    complianceNote: "API Key 加密存放在系统凭据区。",
    hasConfigDrawer: true,
  },
  {
    id: "fun.training",
    pageId: "funTraining",
    category: "extensions",
    name: "惩戒试炼场",
    aliases: ["转盘", "BP", "猜谜", "补刀训练", "惩戒反应", "走A"],
    shortDescription: "随机英雄转盘、惩戒反应测试与 BP 模拟",
    whatItDoes: "排队时轻松测试惩戒毫秒反应、随机选人或练习 BP。",
    purpose: "排队间隙练习反应与找乐子。",
    triggerTiming: "打开页面随时游玩。",
    applicableConditions: "离线独立运行。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "本地记录",
    resourceCost: "低",
    modifiesGameOrSystem: "不影响正式对局",
    disableRecovery: "关闭后清空当前训练计时。",
    defaultEnabled: false,
    sharedDependencies: ["sqlite-store"],
    verification: "verified-local",
    complianceNote: "独立趣味小工具。",
  },
  {
    id: "squad.archive",
    pageId: "squadArchive",
    category: "extensions",
    name: "五黑荣誉簿",
    aliases: ["战报", "默契", "宿主联动", "ASR对齐", "手机视图"],
    shortDescription: "记录开黑战绩、好友默契与高光回顾",
    whatItDoes: "汇总双排/多排开黑历史与胜率表现。",
    purpose: "留存与好友的开黑战绩回忆。",
    triggerTiming: "随时查看或生成战报。",
    applicableConditions: "支持独立使用。",
    requiresNetwork: false,
    requiresGameClient: false,
    requiresHost: false,
    permissionScope: "本地战绩档案",
    resourceCost: "低",
    modifiesGameOrSystem: "不修改任何外部文件",
    disableRecovery: "关闭后保留历史档案。",
    defaultEnabled: true,
    sharedDependencies: ["sqlite-store", "host-bridge"],
    verification: "verified-local",
    complianceNote: "本地开黑记录归档。",
  },
];

export function resolveFeatureRuntimeState(
  feature: FeatureDefinition,
  enabled: boolean,
  clientPhase: ClientPhase,
  hostConnected: boolean,
  hasError?: boolean,
): FeatureRuntimeState {
  if (hasError) return "error";
  if (!enabled) return "disabled";
  if (feature.requiresHost && !hostConnected) return "unavailable";
  if (feature.requiresGameClient) {
    if (clientPhase === "not-installed") return "unavailable";
    if (clientPhase === "stopped" || clientPhase === "launching") return "waiting-client";
    if (clientPhase === "login") return "waiting-login";
    if (
      feature.applicablePhases &&
      feature.applicablePhases.length > 0 &&
      !feature.applicablePhases.includes(clientPhase)
    ) {
      return "waiting-phase";
    }
    return "running";
  }
  return "running";
}

export function runtimeStateLabel(state: FeatureRuntimeState): {
  text: string;
  tone: "neutral" | "blue" | "success" | "warning" | "danger";
} {
  switch (state) {
    case "disabled":
      return { text: "已关闭", tone: "neutral" };
    case "enabled":
      return { text: "已启用", tone: "blue" };
    case "waiting-client":
      return { text: "待机 · 等游戏启动", tone: "neutral" };
    case "waiting-login":
      return { text: "待机 · 等登录", tone: "neutral" };
    case "waiting-phase":
      return { text: "待机 · 等进对局", tone: "blue" };
    case "running":
      return { text: "已就绪", tone: "success" };
    case "paused":
      return { text: "已暂停", tone: "neutral" };
    case "unavailable":
      return { text: "待识别游戏目录", tone: "neutral" };
    case "permission-denied":
      return { text: "未获授权", tone: "danger" };
    case "incompatible":
      return { text: "版本不兼容", tone: "danger" };
    case "error":
      return { text: "异常", tone: "danger" };
  }
}
