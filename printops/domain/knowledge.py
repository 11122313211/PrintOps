"""Product taxonomy and parameter knowledge for the print-order agent.

The catalog is intentionally provider-neutral.  It is based on the public
product families visible in 盛大印刷's product navigation and common print
shop terminology; supplier adapters can map these fields later.
"""

from __future__ import annotations

import json
from copy import deepcopy
from datetime import date, timedelta
from pathlib import Path
from typing import Any


OFFICIAL_NAV_CATEGORIES = [
    "名片/卡片", "单张", "标签/不干胶", "书籍画册", "广告物料", "包装周边",
    "办公用品", "家居日常", "动漫文创", "季节产品", "现货/样品",
]
CATALOG_SOURCE = "https://www.sd2000.com/"

# Keep the knowledge revision independent from the application release.  An
# order response carries this manifest so a later rule/catalog change can be
# traced without storing or exposing any model credentials.
KNOWLEDGE_VERSION = "2026.11.21"
KNOWLEDGE_MANIFEST: dict[str, Any] = {
    "version": KNOWLEDGE_VERSION,
    "schemaVersion": "1.0",
    "lastReviewed": "2026-11-21",
    "reviewCadenceDays": 90,
    "nextReviewAt": "2027-02-19",
    "sources": [
        {
            "id": "sd2000-navigation",
            "title": "盛大印刷公开产品导航",
            "url": CATALOG_SOURCE,
            "scope": "仅品类导航参考：只引用其公开分类结构与品类命名，不代表页面展示的任何价格、产能或交期",
        },
        {
            "id": "common-print-practice",
            "title": "通用印刷术语与工艺经验",
            "scope": "参数提问、风险提示和方案解释",
        },
        {
            "id": "pricing-model-sample",
            "title": "示例价格参数表",
            "scope": "estimate_price 的量级参考（对应 rate card 来源 industry-standard-flow-2026-10）；基数为按通用工艺流程人工构造的示例数据，不构成任何供应商实价",
        },
        {
            "id": "sd2000-listed-2026-11-21",
            "title": "盛大印刷公开挂牌参考价实测记录",
            "url": CATALOG_SOURCE,
            "scope": "参考版市场参考价标定来源（对应 rate card 来源 sd2000-listed-2026-11-21）：产品详情页未登录挂牌价实测，覆盖名片/PVC展板/宣传单/不干胶/骑马订画册/卡盒六品类数量阶梯、工艺轴与口径实验；公开挂牌参考价非成交价、非供应商授权报价，证据与逐条口径见 docs/plan/sd2000-price-probe-2026-11-21.md",
        },
    ],
    "dimensionDefinitions": {
        "size": {"label": "成品尺寸", "kind": "finished_2d", "unit": "mm", "requiresConfirmation": True},
        "expandedSize": {"label": "展开尺寸", "kind": "expanded_2d", "unit": "mm", "requiresConfirmation": True},
        "dieCutSize": {"label": "刀模尺寸", "kind": "die_cut_2d", "unit": "mm", "requiresConfirmation": True},
        "packageSize": {"label": "包装三维尺寸", "kind": "package_3d", "unit": "mm", "requiresConfirmation": True},
    },
    "printModes": {
        "合版": {
            "label": "合版印刷",
            "description": "多家订单拼在同一块版上印刷，起印量低、单价低；颜色与其他订单共用版面，存在轻微批次色差，不能指定专色。",
            "suitableFor": "名片、单页、折页等对颜色一致性要求不极端的常规物料",
        },
        "专版": {
            "label": "专版印刷",
            "description": "为这份订单单独制版开机，颜色可控、可上专色和特殊工艺，但版费与开机费高、交期更长、起印量更高。",
            "suitableFor": "画册、包装盒、品牌色敏感或大数量订单",
        },
    },
    "riskPolicy": {
        "requiresHumanConfirmation": [
            "成品/展开/刀模尺寸关系",
            "包装三维结构",
            "供应商能力、报价和交期",
            "食品接触与材料合规",
        ],
        "disclaimer": "知识库用于订单前置分流和解释，不能替代供应商确认或专业印前检查。",
    },
}

# TD-09: Traceable industry risk rules surfaced by validate_order().
INDUSTRY_RISK_RULES: tuple[dict[str, str], ...] = (
    {
        "id": "folding_creasing_cracking",
        "title": "折页压痕线与深色实底折痕爆裂风险",
        "sourceRef": "common-print-practice",
        "message": "高克重纸张（≥200g/白卡纸）或满版深色实底折页在折叠处易出现爆裂露白，建议先压痕再折页并考虑覆膜保护。",
        "suggestion": "包心折/三折内页建议预留 1~2mm 避让；高克重或深色满版请向印厂确认压痕线工艺与覆膜防爆裂。",
    },
    {
        "id": "spot_color_trapping",
        "title": "专色/烫印通道与套印线宽风险",
        "sourceRef": "common-print-practice",
        "message": "专色或金属烫印工艺需单独制版/设专色通道，细线条与反白小字容易出现套印露白或糊版。",
        "suggestion": "请核对 Pantone 专色号、独立专色通道命名、叠印/陷印（trapping）及烫印最小线宽。",
    },
)

# Review cadence for the knowledge base itself.  The manifest records when the
# knowledge was last human-reviewed; ``knowledge_review_status`` turns that
# static record into an injectable, testable freshness state.  Version checks
# elsewhere compare reported strings for strict equality (see agent's plan-meta
# normalization); staleness here is a schedule, so it is derived from dates.
REVIEW_CADENCE_DAYS = 90
REVIEW_OVERDUE_GRACE_DAYS = 30
from printops.runtime.paths import DEFAULT_RATE_CARD as RATE_CARD_PATH

# Compatibility facade; all monetary parameters live in a versioned JSON card.
# Read directly from the versioned JSON file so this foundational catalog stays
# decoupled from pricing_engine (fan-out = 0). Full schema validation happens in
# pricing_engine.load_rate_card() and scripts/knowledge_review.py.
PRICE_MODEL: dict[str, Any] = json.loads(RATE_CARD_PATH.read_text(encoding="utf-8"))
PRICE_MODEL_VERSION = PRICE_MODEL["version"]


def _rate_card_expiry(today: date, rate_card_loader: Any = None) -> dict[str, Any]:
    """Read the active rate card's validity window without raising.

    Any read/parse/field error degrades to ``status="unknown"`` so freshness
    reporting never blocks on a malformed file; structural card problems are
    the knowledge review CLI's job, not this accessor's.
    """
    info: dict[str, Any] = {"path": RATE_CARD_PATH.name, "version": None,
                            "effectiveFrom": None, "expiresAt": None,
                            "daysUntilExpiry": None, "status": "unknown"}
    try:
        card = (rate_card_loader() if callable(rate_card_loader)
                else json.loads(RATE_CARD_PATH.read_text(encoding="utf-8")))
        expires_at = date.fromisoformat(str(card["expiresAt"]))
    except (OSError, ValueError, KeyError, TypeError):
        return info
    info.update({
        "version": str(card.get("version") or "") or None,
        "effectiveFrom": str(card.get("effectiveFrom") or "") or None,
        "expiresAt": expires_at.isoformat(),
        "daysUntilExpiry": (expires_at - today).days,
        "status": "tracked",
    })
    return info


def knowledge_review_status(today: date | None = None, *, rate_card_loader: Any = None) -> dict[str, Any]:
    """Return the review freshness of the knowledge base and active rate card.

    ``status`` is "ok" while ``today`` is earlier than
    ``lastReviewed + reviewCadenceDays`` (90 days), "due" once that cadence is
    reached, and "overdue" after ``REVIEW_OVERDUE_GRACE_DAYS`` (30) extra days
    beyond the cadence, so a missed review escalates instead of resting at
    "due" indefinitely.  ``today`` is injectable for deterministic tests; a
    ``today`` before ``lastReviewed`` (clock skew) simply counts as "ok".
    ``nextReviewAt`` is derived from ``lastReviewed + cadence`` and the
    manifest's declared value is returned alongside so the review CLI can flag
    drift between the two.  The ``rateCard`` block reports the days remaining
    before the card's ``expiresAt``; a missing or unreadable rate card file
    degrades to ``status="unknown"`` instead of raising.
    """
    today = today or date.today()
    cadence = int(KNOWLEDGE_MANIFEST.get("reviewCadenceDays") or REVIEW_CADENCE_DAYS)
    last_reviewed = date.fromisoformat(str(KNOWLEDGE_MANIFEST["lastReviewed"]))
    derived_next = last_reviewed + timedelta(days=cadence)
    days_since = (today - last_reviewed).days
    if days_since < cadence:
        status = "ok"
    elif days_since < cadence + REVIEW_OVERDUE_GRACE_DAYS:
        status = "due"
    else:
        status = "overdue"
    return {
        "today": today.isoformat(),
        "knowledgeVersion": KNOWLEDGE_VERSION,
        "lastReviewed": last_reviewed.isoformat(),
        "reviewCadenceDays": cadence,
        "nextReviewAt": derived_next.isoformat(),
        "declaredNextReviewAt": str(KNOWLEDGE_MANIFEST.get("nextReviewAt") or ""),
        "status": status,
        "daysSinceReview": days_since,
        "rateCard": _rate_card_expiry(today, rate_card_loader=rate_card_loader),
    }


PRODUCT_CATALOG: dict[str, dict[str, Any]] = {
    "宣传册": {
        "category": "书籍画册",
        "aliases": ["宣传册", "产品册", "手册", "说明书", "目录册"],
        "summary": "多页阅读型物料，装订方式和页数会直接影响报价与交期。",
        "parameters": [
            {"key": "pages", "label": "页数", "required": True, "question": "内页一共多少页？", "hint": "按成品页数填写，通常以 4 页为一个装订增量。"},
            {"key": "binding", "label": "装订方式", "required": True, "question": "希望骑马钉、胶装，还是其他装订？", "hint": "少页数优先骑马钉，页数较多可考虑胶装。"},
            {"key": "coverPaper", "label": "封面用纸", "required": False, "question": "封面是否需要比内页更厚？", "hint": "封面常用高克重纸或覆膜提升耐用性。"},
        ],
        "defaultBinding": "骑马钉",
        "recommendation": "先确认页数和装订，再比较纸张克重与封面后道。",
    },
    "画册": {
        "category": "书籍画册",
        "aliases": ["画册", "企业画册", "品牌画册"],
        "summary": "强调图片与品牌呈现的多页印刷品，纸张、色彩和装订是核心决策。",
        "parameters": [
            {"key": "pages", "label": "页数", "required": True, "question": "画册一共多少页？", "hint": "页数决定装订工艺、纸张用量和交期。"},
            {"key": "binding", "label": "装订方式", "required": True, "question": "希望骑马钉、胶装还是锁线胶装？", "hint": "页数较多或需要长期翻阅时再考虑胶装/锁线。"},
            {"key": "coverPaper", "label": "封面用纸", "required": False, "question": "封面要不要加厚或覆膜？", "hint": "封面加厚、哑膜能提升耐磨和触感。"},
        ],
        "defaultBinding": "胶装",
        "recommendation": "先确认页数、装订和图片色彩要求，再选择铜版纸或特种纸。",
    },
    "单页": {
        "category": "单张",
        "aliases": ["单页", "传单", "宣传单", "DM单"],
        "summary": "单张传播物料，重点是成品尺寸、双面印刷、纸张克重和是否需要折叠。",
        "parameters": [
            {"key": "folding", "label": "折叠方式", "required": False, "question": "单页需要折叠吗？", "hint": "如果需要折叠，应改按折页品类确认折法。"},
            {"key": "bleed", "label": "出血", "required": False, "question": "文件是否已预留出血？", "hint": "常规四边各 3mm，文字和 Logo 需留安全边。"},
        ],
        "defaultBinding": "无需装订",
        "recommendation": "数量较大时优先比较纸张克重与印刷面数，避免不必要的复杂后道。",
    },
    "折页": {
        "category": "单张",
        "aliases": ["折页", "三折页", "二折页", "风琴折", "折页单"],
        "summary": "经过压痕和折叠的单张物料，折法、成品尺寸与展开尺寸必须同时确认。",
        "parameters": [
            {"key": "folding", "label": "折页方式", "required": True, "question": "需要二折、三折、风琴折还是其他折法？", "hint": "折页方式决定展开尺寸、压痕位置和文件页序。"},
            {"key": "bleed", "label": "出血", "required": False, "question": "文件是否已按折页展开尺寸预留出血？", "hint": "折页文件要同时标注成品尺寸和展开尺寸。"},
        ],
        "defaultBinding": "压痕 / 折页",
        "recommendation": "先确认折法和展开尺寸，再选择纸张克重，避免折痕爆裂。",
    },
    "名片": {
        "category": "名片/卡片",
        "aliases": ["名片", "个人名片", "企业名片", "卡片"],
        "summary": "小尺寸高频商务物料，核心是成品尺寸、单双面、纸张厚度和圆角/特殊工艺。",
        # The generic paper field is what chat and the planner fill; mirror it
        # into this profile parameter so the visible "名片材质" field agrees.
        "paperSpec": "cardStock",
        "parameters": [
            {"key": "cardStock", "label": "名片材质", "required": False, "question": "想用铜版纸、白卡纸还是特种纸？", "hint": "常见名片会用 250g-350g 卡纸；特殊纸需先打样。"},
            {"key": "cardCorners", "label": "圆角", "required": False, "question": "需要圆角吗？", "hint": "圆角属于额外模切/后道，需在文件和报价中标注。"},
        ],
        "defaultBinding": "无需装订",
        "recommendation": "优先确认单双面、卡纸克重和圆角，再决定是否加专色、烫金。",
    },
    "邀请函": {
        "category": "名片/卡片",
        "aliases": ["邀请函", "请柬", "请帖", "喜帖", "贺卡"],
        "summary": "仪式感卡片类物料，纸张质感、折叠形态和烫金/击凸等工艺决定档次。",
        "parameters": [
            {"key": "folding", "label": "折叠方式", "required": False, "question": "邀请函需要折叠吗？", "hint": "折卡需同时确认成品尺寸与展开尺寸，折痕处避免重要内容。"},
            {"key": "inserts", "label": "内页/内衬", "required": False, "question": "是否需要内页或内衬卡？", "hint": "内页单独用纸时需按独立物料确认数量与纸张，成本另计。"},
        ],
        "defaultBinding": "无需装订",
        "recommendation": "先确认单张还是折卡与成品尺寸，再选纸张质感与烫金、击凸等表面工艺。",
    },
    "PVC卡": {
        "category": "名片/卡片",
        "aliases": ["PVC卡", "PVC智能卡", "PVC人像证卡", "PVC滴胶卡", "PVC冲切卡", "PVC高品质冲切卡"],
        "summary": "卡片类塑料印刷品，卡型、厚度、是否带芯片和表面工艺必须单独确认。",
        "parameters": [
            {"key": "cardType", "label": "卡片类型", "required": True, "question": "是智能卡、人像证卡、滴胶卡还是异形冲切卡？", "hint": "不同卡型对应不同生产流程，不能只按普通 PVC 卡参样。"},
            {"key": "cardThickness", "label": "卡片厚度", "required": True, "question": "需要 0.38mm、0.76mm 还是其他厚度？", "hint": "厚度会影响芯片、冲切和卡片挺度。"},
            {"key": "chip", "label": "芯片/磁条", "required": False, "question": "需要芯片、磁条或编码吗？", "hint": "智能卡要先确认芯片样品、加密和读写要求。"},
        ],
        "defaultBinding": "冲切 / 覆膜",
        "recommendation": "先确认卡型、厚度和芯片，再确认覆膜、签名条、冲切和编码。",
    },
    "吊牌": {
        "category": "标签/不干胶",
        "aliases": ["吊牌", "服装吊牌", "箱包标签", "组合吊牌"],
        "summary": "悬挂式标签，纸张克重之外还要确认打孔位置、孔径、穿绳和折叠结构。",
        "parameters": [
            {"key": "hangHole", "label": "挂孔", "required": True, "question": "需要圆孔、蝴蝶孔还是其他挂孔？", "hint": "孔位、孔径和距边会影响刀模与承重。"},
            {"key": "string", "label": "穿绳/配件", "required": False, "question": "需要配绳、别针或其他配件吗？", "hint": "配件颜色、长度和装配方式需要单独确认。"},
        ],
        "defaultBinding": "模切 / 打孔 / 穿绳",
        "recommendation": "先确认挂孔和穿绳，再按悬挂承重选择纸张和覆膜。",
    },
    "联单": {
        "category": "办公用品",
        "aliases": ["联单", "无碳联单", "送货单", "出库单", "票据"],
        "summary": "多联连续使用的办公单据，联数、复写顺序、编号和装订方式比普通宣传品更关键。",
        "parameters": [
            {"key": "paperParts", "label": "联数", "required": True, "question": "需要二联、三联还是四联？", "hint": "联数决定无碳纸层数与计价展开，须为已标定联数档（二联/三联/四联），不自动换算。"},
            {"key": "numbering", "label": "流水号", "required": False, "question": "是否需要连续编号或打号码？", "hint": "编号需要确认起始号、位数和每联是否同步。"},
            {"key": "binding", "label": "装订方式", "required": False, "question": "需要胶头、装订线还是撕边？", "hint": "联单常见胶头或针式装订，不按书刊骑马钉处理。"},
        ],
        "defaultBinding": "胶头装订",
        "recommendation": "先确认联数和每联用途，再确认编号、打孔和装订方式。",
    },
    "信封封套": {
        "category": "办公用品",
        "aliases": ["信封", "封套", "信封封套", "档案袋"],
        "summary": "需要模切、糊合的办公包装类印刷品，开口方向和展开刀模不能省略。",
        "parameters": [
            {"key": "envelopeSize", "label": "规格尺寸", "required": True, "question": "信封/封套成品尺寸是多少？", "hint": "请区分成品尺寸与展开刀模尺寸。"},
            {"key": "opening", "label": "开口与糊口", "required": True, "question": "开口方向、封口方式有什么要求？", "hint": "常见有上开口、侧开口、胶条或不干胶封口。"},
        ],
        "defaultBinding": "模切 / 糊合",
        "recommendation": "先确认内装物尺寸和开口方向，再确定纸张、刀模与封口。",
    },
    "标签": {
        "category": "标签/不干胶",
        "aliases": ["标签", "不干胶", "贴纸", "标签贴", "不干胶标签"],
        "summary": "贴附型印刷品，尺寸之外还要确认面材、胶水、形状、底纸和使用环境。",
        "parameters": [
            {"key": "labelMaterial", "label": "面材", "required": True, "question": "标签面材用铜版不干胶、透明膜、PET 还是其他？", "hint": "面材决定耐水、耐磨、透明效果和成本。"},
            {"key": "labelShape", "label": "标签形状", "required": True, "question": "标签是方形、圆形还是异形？", "hint": "异形标签需要刀模；圆角也要明确半径或效果。"},
            {"key": "adhesive", "label": "胶水类型", "required": False, "question": "需要普通胶、可移胶还是强粘胶？", "hint": "贴纸的使用表面和温度决定胶水选择。"},
            {"key": "labelFormat", "label": "交付形式", "required": False, "question": "标签按张交付还是卷装？", "hint": "张装和卷装使用不同设备；本地估算目前仅标定张装。"},
        ],
        "defaultBinding": "模切 / 排废",
        "recommendation": "先确认贴在哪里、是否接触水/油，再选面材和胶水。",
    },
    "包装盒": {
        "category": "包装周边",
        "aliases": ["包装盒", "彩盒", "纸盒", "礼品盒", "包装彩盒"],
        "summary": "结构型包装，成品尺寸、展开刀模、盒型结构、纸板克重和表面工艺缺一不可。",
        "parameters": [
            {"key": "boxSize", "label": "盒体尺寸", "required": True, "question": "包装盒成品长、宽、高是多少？", "hint": "三维尺寸要写清内尺寸/外尺寸，不能只给一个平面尺寸。"},
            {"key": "boxStructure", "label": "盒型结构", "required": True, "question": "是天地盖、抽屉盒、折叠盒、飞机盒还是其他结构？", "hint": "结构决定刀模、糊口、用料和装配方式。"},
            {"key": "dieCut", "label": "刀模文件", "required": False, "question": "已有刀模线或结构图吗？", "hint": "没有刀模时通常需要供应商先做结构确认。"},
        ],
        "defaultBinding": "模切 / 糊盒",
        "recommendation": "包装盒先确认结构和三维尺寸，再谈纸板克重、覆膜、烫金和专色。",
    },
    "手提袋": {
        "category": "包装周边",
        "aliases": ["手提袋", "纸袋", "手挽袋", "无纺布袋", "帆布袋"],
        "summary": "兼顾承重与品牌展示的包装袋，袋体尺寸、材料、绳/提手和承重要求要一起确认。",
        "parameters": [
            {"key": "bagSize", "label": "袋体尺寸", "required": True, "question": "手提袋成品长、宽、侧宽是多少？", "hint": "袋体常用长×宽×侧宽三维规格。"},
            {"key": "bagMaterial", "label": "袋体材料", "required": True, "question": "用白卡、牛皮纸、无纺布还是帆布？", "hint": "材料决定承重、印刷方式和后续折叠。"},
            {"key": "handle", "label": "提手方式", "required": True, "question": "提手用棉绳、扁绳、丝带还是其他？", "hint": "提手颜色、长度和打结方式会影响打样。"},
        ],
        "defaultBinding": "模切 / 糊袋 / 穿绳",
        "recommendation": "先按内装物反推三维尺寸和承重，再确认纸张或布料及提手。",
    },
    "纸杯": {
        "category": "包装周边",
        "aliases": ["纸杯", "咖啡杯", "饮料杯", "杯套"],
        "summary": "接触饮品的包装印刷品，容量、杯身材料、内淋膜和食品接触要求优先。",
        "parameters": [
            {"key": "cupVolume", "label": "容量", "required": True, "question": "纸杯容量是多少毫升？", "hint": "常见 250ml、350ml、500ml；计价按已标定容量档进行，不自动换算，容量决定杯身刀模。"},
            {"key": "cupMaterial", "label": "杯身材料", "required": True, "question": "需要单 PE、双 PE 或其他纸杯材料？", "hint": "食品接触场景要向供应商确认材料合规证明。"},
            {"key": "innerCoating", "label": "内淋膜", "required": True, "question": "内层是否需要防水淋膜？", "hint": "饮品纸杯通常需要内淋膜，具体以供应商规格为准。"},
        ],
        "defaultBinding": "模切 / 卷口",
        "recommendation": "先确认容量和使用场景，再确认纸张、淋膜和食品级合规要求。",
    },
    "海报": {
        "category": "广告物料",
        "aliases": ["海报", "宣传海报", "展板海报"],
        "summary": "平面展示物料，尺寸、展示距离、安装方式和介质比普通宣传单更重要。",
        "parameters": [
            {"key": "displayMaterial", "label": "展示介质", "required": True, "question": "海报印在相纸、背胶、KT 板还是其他介质？", "hint": "室内短期可用相纸，户外或长期展示要考虑耐候材料。"},
            {"key": "install", "label": "安装方式", "required": True, "question": "是墙面张贴、裱板、展架还是其他安装？", "hint": "安装方式会反向决定材料厚度与是否需要背胶。"},
        ],
        "defaultBinding": "裁切 / 裱板",
        "recommendation": "以展示距离和安装方式选择介质，不要只按屏幕效果选纸。",
    },
    "喷画": {
        "category": "广告物料",
        "aliases": ["喷画", "喷绘", "写真", "户外广告", "广告布"],
        "summary": "大幅面输出类物料，重点是观看距离、室内外环境、介质和边缘加工。",
        "parameters": [
            {"key": "displayMaterial", "label": "喷印介质", "required": True, "question": "用背胶、灯片、车贴、灯布还是其他介质？", "hint": "介质决定透光、耐候、画面质感和安装方法。"},
            {"key": "install", "label": "安装与加工", "required": True, "question": "需要打孔、穿绳、包边还是裱板？", "hint": "大幅面通常需要在四边预留加工和安装空间。"},
            {"key": "viewingDistance", "label": "观看距离", "required": False, "question": "主要观看距离大约是多少？", "hint": "观看距离影响分辨率和喷印精度建议。"},
        ],
        "defaultBinding": "裁切 / 打孔 / 包边",
        "recommendation": "先确认室内外和观看距离，再选介质、分辨率及边缘加工。",
    },
    "PVC": {
        "category": "广告物料",
        "aliases": ["PVC", "PVC板", "雪弗板", "KT板", "展板"],
        "summary": "板材类展示品，板材厚度、尺寸、画面覆面和安装方式决定最终效果。",
        "paperSpec": "displayMaterial",
        "parameters": [
            {"key": "boardThickness", "label": "板材厚度", "required": True, "question": "板材需要 3mm、5mm 还是 10mm？", "hint": "厚度影响挺度、重量和安装方式；计价按已标定厚度档（3mm/5mm/10mm）。"},
            {"key": "install", "label": "安装方式", "required": True, "question": "需要背胶、挂装、支架还是裱框？", "hint": "先定安装方式才能匹配板材和背面加工。"},
        ],
        "defaultBinding": "裁切 / 裱面",
        "recommendation": "先确认板材厚度和安装承重，再确定喷印介质与边缘处理。",
    },
    "数码印刷": {
        "category": "单张",
        "aliases": ["数码印刷", "数码快印", "快印", "短版印刷"],
        "summary": "适合短版、个性化和快速交付，数量、是否可变数据和文件页序是重点。",
        "parameters": [
            {"key": "variableData", "label": "可变数据", "required": False, "question": "每份内容或编号需要变化吗？", "hint": "可变数据会影响文件整理、校对和生产流程。"},
            {"key": "proofing", "label": "打样方式", "required": False, "question": "需要先打样确认颜色吗？", "hint": "短版项目可以先做数码样确认版式与颜色。"},
        ],
        "defaultBinding": "按文件输出",
        "recommendation": "数量较少或内容需要变化时优先考虑数码印刷，先确认文件页序。",
    },
}


GENERIC_PROFILE = {
    "category": "其他印刷品",
    "aliases": [],
    "summary": "暂未匹配到具体品类，将先按通用印刷参数收集。",
    "parameters": [],
    "defaultBinding": "无需装订",
    "recommendation": "先确认成品用途、尺寸、材料、数量和交期。",
}

# A few fields are derived by the deterministic NLU layer rather than listed
# as standalone catalog questions.  Keep them explicit so the patch gateway
# can reject arbitrary model keys without breaking those documented semantics.
PRODUCT_SPEC_EXTRAS: dict[str, set[str]] = {
    "包装盒": {"boxSizeInner", "boxSizeOuter"},
    "名片": {"cardColor"},
    "手提袋": {"loadBearing", "boxStructure"},
    "信封封套": {"boxStructure"},
    "海报": {"displaySize"},
    "喷画": {"displaySize"},
    "PVC": {"boardSize"},
}


def paper_spec_key(product: str | None = None) -> str:
    """Return the profile parameter that mirrors the generic paper field.

    Chat and planner patches fill ``paper``; the settings form shows the
    profile parameter (for example 名片材质).  A category declares the mirror
    with ``paperSpec``; categories without one have no linked field.
    """
    if not product:
        return ""
    canonical = alias_map().get(str(product), str(product))
    profile = PRODUCT_CATALOG.get(canonical, GENERIC_PROFILE)
    return str(profile.get("paperSpec") or "")


def known_product_spec_keys(product: str | None = None) -> set[str]:
    """Return the patch-safe product-spec keys for a category.

    With no category yet, the union is used so an early patch can survive the
    category-identification turn.  Once a category is known, only its profile
    parameters and explicitly documented derived fields are accepted.
    Dimension aliases are handled by the order model and remain allowed for
    backwards-compatible sessions.
    """
    if product:
        # Model/planner patches may use a catalog alias (for example ``彩盒``)
        # instead of the canonical product id.  Resolve it before applying the
        # profile-specific allowlist so valid fields are not rejected merely
        # because the display name differs.
        canonical = alias_map().get(str(product), str(product))
        profile = PRODUCT_CATALOG.get(canonical, GENERIC_PROFILE)
        keys = {str(item.get("key")) for item in profile.get("parameters", []) if item.get("key")}
        keys.update(PRODUCT_SPEC_EXTRAS.get(canonical, set()))
    else:
        keys = set()
        for name, profile in PRODUCT_CATALOG.items():
            keys.update(str(item.get("key")) for item in profile.get("parameters", []) if item.get("key"))
            keys.update(PRODUCT_SPEC_EXTRAS.get(name, set()))
    keys.update({"expandedSize", "dieCutSize"})
    return keys

# 参考起印量与印刷方式倾向（合版/专版）。示例数值，供 validate_order 提示
# 和推荐解释使用；实际起印条件以供应商为准。
MIN_QUANTITY = {
    "名片": 100, "单页": 500, "折页": 500, "海报": 100, "宣传册": 100,
    "画册": 100, "标签": 500, "吊牌": 500, "包装盒": 200, "手提袋": 500,
    "纸杯": 10000, "联单": 20, "信封封套": 200, "PVC": 10, "喷画": 10,
    "PVC卡": 100, "数码印刷": 50, "邀请函": 500,
}
PRINT_MODE_HINT = {
    "名片": "合版优先", "单页": "合版优先", "折页": "合版优先", "海报": "合版优先",
    "标签": "合版优先", "吊牌": "合版优先", "邀请函": "合版优先",
    "画册": "专版常见", "宣传册": "专版常见", "包装盒": "专版常见", "手提袋": "专版常见",
    "信封封套": "专版常见", "PVC卡": "专版常见", "纸杯": "专版常见",
    "喷画": "两者均可", "PVC": "两者均可", "联单": "两者均可", "数码印刷": "两者均可",
}


def alias_map() -> dict[str, str]:
    mapping: dict[str, str] = {}
    for product, profile in PRODUCT_CATALOG.items():
        for alias in [product, *profile.get("aliases", [])]:
            mapping[alias] = product
    return mapping


def find_product(text: str) -> str:
    """Return the longest matching canonical product name."""
    mapping = alias_map()
    for alias in sorted(mapping, key=len, reverse=True):
        if alias in text:
            return mapping[alias]
    return ""


def profile_for(product: str) -> dict[str, Any]:
    profile = deepcopy(PRODUCT_CATALOG.get(product, GENERIC_PROFILE))
    if product in MIN_QUANTITY:
        profile["minQuantity"] = MIN_QUANTITY[product]
        profile["printModeHint"] = PRINT_MODE_HINT.get(product, "两者均可")
    profile["knowledge"] = {
        "version": KNOWLEDGE_VERSION,
        "lastReviewed": KNOWLEDGE_MANIFEST["lastReviewed"],
        "sourceRefs": ["sd2000-navigation", "common-print-practice"],
    }
    return profile


def catalog_payload() -> dict[str, Any]:
    """Return the public catalog together with auditable knowledge metadata."""
    return {
        "source": CATALOG_SOURCE,
        "categories": deepcopy(OFFICIAL_NAV_CATEGORIES),
        "knowledge": deepcopy(KNOWLEDGE_MANIFEST),
        "products": [{"id": product, **profile_for(product)} for product in PRODUCT_CATALOG],
    }


def _value_for(order: dict[str, Any], key: str) -> Any:
    if key in order and order.get(key):
        return order.get(key)
    specs = order.get("productSpecs") or {}
    return specs.get(key)


def parameter_state(order: dict[str, Any]) -> dict[str, Any]:
    """Return profile metadata with filled/missing product-specific parameters."""
    profile = profile_for(order.get("productType", ""))
    parameters = []
    missing = []
    for item in profile.get("parameters", []):
        current = _value_for(order, item["key"])
        item = deepcopy(item)
        item["value"] = current or ""
        item["filled"] = bool(current)
        parameters.append(item)
        if item.get("required") and not current:
            missing.append(item)
    profile["parameters"] = parameters
    profile["missing"] = missing
    profile["readiness"] = round((len(parameters) - len(missing)) / len(parameters) * 100) if parameters else 100
    return profile


# Dialogue guidance metadata colocated with product specs (single source of truth).
FIELD_QUESTIONS: dict[str, str] = {
    "productType": "你想做哪一种印刷品？",
    "quantity": "大约需要多少份？",
    "size": "成品尺寸是多少？",
    "paper": "对纸张有偏好吗？不确定可以选按效果推荐。",
    "printing": "需要单面、双面还是黑白印刷？",
    "deadline": "什么时候需要拿到成品？",
}

PRODUCT_SPEC_QUICK_REPLY_CHOICES: dict[str, list[tuple[str, str]]] = {
    "folding": [("二折", "二折"), ("三折", "三折"), ("风琴折", "风琴折")],
    "paperParts": [("二联", "二联"), ("三联", "三联"), ("四联", "四联")],
    "boxStructure": [("天地盖", "天地盖"), ("抽屉盒", "抽屉盒"), ("折叠盒", "折叠盒")],
    "labelMaterial": [("铜版不干胶", "铜版不干胶"), ("透明不干胶", "透明不干胶"), ("PET", "PET")],
    "labelShape": [("方形", "方形"), ("圆形", "圆形"), ("异形", "异形")],
    "cardType": [("智能卡", "智能卡"), ("人像证卡", "人像证卡"), ("滴胶卡", "滴胶卡")],
    "cardThickness": [("0.38mm", "0.38mm"), ("0.76mm", "0.76mm"), ("其他厚度", "需确认卡片厚度")],
    "hangHole": [("圆孔", "圆孔"), ("蝴蝶孔", "蝴蝶孔"), ("打孔", "打孔")],
    "string": [("棉绳", "棉绳"), ("扁绳", "扁绳"), ("不需要配绳", "无需配绳")],
    "bagMaterial": [("白卡纸", "白卡纸"), ("牛皮纸", "牛皮纸"), ("无纺布", "无纺布")],
    "handle": [("棉绳", "棉绳"), ("扁绳", "扁绳"), ("丝带", "丝带")],
    "cupMaterial": [("单 PE", "单 PE"), ("双 PE", "双 PE")],
    "innerCoating": [("需要内淋膜", "需要内淋膜"), ("不需要内淋膜", "不需要内淋膜")],
    "displayMaterial": [("背胶", "背胶"), ("灯片", "灯片"), ("车贴", "车贴")],
    "install": [("墙面张贴", "墙面张贴"), ("裱板", "裱板"), ("打孔包边", "打孔包边")],
    "boardThickness": [("3mm", "3mm"), ("5mm", "5mm"), ("10mm", "10mm")],
}


def field_question(key: str) -> str:
    return FIELD_QUESTIONS[key]


def field_quick_replies(key: str, default_unit: str = "份") -> list[dict[str, Any]]:
    choices = {
        "productType": [("宣传册", "宣传册"), ("折页", "折页"), ("名片", "名片"), ("包装盒", "包装盒")],
        "quantity": [(f"100 {default_unit}", f"100 {default_unit}"),
                     (f"500 {default_unit}", f"500 {default_unit}"),
                     (f"1,000 {default_unit}", f"1000 {default_unit}")],
        "size": [("A4", "A4"), ("A5", "A5"), ("210 × 285 mm", "210×285MM")],
        "paper": [("按效果推荐", "待推荐"), ("157g 哑粉纸", "157g 哑粉纸"), ("250g 铜版纸", "250g 铜版纸")],
        "printing": [("双面四色", "双面四色"), ("单面四色", "单面四色"), ("黑白/单色", "单色印刷")],
        "deadline": [("一周内", "一周内"), ("两周内", "两周内"), ("时间不紧", "时间不紧")],
    }
    return [{"label": label, "data": {key: value}} for label, value in choices.get(key, [])]


def product_spec_quick_replies(key: str) -> list[dict[str, Any]]:
    return [{"label": label, "data": {"productSpecs": {key: value}}}
            for label, value in PRODUCT_SPEC_QUICK_REPLY_CHOICES.get(key, [])]
