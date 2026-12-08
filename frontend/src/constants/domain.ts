export const FIELD_LABELS: Record<string, string> = {
  productType: "印刷品",
  purpose: "使用场景",
  quantity: "数量",
  size: "成品尺寸",
  pages: "页数",
  orientation: "版式方向",
  paper: "纸张/材料",
  printing: "印刷颜色",
  finishing: "表面工艺",
  binding: "装订/后道",
  deadline: "交期",
  budget: "预算偏好",
};

export const DIMENSION_LABELS: Record<string, string> = {
  finishedSize: "成品尺寸",
  expandedSize: "展开尺寸",
  dieCutSize: "刀模尺寸",
  packageSize: "包装三维尺寸",
  packageInnerSize: "包装内尺寸",
  packageOuterSize: "包装外尺寸",
};

// Status label maps — keep audit phrasing (export) and user phrasing (review) distinct.
export const ORDER_STATUS_LABELS: Record<string, string> = {
  draft: "草稿",
  collecting: "编辑中",
  ready_for_review: "待审核",
  confirmed: "已确认",
  handoff_ready: "交接就绪",
  quote_draft: "询价草稿",
  quote_received: "已收报价",
  cancelled: "已取消",
  archived: "已归档",
};

export const QUOTE_STATUS_LABELS: Record<string, string> = {
  awaiting_human_confirmation: "待人工确认",
  confirmed: "已确认，待提交",
  cancelled: "已取消",
  stale: "已失效",
  submitted: "已提交",
  failed: "提交失败",
};

export const ESTIMATE_STATUS_LABELS: Record<string, string> = {
  ready: "示例估算",
  partial: "部分费用可算",
  blocked: "待补充计价依据",
};

export const REVIEW_FIELD_STATUS_LABELS: Record<string, string> = {
  missing: "未填写",
  pending_confirmation: "待确认",
  confirmed: "已确认",
  observed: "已填写",
  inferred: "待确认",
  filled: "已填写",
  stale: "需重新核对",
};

export const EXPORT_DOCUMENT_STATUS_LABELS: Record<string, string> = {
  blocked: "需求整理中，禁止作为生产交接单导出",
  stale: "已失效，请重新生成",
  draft: "未确认草稿",
  confirmed: "已本地确认",
  unconfirmed: "未确认",
};

export const EXPORT_FIELD_STATUS_LABELS: Record<string, string> = {
  missing: "待补充",
  pending_confirmation: "候选待核对",
  confirmed: "已核对",
  filled: "已填写",
  observed: "已填写",
  inferred: "推断待核对",
  stale: "已失效",
};

export const EXPORT_FILE_STATUS_LABELS: Record<string, string> = {
  pending_delivery: "文件待交付",
  stale: "检查已过期",
  checked: "已完成基础检查",
  needs_review: "需核对",
};

export const EXPORT_CHECK_STATUS_LABELS: Record<string, string> = {
  ok: "通过",
  warn: "需关注",
  error: "未通过",
  info: "信息",
  unknown: "未确认",
};

export const OVERVIEW_FIELDS = ["productType", "quantity", "purpose", "deadline", "budget"] as const;

export const DEFAULT_DRAFT_FIELDS: { specs: string[]; process: string[] } = {
  specs: ["size", "pages", "orientation"],
  process: ["paper", "printing", "finishing", "binding"],
};

export const PRODUCT_DRAFT_FIELDS: Record<string, { specs: string[]; process: string[] }> = {
  宣传册: { specs: ["size", "orientation"], process: ["paper", "printing", "finishing"] },
  画册: { specs: ["size", "orientation"], process: ["paper", "printing", "finishing"] },
  单页: { specs: ["size", "orientation"], process: ["paper", "printing", "finishing"] },
  折页: { specs: ["size", "orientation"], process: ["paper", "printing", "finishing", "binding"] },
  名片: { specs: ["size", "orientation"], process: ["paper", "printing", "finishing"] },
  PVC卡: { specs: ["size"], process: ["printing", "finishing", "binding"] },
  吊牌: { specs: ["size"], process: ["paper", "printing", "finishing", "binding"] },
  联单: { specs: ["size", "orientation"], process: ["paper", "printing", "finishing"] },
  信封封套: { specs: [], process: ["paper", "printing", "finishing", "binding"] },
  标签: { specs: ["size"], process: ["printing", "finishing", "binding"] },
  包装盒: { specs: [], process: ["paper", "printing", "finishing", "binding"] },
  手提袋: { specs: [], process: ["printing", "finishing", "binding"] },
  纸杯: { specs: [], process: ["printing", "finishing", "binding"] },
  海报: { specs: ["size"], process: ["printing", "finishing", "binding"] },
  喷画: { specs: ["size"], process: ["printing", "finishing", "binding"] },
  PVC: { specs: ["size"], process: ["printing", "finishing", "binding"] },
};

export const TOOL_LABELS: Record<string, [string, string]> = {
  validate_order: ["校验订单", "检查缺失字段与风险"],
  recommend_processes: ["推荐工艺", "比较效果、成本、交期"],
  estimate_price: ["估算费用", "生成非正式价格区间"],
  prepare_handoff: ["生成交接单", "按目标平台整理字段"],
  request_supplier_quote: ["准备询价", "生成待人工确认的询价请求"],
  match_supplier_capability: ["匹配供应商", "检查平台能力与待确认项"],
  explain_print_term: ["解释印刷", "理解纸张、出血与装订"],
};

export const TOOL_CODES: Record<string, string> = {
  validate_order: "CK",
  recommend_processes: "RF",
  estimate_price: "PR",
  prepare_handoff: "HO",
  request_supplier_quote: "QT",
  match_supplier_capability: "CP",
  explain_print_term: "KB",
  preflight_file: "PF",
};

export const TOOL_DISPLAY_LABELS: Record<string, [string, string]> = {
  ...TOOL_LABELS,
  preflight_file: ["文件预检", "检查文件类型、大小与本地印前解析线索"],
  propose_order_patch: ["提取订单字段", "从对话或文档生成待确认订单补丁"],
};

export const CATEGORY_EXAMPLES: Record<string, string> = {
  "名片/卡片": "做一批名片",
  单张: "做一批单页",
  "标签/不干胶": "做一批不干胶标签",
  书籍画册: "做一本画册",
  广告物料: "做一张海报",
  包装周边: "做一批包装盒",
  办公用品: "做一批联单",
  家居日常: "我想做家居印刷品",
  动漫文创: "我想做动漫文创印刷品",
  季节产品: "我想做季节产品",
  "现货/样品": "我想先看现货或样品",
};

export const STORAGE_KEYS = {
  session: "printops_session",
  orderHistory: "printops_order_history",
  specPresets: "printops_spec_presets",
  layout: "printops_layout",
  sidebar: "printops_sidebar",
  theme: "printops_theme",
  reviewDrafts: "printops_review_drafts_v1",
} as const;

export const LAYOUT_DEFAULTS = {
  sidebarW: 256,
  orderW: 348,
  orderCollapsed: false,
  composerH: 44,
} as const;

export const SIDEBAR_RANGE: readonly [number, number] = [224, 340];
export const ORDER_RANGE: readonly [number, number] = [310, 480];
export const COMPOSER_RANGE: readonly [number, number] = [44, 280];
export const DESKTOP_MIN_WIDTH = 1051;

export const VIEW_TITLES: Record<"intake" | "compare" | "review", string> = {
  intake: "把想法说出来",
  compare: "比较效果与成本",
  review: "把每一项核对清楚",
};

export const STARTER_EXAMPLES = [
  {
    title: "门店宣传单",
    subtitle: "把活动信息发出去",
    text: "门店开业要发给路人，想做500张宣传单，下周内要用。",
  },
  {
    title: "展会名片",
    subtitle: "让客户记住你",
    text: "参加展会想做500张名片，希望简单正式，下周要用。",
  },
  {
    title: "产品宣传册",
    subtitle: "介绍内容与服务",
    text: "给客户介绍产品，想做200本宣传册，希望方便翻阅，下个月用。",
  },
] as const;

export const STEP_LABELS: Record<string, string> = {
  run: "运行周期",
  perceive: "需求感知",
  memory: "更新记忆",
  clarify: "品类澄清",
  plan: "模型规划",
  planner: "模型规划",
  tool: "调用工具",
  tool_result: "工具回执",
  validate: "订单校验",
  recommend: "工艺推荐",
  estimate: "费用估算",
  preflight: "文件预检",
  handoff: "交接整理",
  quote: "询价准备",
};

export function hasValue(value: unknown): boolean {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

export function fmtMs(ms: number | null | undefined): string {
  const num = Number(ms);
  if (!Number.isFinite(num) || num < 0) return "";
  if (num < 1000) return `${Math.round(num)}ms`;
  return `${(num / 1000).toFixed(num < 10000 ? 1 : 0)}s`;
}
