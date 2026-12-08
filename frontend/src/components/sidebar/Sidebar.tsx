import { useEffect } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Layers,
  Plus,
  Settings,
  X,
} from "lucide-react";
import { ORDER_STATUS_LABELS, hasValue } from "@/constants/domain";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import type { OrderData, SpecPreset, ViewName } from "@/types/order";

const STEPS: ReadonlyArray<{
  step: "collect" | "recommend" | "confirm";
  view: ViewName;
  index: string;
  title: string;
  desc: string;
  tooltip: string;
}> = [
  {
    step: "collect",
    view: "intake",
    index: "01",
    title: "收集需求",
    desc: "告诉我想印什么",
    tooltip: "切换到需求收集与对话",
  },
  {
    step: "recommend",
    view: "compare",
    index: "02",
    title: "选择方案",
    desc: "比较效果与成本",
    tooltip: "切换到工艺方案对比（只读视图）",
  },
  {
    step: "confirm",
    view: "review",
    index: "03",
    title: "核对交接",
    desc: "确认规格与未决事项",
    tooltip: "切换到核对与交接资料（只读视图）",
  },
];

export function formatOrderTitle(order: OrderData = {}): string {
  if (Array.isArray(order.items) && order.items.length > 1) {
    const names = order.items.map((item) => item.productType || "产品").join("+");
    const summary = order.items
      .map((item) => `${item.productType || "产品"}${item.quantity ? ` ${item.quantity}` : ""}`)
      .join("；");
    return `${names} · ${summary}`;
  }
  return order.productType || order.quantity
    ? `${order.productType || "未分类"} · ${order.quantity || "待定数量"}`
    : "订单草稿";
}

export function formatHistoryTime(timestamp: string | number): string {
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(timestamp));
  } catch {
    return "";
  }
}

function presetTitle(fields: SpecPreset["fields"]): string {
  const parts = [fields.paper, fields.printing, fields.finishing, fields.binding].filter(Boolean);
  return parts.length ? parts.join(" · ") : "未命名规格";
}

function computeProgressPercent(state: ReturnType<typeof useSessionStore.getState>["state"]): number {
  if (typeof state.readiness === "number" && Number.isFinite(state.readiness)) {
    return Math.max(0, Math.min(100, Math.round(state.readiness)));
  }
  if (typeof state.validation?.readiness === "number") {
    return Math.max(0, Math.min(100, Math.round(state.validation.readiness)));
  }
  const order = state.order || {};
  const keys = ["productType", "quantity", "size", "paper", "printing", "deadline"] as const;
  const filled = keys.filter((k) => hasValue(order[k])).length;
  return Math.round((filled / keys.length) * 100);
}

function activeWorkflowStep(stage?: string): "collect" | "recommend" | "confirm" {
  if (stage === "confirm" || stage === "export") return "confirm";
  if (stage === "recommend" || stage === "quote") return "recommend";
  return "collect";
}

export function Sidebar() {
  const view = useLayoutStore((s) => s.view);
  const isDesktop = useLayoutStore((s) => s.isDesktop);
  const setView = useLayoutStore((s) => s.setView);
  const setSidebarCollapsed = useLayoutStore((s) => s.setSidebarCollapsed);

  const sessionId = useSessionStore((s) => s.sessionId);
  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const history = useSessionStore((s) => s.serverOrderHistory);
  const historySyncError = useSessionStore((s) => s.historySyncError);
  const specPresets = useSessionStore((s) => s.specPresets);
  const switchOrder = useSessionStore((s) => s.switchOrder);
  const archiveOrder = useSessionStore((s) => s.archiveOrder);
  const purgeOrder = useSessionStore((s) => s.purgeOrder);
  const exportOrderBackup = useSessionStore((s) => s.exportOrderBackup);
  const saveCurrentSpecPreset = useSessionStore((s) => s.saveCurrentSpecPreset);
  const applySpecPreset = useSessionStore((s) => s.applySpecPreset);
  const removeSpecPreset = useSessionStore((s) => s.removeSpecPreset);

  const openSettings = useUiStore((s) => s.openSettings);
  const openResetDialog = useUiStore((s) => s.openResetDialog);
  const presetDrawerOpen = useUiStore((s) => s.presetDrawerOpen);
  const highlightedPresetId = useUiStore((s) => s.highlightedPresetId);
  const setPresetDrawerOpen = useUiStore((s) => s.setPresetDrawerOpen);
  const historyMenu = useUiStore((s) => s.historyMenu);
  const openHistoryMenu = useUiStore((s) => s.openHistoryMenu);
  const closeHistoryMenu = useUiStore((s) => s.closeHistoryMenu);

  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;

  useEffect(() => {
    if (!presetDrawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPresetDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [presetDrawerOpen, setPresetDrawerOpen]);
  const percent = computeProgressPercent(state);
  const currentStep = activeWorkflowStep(state.workflowStage || state.stage);

  const order = state.order || {};
  const canSavePreset = [order.paper, order.printing, order.finishing, order.binding].some(hasValue);

  const memoryStatusText = archived
    ? "已归档 · 只读，可查看或导出；新建订单后可继续编辑。"
    : state.nextAction ||
      (state.stage === "confirm"
        ? "订单记忆已锁定，等待人工确认。"
        : order.productType
          ? "订单记忆已保存，可继续补充或修改。"
          : "等待第一条需求，Agent 将自动建立订单记忆。");

  const handleStepClick = (targetView: ViewName) => {
    closeHistoryMenu();
    if (!isDesktop) setSidebarCollapsed(true);
    setView(targetView);
    setTimeout(() => {
      const target =
        targetView === "intake"
          ? document.getElementById("message-input")
          : document.getElementById(`phase-${targetView}`);
      target?.focus({ preventScroll: true });
    }, 0);
  };

  const handleHistoryContextMenu = (
    event: React.MouseEvent | React.KeyboardEvent,
    orderId: string,
  ) => {
    event.preventDefault();
    if ("clientX" in event) {
      openHistoryMenu(orderId, event.clientX, event.clientY);
    } else {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      openHistoryMenu(orderId, rect.left + 12, rect.bottom + 4);
    }
  };

  return (
    <aside
      id="sidebar-panel"
      aria-label="订单进度"
      className="sidebar grid grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden border-r border-border-1 bg-sidebar"
    >
      {/* Brand Header */}
      <header className="sidebar-brand flex items-center justify-between gap-2 border-b border-border-1/70 px-3.5 py-3">
        <div className="brand-lockup flex min-w-0 items-center gap-2.5">
          <div
            className="brand-mark grid h-7 w-7 shrink-0 place-items-center rounded-[8px_3px_8px_3px] border border-border-accent bg-accent font-serif text-[11px] font-bold tracking-wider text-[var(--ink-on-accent)] shadow-[inset_0_0_0_1.5px_rgba(0,0,0,0.14)]"
            aria-hidden="true"
          >
            PO
          </div>
          <h1 className="m-0 font-serif text-[15px] font-bold tracking-tight whitespace-nowrap text-ink-1">
            印刷订单智能体
          </h1>
        </div>
        <button
          id="sidebar-close"
          type="button"
          hidden={isDesktop}
          aria-label="收起导航栏"
          title="收起导航栏"
          onClick={() => {
            setSidebarCollapsed(true);
            requestAnimationFrame(() =>
              document.getElementById("sidebar-toggle")?.focus({ preventScroll: true }),
            );
          }}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xs border border-border-2 bg-card text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </header>

      {/* Scrollable Sidebar Body: sticky top navigation + scrollable history + grounded decision */}
      <div className="sidebar-content flex min-h-0 flex-col gap-3 overflow-x-hidden overflow-y-auto px-3 py-3">
        {/* Current Order Identity & Actions */}
        <div className="sidebar-heading current-order-heading flex shrink-0 items-center justify-between gap-2">
          <div className="current-order-heading-copy min-w-0 flex-1">
            <span className="block text-[11px] font-semibold tracking-wide text-ink-3">
              当前订单
            </span>
            <span
              id="order-number"
              title={sessionId ? `订单编号：${sessionId.toUpperCase()}` : undefined}
              className="order-number tabular-nums block truncate font-mono text-xs font-bold text-ink-1"
            >
              {sessionId ? `订单 ${sessionId.toUpperCase()}` : "SESSION ----"}
            </span>
          </div>
          <div className="current-order-heading-actions flex shrink-0 items-center gap-1.5">
            <button
              id="settings-button"
              type="button"
              aria-haspopup="dialog"
              aria-label="设置与能力"
              title="打开设置与能力"
              onClick={() => openSettings("overview")}
              className="settings-launcher settings-launcher-compact inline-flex h-7 w-7 items-center justify-center rounded-xs border border-border-2 bg-card text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">设置与能力</span>
            </button>
            <button
              id="reset-order"
              type="button"
              disabled={busy}
              aria-label="新建订单"
              title="新建订单，当前订单保留在历史中"
              onClick={openResetDialog}
              className="secondary-action sidebar-new-order inline-flex h-7 shrink-0 items-center gap-1 rounded-xs border border-border-2 bg-card px-2 text-[11px] font-semibold whitespace-nowrap text-ink-1 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>新建订单</span>
            </button>
          </div>
        </div>

        {/* Progress + Interactive 3-Step Stepper */}
        <section className="progress-panel shrink-0 space-y-2.5">
          <div className="space-y-1">
            <div className="progress-line h-1.5 w-full overflow-hidden rounded-full bg-subtle">
              <span
                id="progress-bar"
                className="block h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${percent}%` }}
              />
            </div>
            <div className="progress-labels flex items-center justify-between text-[11px] text-ink-3">
              <span id="progress-stage">{state.workflowLabel || "需求收集"}</span>
              <strong id="progress-percent" className="tabular-nums font-mono font-bold text-accent">
                信息度 {percent}%
              </strong>
            </div>
          </div>

          <nav id="step-list" className="step-list grid gap-1.5" aria-label="订单阶段切换">
            {STEPS.map((item) => {
              const isViewing = view === item.view;
              const isStageActive = currentStep === item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  data-step={item.step}
                  data-view={item.view}
                  aria-current={isViewing ? "page" : undefined}
                  title={item.tooltip}
                  onClick={() => handleStepClick(item.view)}
                  className={cn(
                    "step group relative flex items-center gap-2.5 rounded-sm border px-2.5 py-2 text-left transition-all",
                    isStageActive && "active",
                    isViewing
                      ? "is-viewing border-border-accent bg-card text-ink-1 shadow-card"
                      : "border-transparent bg-transparent text-ink-2 hover:border-border-1 hover:bg-card/65 hover:text-ink-1",
                  )}
                >
                  {isViewing && (
                    <span
                      className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-accent"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={cn(
                      "step-index tabular-nums grid h-6 w-6 shrink-0 place-items-center rounded-xs font-mono text-[11px] font-bold transition-colors",
                      isViewing
                        ? "bg-accent text-[var(--ink-on-accent)]"
                        : isStageActive
                          ? "bg-accent-soft text-accent"
                          : "bg-subtle text-ink-3 group-hover:text-ink-1",
                    )}
                  >
                    {item.index}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-[12.5px] font-bold leading-tight">
                      {item.title}
                    </strong>
                    <small className="block truncate text-[11px] text-ink-3">{item.desc}</small>
                  </span>
                </button>
              );
            })}
          </nav>
        </section>

        {/* Order History List (Elevated visual priority with bounded internal scroll so it never overlaps panels below) */}
        <section
          className="history-panel flex min-h-[72px] flex-1 flex-col gap-2 overflow-hidden"
          aria-label="订单历史"
        >
          <div className="tool-panel-heading history-heading flex shrink-0 items-center justify-between text-[11px] font-bold tracking-wide text-ink-3">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3 w-3" aria-hidden="true" />
              订单历史
            </span>
            <span id="history-count" className="tabular-nums font-mono">
              {historySyncError ? "同步失败" : `${history.length} 单`}
            </span>
          </div>

          <div
            id="history-list"
            className="history-list min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5"
          >
            {!history.length ? (
              <p className="history-empty m-0 rounded-sm border border-dashed border-border-1 px-2.5 py-2 text-[11.5px] text-ink-3">
                开始填写后会自动记录。
              </p>
            ) : (
              history.map((item) => {
                const isCurrent = item.id === sessionId;
                const title = formatOrderTitle(item.order);
                const statusLabel = ORDER_STATUS_LABELS[item.status] || "编辑中";
                const timeStr = formatHistoryTime(item.updatedAt);
                const isMenuOpen = historyMenu.open && historyMenu.orderId === item.id;
                return (
                  <div
                    key={item.id}
                    className="history-row group relative flex items-center"
                  >
                    <button
                      type="button"
                      className={cn(
                        "history-item w-full rounded-sm border px-2.5 py-2 text-left transition-colors",
                        isCurrent
                          ? "border-border-2 bg-card shadow-card"
                          : "border-transparent bg-card/45 hover:border-border-1 hover:bg-card/85",
                      )}
                      data-session-id={item.id}
                      data-history-menu={item.id}
                      aria-current={isCurrent ? "true" : "false"}
                      aria-haspopup="menu"
                      aria-controls="history-context-menu"
                      aria-expanded={isMenuOpen}
                      aria-label={`${title}，${statusLabel}，${timeStr}`}
                      title={`${title} · ${statusLabel} · ${timeStr}`}
                      onClick={() => void switchOrder(item.id)}
                      onContextMenu={(e) => handleHistoryContextMenu(e, item.id)}
                      onKeyDown={(e) => {
                        if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
                          handleHistoryContextMenu(e, item.id);
                        }
                      }}
                    >
                      <strong className="block truncate text-[12px] font-semibold text-ink-1">
                        {title}
                      </strong>
                      <small className="history-meta mt-0.5 block truncate text-[11px] text-ink-3">
                        {statusLabel} · {timeStr}
                      </small>
                    </button>

                    <div
                      className="history-hover-actions pointer-events-none absolute right-0.5 flex items-center gap-1 rounded-xs bg-card/95 pl-1 opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100"
                      role="group"
                      aria-label={`订单操作：${title}`}
                    >
                      <button
                        type="button"
                        className="history-hover-action rounded-xs border border-border-1 bg-subtle px-1.5 py-0.5 text-[10.5px] font-medium text-ink-2 hover:border-accent hover:text-accent"
                        data-history-action="export"
                        data-order-id={item.id}
                        title="导出订单备份"
                        onClick={(e) => {
                          e.stopPropagation();
                          void exportOrderBackup(item.id);
                        }}
                      >
                        导出
                      </button>
                      {item.status !== "archived" ? (
                        <button
                          type="button"
                          className="history-hover-action rounded-xs border border-border-1 bg-subtle px-1.5 py-0.5 text-[10.5px] font-medium text-ink-2 hover:border-accent hover:text-accent"
                          data-history-action="archive"
                          data-order-id={item.id}
                          title="归档订单"
                          onClick={(e) => {
                            e.stopPropagation();
                            void archiveOrder(item.id);
                          }}
                        >
                          归档
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="history-hover-action rounded-xs border border-border-accent bg-danger-soft px-1.5 py-0.5 text-[10.5px] font-medium text-danger"
                          data-history-action="purge"
                          data-order-id={item.id}
                          title="永久删除归档订单"
                          onClick={(e) => {
                            e.stopPropagation();
                            void purgeOrder(item.id);
                          }}
                        >
                          删除
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Lightweight Collapsible Decision Summary (De-noised per UI Spec) */}
        <section
          className="decision-panel shrink-0 rounded-sm border border-border-1 bg-card/60 px-2.5 py-2 text-xs"
          aria-label="当前决策"
        >
          <details>
            <summary className="tool-panel-heading flex cursor-pointer list-none items-center justify-between gap-2 text-[11px] font-bold text-ink-2 select-none">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3 w-3 text-brass" aria-hidden="true" />
                当前决策
              </span>
              <span
                id="decision-confidence"
                className="rounded-full bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink-3"
              >
                {state.decision?.confidence ? String(state.decision.confidence) : "可解释"}
              </span>
            </summary>
            <div className="mt-2 space-y-1 border-t border-border-1/70 pt-2 text-[11.5px]">
              <strong id="workflow-label" className="block font-semibold text-ink-1">
                {state.workflowLabel || "需求收集"}
              </strong>
              <p id="decision-reason" className="m-0 leading-relaxed text-ink-2">
                {state.decision?.reason || "等待第一条需求。"}
              </p>
              <small id="decision-run" className="block font-mono text-[10.5px] text-ink-3">
                {state.runId ? `本次运行：${state.runId}` : "本次运行尚未开始"}
              </small>
              <small id="memory-status" className="block leading-snug text-ink-3">
                {memoryStatusText}
              </small>
            </div>
          </details>
        </section>
      </div>

      {/* Docked Spec Presets Footer Drawer */}
      <section
        className="preset-panel min-w-0 overflow-hidden border-t border-border-1 bg-sidebar px-3.5 py-2.5"
        aria-label="常用规格"
      >
        <div className="preset-compact flex items-center gap-1.5">
          <button
            id="save-preset"
            type="button"
            disabled={!canSavePreset || archived}
            title="把当前纸张、颜色、工艺与装订保存为常用组合，需要时从“常用”里点击复用"
            onClick={saveCurrentSpecPreset}
            className="preset-save inline-flex flex-1 items-center justify-center gap-1 rounded-xs border border-border-2 bg-card px-2 py-1.5 text-[11.5px] font-semibold text-ink-1 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
          >
            <span>＋ 保存常用</span>
          </button>
          <button
            id="preset-toggle"
            type="button"
            aria-expanded={presetDrawerOpen}
            aria-haspopup="true"
            title="展开常用规格列表，点击组合即可复用"
            onClick={() => setPresetDrawerOpen(!presetDrawerOpen)}
            className="preset-toggle inline-flex items-center gap-1 rounded-xs border border-border-2 bg-card px-2.5 py-1.5 text-[11.5px] font-semibold text-ink-2 transition-colors hover:border-accent hover:text-accent"
          >
            <span>常用</span>
            <span id="preset-count" className="tabular-nums font-mono text-accent">
              {specPresets.length}
            </span>
            {presetDrawerOpen ? (
              <ChevronDown className="preset-caret h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronRight className="preset-caret h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>

        <div
          id="preset-drawer"
          aria-label="常用规格列表"
          hidden={!presetDrawerOpen}
          className="preset-drawer mt-2 max-h-44 min-w-0 overflow-x-hidden overflow-y-auto rounded-sm border border-border-1 bg-card p-1.5 shadow-card"
        >
          <div id="preset-list" className="preset-list space-y-1">
            {!specPresets.length ? (
              <p className="preset-empty m-0 px-2 py-1.5 text-[11px] leading-relaxed text-ink-3">
                还没有常用规格。点“＋ 保存常用”把当前工艺组合存进来，点击即可复用。
              </p>
            ) : (
              specPresets.map((item) => {
                const title = presetTitle(item.fields);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "preset-item flex items-center gap-1 rounded-xs border p-1 transition-colors",
                      highlightedPresetId === item.id
                        ? "is-new border-border-accent bg-accent-soft"
                        : "border-border-1/70 bg-stage/60 hover:border-border-2",
                    )}
                  >
                    <button
                      type="button"
                      data-preset-id={item.id}
                      disabled={archived || busy}
                      onClick={() => void applySpecPreset(item.id)}
                      className="preset-apply min-w-0 flex-1 text-left"
                    >
                      <strong className="block truncate text-[11.5px] font-semibold text-ink-1">
                        {title}
                      </strong>
                      <small className="block text-[10.5px] text-ink-3">
                        {formatHistoryTime(item.createdAt)}
                      </small>
                    </button>
                    <button
                      type="button"
                      data-preset-id={item.id}
                      aria-label={`删除规格 ${title}`}
                      onClick={() => removeSpecPreset(item.id)}
                      className="preset-remove inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-xs text-ink-3 hover:bg-danger-soft hover:text-danger"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </aside>
  );
}
