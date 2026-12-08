import { useEffect, useMemo } from "react";
import { ChevronDown, ChevronUp, RotateCcw, Sparkles, TrendingDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { resolveActiveOrderSnapshot, useSessionStore } from "@/stores/useSessionStore";
import { useSimulatorStore } from "@/stores/useSimulatorStore";
import type { PricingSimulationResponse, PricingTierPoint } from "@/types/pricing";

const SPEC_FALLBACK_LABELS: Record<string, string> = {
  cardCorners: "名片切角",
  folding: "折页方式",
  boxStructure: "盒型结构",
  coverPaper: "封面用纸",
  labelShape: "标签形状",
  adhesive: "标签胶型",
  labelFormat: "交付形式",
  install: "安装方式",
  boardThickness: "板材厚度",
  cupVolume: "纸杯容量",
  paperParts: "联单联数",
};

const EMPTY_FINISHING = new Set([
  "",
  "无",
  "无需",
  "无工艺",
  "无特殊工艺",
  "无特殊表面工艺",
  "不覆膜",
]);

const DEFAULT_DISCLAIMER =
  "所有阶梯与试算基于本地参考价卡模拟，不含税费/运费/打样，不构成供应商正式报价。";

function fmtNum(val: unknown): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val ?? "");
  try {
    return new Intl.NumberFormat("zh-CN").format(num);
  } catch {
    return String(num);
  }
}

function fmtQty(qty: unknown, unit?: string): string {
  if (qty == null || qty === "") return "未定数量";
  return `${fmtNum(qty)}${unit ? ` ${unit}` : ""}`;
}

function fmtPct(val: unknown): string {
  const num = Number(val);
  if (!Number.isFinite(num)) return "";
  const fixed = Math.abs(num).toFixed(1);
  if (num > 0) return `+${fixed}%`;
  if (num < 0) return `-${fixed}%`;
  return "0.0%";
}

function normalizeMatKey(text: unknown): string {
  return String(text || "")
    .replace(/双(?:面)?铜版纸|双铜纸|双铜/g, "铜版纸")
    .replace(/(\d+(?:\.\d+)?)\s*(?:g\/m[²2]|g|克)/gi, "$1g/m2")
    .replace(/\s+/g, "")
    .toLowerCase();
}

function sameFinishing(a: unknown, b: unknown): boolean {
  const cleanA = (Array.isArray(a) ? a : []).filter((v) => !EMPTY_FINISHING.has(String(v || "").trim()));
  const cleanB = (Array.isArray(b) ? b : []).filter((v) => !EMPTY_FINISHING.has(String(v || "").trim()));
  if (cleanA.length !== cleanB.length) return false;
  return cleanA.every((item, idx) => item === cleanB[idx]);
}

function pruneBaseline(
  overrides: Record<string, unknown>,
  data: PricingSimulationResponse | null,
): Record<string, unknown> {
  const base = data?.baselineValues;
  if (!base) return { ...overrides };
  const next: Record<string, unknown> = { ...overrides };
  const materialField = data?.adjustable?.materialField || "paper";
  if (next.quantity !== undefined && Number(next.quantity) === Number(base.quantity)) delete next.quantity;
  if (next.paper !== undefined && normalizeMatKey(next.paper) === normalizeMatKey(base.material)) delete next.paper;
  if (next.finishing !== undefined && sameFinishing(next.finishing, base.finishing)) delete next.finishing;
  if (next.binding !== undefined && String(next.binding) === String(base.binding || "")) delete next.binding;
  if (next.printMode !== undefined && String(next.printMode) === String(base.printMode || "合版")) delete next.printMode;
  if (next.printing !== undefined && String(next.printing) === String(base.printing || "")) delete next.printing;
  if (next.pages !== undefined && String(next.pages) === String(base.pages || "")) delete next.pages;
  if (next.productSpecs && typeof next.productSpecs === "object") {
    const specs = { ...(next.productSpecs as Record<string, string>) };
    const baseSpecs = base.productSpecs || {};
    for (const [k, v] of Object.entries(specs)) {
      const baseVal =
        k === "labelMaterial" || k === "displayMaterial" ? baseSpecs[k] || base.material || "" : baseSpecs[k] || "";
      const isMat = materialField === `productSpecs.${k}` || k === "coverPaper";
      if (isMat ? normalizeMatKey(v) === normalizeMatKey(baseVal) : String(v || "") === String(baseVal || "")) {
        delete specs[k];
      }
    }
    if (Object.keys(specs).length) next.productSpecs = specs;
    else delete next.productSpecs;
  }
  return next;
}

function buildWritableValues(
  overrides: Record<string, unknown>,
  data: PricingSimulationResponse | null,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  const unit = data?.unit || data?.baselineValues?.unit || "";
  const materialField = data?.adjustable?.materialField || "paper";

  if (overrides.quantity !== undefined && Number.isInteger(Number(overrides.quantity))) {
    const qty = Number(overrides.quantity);
    if (qty > 0) values.quantity = unit ? `${qty} ${unit}` : String(qty);
  }
  if (typeof overrides.paper === "string" && overrides.paper.trim()) {
    values[materialField] = overrides.paper.trim();
  }
  if (overrides.finishing !== undefined) {
    if (Array.isArray(overrides.finishing)) {
      const parts = overrides.finishing
        .map((i) => String(i || "").trim())
        .filter((i) => i && !EMPTY_FINISHING.has(i));
      values.finishing = parts.length ? parts.join("、") : "无特殊工艺";
    } else if (typeof overrides.finishing === "string") {
      values.finishing = overrides.finishing.trim() || "无特殊工艺";
    }
  }
  for (const key of ["binding", "pages", "printing"] as const) {
    if (typeof overrides[key] === "string" && (overrides[key] as string).trim()) {
      values[key] = (overrides[key] as string).trim();
    }
  }
  if (overrides.productSpecs && typeof overrides.productSpecs === "object") {
    for (const [k, v] of Object.entries(overrides.productSpecs as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) values[`productSpecs.${k}`] = v.trim();
    }
  }
  return values;
}

/** Responsive SVG Unit-Price Economy Curve with highlighted Sweet Spot knee. */
function UnitPriceCurveSvg({
  tiers,
  selectedQty,
  unit,
  onSelectQty,
}: {
  tiers: PricingTierPoint[];
  selectedQty?: number | null;
  unit?: string;
  onSelectQty: (qty: number) => void;
}) {
  const ready = tiers.filter((t) => t.status === "ready" && Number.isFinite(Number(t.unitMid)));
  if (ready.length < 2) return null;

  const w = 520;
  const h = 112;
  const padX = 36;
  const padTop = 20;
  const padBot = 24;
  const values = ready.map((t) => Number(t.unitMid));
  const maxY = Math.max(...values);
  const minY = Math.min(...values);
  const spanY = Math.max(maxY - minY, maxY * 0.15, 0.01);

  const points = ready.map((tier, idx) => {
    const x = padX + (idx / (ready.length - 1)) * (w - padX * 2);
    const y = padTop + ((maxY - Number(tier.unitMid)) / spanY) * (h - padTop - padBot);
    return { x, y, tier };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${h - padBot} L ${points[0]!.x.toFixed(1)} ${h - padBot} Z`;

  return (
    <div className="overflow-hidden rounded-sm border border-border-1 bg-stage px-2 py-2">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="block h-auto w-full"
        role="img"
        aria-label="不同印量档位折合单价变化曲线"
      >
        <path d={areaPath} fill="var(--brass)" fillOpacity="0.10" />
        <path d={linePath} fill="none" stroke="var(--brass)" strokeWidth="2" strokeLinejoin="round" />
        {points.map(({ x, y, tier }) => {
          const isSweet = Boolean(tier.isSweetSpot);
          const isSelected = selectedQty === tier.quantity || (!selectedQty && tier.isCurrent);
          return (
            <g
              key={tier.quantity}
              className="cursor-pointer"
              onClick={() => onSelectQty(tier.quantity)}
            >
              <circle
                cx={x}
                cy={y}
                r={isSelected ? 5.5 : isSweet ? 5 : 3.8}
                fill={isSelected ? "var(--accent)" : isSweet ? "var(--brass)" : "var(--bg-card)"}
                stroke={isSelected ? "var(--accent)" : "var(--brass)"}
                strokeWidth="2"
              />
              <text
                x={x}
                y={Math.max(11, y - 9)}
                textAnchor="middle"
                fill={isSelected ? "var(--accent)" : "var(--ink-2)"}
                fontSize="9.5"
                fontFamily="var(--font-mono)"
                fontWeight="700"
              >
                ¥{tier.unitMid}
              </text>
              <text
                x={x}
                y={h - 7}
                textAnchor="middle"
                fill="var(--ink-3)"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                {fmtNum(tier.quantity)}
                {unit ? "" : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function PricingSimulator() {
  const view = useLayoutStore((s) => s.view);
  const sessionId = useSessionStore((s) => s.sessionId);
  const state = useSessionStore((s) => s.state);
  const applySimulatorOverrides = useSessionStore((s) => s.applySimulatorOverrides);

  const data = useSimulatorStore((s) => s.data);
  const baselineData = useSimulatorStore((s) => s.baselineData);
  const overrides = useSimulatorStore((s) => s.overrides);
  const loading = useSimulatorStore((s) => s.loading);
  const applying = useSimulatorStore((s) => s.applying);
  const error = useSimulatorStore((s) => s.error);
  const notice = useSimulatorStore((s) => s.notice);
  const collapsed = useSimulatorStore((s) => s.collapsed);
  const setCollapsed = useSimulatorStore((s) => s.setCollapsed);
  const loadInitial = useSimulatorStore((s) => s.loadInitial);
  const simulateOverrides = useSimulatorStore((s) => s.simulateOverrides);
  const resetOverrides = useSimulatorStore((s) => s.resetOverrides);
  const setNotice = useSimulatorStore((s) => s.setNotice);

  const activeSnap = resolveActiveOrderSnapshot(state);
  const productType = activeSnap.order?.productType || data?.productType || "";
  const revision = Number.isInteger(state.revision) ? (state.revision as number) : 0;
  const archived = state.status === "archived" || state.orderStatus === "archived";

  const scope = useMemo(
    () => ({
      sessionId,
      revision,
      itemId: activeSnap.isMulti ? activeSnap.itemId : null,
      itemIndex: activeSnap.isMulti ? activeSnap.itemIndex : null,
      productType,
    }),
    [sessionId, revision, activeSnap.isMulti, activeSnap.itemId, activeSnap.itemIndex, productType],
  );

  // Trigger strictly GET /api/pricing/simulate only when compare view is active
  useEffect(() => {
    if (view !== "compare" || collapsed || !sessionId || !productType) return;
    void loadInitial(scope);
  }, [view, collapsed, sessionId, productType, scope, loadInitial]);

  const runWhatIf = (rawNext: Record<string, unknown>) => {
    const cleaned = pruneBaseline(rawNext, baselineData || data);
    void simulateOverrides(scope, cleaned);
  };

  const updateScalar = (key: string, val: unknown) => {
    const next = { ...overrides };
    if (val === undefined || val === null) delete next[key];
    else next[key] = val;
    runWhatIf(next);
  };

  const updateSpec = (specKey: string, val: string) => {
    const prevSpecs = (overrides.productSpecs as Record<string, string> | undefined) || {};
    runWhatIf({ ...overrides, productSpecs: { ...prevSpecs, [specKey]: val } });
  };

  const toggleFinishing = (proc: string) => {
    const effective = data?.simulatedValues || data?.baselineValues || {};
    const curr = Array.isArray(overrides.finishing)
      ? [...(overrides.finishing as string[])]
      : [...(effective.finishing || [])];
    const nextList = curr.includes(proc) ? curr.filter((x) => x !== proc) : [...curr, proc];
    runWhatIf({ ...overrides, finishing: nextList });
  };

  const writableValues = buildWritableValues(overrides, data || baselineData);
  const writableCount = Object.keys(writableValues).length;
  const hasChanges = Object.keys(overrides).length > 0 || Boolean(data?.hasOverrides);
  const onlyPrintModeChanged = hasChanges && writableCount === 0 && Boolean(overrides.printMode);

  const handleApply = async () => {
    if (!writableCount || archived || applying || loading) return;
    const hadPrintMode = Boolean(overrides.printMode);
    await applySimulatorOverrides(writableValues);
    resetOverrides();
    setNotice(
      hadPrintMode
        ? "已写入试算规格到订单草稿；印刷方式请在上方重新生成的方案卡中选择。"
        : "已将试算配置写入订单草稿，相关推荐方案与确认状态已同步刷新。",
    );
  };

  const tiers = data?.tiers || [];
  const hasCalculable = tiers.some((t) => t.status === "ready" || t.status === "partial");
  const blocked = data?.baseline?.status === "blocked" && !hasCalculable;
  const effective = data?.simulatedValues || data?.baselineValues || {};
  const adjustable = data?.adjustable || {};
  const unit = data?.unit || "";

  const readyUnits = tiers
    .filter((t) => t.status === "ready" && Number.isFinite(Number(t.unitMid)))
    .map((t) => Number(t.unitMid));
  const maxUnitPrice = readyUnits.length ? Math.max(...readyUnits) : 0;

  return (
    <section
      id="pricing-simulator-host"
      aria-label="量价阶梯与工艺试算"
      className="pricing-simulator-host mt-5"
    >
      <div
        className="pricing-sim flex w-full min-w-0 flex-col gap-4 rounded-md border border-border-1 border-t-[3px] border-t-brass bg-card p-4 shadow-card"
        aria-label="量价拐点与工艺试算器"
      >
        {/* Header */}
        <div className="pricing-sim-head flex flex-wrap items-start justify-between gap-3 border-b border-border-1 pb-3">
          <div className="pricing-sim-head-info min-w-0 flex-1 space-y-1">
            <span className="pricing-sim-eyebrow block font-mono text-[10.5px] font-bold tracking-[0.12em] text-brass">
              量价模拟 · WHAT-IF 试算
            </span>
            <div className="pricing-sim-title-row flex flex-wrap items-center gap-2">
              <h3 className="pricing-sim-title m-0 font-serif text-base font-bold text-ink-1">
                数量阶梯与工艺差价试算
              </h3>
              {productType && (
                <span className="pricing-sim-chip rounded-full border border-border-1 bg-subtle px-2 py-0.5 text-[11px] font-semibold text-ink-2">
                  {productType}
                  {data?.baselineQuantity ? ` · 基准 ${fmtQty(data.baselineQuantity, unit)}` : ""}
                </span>
              )}
            </div>
          </div>

          <div className="pricing-sim-head-actions flex flex-wrap items-center gap-2">
            <span className="pricing-sim-readonly rounded-full border border-border-1 bg-info-soft px-2.5 py-0.5 text-[11px] font-semibold text-info">
              只读模拟 · 不改草稿
            </span>
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
              className="secondary-action pricing-sim-toggle inline-flex items-center gap-1 rounded-xs border border-border-2 bg-stage px-2.5 py-1 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
            >
              {collapsed ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  展开量价与工艺试算
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  收起试算器
                </>
              )}
            </button>
          </div>
        </div>

        {!collapsed && (
          <>
            {notice && (
              <div
                role="status"
                className="pricing-sim-feedback is-ok rounded-sm border border-border-ok bg-ok-soft px-3 py-2 text-xs text-ok"
              >
                {notice}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="pricing-sim-feedback is-error flex items-center justify-between gap-2 rounded-sm border border-border-accent bg-danger-soft px-3 py-2 text-xs text-danger"
              >
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() =>
                    Object.keys(overrides).length
                      ? void simulateOverrides(scope, overrides)
                      : void loadInitial(scope, true)
                  }
                  className="secondary-action pricing-sim-retry-btn rounded-xs border border-border-2 bg-card px-2 py-1 text-[11px] font-semibold text-ink-1"
                >
                  重试
                </button>
              </div>
            )}

            {!productType ? (
              <p className="pricing-sim-empty m-0 rounded-sm border border-dashed border-border-1 bg-stage p-3 text-xs text-ink-2">
                请先确定印刷品类与基础规格，即可在此比较不同采购数量档的单价变化与工艺差价。
              </p>
            ) : !data ? (
              loading ? (
                <div
                  role="status"
                  className="pricing-sim-loading rounded-sm border border-dashed border-border-1 bg-stage p-3 text-xs text-ink-2"
                >
                  正在加载本地参考阶梯与工艺选项…
                </div>
              ) : (
                <div className="pricing-sim-idle flex items-center justify-between gap-2 rounded-sm border border-border-1 bg-stage p-3 text-xs text-ink-2">
                  <span>进入比较视图后将自动加载量价阶梯与工艺试算。</span>
                  <button
                    type="button"
                    onClick={() => void loadInitial(scope, true)}
                    className="secondary-action rounded-xs border border-border-2 bg-card px-2.5 py-1 text-xs font-semibold"
                  >
                    立即加载试算
                  </button>
                </div>
              )
            ) : blocked ? (
              <div className="pricing-sim-blocked rounded-sm border border-border-warn bg-warn-soft/70 p-3 text-xs text-ink-1">
                <strong className="block font-bold text-warn">暂不能进行量价与工艺试算</strong>
                <p className="m-0 mt-1 leading-relaxed text-ink-2">
                  {data.baseline?.reasonDetail ||
                    (data.baseline?.missing?.length
                      ? `当前订单尚缺关键计价驱动（${data.baseline.missing.slice(0, 4).join("、")}）。补充后即可解锁阶梯量价试算。`
                      : "当前品类或规格尚未满足本地参考价卡的最低计价前提，补充参数后将自动展示。")}
                </p>
              </div>
            ) : (
              <>
                {/* 1. Tiers & Sweet Spot Economy Curve */}
                <section className="pricing-sim-section space-y-3">
                  <div className="pricing-sim-section-head flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="pricing-sim-section-title m-0 inline-flex items-center gap-1.5 text-[13px] font-bold text-ink-1">
                      <TrendingDown className="h-4 w-4 text-brass" aria-hidden="true" />
                      数量阶梯与性价比拐点
                    </h4>
                    <span className="pricing-sim-section-hint text-[11px] text-ink-3">
                      点击任意数量档即可带入下方试算
                    </span>
                  </div>

                  {data.sweetSpot?.summary && (
                    <div className="pricing-sim-sweet-banner flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border-brass bg-brass-soft px-3 py-2 text-xs">
                      <div className="pricing-sim-sweet-copy flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <span className="pricing-sim-badge is-sweet inline-flex items-center gap-1 rounded-full bg-brass px-2 py-0.5 text-[10.5px] font-bold text-white">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          性价比拐点
                        </span>
                        <span className="pricing-sim-sweet-text text-ink-1">
                          {data.sweetSpot.summary}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={loading || applying}
                        onClick={() => updateScalar("quantity", data.sweetSpot!.quantity)}
                        className="pricing-sim-sweet-btn secondary-action rounded-xs border border-border-brass bg-card px-2.5 py-1 text-xs font-semibold text-brass hover:bg-brass hover:text-white"
                      >
                        试算 {fmtQty(data.sweetSpot.quantity, data.sweetSpot.unit || unit)}
                      </button>
                    </div>
                  )}

                  {/* New 2.0 SVG Economy Curve */}
                  <UnitPriceCurveSvg
                    tiers={tiers}
                    selectedQty={overrides.quantity ? Number(overrides.quantity) : null}
                    unit={unit}
                    onSelectQty={(qty) => updateScalar("quantity", qty)}
                  />

                  {/* Tier Cards Grid */}
                  <div className="pricing-sim-tiers grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {tiers.map((tier) => {
                      const isBaseline =
                        data.baselineQuantity != null && tier.quantity === data.baselineQuantity;
                      const isSelectedSim =
                        Boolean(overrides.quantity) && Number(overrides.quantity) === tier.quantity;
                      const isCurrent = Boolean(tier.isCurrent);
                      const isSweet = Boolean(tier.isSweetSpot);
                      const ratio =
                        maxUnitPrice > 0 && tier.unitMid
                          ? Math.max(8, Math.min(100, Math.round((Number(tier.unitMid) / maxUnitPrice) * 100)))
                          : 100;

                      return (
                        <button
                          key={tier.quantity}
                          type="button"
                          data-tier-quantity={String(tier.quantity)}
                          aria-pressed={isCurrent || isSelectedSim}
                          onClick={() => updateScalar("quantity", tier.quantity)}
                          className={cn(
                            "pricing-sim-tier-card flex flex-col gap-1.5 rounded-sm border p-2.5 text-left transition-all",
                            isCurrent && "is-current",
                            isSweet && "is-sweet",
                            isSelectedSim && "is-sim-selected",
                            tier.status !== "ready" && "is-unavailable opacity-70",
                            isSelectedSim
                              ? "border-accent bg-accent-soft/60 shadow-card"
                              : isSweet
                                ? "border-border-brass bg-brass-soft/45 hover:border-brass"
                                : isCurrent
                                  ? "border-border-2 bg-stage shadow-card"
                                  : "border-border-1 bg-stage/60 hover:border-border-2 hover:bg-stage",
                          )}
                        >
                          <div className="pricing-sim-tier-top flex items-center justify-between gap-1">
                            <strong className="pricing-sim-tier-qty tabular-nums font-mono text-xs font-bold text-ink-1">
                              {fmtQty(tier.quantity, tier.unit || unit)}
                            </strong>
                            <span className="pricing-sim-tier-badges flex flex-wrap gap-1">
                              {isBaseline && !overrides.quantity && (
                                <span className="pricing-sim-badge is-current rounded-full bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink-2">
                                  当前
                                </span>
                              )}
                              {isSelectedSim && (
                                <span className="pricing-sim-badge is-sim rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ink-on-accent)]">
                                  试算
                                </span>
                              )}
                              {isSweet && (
                                <span className="pricing-sim-badge is-sweet rounded-full bg-brass px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                  拐点
                                </span>
                              )}
                            </span>
                          </div>

                          <div className="pricing-sim-tier-range tabular-nums font-mono text-[13px] font-bold text-ink-1">
                            {tier.displayRange || "暂不能估算"}
                          </div>

                          {tier.status === "ready" && tier.unitMid ? (
                            <>
                              <div className="pricing-sim-tier-unit-row flex flex-wrap items-center justify-between gap-1 text-[11px]">
                                <span className="pricing-sim-tier-unit tabular-nums font-mono text-ink-2">
                                  ≈ ¥{tier.unitMid} / {tier.unit || unit || "件"}
                                </span>
                                {tier.deltaFromCurrentUnitPct != null && !tier.isCurrent && (
                                  <span
                                    className={cn(
                                      "pricing-sim-pct tabular-nums font-mono text-[10.5px] font-semibold",
                                      Number(tier.deltaFromCurrentUnitPct) < -0.5
                                        ? "is-down text-ok"
                                        : Number(tier.deltaFromCurrentUnitPct) > 0.5
                                          ? "is-up text-danger"
                                          : "is-flat text-ink-3",
                                    )}
                                  >
                                    单价 {fmtPct(tier.deltaFromCurrentUnitPct)}
                                  </span>
                                )}
                              </div>

                              <div
                                className="pricing-sim-unit-bar h-1.5 w-full overflow-hidden rounded-full bg-subtle"
                                aria-hidden="true"
                              >
                                <span
                                  className={cn(
                                    "pricing-sim-unit-fill block h-full rounded-full",
                                    isSweet ? "is-sweet bg-brass" : "bg-accent/70",
                                  )}
                                  style={{ width: `${ratio}%` }}
                                />
                              </div>

                              <div className="pricing-sim-tier-foot text-[10.5px] text-ink-3">
                                {tier.isCurrent
                                  ? overrides.quantity
                                    ? "当前试算档"
                                    : "当前订单基准"
                                  : tier.deltaFromCurrentTotalPct != null
                                    ? `总价 ${fmtPct(tier.deltaFromCurrentTotalPct)}`
                                    : tier.note || ""}
                              </div>
                            </>
                          ) : (
                            <div className="pricing-sim-tier-foot text-[10.5px] text-ink-3">
                              {tier.note || "待补充参数"}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. What-If Process & Material Controls */}
                <section className="pricing-sim-section space-y-3 border-t border-border-1 pt-3">
                  <div className="pricing-sim-section-head flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="pricing-sim-section-title m-0 text-[13px] font-bold text-ink-1">
                      工艺 &amp; 材料 What-If 试算
                    </h4>
                    <span className="pricing-sim-section-hint text-[11px] text-ink-3">
                      切换参数实时预览本地参考差价
                    </span>
                  </div>

                  <div className="pricing-sim-controls grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Print Modes */}
                    {(adjustable.printModes || []).length > 0 && (
                      <div className="pricing-sim-field space-y-1.5">
                        <span className="pricing-sim-label block text-[11.5px] font-semibold text-ink-2">
                          印刷方式
                        </span>
                        <div className="pricing-sim-pills flex flex-wrap gap-1.5" role="group" aria-label="印刷方式试算">
                          {adjustable.printModes!.map((mode) => {
                            const active = (effective.printMode || "合版") === mode;
                            return (
                              <button
                                key={mode}
                                type="button"
                                aria-pressed={active}
                                disabled={applying}
                                onClick={() => updateScalar("printMode", mode)}
                                className={cn(
                                  "pricing-sim-pill rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                                  active
                                    ? "is-active border-accent bg-accent text-[var(--ink-on-accent)]"
                                    : "border-border-2 bg-stage text-ink-2 hover:border-accent hover:text-accent",
                                )}
                              >
                                {mode}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Materials */}
                    {(adjustable.materials || []).length > 0 && (
                      <label className="pricing-sim-field space-y-1.5">
                        <span className="pricing-sim-label block text-[11.5px] font-semibold text-ink-2">
                          纸张 / 材料
                        </span>
                        <select
                          aria-label="纸张或材料试算"
                          disabled={applying}
                          value={
                            adjustable.materials!.find(
                              (m) => normalizeMatKey(m) === normalizeMatKey(effective.material || effective.paper),
                            ) || ""
                          }
                          onChange={(e) => {
                            if (!e.target.value) return;
                            const mf = adjustable.materialField || "paper";
                            if (mf === "productSpecs.labelMaterial") updateSpec("labelMaterial", e.target.value);
                            else if (mf === "productSpecs.displayMaterial") updateSpec("displayMaterial", e.target.value);
                            else updateScalar("paper", e.target.value);
                          }}
                          className="pricing-sim-select w-full rounded-sm border border-border-2 bg-stage px-2.5 py-1.5 text-xs text-ink-1"
                        >
                          {!(effective.material || effective.paper) && <option value="">请选择已标定材料…</option>}
                          {adjustable.materials!.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {/* Printing */}
                    {(adjustable.printings || []).length > 0 && (
                      <label className="pricing-sim-field space-y-1.5">
                        <span className="pricing-sim-label block text-[11.5px] font-semibold text-ink-2">
                          印刷面数 / 印色
                        </span>
                        <select
                          aria-label="印刷面数与颜色试算"
                          disabled={applying}
                          value={effective.printing || ""}
                          onChange={(e) => {
                            if (e.target.value) updateScalar("printing", e.target.value);
                          }}
                          className="pricing-sim-select w-full rounded-sm border border-border-2 bg-stage px-2.5 py-1.5 text-xs text-ink-1"
                        >
                          {!effective.printing && <option value="">请选择印色…</option>}
                          {adjustable.printings!.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {/* Bindings */}
                    {(adjustable.bindings || []).length > 0 && (
                      <div className="pricing-sim-field space-y-1.5">
                        <span className="pricing-sim-label block text-[11.5px] font-semibold text-ink-2">
                          书刊装订
                        </span>
                        <div className="pricing-sim-pills flex flex-wrap gap-1.5" role="group" aria-label="装订方式试算">
                          {adjustable.bindings!.map((b) => {
                            const active = (effective.binding || "") === b;
                            return (
                              <button
                                key={b}
                                type="button"
                                aria-pressed={active}
                                disabled={applying}
                                onClick={() => updateScalar("binding", b)}
                                className={cn(
                                  "pricing-sim-pill rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                                  active
                                    ? "is-active border-accent bg-accent text-[var(--ink-on-accent)]"
                                    : "border-border-2 bg-stage text-ink-2 hover:border-accent hover:text-accent",
                                )}
                              >
                                {b}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Spec Options */}
                    {Object.entries(adjustable.specOptions || {}).map(([specKey, choices]) => {
                      if (!Array.isArray(choices) || !choices.length) return null;
                      const label = adjustable.specLabels?.[specKey] || SPEC_FALLBACK_LABELS[specKey] || specKey;
                      const currentVal = effective.productSpecs?.[specKey] || "";
                      const usePills = choices.length <= 4 && specKey !== "coverPaper";

                      if (usePills) {
                        return (
                          <div key={specKey} className="pricing-sim-field space-y-1.5">
                            <span className="pricing-sim-label block text-[11.5px] font-semibold text-ink-2">
                              {label}
                            </span>
                            <div className="pricing-sim-pills flex flex-wrap gap-1.5" role="group" aria-label={`${label}试算`}>
                              {choices.map((c) => {
                                const active = currentVal === c || (specKey === "cardCorners" && !currentVal && c === "直角");
                                return (
                                  <button
                                    key={c}
                                    type="button"
                                    aria-pressed={active}
                                    disabled={applying}
                                    onClick={() => updateSpec(specKey, c)}
                                    className={cn(
                                      "pricing-sim-pill rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                                      active
                                        ? "is-active border-accent bg-accent text-[var(--ink-on-accent)]"
                                        : "border-border-2 bg-stage text-ink-2 hover:border-accent hover:text-accent",
                                    )}
                                  >
                                    {c}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <label key={specKey} className="pricing-sim-field space-y-1.5">
                          <span className="pricing-sim-label block text-[11.5px] font-semibold text-ink-2">
                            {label}
                          </span>
                          <select
                            aria-label={`${label}试算`}
                            disabled={applying}
                            value={currentVal}
                            onChange={(e) => {
                              if (specKey === "coverPaper" || e.target.value) updateSpec(specKey, e.target.value);
                            }}
                            className="pricing-sim-select w-full rounded-sm border border-border-2 bg-stage px-2.5 py-1.5 text-xs text-ink-1"
                          >
                            {specKey === "coverPaper" ? (
                              <option value="">同内页用纸（默认）</option>
                            ) : (
                              !currentVal && <option value="">请选择{label}…</option>
                            )}
                            {choices.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    })}

                    {/* Multi-select Surface Finishings */}
                    {(adjustable.finishings || []).length > 0 && (
                      <div className="pricing-sim-field pricing-sim-field-wide space-y-1.5 sm:col-span-2">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="pricing-sim-label text-[11.5px] font-semibold text-ink-2">
                            表面工艺（可多选叠加）
                          </span>
                          <span className="text-[11px] text-ink-3">点击即时累加或取消工艺</span>
                        </div>
                        <div
                          className="pricing-sim-pills pricing-sim-finishing-pills flex flex-wrap gap-1.5"
                          role="group"
                          aria-label="表面工艺多选试算"
                        >
                          {(() => {
                            const activeSet = new Set(effective.finishing || []);
                            return (
                              <>
                                <button
                                  type="button"
                                  aria-pressed={activeSet.size === 0}
                                  disabled={applying}
                                  onClick={() => updateScalar("finishing", [])}
                                  className={cn(
                                    "pricing-sim-pill pricing-sim-pill-none rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                                    activeSet.size === 0
                                      ? "is-active border-accent bg-accent text-[var(--ink-on-accent)]"
                                      : "border-border-2 bg-stage text-ink-2 hover:border-accent",
                                  )}
                                >
                                  无工艺
                                </button>
                                {adjustable.finishings!.map((proc) => {
                                  const active = activeSet.has(proc);
                                  return (
                                    <button
                                      key={proc}
                                      type="button"
                                      aria-pressed={active}
                                      disabled={applying}
                                      onClick={() => toggleFinishing(proc)}
                                      className={cn(
                                        "pricing-sim-pill rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                                        active
                                          ? "is-active border-accent bg-accent text-[var(--ink-on-accent)]"
                                          : "border-border-2 bg-stage text-ink-2 hover:border-accent hover:text-accent",
                                      )}
                                    >
                                      {proc}
                                    </button>
                                  );
                                })}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Baseline vs Simulated Comparison Strip */}
                  <div
                    className={cn(
                      "pricing-sim-compare grid grid-cols-1 items-center gap-2.5 rounded-md border border-border-1 bg-stage p-3 sm:grid-cols-[1fr_auto_1fr]",
                      loading && "is-updating opacity-75",
                    )}
                  >
                    <div className="pricing-sim-compare-card is-baseline">
                      <span className="block text-[11px] text-ink-3">当前订单基准</span>
                      <strong className="tabular-nums block font-mono text-base font-bold text-ink-1">
                        {data.baseline?.displayRange || "暂不能估算"}
                      </strong>
                      <small className="tabular-nums block text-[11px] text-ink-3">
                        {[
                          data.baselineQuantity ? fmtQty(data.baselineQuantity, unit) : "",
                          data.delta?.unitBaseline ? `折合 ≈ ¥${data.delta.unitBaseline}/${unit || "件"}` : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "基线参数待补全"}
                      </small>
                    </div>

                    <div className="pricing-sim-compare-delta flex flex-col items-start gap-0.5 sm:items-center">
                      {loading ? (
                        <span className="pricing-sim-delta-badge is-flat rounded-full bg-subtle px-2.5 py-0.5 text-xs font-semibold text-ink-2">
                          试算中…
                        </span>
                      ) : data.delta?.comparable ? (
                        <>
                          <span
                            className={cn(
                              "pricing-sim-delta-badge tabular-nums rounded-full px-2.5 py-0.5 font-mono text-xs font-bold",
                              data.delta.direction === "down"
                                ? "is-down bg-ok-soft text-ok"
                                : data.delta.direction === "up"
                                  ? "is-up bg-accent-soft text-accent"
                                  : "is-flat bg-subtle text-ink-2",
                            )}
                          >
                            {data.delta.midDiff === "0.00"
                              ? "差额 ¥0.00"
                              : `${data.delta.midDiff?.startsWith("-") ? "-¥" : "+¥"}${data.delta.midDiff?.replace(/^[+-]/, "")}${
                                  Number.isFinite(Number(data.delta.midPct))
                                    ? ` (${fmtPct(data.delta.midPct)})`
                                    : ""
                                }`}
                          </span>
                          {data.delta.unitDiffPct != null && (
                            <small className="tabular-nums text-[11px] text-ink-3">
                              {Math.abs(Number(data.delta.unitDiffPct)) < 0.05
                                ? "单价持平"
                                : `折合单价 ${fmtPct(data.delta.unitDiffPct)}`}
                            </small>
                          )}
                        </>
                      ) : (
                        <span className="pricing-sim-delta-badge is-warn rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-semibold text-warn">
                          {data.simulated?.status === "partial" ? "含未标定项" : "暂无法对比"}
                        </span>
                      )}
                    </div>

                    <div className="pricing-sim-compare-card is-simulated sm:text-right">
                      <span className="block text-[11px] text-ink-3">
                        {data.hasOverrides ? "试算示例价（已调参数）" : "试算示例价（同基准）"}
                      </span>
                      <strong className="tabular-nums block font-mono text-base font-bold text-accent">
                        {data.simulated?.status === "ready"
                          ? data.simulated.displayRange
                          : data.simulated?.status === "partial"
                            ? `已知小计 ¥${data.simulated.knownSubtotal || "0.00"}（非完整总价）`
                            : data.simulated?.displayRange || "暂不能估算"}
                      </strong>
                      <small className="tabular-nums block text-[11px] text-ink-3">
                        {[
                          data.currentQuantity ? fmtQty(data.currentQuantity, unit) : "",
                          data.delta?.unitSimulated ? `折合 ≈ ¥${data.delta.unitSimulated}/${unit || "件"}` : "",
                        ]
                          .filter(Boolean)
                          .join(" · ") || "需补齐必要参数"}
                      </small>
                    </div>
                  </div>

                  {/* Explicit Write-Back Actions */}
                  <div className="pricing-sim-actions flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="pricing-sim-action-buttons flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={!hasChanges || applying}
                        onClick={resetOverrides}
                        className="secondary-action pricing-sim-reset-btn inline-flex items-center gap-1 rounded-sm border border-border-2 bg-card px-3 py-1.5 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        重置试算
                      </button>
                      <button
                        type="button"
                        disabled={writableCount === 0 || archived || applying || loading}
                        onClick={() => void handleApply()}
                        className="primary-action pricing-sim-apply-btn rounded-sm bg-accent px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-accent-hover"
                      >
                        {applying ? "正在写入订单…" : "将试算配置写入订单"}
                      </button>
                    </div>
                    <small className="pricing-sim-apply-note text-[11px] text-ink-3">
                      {archived
                        ? "已归档订单仅支持只读试算，不能写入修改。"
                        : onlyPrintModeChanged
                          ? "印刷方式（合版/专版/数码）属于工艺方案维度，请在上方方案卡片中选择。"
                          : "写入将更新当前订单草稿并使旧确认、旧方案与既有预检结果失效。"}
                    </small>
                  </div>
                </section>
              </>
            )}

            <p className="pricing-sim-disclaimer m-0 border-t border-border-1/70 pt-2 text-[11px] text-ink-3">
              {DEFAULT_DISCLAIMER}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
