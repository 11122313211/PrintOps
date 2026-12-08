import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Copy, FileCheck2, FileCode2, FileSpreadsheet, FileText, Image, Printer } from "lucide-react";
import { REVIEW_FIELD_STATUS_LABELS } from "@/constants/domain";
import { renderMarkdown } from "@/engines/markdown";
import { cn } from "@/lib/cn";
import { reviewDraftKey } from "@/services/storage";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import type { ReviewField } from "@/types/order";
import { BlueprintPanel } from "./BlueprintPanel";

export function ReviewPane() {
  const sessionId = useSessionStore((s) => s.sessionId);
  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const reviewDrafts = useSessionStore((s) => s.reviewDrafts);
  const setReviewDraft = useSessionStore((s) => s.setReviewDraft);
  const changeField = useSessionStore((s) => s.changeField);
  const generateOrder = useSessionStore((s) => s.generateOrder);
  const confirmOrder = useSessionStore((s) => s.confirmOrder);
  const copyOrderSummary = useSessionStore((s) => s.copyOrderSummary);
  const exportOrder = useSessionStore((s) => s.exportOrder);
  const reviewFocusRequest = useUiStore((s) => s.reviewFocusRequest);

  const [checklistOpen, setChecklistOpen] = useState(true);
  const prevSessionRef = useRef(sessionId);

  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;

  useEffect(() => {
    if (prevSessionRef.current !== sessionId || !state.orderGenerated) {
      setChecklistOpen(!state.orderGenerated);
      prevSessionRef.current = sessionId;
    }
  }, [sessionId, state.orderGenerated]);

  // Honor external locate requests into review checklist
  useEffect(() => {
    if (!reviewFocusRequest) return;
    setChecklistOpen(true);
    requestAnimationFrame(() => {
      const row = document.querySelector(
        `.review-field[data-field-id="${CSS.escape(reviewFocusRequest.fieldId)}"]`,
      ) as HTMLElement | null;
      if (!row) return;
      const group = row.closest(".review-group") as HTMLDetailsElement | null;
      const editor = row.querySelector(".review-editor") as HTMLDetailsElement | null;
      if (group) group.open = true;
      if (editor) editor.open = true;
      row.scrollIntoView({ block: "center", behavior: "smooth" });
      const input = row.querySelector("input") as HTMLInputElement | null;
      input?.focus({ preventScroll: true });
    });
  }, [reviewFocusRequest]);

  const fields = (state.review?.fields || []).filter(
    (f) => f.required || f.value != null || f.candidateValue != null,
  );

  const groups = new Map<string, ReviewField[]>();
  for (const field of fields) {
    const key = field.itemId || "order";
    const list = groups.get(key) || [];
    list.push(field);
    groups.set(key, list);
  }
  // De-duplicate legacy `size` alias when `dimensions.finishedSize` is present in the same group
  for (const [key, list] of groups.entries()) {
    const hasFinishedSize = list.some((f) => f.fieldPath === "dimensions.finishedSize");
    if (hasFinishedSize) {
      groups.set(
        key,
        list.filter((f) => f.fieldPath !== "size"),
      );
    }
  }

  const doc = state.handoffDocument;
  const canGenerate = Boolean(state.review?.canGenerate) && !archived && !busy;
  const isConfirmed = Boolean(state.orderGenerated) && state.confirmation?.status === "confirmed";
  const showConfirm = Boolean(state.orderGenerated) && !isConfirmed;
  const exportable = Boolean(doc?.exportable);

  return (
    <div className="mx-auto max-w-[900px] space-y-4">
      <div className="phase-intro">
        <h3 className="m-0 font-serif text-lg font-bold text-ink-1">
          核对每个产品，再生成交接单
        </h3>
        <p className="m-0 mt-1 text-xs text-ink-3">
          检查数量、尺寸、材料与文件归属。当前只准备本地交接资料，尚未发送供应商。
        </p>
      </div>

      {/* Collapsible Parameter Review & Edit Checklist */}
      <details
        id="review-checklist-section"
        open={checklistOpen}
        onToggle={(e) => setChecklistOpen((e.currentTarget as HTMLDetailsElement).open)}
        className="rounded-md border border-border-1 bg-card p-4 shadow-card"
      >
        <summary className="cursor-pointer text-sm font-bold text-accent select-none">
          查看与修改生产参数
        </summary>

        <div id="review-checklist" data-order-id={sessionId} className="mt-3 space-y-3">
          {!fields.length ? (
            <p className="m-0 text-xs text-ink-3">填写需求后，这里会列出可核对的生产参数。</p>
          ) : (
            Array.from(groups.entries()).map(([itemId, entries]) => {
              const item = state.order?.items?.find((entry) => entry.itemId === itemId);
              const pendingCount = entries.filter(
                (f) =>
                  f.status === "pending_confirmation" ||
                  (f.status === "missing" && f.required),
              ).length;
              const defaultOpen = groups.size === 1 || state.activeItemId === itemId;

              return (
                <details
                  key={itemId}
                  data-item-id={itemId}
                  open={defaultOpen}
                  className="review-group rounded-sm border border-border-1 bg-stage p-3"
                >
                  <summary className="cursor-pointer text-xs font-bold text-ink-1 select-none">
                    {item
                      ? `${(entries[0]?.itemIndex ?? 0) + 1}. ${item.productType || "产品"}`
                      : "订单参数"}{" "}
                    · {pendingCount} 项需处理
                  </summary>

                  <div className="mt-2 divide-y divide-border-1/70 rounded-sm border border-border-1 bg-card">
                    {entries.map((field) => {
                      const display = field.value ?? field.candidateValue;
                      const key = reviewDraftKey(sessionId, field.fieldId);
                      const draft = reviewDrafts[key];
                      const currentVal = draft ? draft.value : String(display ?? "");
                      const statusLabel =
                        REVIEW_FIELD_STATUS_LABELS[field.status] ||
                        (field.value ? "已填写" : "未填写");
                      const isSizeField =
                        field.key === "size" || field.key.startsWith("dimensions.");
                      const quote = field.provenance?.evidence?.quote;

                      return (
                        <div
                          key={field.fieldId}
                          data-field-id={field.fieldId}
                          className="review-field px-3 py-2"
                        >
                          <div className="review-field-heading flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-baseline gap-2">
                              <strong className="shrink-0 text-xs font-bold text-ink-2">
                                {field.label}
                              </strong>
                              <p className="review-value m-0 min-w-0 truncate text-xs font-medium text-ink-1">
                                {display == null || display === "" ? (
                                  <span className="text-ink-3">
                                    {field.required ? "待补充" : "未设置"}
                                  </span>
                                ) : (
                                  String(display)
                                )}
                              </p>
                            </div>
                            <span
                              className={cn(
                                "field-state shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                                `state-${field.status}`,
                                field.status === "confirmed" || field.status === "filled" || field.status === "observed"
                                  ? "bg-ok-soft text-ok"
                                  : field.status === "missing" || field.status === "stale"
                                    ? "bg-danger-soft text-danger"
                                    : "bg-warn-soft text-warn",
                              )}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                            <details
                              className="review-editor text-xs open:w-full"
                              open={Boolean(draft) || undefined}
                            >
                              <summary className="cursor-pointer font-medium text-ink-3 select-none hover:text-accent">
                                编辑或清空
                              </summary>
                              <div className="mt-2 space-y-2 rounded-xs bg-stage p-2.5">
                                <input
                                  type="text"
                                  data-review-input={field.fieldId}
                                  disabled={archived || busy}
                                  aria-label={`核对 ${field.label} ${field.itemIndex != null ? `第 ${field.itemIndex + 1} 项` : "订单"}`}
                                  value={currentVal}
                                  onChange={(e) =>
                                    setReviewDraft(
                                      sessionId,
                                      field.fieldId,
                                      e.target.value,
                                      display ?? null,
                                    )
                                  }
                                  className="w-full rounded-xs border border-border-2 bg-card px-2.5 py-1.5 text-xs text-ink-1"
                                />
                                {isSizeField && (
                                  <small className="review-field-hint block text-[11px] text-ink-3">
                                    格式：宽×高 mm，如 50×50mm；圆形直径也请写成两轴；A4 等标准纸名可直接写。
                                  </small>
                                )}
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={archived || busy}
                                    onClick={() =>
                                      void changeField(
                                        field,
                                        currentVal.trim() ? "set" : "clear",
                                        currentVal.trim(),
                                      )
                                    }
                                    className="secondary-action rounded-xs border border-border-2 bg-card px-2.5 py-1 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
                                  >
                                    保存修改
                                  </button>
                                  {display != null && display !== "" && (
                                    <button
                                      type="button"
                                      disabled={archived || busy}
                                      onClick={() => void changeField(field, "clear")}
                                      className="secondary-action rounded-xs border border-border-1 bg-card px-2.5 py-1 text-xs font-medium text-ink-2 hover:border-danger hover:text-danger"
                                    >
                                      清空此字段
                                    </button>
                                  )}
                                </div>
                              </div>
                            </details>

                            {quote && (
                              <span className="field-evidence text-[11px] text-ink-3">
                                <details className="open:w-full">
                                  <summary className="cursor-pointer font-medium hover:text-ink-1">
                                    依据
                                  </summary>
                                  <p className="m-0 mt-1 rounded-xs bg-stage px-2 py-1 text-ink-2">
                                    {quote}
                                  </p>
                                </details>
                              </span>
                            )}
                          </div>

                          {draft && (
                            <p className="review-draft-status m-0 mt-1 text-[11px] font-medium text-warn">
                              {draft.baseValue !== (display ?? null)
                                ? "尚未保存的修改；服务器值已变化，请核对后保存。"
                                : "尚未保存的修改"}
                            </p>
                          )}

                          {field.status === "pending_confirmation" && (
                            <div className="field-review-actions mt-1.5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={archived || busy}
                                onClick={() => void changeField(field, "confirm")}
                                className="secondary-action rounded-xs border border-border-ok bg-ok-soft px-2.5 py-1 text-xs font-semibold text-ok hover:bg-ok hover:text-white"
                              >
                                确认候选值
                              </button>
                              <button
                                type="button"
                                disabled={archived || busy}
                                onClick={() => void changeField(field, "reject")}
                                className="secondary-action rounded-xs border border-border-accent bg-card px-2.5 py-1 text-xs font-semibold text-danger hover:bg-danger-soft"
                              >
                                拒绝候选
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            })
          )}
        </div>
      </details>

      {/* Wide Interactive SVG Prepress Blueprint */}
      <BlueprintPanel id="review-blueprint-host" compact={false} />

      {/* Prepress Proof-Sheet Style Handoff Preview */}
      <article
        id="handoff-preview"
        aria-label="交接单预览"
        className="handoff-document rounded-md border border-border-2 bg-card p-5 shadow-card"
      >
        {!exportable || !doc ? (
          <div className="space-y-1.5 py-2">
            <h3 className="m-0 font-serif text-base font-bold text-ink-1">交接单尚未就绪</h3>
            <p className="m-0 text-xs leading-relaxed text-ink-3">
              完成待处理项与方案选择后生成。未确认的候选不会写成确定的生产规格。
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-1 pb-2.5">
              <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.16em] text-brass">
                PRINTOPS / 本地交接资料
              </p>
              <div className="flex items-center gap-2">
                <span className="tabular-nums rounded-xs border border-border-1 bg-subtle px-2 py-0.5 font-mono text-[11px] font-bold text-ink-2">
                  r{doc.revision}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                    doc.confirmation?.status === "confirmed"
                      ? "bg-ok-soft text-ok"
                      : "bg-warn-soft text-warn",
                  )}
                >
                  {doc.confirmation?.status === "confirmed" ? "已人工确认 · 未外发" : "未确认草稿"}
                </span>
              </div>
            </div>
            <div
              className="handoff-content markdown-body"
              dangerouslySetInnerHTML={{
                __html: renderMarkdown(doc.markdown || doc.text || ""),
              }}
            />
          </div>
        )}
      </article>

      {/* Primary Handoff Lifecycle Actions */}
      <div className="order-actions flex flex-wrap items-center gap-2.5">
        <button
          id="generate-order"
          type="button"
          disabled={!canGenerate}
          onClick={() => void generateOrder()}
          className="primary-action inline-flex items-center gap-1.5 rounded-sm bg-accent px-4 py-2 text-xs font-semibold text-[var(--ink-on-accent)] shadow-card hover:bg-accent-hover"
        >
          <FileCheck2 className="h-4 w-4" aria-hidden="true" />
          {state.orderGenerated ? "重新生成订单草稿" : "生成订单草稿"}
        </button>

        <button
          id="confirm-order"
          type="button"
          hidden={!state.orderGenerated}
          disabled={isConfirmed || !showConfirm || archived || busy}
          onClick={() => void confirmOrder()}
          className="secondary-action inline-flex items-center gap-1.5 rounded-sm border border-border-ok bg-ok-soft px-4 py-2 text-xs font-semibold text-ok hover:bg-ok hover:text-white"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {isConfirmed ? "已确认交接单" : "确认交接单"}
        </button>

        <button
          id="copy-order"
          type="button"
          disabled={!exportable}
          onClick={() => void copyOrderSummary()}
          className="secondary-action inline-flex items-center gap-1.5 rounded-sm border border-border-2 bg-card px-3.5 py-2 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          复制订单信息
        </button>
      </div>

      {/* 5-Format Export Strip */}
      <div
        id="order-export"
        hidden={!exportable}
        className="order-export space-y-2 rounded-md border border-border-1 bg-card p-3.5 shadow-card"
      >
        <span id="export-label" className="block text-xs font-bold text-ink-2">
          导出订单
        </span>
        <div
          className="export-options grid grid-cols-2 gap-2 sm:grid-cols-5"
          aria-labelledby="export-label"
        >
          {[
            ["json", "JSON", FileCode2],
            ["csv", "CSV", FileSpreadsheet],
            ["markdown", "Markdown", FileText],
            ["print", "打印 / PDF", Printer],
            ["card", "工单小卡", Image],
          ].map(([fmt, label, Icon]) => {
            const IconComp = Icon as typeof FileText;
            return (
              <button
                key={String(fmt)}
                type="button"
                data-format={String(fmt)}
                onClick={() =>
                  void exportOrder(fmt as "json" | "csv" | "markdown" | "print" | "card")
                }
                className="export-option inline-flex items-center justify-center gap-1.5 rounded-sm border border-border-2 bg-stage px-2.5 py-2 text-xs font-semibold text-ink-1 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
              >
                <IconComp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{String(label)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
