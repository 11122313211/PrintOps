import { FIELD_LABELS, STEP_LABELS, TOOL_LABELS, hasValue } from "@/constants/domain";
import type { DecisionMeta, OrderData, OrderSnapshot, ReviewField, RunTraceEvent } from "@/types/order";

export interface TurnDeltaItem {
  fieldPath: string;
  label: string;
  value: string;
  prevValue: string;
  kind: "add" | "update";
  pending?: boolean;
}

export interface TurnPendingCandidate {
  field: ReviewField;
  fieldId: string;
  fieldPath: string;
  label: string;
  candidateValue: string;
  confidence: number | null;
  quote: string;
}

export interface TurnMeta {
  runId: string;
  runTrace: RunTraceEvent[];
  toolTrace: string[];
  decision: DecisionMeta | null;
  revision: number | null;
  workflowStage: string;
  workflowLabel: string;
  durationMs: number | null;
  deltas: TurnDeltaItem[];
  pendingCandidates: TurnPendingCandidate[];
  optionsCount: number;
  hasSelectedOption: boolean;
  canGenerate: boolean;
  orderGenerated: boolean;
  confirmed: boolean;
}

export interface ChatMessageEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  turnMeta?: TurnMeta | null;
}

const HIDDEN_DELTA_KEYS = new Set([
  "items",
  "productTypes",
  "quantityValue",
  "quantityUnit",
  "dimensions",
  "productSpecs",
  "uploadedFile",
  "itemId",
  "selectedOption",
  "orderGenerated",
]);

export function summarizeRunDuration(events: RunTraceEvent[] = []): number | null {
  if (!Array.isArray(events) || !events.length) return null;
  let summed = 0;
  let hasExplicit = false;
  for (const event of events) {
    const ms = Number(event?.durationMs);
    if (Number.isFinite(ms) && ms >= 0) {
      summed += ms;
      hasExplicit = true;
    }
  }
  const firstAt = Date.parse(events[0]?.at || "");
  const lastAt = Date.parse(events[events.length - 1]?.at || "");
  if (Number.isFinite(firstAt) && Number.isFinite(lastAt) && lastAt >= firstAt) {
    const wall = Math.round(lastAt - firstAt);
    return Math.max(wall, hasExplicit ? Math.round(summed) : 0);
  }
  return hasExplicit ? Math.round(summed) : null;
}

export function summarizeStepFlow(events: RunTraceEvent[] = [], toolTrace: string[] = []): string {
  const labelsOut: string[] = [];
  const pushUnique = (text: string) => {
    if (!text || labelsOut[labelsOut.length - 1] === text) return;
    labelsOut.push(text);
  };
  for (const event of events) {
    if (!event || event.step === "run") continue;
    if (event.tool && TOOL_LABELS[event.tool]?.[0]) {
      pushUnique(TOOL_LABELS[event.tool]![0]);
    } else if (STEP_LABELS[event.step]) {
      pushUnique(STEP_LABELS[event.step]!);
    } else if (event.step) {
      pushUnique(event.step);
    }
  }
  if (!labelsOut.length && Array.isArray(toolTrace)) {
    for (const item of toolTrace) pushUnique(String(item || ""));
  }
  return labelsOut.slice(0, 4).join(" → ") || "完成订单处理";
}

export function resolveCapsuleStatus(
  events: RunTraceEvent[] = [],
  pendingCount = 0,
): "ok" | "warn" | "error" {
  if (events.some((event) => event?.status === "failed" || event?.status === "error")) {
    return "error";
  }
  if (
    pendingCount > 0 ||
    events.some((event) =>
      ["blocked", "fallback", "rejected", "warning"].includes(event?.status || ""),
    )
  ) {
    return "warn";
  }
  return "ok";
}

export function buildTurnMeta(
  data: Partial<OrderSnapshot> = {},
  prevOrder: OrderData = {},
  updatedOrderKeys: Set<string> = new Set(),
  updatedSpecKeys: Set<string> = new Set(),
): TurnMeta {
  const order = data.order || {};
  const runTrace = Array.isArray(data.runTrace) ? data.runTrace : [];
  const toolTrace = Array.isArray(data.toolTrace) ? data.toolTrace : [];
  const reviewFields = Array.isArray(data.review?.fields) ? data.review.fields : [];
  const activeIdx = typeof data.activeItemIndex === "number" ? data.activeItemIndex : -1;
  const activeItemId = data.activeItemId || (activeIdx >= 0 ? order.items?.[activeIdx]?.itemId : null) || null;

  const deltas: TurnDeltaItem[] = [];
  const pendingFields = new Set(
    reviewFields
      .filter((f) => f?.status === "pending_confirmation")
      .map((f) => f.fieldPath),
  );
  for (const key of updatedOrderKeys) {
    if (HIDDEN_DELTA_KEYS.has(key)) continue;
    const value = order[key];
    if (!hasValue(value)) continue;
    const prevValue = prevOrder?.[key];
    deltas.push({
      fieldPath: key,
      label: FIELD_LABELS[key] || key,
      value: String(value),
      prevValue: hasValue(prevValue) ? String(prevValue) : "",
      kind: hasValue(prevValue) ? "update" : "add",
      pending: pendingFields.has(key),
    });
  }

  const prevSpecs = prevOrder?.productSpecs || {};
  const currentSpecs = order.productSpecs || {};
  const paramLabels = new Map(
    (data.productProfile?.parameters || []).map((item) => [item.key, item.label || item.key]),
  );
  for (const specKey of updatedSpecKeys) {
    const value = currentSpecs[specKey];
    if (!hasValue(value)) continue;
    const prevValue = prevSpecs[specKey];
    const specPath = `productSpecs.${specKey}`;
    deltas.push({
      fieldPath: specPath,
      label: paramLabels.get(specKey) || specKey,
      value: String(value),
      prevValue: hasValue(prevValue) ? String(prevValue) : "",
      kind: hasValue(prevValue) ? "update" : "add",
      pending: pendingFields.has(specPath),
    });
  }

  const pendingCandidates: TurnPendingCandidate[] = reviewFields
    .filter((field) => {
      if (field?.status !== "pending_confirmation") return false;
      if (activeItemId && field.itemId && field.itemId !== activeItemId) return false;
      return field.candidateValue != null && String(field.candidateValue).trim() !== "";
    })
    .map((field) => ({
      field,
      fieldId: field.fieldId,
      fieldPath: field.fieldPath,
      label: field.label || FIELD_LABELS[field.key] || field.fieldPath,
      candidateValue: String(field.candidateValue),
      confidence: Number.isFinite(Number(field.provenance?.confidence))
        ? Math.round(Number(field.provenance?.confidence) * 100)
        : null,
      quote: field.provenance?.evidence?.quote || "",
    }));

  const options = Array.isArray(data.options) ? data.options : [];
  const selectedOption = data.selectedOption || data.activeItemSelectedOption;

  return {
    runId: data.runId || "",
    runTrace,
    toolTrace,
    decision: data.decision || null,
    revision: Number.isInteger(data.revision) ? (data.revision as number) : null,
    workflowStage: data.workflowStage || data.stage || "collect",
    workflowLabel: data.workflowLabel || "",
    durationMs: summarizeRunDuration(runTrace),
    deltas,
    pendingCandidates,
    optionsCount: options.length,
    hasSelectedOption: Boolean(selectedOption),
    canGenerate: Boolean(data.review?.canGenerate),
    orderGenerated: Boolean(data.orderGenerated),
    confirmed: data.confirmation?.status === "confirmed",
  };
}
