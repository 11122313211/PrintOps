import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronsUpDown,
  FileCheck2,
  GitCompareArrows,
  Upload,
} from "lucide-react";
import {
  DEFAULT_DRAFT_FIELDS,
  DIMENSION_LABELS,
  FIELD_LABELS,
  OVERVIEW_FIELDS,
  PRODUCT_DRAFT_FIELDS,
  QUOTE_STATUS_LABELS,
  hasValue,
} from "@/constants/domain";
import { formatProviderStatus } from "@/engines/dimensions";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { findReviewField, useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import type { FieldMetaEntry, ReviewIssue } from "@/types/order";
import { BlueprintPanel } from "../review/BlueprintPanel";
import { FileStatePanel } from "./FileStatePanel";
import { InlineEditableInput } from "./InlineEditableInput";
import { MultiProductPanel } from "./MultiProductPanel";
import { RiskPanel } from "./RiskPanel";

interface OrderPanelProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onLocateIssue: (issue: ReviewIssue) => void;
}

function needsConfirmation(meta: FieldMetaEntry | null | undefined): boolean {
  return meta?.status === "pending_confirmation" || Number(meta?.confidence) < 0.75;
}

export function OrderPanel({ fileInputRef, onLocateIssue }: OrderPanelProps) {
  const [dragOver, setDragOver] = useState(false);

  const isDesktop = useLayoutStore((s) => s.isDesktop);
  const view = useLayoutStore((s) => s.view);
  const mobilePane = useLayoutStore((s) => s.mobilePane);
  const draftGroupsOpen = useLayoutStore((s) => s.draftGroupsOpen);
  const setDraftGroupOpen = useLayoutStore((s) => s.setDraftGroupOpen);
  const toggleAllDraftGroups = useLayoutStore((s) => s.toggleAllDraftGroups);
  const setView = useLayoutStore((s) => s.setView);
  const setMobilePane = useLayoutStore((s) => s.setMobilePane);

  const state = useSessionStore((s) => s.state);
  const providers = useSessionStore((s) => s.providers);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const updatedOrderKeys = useSessionStore((s) => s.updatedOrderKeys);
  const updatedSpecKeys = useSessionStore((s) => s.updatedSpecKeys);
  const changeField = useSessionStore((s) => s.changeField);
  const uploadPdfFile = useSessionStore((s) => s.uploadPdfFile);
  const setPlatform = useSessionStore((s) => s.setPlatform);
  const refreshQuoteStatus = useSessionStore((s) => s.refreshQuoteStatus);
  const cancelQuoteRequest = useSessionStore((s) => s.cancelQuoteRequest);

  const focusRequest = useUiStore((s) => s.focusRequest);

  const order = state.order || {};
  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;
  const items = Array.isArray(order.items) ? order.items : [];
  const isMultiProduct = items.length > 1;

  // Focus inline draft field when requested from Harness Delta Chip or RiskPanel
  useEffect(() => {
    if (!focusRequest) return;
    const path = focusRequest.fieldPath;
    if (path.startsWith("productSpecs.") || path.startsWith("dimensions.") || ["size", "pages", "orientation"].includes(path)) {
      setDraftGroupOpen("specs", true);
    } else if (["paper", "printing", "finishing", "binding"].includes(path)) {
      setDraftGroupOpen("process", true);
    } else {
      setDraftGroupOpen("overview", true);
    }
    requestAnimationFrame(() => {
      const target = document.querySelector(
        `#order-panel [data-field-path="${CSS.escape(path)}"]`,
      ) as HTMLElement | null;
      if (target) {
        target.scrollIntoView({ block: "center", behavior: "smooth" });
        target.focus({ preventScroll: true });
      }
    });
  }, [focusRequest, setDraftGroupOpen]);

  const profileParams = state.productProfile?.parameters || [];
  const profileKeys = new Set(profileParams.map((p) => p.key));
  const configured =
    (order.productType && PRODUCT_DRAFT_FIELDS[order.productType]) || DEFAULT_DRAFT_FIELDS;
  const specKeys = configured.specs.filter((k) => !profileKeys.has(k));
  const processKeys = configured.process.filter((k) => !profileKeys.has(k));

  const missingLabels = Array.isArray(state.missingFields) ? state.missingFields : [];
  const updatedOrderSet = new Set(updatedOrderKeys);
  const updatedSpecSet = new Set(updatedSpecKeys);

  const getDisplayVal = (key: string): string => {
    if (isMultiProduct) {
      if (key === "productType") return items.map((i) => i.productType || "未分类").join(" + ");
      if (key === "quantity") {
        return items.map((i) => `${i.productType || "产品"}${i.quantity ? ` ${i.quantity}` : " 待定数量"}`).join("；");
      }
      if (key === "size") {
        const sizes = [...new Set(items.map((i) => i.size).filter(hasValue))];
        return sizes.length === 1 ? String(sizes[0]) : sizes.length > 1 ? "各产品尺寸不同（见产品项）" : "各产品分别确认";
      }
    }
    return String(order[key] ?? "");
  };

  const overviewFilled = OVERVIEW_FIELDS.filter((k) => hasValue(getDisplayVal(k))).length;
  const processFilled = processKeys.filter((k) => hasValue(getDisplayVal(k))).length;
  const allExpanded = draftGroupsOpen.overview && draftGroupsOpen.specs && draftGroupsOpen.process;

  const draftStatusText = archived
    ? "已归档"
    : state.confirmation?.status === "confirmed"
      ? "已确认"
      : state.orderGenerated
        ? "待确认"
        : state.review?.canGenerate
          ? "可生成"
          : "待补充";

  const activeIdx = typeof state.activeItemIndex === "number" ? state.activeItemIndex : -1;
  const activeItem = activeIdx >= 0 ? items[activeIdx] : undefined;
  const contextText =
    items.length > 1
      ? activeItem
        ? `正在处理：第 ${activeIdx + 1} 项 · ${activeItem.productType || "产品"}`
        : "多产品订单 · 请先选择处理项"
      : `当前产品：${order.productType || "尚未填写"}`;

  const selectedProvider = providers.find((p) => p.id === (order.platform || "generic"));
  const quoteRequests = state.quoteRequests || [];
  const activeQuote = state.quoteRequest || quoteRequests[quoteRequests.length - 1];
  const canCancelQuote = Boolean(
    activeQuote && ["awaiting_human_confirmation", "confirmed"].includes(activeQuote.status),
  );

  const extraDimensions = Object.entries(DIMENSION_LABELS)
    .map(([key, label]) => [key, label, order.dimensions?.[key]] as const)
    .filter(([key, , val]) => hasValue(val) && !(key === "finishedSize" && val === order.size));

  const renderFieldRow = (key: string, editable: boolean) => {
    const val = getDisplayVal(key);
    const labelText = FIELD_LABELS[key] || key;
    const perItem = key === "deadline" && isMultiProduct && !hasValue(val);
    const missing = !perItem && !hasValue(val) && missingLabels.includes(labelText);
    const meta = state.fieldMeta?.[key];
    const review = findReviewField(state, key);

    return (
      <div
        key={key}
        className={cn(
          "field-row grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2 py-1 text-xs",
          missing && "required-missing",
          updatedOrderSet.has(key) && "updated",
        )}
      >
        <span className="field-label flex items-center gap-1 font-medium text-ink-2">
          {missing && (
            <span
              className="tooltip-icon field-status-icon inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-danger-soft text-[10px] font-bold text-danger"
              role="img"
              aria-label="必填，补充后才能生成订单"
              title="必填，补充后才能生成订单"
            >
              !
            </span>
          )}
          <span className="truncate">{labelText}</span>
        </span>
        <span className="field-value-wrap flex min-w-0 flex-wrap items-center gap-1.5">
          {editable && key !== "platform" ? (
            <InlineEditableInput
              value={val}
              placeholder={missing ? "待补充" : "未设置"}
              ariaLabel={labelText}
              fieldPath={key}
              fieldKey={`order:${key}`}
              disabled={archived}
              onCommit={(next) => void changeField(review, next ? "set" : "clear", next)}
              className="min-w-0 flex-1"
            />
          ) : (
            <span className={cn("field-value text-ink-1", !hasValue(val) && "empty text-ink-3")}>
              {val || (perItem ? "按产品分别设置" : missing ? "待补充" : "未设置")}
            </span>
          )}
          {needsConfirmation(meta) && (
            <button
              type="button"
              disabled={archived || busy}
              onClick={() => void changeField(review, "confirm")}
              className="field-confirm rounded-xs border border-border-ok bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok hover:bg-ok hover:text-white"
            >
              确认此值
            </button>
          )}
        </span>
      </div>
    );
  };

  return (
    <aside
      id="order-panel"
      aria-label="订单草稿"
      className="order-section flex min-h-0 flex-col gap-3 overflow-y-auto border-l border-border-1 bg-order px-4 py-3.5"
    >
      {/* Mobile Sticky Return Bar */}
      <button
        id="mobile-back"
        type="button"
        onClick={() => setMobilePane("chat")}
        className="secondary-action rounded-sm border border-border-2 bg-card px-3 py-2 text-xs font-semibold text-ink-1 shadow-card"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>返回当前任务</span>
      </button>

      {/* Draft Header */}
      <div className="section-title order-title flex items-center justify-between gap-2">
        <div>
          <p className="eyebrow m-0 font-mono text-[10px] font-bold tracking-[0.16em] text-brass">
            ORDER DRAFT
          </p>
          <h2 className="m-0 font-serif text-lg font-bold text-ink-1">订单草稿</h2>
        </div>
        <div className="draft-title-actions flex items-center gap-1.5">
          <span
            id="draft-status"
            className="draft-status rounded-full border border-border-1 bg-card px-2.5 py-0.5 text-[11px] font-semibold text-ink-2"
          >
            {draftStatusText}
          </span>
          <button
            id="toggle-draft-groups"
            type="button"
            aria-label={allExpanded ? "收起全部订单分组" : "展开全部订单分组"}
            title={allExpanded ? "收起全部订单分组" : "展开全部订单分组"}
            onClick={toggleAllDraftGroups}
            className="draft-expand-button inline-flex h-7 w-7 items-center justify-center rounded-xs border border-border-2 bg-card text-ink-2 hover:border-accent hover:text-accent"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* View-Only Document Links */}
      <div className="order-document-links grid grid-cols-2 gap-2" aria-label="订单资料">
        <button
          type="button"
          data-view="compare"
          onClick={() => {
            if (!isDesktop && mobilePane === "order") setMobilePane("chat");
            setView("compare");
            requestAnimationFrame(() =>
              document.getElementById("phase-compare")?.focus({ preventScroll: true }),
            );
          }}
          className="tool-button inline-flex items-center justify-center gap-1.5 rounded-sm border border-border-2 bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-1 shadow-card transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
        >
          <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
          查看工艺方案
        </button>
        <button
          type="button"
          data-view="review"
          onClick={() => {
            if (!isDesktop && mobilePane === "order") setMobilePane("chat");
            setView("review");
            requestAnimationFrame(() =>
              document.getElementById("phase-review")?.focus({ preventScroll: true }),
            );
          }}
          className="tool-button inline-flex items-center justify-center gap-1.5 rounded-sm border border-border-2 bg-card px-2.5 py-1.5 text-xs font-semibold text-ink-1 shadow-card transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
        >
          <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          查看交接资料
        </button>
      </div>

      {/* Local PDF Drag-and-Drop Zone */}
      <button
        id="drop-zone"
        type="button"
        disabled={archived || busy}
        aria-label={`${contextText}，拖拽或点击上传 PDF 文件`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!archived && !busy) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file && !archived && !busy) void uploadPdfFile(file);
        }}
        className={cn(
          "drop-zone flex flex-col items-center justify-center gap-1 rounded-md border border-dashed px-3 py-3 text-center transition-colors",
          dragOver
            ? "border-accent bg-accent-soft text-accent"
            : "border-border-2 bg-card/70 text-ink-2 hover:border-accent hover:bg-card",
        )}
      >
        <Upload className="h-4 w-4 text-brass" aria-hidden="true" />
        <strong className="text-xs font-bold text-ink-1">拖拽 PDF 到这里</strong>
        <small className="text-[11px] text-ink-3">
          或点击选择文件 · 本地解析不上传原稿 · ≤20 MB
        </small>
      </button>

      {/* 3 Collapsible Draft Groups */}
      <div id="draft-groups" className="draft-groups space-y-2.5">
        {/* 01 Overview */}
        <details
          className="draft-group rounded-md border border-border-1 bg-card p-3 shadow-card"
          data-draft-group="overview"
          open={draftGroupsOpen.overview}
          onToggle={(e) => setDraftGroupOpen("overview", (e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex cursor-pointer items-center justify-between gap-2 select-none">
            <span className="draft-group-heading flex items-center gap-2">
              <span className="draft-group-index tabular-nums rounded-xs bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-brass">
                01
              </span>
              <span>
                <strong className="block text-xs font-bold text-ink-1">订单概览</strong>
                <small id="overview-meta" className="block text-[11px] text-ink-3">
                  {overviewFilled} / {OVERVIEW_FIELDS.length} 已填写
                </small>
              </span>
            </span>
          </summary>
          <div className="draft-group-body mt-2.5 border-t border-border-1/70 pt-2">
            <div id="overview-fields" className="field-list space-y-1">
              {OVERVIEW_FIELDS.map((k) => renderFieldRow(k, !isMultiProduct))}
            </div>
            <FileStatePanel />
          </div>
        </details>

        {/* 02 Product Specs + Multi-Product + Compact Blueprint */}
        <details
          className="draft-group rounded-md border border-border-1 bg-card p-3 shadow-card"
          data-draft-group="specs"
          open={draftGroupsOpen.specs}
          onToggle={(e) => setDraftGroupOpen("specs", (e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex cursor-pointer items-center justify-between gap-2 select-none">
            <span className="draft-group-heading flex items-center gap-2">
              <span className="draft-group-index tabular-nums rounded-xs bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-brass">
                02
              </span>
              <span>
                <strong className="block text-xs font-bold text-ink-1">产品规格</strong>
                <small id="specs-meta" className="block text-[11px] text-ink-3">
                  {order.productType || "待识别品类"}
                </small>
              </span>
            </span>
          </summary>
          <div className="draft-group-body mt-2.5 border-t border-border-1/70 pt-2">
            <MultiProductPanel />

            {(() => {
              const requiredParams = profileParams.filter((p) => p.required);
              const filledRequired = requiredParams.filter((p) =>
                hasValue(order.productSpecs?.[p.key] ?? order[p.key]),
              ).length;
              const isGeneric = profileParams.length === 0;
              const summaryText =
                isGeneric && order.productType
                  ? `已按「${order.productType}」收集通用印刷规格，具体工艺可在对比/交接阶段核对。`
                  : state.productProfile?.summary || "";
              const badgeText = isGeneric
                ? null
                : requiredParams.length === 0
                  ? "均为选填"
                  : `必填 ${filledRequired}/${requiredParams.length}`;
              const allReqMet = requiredParams.length > 0 && filledRequired === requiredParams.length;
              return (
                <div
                  id="product-context"
                  hidden={!summaryText}
                  className="product-context mb-2 flex items-center justify-between gap-2 rounded-xs bg-stage px-2.5 py-1.5 text-[11px]"
                >
                  <p id="product-profile-summary" className="m-0 text-ink-2">
                    {summaryText}
                  </p>
                  {badgeText && (
                    <span
                      id="product-profile-readiness"
                      className={cn(
                        "profile-readiness tabular-nums shrink-0 rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold",
                        allReqMet ? "bg-ok-soft text-ok" : "bg-subtle text-ink-2",
                      )}
                    >
                      {badgeText}
                    </span>
                  )}
                </div>
              );
            })()}

            <div
              id="parameter-form"
              aria-label="产品专属参数"
              className="parameter-form mb-2 space-y-1.5"
            >
              {!isMultiProduct &&
                profileParams.map((param) => {
                  const path = `productSpecs.${param.key}`;
                  const currentVal = String(order.productSpecs?.[param.key] ?? "");
                  const review = findReviewField(state, path);
                  return (
                    <label
                      key={param.key}
                      className={cn(
                        "parameter-field grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2 text-xs",
                        updatedSpecSet.has(param.key) && "updated",
                      )}
                    >
                      <span className="truncate font-medium text-ink-2">
                        {param.label}
                        {param.required ? " *" : ""}
                      </span>
                      <InlineEditableInput
                        value={currentVal}
                        placeholder={param.placeholder || (param.required ? "待补充" : "选填")}
                        ariaLabel={param.label}
                        fieldPath={path}
                        fieldKey={`order:${path}`}
                        disabled={archived || busy}
                        onCommit={(next) => void changeField(review, next ? "set" : "clear", next)}
                      />
                    </label>
                  );
                })}
            </div>

            <div id="spec-fields" className="field-list space-y-1">
              {specKeys.map((k) => renderFieldRow(k, !isMultiProduct))}
              {!isMultiProduct &&
                extraDimensions.map(([dimKey, label, val]) => {
                  const path = `dimensions.${dimKey}`;
                  const review = findReviewField(state, path);
                  const meta = state.fieldMeta?.[path];
                  return (
                    <div
                      key={dimKey}
                      className="field-row dimension-row grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2 py-1 text-xs"
                    >
                      <span className="field-label truncate font-medium text-ink-2">{label}</span>
                      <span className="field-value-wrap flex items-center gap-1.5">
                        <InlineEditableInput
                          value={String(val || "")}
                          ariaLabel={label}
                          fieldPath={path}
                          fieldKey={`order:${path}`}
                          disabled={archived || busy}
                          onCommit={(next) => void changeField(review, next ? "set" : "clear", next)}
                        />
                        {needsConfirmation(meta) && (
                          <button
                            type="button"
                            disabled={archived || busy}
                            onClick={() => void changeField(review, "confirm")}
                            className="field-confirm rounded-xs border border-border-ok bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok"
                          >
                            确认此值
                          </button>
                        )}
                      </span>
                    </div>
                  );
                })}
            </div>

            {/* Compact Interactive SVG Blueprint (suppressed while Review view shows full canvas blueprint to avoid double rendering) */}
            {view !== "review" ? (
              <BlueprintPanel id="spec-blueprint-host" compact={true} />
            ) : (
              hasValue(order.size || order.dimensions?.finishedSize || order.dimensions?.expandedSize || order.dimensions?.dieCutSize) && (
                <p className="m-0 mt-2 rounded-xs bg-stage px-2.5 py-1.5 text-[11px] text-ink-3">
                  印前规格蓝图已在中央“核对与交接”主视图完整展开。
                </p>
              )
            )}
          </div>
        </details>

        {/* 03 Production Process */}
        <details
          className="draft-group rounded-md border border-border-1 bg-card p-3 shadow-card"
          data-draft-group="process"
          open={draftGroupsOpen.process}
          onToggle={(e) => setDraftGroupOpen("process", (e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="flex cursor-pointer items-center justify-between gap-2 select-none">
            <span className="draft-group-heading flex items-center gap-2">
              <span className="draft-group-index tabular-nums rounded-xs bg-subtle px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-brass">
                03
              </span>
              <span>
                <strong className="block text-xs font-bold text-ink-1">生产工艺</strong>
                <small id="process-meta" className="block text-[11px] text-ink-3">
                  {processFilled} / {processKeys.length} 已填写
                </small>
              </span>
            </span>
          </summary>
          <div className="draft-group-body mt-2.5 border-t border-border-1/70 pt-2">
            <div id="process-fields" className="field-list space-y-1">
              {processKeys.map((k) => renderFieldRow(k, !isMultiProduct))}
            </div>
          </div>
        </details>
      </div>

      {/* Calm Onboarding / Active Risk Checklist */}
      <RiskPanel onLocateIssue={onLocateIssue} />

      {/* Target Platform & Supplier Capability */}
      <section
        className="provider-status rounded-md border border-border-1 bg-card p-3.5 text-xs shadow-card"
        aria-label="供应商连接状态"
      >
        <label className="platform-control grid gap-1.5">
          <span className="font-bold text-ink-2">目标平台</span>
          <select
            id="platform-select"
            aria-label="选择目标印刷平台"
            disabled={archived || busy}
            value={order.platform || "generic"}
            onChange={(e) => void setPlatform(e.target.value)}
            className="h-11 min-h-[44px] w-full rounded-sm border border-border-2 bg-stage px-2.5 text-xs text-ink-1"
          >
            {providers.length ? (
              providers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {formatProviderStatus(item)}
                </option>
              ))
            ) : (
              <option value="generic">通用印刷平台</option>
            )}
          </select>
        </label>
        <p id="provider-status" className="m-0 mt-2 text-[11.5px] leading-relaxed text-ink-3">
          {selectedProvider
            ? `${selectedProvider.name}：${formatProviderStatus(selectedProvider)}。${
                selectedProvider.verified ? "数据已经验证" : "生产能力、价格与交期均待供应商确认"
              }`
            : "未配置 · 仅生成本地草稿"}
        </p>
      </section>

      {/* Supplier Quote Status Panel */}
      <div
        id="quote-panel"
        hidden={!activeQuote?.requestId}
        className="quote-panel space-y-2 rounded-md border border-border-1 bg-card p-3.5 text-xs shadow-card"
      >
        <div className="quote-heading flex items-center justify-between gap-2">
          <h3 className="m-0 font-serif text-sm font-bold text-ink-1">供应商询价</h3>
          <span
            id="quote-status"
            className="quote-status rounded-full bg-brass-soft px-2 py-0.5 text-[11px] font-semibold text-brass"
          >
            {activeQuote ? QUOTE_STATUS_LABELS[activeQuote.status] || activeQuote.status : "暂无请求"}
          </span>
        </div>
        <p id="quote-message" className="quote-message m-0 text-ink-2">
          {activeQuote?.message || ""}
        </p>
        <div className="quote-meta flex items-center justify-between rounded-xs bg-stage px-2.5 py-1.5 text-[11px]">
          <span className="text-ink-3">请求编号</span>
          <code id="quote-request-id" className="font-mono font-bold text-ink-1">
            {activeQuote?.requestId || "--"}
          </code>
        </div>
        <div className="quote-actions flex gap-2">
          <button
            id="quote-refresh"
            type="button"
            disabled={archived || busy}
            onClick={() => void refreshQuoteStatus()}
            className="secondary-action flex-1 rounded-xs border border-border-2 bg-stage px-2.5 py-1.5 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
          >
            刷新状态
          </button>
          <button
            id="quote-cancel"
            type="button"
            disabled={!canCancelQuote || archived || busy}
            onClick={() => void cancelQuoteRequest()}
            className="secondary-action flex-1 rounded-xs border border-border-2 bg-card px-2.5 py-1.5 text-xs font-semibold text-danger hover:border-danger hover:bg-danger-soft"
          >
            取消询价
          </button>
        </div>
      </div>
    </aside>
  );
}
