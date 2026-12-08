import { useState } from "react";
import { ArrowRight, Check, ChevronDown, ShieldAlert, X } from "lucide-react";
import { STEP_LABELS, TOOL_CODES, TOOL_DISPLAY_LABELS, fmtMs } from "@/constants/domain";
import { resolveCapsuleStatus, summarizeStepFlow, type TurnMeta } from "@/engines/turnMeta";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";

interface TurnHarnessBlockProps {
  turnMeta: TurnMeta;
}

export function TurnHarnessBlock({ turnMeta }: TurnHarnessBlockProps) {
  const [showAllDeltas, setShowAllDeltas] = useState(false);
  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const changeField = useSessionStore((s) => s.changeField);
  const setView = useLayoutStore((s) => s.setView);
  const requestFieldFocus = useUiStore((s) => s.requestFieldFocus);

  const pendingPathSet = new Set(turnMeta.pendingCandidates.map((c) => c.fieldPath));
  const visibleDeltas = turnMeta.deltas.filter((d) => !d.pending && !pendingPathSet.has(d.fieldPath));
  const hasTrace = turnMeta.runTrace.length > 0 || Boolean(turnMeta.runId);
  const hasDeltas = visibleDeltas.length > 0;
  const hasGates = turnMeta.pendingCandidates.length > 0;
  const showCompareCta = turnMeta.optionsCount > 0 && !turnMeta.hasSelectedOption;
  const showReviewCta =
    !showCompareCta && (turnMeta.canGenerate || (turnMeta.orderGenerated && !turnMeta.confirmed));

  if (!hasTrace && !hasDeltas && !hasGates && !showCompareCta && !showReviewCta) {
    return null;
  }

  const capsuleStatus = resolveCapsuleStatus(turnMeta.runTrace, turnMeta.pendingCandidates.length);
  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;
  const fieldMap = new Map((state.review?.fields || []).map((f) => [f.fieldId, f]));

  return (
    <div className="harness-turn mt-2 grid max-w-full gap-2">
      {/* Collapsible Run Capsule */}
      {hasTrace && (
        <details
          data-run-id={turnMeta.runId || undefined}
          className={cn(
            "harness-capsule group overflow-hidden rounded-[4px_8px_8px_4px] border border-border-1 border-l-[3px] bg-stage text-[11.5px]",
            capsuleStatus === "ok" && "is-ok border-l-ok",
            capsuleStatus === "warn" && "is-warn border-l-brass",
            capsuleStatus === "error" && "is-error border-l-danger",
          )}
        >
          <summary className="harness-capsule-summary flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 text-ink-3 transition-colors select-none hover:bg-subtle/60 [&::-webkit-details-marker]:hidden">
            <span
              aria-hidden="true"
              className={cn(
                "harness-status-dot h-[7px] w-[7px] shrink-0 rounded-full",
                capsuleStatus === "ok" && "bg-ok",
                capsuleStatus === "warn" && "bg-brass",
                capsuleStatus === "error" && "bg-danger",
              )}
            />
            <span className="harness-flow-text font-medium text-ink-2">
              {summarizeStepFlow(turnMeta.runTrace, turnMeta.toolTrace)}
            </span>
            <span className="harness-metrics ml-auto inline-flex flex-wrap items-center gap-1.5">
              {hasDeltas && (
                <span className="harness-metric-pill is-delta rounded-full bg-ok-soft/75 px-1.5 py-0.5 text-[10.5px] font-semibold text-ok">
                  更新 {visibleDeltas.length} 项
                </span>
              )}
              {hasGates && (
                <span className="harness-metric-pill is-gate rounded-full bg-warn-soft/80 px-1.5 py-0.5 text-[10.5px] font-semibold text-warn">
                  {turnMeta.pendingCandidates.length} 项待确认
                </span>
              )}
              {turnMeta.durationMs !== null && (
                <span className="harness-metric-pill is-mono tabular-nums font-mono text-[10.5px] text-ink-3">
                  {fmtMs(turnMeta.durationMs)}
                </span>
              )}
            </span>
            <ChevronDown
              className="harness-capsule-caret h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>

          <div className="harness-capsule-body space-y-2 border-t border-border-1/80 bg-card/80 px-3 py-2.5">
            {turnMeta.decision?.reason && (
              <div className="harness-decision-line flex flex-wrap items-baseline gap-2 text-xs">
                <span className="harness-decision-tag rounded-xs bg-brass-soft px-1.5 py-0.5 text-[10.5px] font-bold text-brass">
                  {turnMeta.decision.humanConfirmationRequired ? "人工门禁" : "决策说明"}
                </span>
                <span className="harness-decision-text text-ink-2">{turnMeta.decision.reason}</span>
              </div>
            )}

            {turnMeta.runTrace.length > 0 && (
              <ol className="harness-trace-list m-0 list-none space-y-1.5 p-0">
                {turnMeta.runTrace.map((event, idx) => {
                  const codeText = event.tool
                    ? TOOL_CODES[event.tool] || "TL"
                    : event.step === "run"
                      ? "RN"
                      : "ST";
                  const titleText =
                    event.tool && TOOL_DISPLAY_LABELS[event.tool]?.[0]
                      ? `${STEP_LABELS[event.step] || event.step} · ${TOOL_DISPLAY_LABELS[event.tool]![0]}`
                      : STEP_LABELS[event.step] || event.step || "步骤";
                  const metricBits: string[] = [];
                  if (event.status === "metrics") {
                    if (event.protocol) metricBits.push(`协议 ${event.protocol}`);
                    if (Number(event.totalTokens) > 0) metricBits.push(`${event.totalTokens} tokens`);
                    if (Number(event.requestBytes) > 0) {
                      metricBits.push(`${(Number(event.requestBytes) / 1024).toFixed(1)} KB`);
                    }
                    if (event.truncated) metricBits.push("已裁剪");
                  }
                  const msVal = Number.isFinite(Number(event.durationMs))
                    ? event.durationMs
                    : event.latencyMs;

                  return (
                    <li
                      key={idx}
                      className={cn(
                        "harness-trace-item flex items-start gap-2 rounded-xs bg-stage/70 px-2 py-1.5",
                        `is-${event.status || "ok"}`,
                      )}
                    >
                      <span className="harness-trace-code mt-0.5 inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-xs bg-subtle font-mono text-[10px] font-bold text-brass">
                        {codeText}
                      </span>
                      <span className="harness-trace-main min-w-0 flex-1">
                        <strong className="block text-[11.5px] font-semibold text-ink-1">
                          {titleText}
                        </strong>
                        {event.detail && (
                          <small className="block text-[11px] text-ink-3">{event.detail}</small>
                        )}
                        {metricBits.length > 0 && (
                          <small className="block font-mono text-[10.5px] text-ink-3">
                            {metricBits.join(" · ")}
                          </small>
                        )}
                      </span>
                      {Number.isFinite(Number(msVal)) && (
                        <span className="harness-trace-ms tabular-nums shrink-0 font-mono text-[10.5px] text-ink-3">
                          {fmtMs(msVal)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="harness-capsule-foot flex flex-wrap items-center justify-between gap-2 border-t border-border-1/60 pt-1.5 text-[10.5px] text-ink-3">
              {turnMeta.runId && <code className="font-mono">run:{turnMeta.runId}</code>}
              {turnMeta.workflowLabel && <span>阶段：{turnMeta.workflowLabel}</span>}
            </div>
          </div>
        </details>
      )}

      {/* Field Delta Chips + Stage CTA (cap initial clutter at 4 chips with expand toggle) */}
      {(hasDeltas || showCompareCta || showReviewCta) && (
        <div className="harness-delta-bar flex flex-wrap items-center gap-1.5">
          {(showAllDeltas ? visibleDeltas : visibleDeltas.slice(0, 4)).map((delta) => (
            <button
              key={delta.fieldPath}
              type="button"
              data-field-path={delta.fieldPath}
              title={
                delta.prevValue
                  ? `${delta.label}：${delta.prevValue} → ${delta.value}（点击定位到订单草稿）`
                  : `${delta.label}：${delta.value}（点击定位到订单草稿）`
              }
              onClick={() => requestFieldFocus(delta.fieldPath)}
              className={cn(
                "harness-delta-chip inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors",
                delta.kind === "add"
                  ? "is-add border-border-ok bg-ok-soft/70 text-ok hover:bg-ok-soft"
                  : "is-update border-border-brass bg-brass-soft/80 text-brass hover:bg-brass-soft",
              )}
            >
              <span className="harness-delta-op font-mono font-bold">
                {delta.kind === "add" ? "+" : "~"}
              </span>
              <span>
                {delta.label}：{delta.value}
              </span>
            </button>
          ))}
          {visibleDeltas.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllDeltas((v) => !v)}
              className="harness-delta-more rounded-full border border-border-1 bg-card px-2 py-0.5 text-[11px] text-ink-2 hover:border-accent hover:text-accent"
            >
              {showAllDeltas ? "收起" : `+${visibleDeltas.length - 4} 项`}
            </button>
          )}
          {showCompareCta && (
            <button
              type="button"
              onClick={() => setView("compare")}
              className="harness-cta-chip inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-on-accent)] hover:bg-accent-hover"
            >
              比较 {turnMeta.optionsCount} 个工艺方案
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          {showReviewCta && (
            <button
              type="button"
              onClick={() => setView("review")}
              className="harness-cta-chip inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-on-accent)] hover:bg-accent-hover"
            >
              {turnMeta.orderGenerated ? "前往确认交接单" : "前往核对与交接"}
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Inline Human Confirmation Gates (Declaratively synced to server review.fields) */}
      {hasGates && (
        <div className="harness-gate-list space-y-1.5">
          {turnMeta.pendingCandidates.map((candidate) => {
            const latest = fieldMap.get(candidate.fieldId);
            const resolved = !latest || latest.status !== "pending_confirmation";
            const resolvedBadge =
              latest?.status === "confirmed"
                ? `已确认 · ${latest.value ?? ""}`.trim()
                : latest?.value
                  ? `已更新 · ${latest.value}`
                  : "已处理";

            return (
              <div
                key={candidate.fieldId}
                data-gate-field-id={candidate.fieldId}
                data-gate-candidate={candidate.candidateValue}
                className={cn(
                  "harness-gate-row flex flex-wrap items-center justify-between gap-2 rounded-sm border border-l-[3px] px-3 py-2 text-xs transition-colors",
                  resolved
                    ? "is-resolved border-border-ok border-l-ok bg-ok-soft/60"
                    : "border-border-warn border-l-warn bg-warn-soft/75",
                )}
              >
                <div className="harness-gate-info min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "harness-gate-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold",
                        resolved ? "bg-ok-soft text-ok" : "bg-card text-warn",
                      )}
                    >
                      {!resolved && <ShieldAlert className="h-3 w-3" aria-hidden="true" />}
                      {resolved ? resolvedBadge : "待确认候选"}
                    </span>
                    <strong className="text-ink-1">
                      {candidate.label}：{candidate.candidateValue}
                    </strong>
                    {candidate.confidence != null && (
                      <span className="harness-gate-conf tabular-nums font-mono text-[11px] text-ink-3">
                        置信度 {candidate.confidence}%
                      </span>
                    )}
                  </div>
                  {candidate.quote && (
                    <small className="harness-gate-quote block text-[11px] text-ink-3">
                      原文：“{candidate.quote}”
                    </small>
                  )}
                </div>

                <div className="harness-gate-actions flex shrink-0 items-center gap-1.5">
                  {resolved ? (
                    <span className="harness-gate-done inline-flex items-center gap-1 text-[11.5px] font-semibold text-ok">
                      {latest?.status === "confirmed" ? "✓ 已写入规格" : "已关闭"}
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={archived || busy}
                        onClick={() => void changeField(latest || candidate.field, "confirm")}
                        className="harness-gate-btn is-confirm inline-flex items-center gap-1 rounded-xs bg-ok px-2.5 py-1 text-[11.5px] font-semibold text-white hover:opacity-90"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        确认候选
                      </button>
                      <button
                        type="button"
                        disabled={archived || busy}
                        onClick={() => void changeField(latest || candidate.field, "reject")}
                        className="harness-gate-btn is-reject inline-flex items-center gap-1 rounded-xs border border-border-2 bg-card px-2 py-1 text-[11.5px] font-semibold text-ink-2 hover:border-danger hover:text-danger"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        拒绝
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
