import { useState } from "react";
import { Check, RefreshCw, Sparkles } from "lucide-react";
import { ESTIMATE_STATUS_LABELS } from "@/constants/domain";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { resolveActiveOrderSnapshot, useSessionStore } from "@/stores/useSessionStore";
import { PriceDetailsDisclosure } from "./PriceDetailsDisclosure";
import { PricingSimulator } from "./PricingSimulator";

export function ComparePane() {
  const [onlyDiff, setOnlyDiff] = useState(true);
  const [expandedOptions, setExpandedOptions] = useState<Record<string, boolean>>({});

  const setView = useLayoutStore((s) => s.setView);
  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const latestEstimate = useSessionStore((s) => s.latestEstimateResult);
  const callTool = useSessionStore((s) => s.callTool);
  const chooseOption = useSessionStore((s) => s.chooseOption);

  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;
  const activeSnap = resolveActiveOrderSnapshot(state);
  const options = state.options || [];
  const hasProduct = Boolean(state.order?.productType || (state.order?.items?.length ?? 0) > 0);
  const comparable = options.length >= 2;
  const recommendedIdx = Math.max(
    0,
    options.findIndex((o) => String(o.score || "") === "综合推荐"),
  );

  const compareRows: Array<[string, (o: (typeof options)[number]) => string]> = [
    ["印刷方式", (o) => String(o.printMode || "")],
    ["材料", (o) => String(o.paper || "")],
    ["表面工艺", (o) => String(o.finishing || "")],
    ["装订/后道", (o) => String(o.binding || "")],
    [
      "示例估算",
      (o) =>
        o.estimate?.status === "partial"
          ? "部分费用可算，非完整总价"
          : o.estimate?.status === "blocked"
            ? "待补充计价依据"
            : String((o as Record<string, unknown>).refPrice || ""),
    ],
    ["交期参考", (o) => String((o as Record<string, unknown>).leadDetail || (o as Record<string, unknown>).lead || "")],
    ["适用", (o) => String((o as Record<string, unknown>).score || "")],
  ];

  return (
    <div className="mx-auto max-w-[900px] space-y-4">
      <div className="phase-intro flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="m-0 font-serif text-lg font-bold text-ink-1">按用途选择合适的方案</h3>
          <p className="m-0 mt-1 text-xs text-ink-3">
            对比同一产品与数量。差异来自材料、工艺和印刷方式；费用均为示例估算。
          </p>
        </div>
        <button
          id="request-options"
          type="button"
          disabled={archived || busy}
          onClick={() => void callTool("recommend_processes")}
          className="secondary-action inline-flex items-center gap-1.5 rounded-sm border border-border-2 bg-card px-3 py-1.5 text-xs font-semibold text-ink-1 shadow-card transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {options.length ? "重新生成本项方案" : "生成本项方案"}
        </button>
      </div>

      {/* Empty prompt when no options yet */}
      <div
        id="compare-empty"
        hidden={options.length > 0}
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-border-2 bg-card/70 px-4 py-3 text-xs text-ink-2"
      >
        <span>
          {hasProduct
            ? "参数还没齐：先补必要参数，或直接点“生成本项方案”。未标定的费用会明确列出。"
            : "这里会比较同一产品的不同工艺方案；先在对话里说明要印什么，再回来比较。"}
        </span>
        {!hasProduct && (
          <button
            type="button"
            onClick={() => {
              setView("intake");
              setTimeout(() => document.getElementById("message-input")?.focus(), 0);
            }}
            className="secondary-action rounded-xs border border-border-2 bg-card px-2.5 py-1 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
          >
            回对话补充
          </button>
        )}
      </div>

      {/* Independent Price Estimate Panel */}
      <section
        id="estimate-panel"
        aria-live="polite"
        hidden={!latestEstimate}
        className="estimate-panel rounded-md border border-border-1 border-l-[3px] border-l-brass bg-card p-4 shadow-card"
      >
        {latestEstimate && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 font-serif text-base font-bold text-ink-1">
                {ESTIMATE_STATUS_LABELS[latestEstimate.status || ""] || "示例估算"}
              </h3>
              <button
                type="button"
                disabled={archived || busy}
                onClick={() => void callTool("estimate_price")}
                className="secondary-action rounded-xs border border-border-2 bg-stage px-2.5 py-1 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
              >
                更新估算
              </button>
            </div>
            <p className="estimate-total tabular-nums m-0 font-mono text-xl font-bold text-accent">
              {latestEstimate.status === "ready"
                ? String((latestEstimate as Record<string, unknown>).displayRange || "")
                : latestEstimate.status === "partial"
                  ? `已知费用小计 ¥${String((latestEstimate as Record<string, unknown>).knownSubtotal || "0.00")}，不代表总价`
                  : "当前不提供完整价格区间"}
            </p>
            <p className="estimate-scope m-0 text-[11.5px] text-ink-3">
              订单版本 r{state.revision ?? 0} · 不含税 / 出厂 · 不含运输、打样及文件修改
            </p>
            <PriceDetailsDisclosure estimate={latestEstimate} />
          </div>
        )}
      </section>

      {/* Recommended Process Options — Cards first for quick choice, diff table below without repeating fields */}
      <div id="recommendations" hidden={!options.length} className="recommendations space-y-3.5">
        <div className="recommendation-heading flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="m-0 font-serif text-base font-bold text-ink-1">推荐工艺方案</h3>
            {comparable && (
              <span id="option-note" className="option-note text-xs text-ink-3">
                {activeSnap.order?.productType || "当前产品"} ·{" "}
                {activeSnap.order?.quantity || "数量待确认"} · {activeSnap.order?.size || "尺寸待确认"}
              </span>
            )}
          </div>
          <span
            id="recommendation-count"
            className="recommendation-count tabular-nums rounded-full border border-border-1 bg-subtle px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-2"
          >
            {options.length} 个方案
          </span>
        </div>

        {/* Focused Tier Cards (Price & Lead-Time highlight + summary + collapsible rationale/breakdown) */}
        <div
          id="option-list"
          className="option-list grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3"
        >
          {options.map((option, index) => {
            const raw = option as Record<string, unknown>;
            const selected =
              state.selectedOption === option.id || state.activeItemSelectedOption === option.id;
            const isRec = String(raw.score || "") === "综合推荐" || index === 1;
            const expanded = Boolean(expandedOptions[option.id]);
            const priceText =
              option.estimate?.status === "partial"
                ? `已知小计 ¥${String((option.estimate as Record<string, unknown>).knownSubtotal || "0.00")}`
                : option.estimate?.status === "blocked"
                  ? "暂不能估算"
                  : String(raw.refPrice || "待估算");
            const rawLead = String(raw.leadDetail || raw.lead || "待确认");
            const leadText = rawLead.replace(/[（(][^）)]*示例[^）)]*[）)]/g, "").trim() || rawLead;

            return (
              <article
                key={option.id}
                aria-label={option.title}
                className={cn(
                  "option-card relative flex flex-col gap-2.5 rounded-md border bg-card p-4 shadow-card transition-all",
                  selected
                    ? "selected border-ok ring-1 ring-ok/30"
                    : isRec
                      ? "border-border-brass"
                      : "border-border-1",
                )}
              >
                <div className="option-card-heading flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h4 className="m-0 truncate font-serif text-base font-bold text-ink-1">
                      {option.title}
                    </h4>
                    {isRec && (
                      <span className="option-badge inline-flex shrink-0 items-center gap-0.5 rounded-full bg-brass-soft px-2 py-0.5 text-[10.5px] font-bold text-brass">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        推荐
                      </span>
                    )}
                  </div>
                  <span className="option-score shrink-0 text-[11px] font-semibold text-brass">
                    {String(raw.score || "")}
                  </span>
                </div>

                {/* Key Decision Figures Only (full-width price so range never truncates) */}
                <div className="option-key-metrics space-y-1.5 rounded-sm bg-stage px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span className="text-[10.5px] text-ink-3">示例估算</span>
                    <strong className="tabular-nums font-mono text-[13px] font-bold text-ink-1">
                      {priceText}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-border-1/60 pt-1 text-[11.5px]">
                    <span className="text-[10.5px] text-ink-3">交期参考</span>
                    <strong className="tabular-nums font-medium text-ink-2">
                      {leadText}
                    </strong>
                  </div>
                </div>

                <p className="m-0 text-xs leading-relaxed text-ink-2">
                  {String(raw.description || "")}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedOptions((prev) => ({ ...prev, [option.id]: !prev[option.id] }))
                  }
                  className="option-details-toggle w-fit text-xs font-semibold text-accent hover:underline"
                >
                  {expanded ? "收起推荐理由" : "展开推荐理由"}
                </button>

                <div className="option-details space-y-2 text-xs text-ink-2" hidden={!expanded}>
                  {Boolean(raw.reason) && <p className="m-0">适合：{String(raw.reason)}</p>}
                  {Boolean(raw.risk) && <p className="m-0 text-warn">注意：{String(raw.risk)}</p>}
                  {option.estimate && <PriceDetailsDisclosure estimate={option.estimate} />}
                </div>

                <button
                  type="button"
                  aria-pressed={selected}
                  disabled={selected || archived || busy}
                  onClick={(event) => {
                    const cardEl = event.currentTarget.closest(".option-card");
                    void chooseOption(option.id).then(() => {
                      requestAnimationFrame(() => {
                        if (useLayoutStore.getState().view !== "compare") return;
                        const active = document.activeElement;
                        if (
                          !active ||
                          active === document.body ||
                          active === document.documentElement
                        ) {
                          const toggle = cardEl?.querySelector<HTMLElement>(".option-details-toggle");
                          const target =
                            toggle && toggle.isConnected && toggle.getClientRects().length > 0
                              ? toggle
                              : document.getElementById("request-options");
                          target?.focus({ preventScroll: true });
                        }
                      });
                    });
                  }}
                  className={cn(
                    "choose-option secondary-action mt-auto inline-flex w-full items-center justify-center gap-1.5 rounded-sm px-3 py-2 text-xs font-semibold transition-colors",
                    selected
                      ? "border border-border-ok bg-ok-soft text-ok"
                      : "border border-border-2 bg-stage text-ink-1 hover:border-accent hover:bg-accent hover:text-[var(--ink-on-accent)]",
                  )}
                >
                  {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {selected ? "已选此方案" : `选择${option.title}`}
                </button>
              </article>
            );
          })}
        </div>

        {/* Comparison Matrix Table (Defaults to diffs so unchanged specs don't clutter) */}
        <div
          id="option-compare"
          hidden={!comparable}
          className="option-compare space-y-2 rounded-md border border-border-1 bg-card p-3 shadow-card"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-ink-1">跨方案参数对比</span>
            <label className="compare-filter inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-ink-2">
              <input
                type="checkbox"
                checked={onlyDiff}
                onChange={(e) => setOnlyDiff(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              只看方案差异
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border-1 bg-stage">
                  <th className="px-2.5 py-2 text-left font-semibold text-ink-2">维度</th>
                  {options.map((opt, idx) => (
                    <th
                      key={opt.id}
                      className={cn(
                        "px-2.5 py-2 text-left font-bold text-ink-1",
                        idx === recommendedIdx && "recommended bg-accent-soft/50 text-accent",
                      )}
                    >
                      {opt.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compareRows.map(([label, pick]) => {
                  const vals = options.map(pick);
                  const diff = new Set(vals).size > 1;
                  if (onlyDiff && !diff) return null;
                  return (
                    <tr
                      key={label}
                      className={cn(
                        "border-b border-border-1/60 last:border-b-0",
                        diff ? "different-option-value" : "same-option-value",
                      )}
                    >
                      <th
                        className={cn(
                          "px-2.5 py-2 text-left font-semibold whitespace-nowrap",
                          diff ? "text-accent" : "text-ink-2",
                        )}
                      >
                        {label}
                      </th>
                      {vals.map((val, idx) => (
                        <td
                          key={idx}
                          className={cn(
                            "px-2.5 py-2 text-ink-1",
                            idx === recommendedIdx && "recommended bg-accent-soft/25 font-medium",
                          )}
                        >
                          {val || "未填"}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <p className="option-estimate-label m-0 text-[11px] text-ink-3">
          以上均为本地示例参数估算，不含税费/运输/打样；实际报价、产能与交期均以供应商最终核实为准。
        </p>
      </div>

      {/* Interactive Pricing Simulator */}
      <PricingSimulator />
    </div>
  );
}
