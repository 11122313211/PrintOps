import { DIMENSION_LABELS, hasValue } from "@/constants/domain";
import { cn } from "@/lib/cn";
import { findReviewField, useSessionStore } from "@/stores/useSessionStore";
import type { OrderItem } from "@/types/order";
import { InlineEditableInput } from "./InlineEditableInput";

const SUMMARY_FIELDS: ReadonlyArray<[string, string]> = [
  ["quantity", "数量"],
  ["pages", "页数"],
  ["paper", "材料"],
  ["printing", "颜色"],
  ["finishing", "表面工艺"],
  ["binding", "后道/装订"],
  ["deadline", "交期"],
  ["uploadedFile", "文件"],
];

const BASE_EDIT_FIELDS: ReadonlyArray<[string, string]> = [
  ["quantity", "数量"],
  ["size", "成品尺寸"],
  ["pages", "页数"],
  ["paper", "纸张/材料"],
  ["printing", "印刷颜色"],
  ["finishing", "表面工艺"],
  ["binding", "后道/装订"],
  ["deadline", "交期"],
];

const SPEC_LABELS: Record<string, string> = {
  cardStock: "名片材质",
  cardCorners: "圆角",
  folding: "折页方式",
  bleed: "出血",
  labelMaterial: "标签面材",
  labelShape: "标签形状",
  adhesive: "胶水类型",
  boxSize: "盒体尺寸",
  boxSizeInner: "内尺寸",
  boxSizeOuter: "外尺寸",
  boxStructure: "盒型结构",
  dieCut: "刀模文件",
  bagSize: "袋体尺寸",
  bagMaterial: "袋体材料",
  handle: "提手方式",
  cupVolume: "容量",
  cupMaterial: "杯身材料",
  innerCoating: "内淋膜",
  displayMaterial: "展示介质",
  install: "安装加工",
  hangHole: "挂孔",
  string: "穿绳/配件",
};

function formatSummaryValue(val: unknown): string {
  if (typeof val === "object" && val !== null) {
    return String((val as Record<string, unknown>).fileName || "");
  }
  return String(val ?? "");
}

export function MultiProductPanel() {
  const sessionId = useSessionStore((s) => s.sessionId);
  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const focusItem = useSessionStore((s) => s.focusItem);
  const changeField = useSessionStore((s) => s.changeField);

  const items: OrderItem[] = Array.isArray(state.order?.items)
    ? state.order.items.filter((i): i is OrderItem => Boolean(i && typeof i === "object"))
    : [];
  const isMulti = items.length >= 2;
  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;

  const valMap = new Map(
    (state.validation?.itemValidations || []).map((v) => {
      const raw = v as Record<string, unknown>;
      return [Number(raw.index ?? raw.itemIndex), raw];
    }),
  );

  return (
    <div id="multi-product-panel" hidden={!isMulti} className="multi-product-panel mb-3 space-y-2">
      <div className="multi-product-heading flex items-center justify-between text-xs font-bold text-ink-1">
        <span>独立产品项</span>
        <span
          id="multi-product-count"
          className="multi-product-count tabular-nums rounded-full bg-subtle px-2 py-0.5 font-mono text-[11px] text-ink-2"
        >
          {items.length} 项
        </span>
      </div>
      <p className="multi-product-note m-0 text-[11px] leading-relaxed text-ink-3">
        每个产品的数量、尺寸和工艺需要分别确认，完成拆分前不会合并报价。
      </p>

      <div id="multi-product-list" data-order-id={sessionId} className="multi-product-list space-y-2">
        {items.map((item, index) => {
          const isActive = state.activeItemIndex === index;
          const itemVal = valMap.get(index);
          const missingList = [
            ...(Array.isArray(itemVal?.missing) ? (itemVal.missing as string[]) : []),
            ...(Array.isArray(itemVal?.productMissing) ? (itemVal.productMissing as string[]) : []),
          ];
          const statusText = isActive
            ? "当前处理"
            : item.selectedOption
              ? "已选方案"
              : itemVal?.ok
                ? "基础字段已齐"
                : missingList.length
                  ? `待补 ${missingList[0]}`
                  : "待逐项确认";

          const specs = (item.productSpecs || {}) as Record<string, unknown>;
          const dims = (item.dimensions || {}) as Record<string, string | undefined>;
          const paramDefs = Array.isArray(itemVal?.parameters)
            ? (itemVal.parameters as Array<{ key: string; label?: string; required?: boolean }>)
            : [];

          const editSpecs: Array<{
            key: string;
            label: string;
            path: string;
            value: string;
            required: boolean;
          }> = [
            ...BASE_EDIT_FIELDS.map(([key, label]) => ({
              key,
              label,
              path: key,
              value: String(item[key] ?? ""),
              required: false,
            })),
            ...Object.entries(DIMENSION_LABELS)
              .filter(([key]) => key !== "finishedSize")
              .map(([key, label]) => ({
                key,
                label,
                path: `dimensions.${key}`,
                value: String(dims[key] ?? ""),
                required: false,
              })),
            ...paramDefs.map((p) => ({
              key: p.key,
              label: p.label || p.key,
              path: `productSpecs.${p.key}`,
              value: String(specs[p.key] ?? ""),
              required: Boolean(p.required),
            })),
          ];

          return (
            <details
              key={item.itemId || index}
              data-item-id={item.itemId || String(index)}
              open={isActive || index === 0}
              className={cn(
                "multi-product-item rounded-sm border p-2.5 text-xs",
                isActive ? "active border-accent bg-card shadow-card" : "border-border-1 bg-stage",
              )}
            >
              <summary className="flex cursor-pointer items-center justify-between gap-2 select-none">
                <span className="multi-product-item-heading flex min-w-0 items-center gap-1.5">
                  <span className="multi-product-item-index tabular-nums rounded-xs bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-brass">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <strong className="truncate text-ink-1">
                    {item.productType || `产品项 ${index + 1}`}
                  </strong>
                </span>
                <span
                  className={cn(
                    "multi-product-status shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                    itemVal?.ok || isActive
                      ? "ready bg-ok-soft text-ok"
                      : "attention bg-warn-soft text-warn",
                  )}
                >
                  {statusText}
                </span>
              </summary>

              <div className="multi-product-item-body mt-2.5 space-y-2 border-t border-border-1/70 pt-2">
                <dl className="multi-product-fields m-0 grid grid-cols-2 gap-x-2 gap-y-1 text-[11.5px]">
                  {SUMMARY_FIELDS.map(([k, label]) => {
                    const text = formatSummaryValue(item[k]);
                    if (!hasValue(text)) return null;
                    return (
                      <div key={k}>
                        <dt className="text-ink-3">{label}</dt>
                        <dd className="m-0 font-medium text-ink-1">{text}</dd>
                      </div>
                    );
                  })}
                  {Object.entries(specs)
                    .slice(0, 4)
                    .map(([k, v]) =>
                      hasValue(v) ? (
                        <div key={k}>
                          <dt className="text-ink-3">{SPEC_LABELS[k] || k}</dt>
                          <dd className="m-0 font-medium text-ink-1">{String(v)}</dd>
                        </div>
                      ) : null,
                    )}
                </dl>

                {itemVal && (
                  <p className="multi-product-readiness m-0 text-[11px] text-ink-3">
                    {missingList.length
                      ? `本项信息度 ${Number(itemVal.readiness || 0)}% · 还需确认 ${missingList.join("、")}`
                      : `本项信息度 ${Number(itemVal.readiness || 0)}% · 基础字段已齐`}
                  </p>
                )}

                <details className="multi-product-editor rounded-xs border border-border-1 bg-card/70 p-2">
                  <summary className="cursor-pointer text-[11.5px] font-semibold text-ink-2 select-none hover:text-accent">
                    直接编辑本项
                  </summary>
                  <div className="multi-product-editor-grid mt-2 grid gap-2">
                    {editSpecs.map((spec) => {
                      const review = findReviewField(state, spec.path, item.itemId);
                      return (
                        <label
                          key={spec.path}
                          className={cn(
                            "multi-product-editor-field grid gap-1 text-[11px]",
                            spec.required && !hasValue(spec.value) && "missing",
                          )}
                        >
                          <span className="font-semibold text-ink-2">
                            {spec.required ? `${spec.label} *` : spec.label}
                          </span>
                          <InlineEditableInput
                            value={spec.value}
                            placeholder={spec.required ? `请填写${spec.label}` : spec.label}
                            ariaLabel={`${item.productType || "产品"} ${spec.label}`}
                            fieldPath={spec.path}
                            fieldKey={`item:${item.itemId ?? index}:${spec.path}`}
                            itemId={item.itemId}
                            disabled={archived || busy}
                            onCommit={(next) =>
                              void changeField(review, next ? "set" : "clear", next)
                            }
                          />
                          {review.status === "pending_confirmation" && (
                            <button
                              type="button"
                              disabled={archived || busy}
                              onClick={() => void changeField(review, "confirm")}
                              className="field-confirm mt-0.5 w-fit rounded-xs border border-border-ok bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok"
                            >
                              确认此值
                            </button>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </details>

                <button
                  type="button"
                  disabled={archived || busy}
                  onClick={() => void focusItem(item.itemId)}
                  className={cn(
                    "multi-product-focus w-full rounded-xs border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    isActive
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-border-2 bg-card text-ink-1 hover:border-accent hover:text-accent",
                  )}
                >
                  处理这一项
                </button>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
