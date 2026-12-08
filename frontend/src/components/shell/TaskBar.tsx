import { ArrowRight } from "lucide-react";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import type { ReviewIssue } from "@/types/order";

interface TaskBarProps {
  onLocateIssue: (issue: ReviewIssue) => void;
}

export function TaskBar({ onLocateIssue }: TaskBarProps) {
  const view = useLayoutStore((s) => s.view);
  const setView = useLayoutStore((s) => s.setView);
  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const generateOrder = useSessionStore((s) => s.generateOrder);
  const confirmOrder = useSessionStore((s) => s.confirmOrder);
  const exportOrder = useSessionStore((s) => s.exportOrder);

  const items = state.order?.items || [];
  const activeIdx = typeof state.activeItemIndex === "number" ? state.activeItemIndex : -1;
  const activeItem = activeIdx >= 0 ? items[activeIdx] : undefined;
  const context =
    items.length > 1
      ? activeItem
        ? `正在处理：第 ${activeIdx + 1} 项 · ${activeItem.productType || "产品"}`
        : "多产品订单 · 请先选择处理项"
      : `当前产品：${state.order?.productType || "尚未填写"}`;

  const issue = state.review?.issues?.find((entry) => entry.blocking);
  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;

  let title = "先说说你的印刷用途";
  let description = "可以从数量、用途或交期开始。";
  let label = "开始填写";
  let action = () => {
    setView("intake");
    setTimeout(() => document.getElementById("message-input")?.focus({ preventScroll: true }), 0);
  };

  const focusCompareOptions = () => {
    setView("compare");
    requestAnimationFrame(() => {
      const target =
        (document.querySelector("#option-list .option-card:nth-child(2) .choose-option:not(:disabled)") as HTMLElement | null) ||
        (document.querySelector("#option-list .choose-option:not(:disabled)") as HTMLElement | null) ||
        document.getElementById("request-options");
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      target?.focus({ preventScroll: true });
    });
  };

  if (archived) {
    title = "已归档，只读查看";
    description = "仍可从历史导出完整备份。";
    label = "查看交接资料";
    action = () => setView("review");
  } else if (!state.order?.productType && !items.length) {
    title = "先说说你的印刷用途";
    description = "可以从数量、用途或交期开始。";
    label = "开始填写";
  } else if (issue) {
    title = issue.message;
    description = `还有 ${state.review?.blockingCount ?? 1} 项需处理，确认后再交接。`;
    if (issue.action === "compare" && view === "compare") {
      label = "定位推荐方案";
      action = focusCompareOptions;
    } else {
      label = issue.action === "compare" ? "比较方案" : "处理这一项";
      action = () => onLocateIssue(issue);
    }
  } else if (state.confirmation?.status === "confirmed") {
    title = "交接单已确认";
    description = "可导出当前版本；供应商尚未接收。";
    label = "导出交接单";
    action = () => {
      setView("review");
      void exportOrder("markdown");
    };
  } else if (state.orderGenerated) {
    title = "核对交接单后确认";
    description = "检查各产品的数量、尺寸、材料和文件。";
    label = view === "review" ? "确认交接单" : "前往复核";
    action = () => {
      if (view === "review") void confirmOrder();
      else setView("review");
    };
  } else if (state.review?.canGenerate) {
    title = "生产参数与方案已齐备";
    description = "生成当前版本交接草稿，进入最终核对。";
    label = "生成交接草稿";
    action = () => {
      setView("review");
      void generateOrder();
    };
  } else if (state.options?.length) {
    title = "比较并选择本项方案";
    description = context;
    if (view === "compare") {
      label = "定位推荐方案";
      action = focusCompareOptions;
    } else {
      label = "比较方案";
      action = () => setView("compare");
    }
  } else if (state.order?.productType) {
    title = state.nextAction || "继续补充印刷参数";
    description = context;
    label = "继续填写";
  }

  return (
    <>
      <div
        className="task-bar shrink-0 flex flex-wrap items-center justify-between gap-3 border-t border-border-1 bg-card px-4 py-2.5 shadow-[0_-2px_8px_rgba(34,31,27,0.04)] sm:px-5"
        aria-label="当前任务"
        hidden={view === "intake"}
      >
        <div className="min-w-0 flex-1">
          <strong id="next-task-title" className="block truncate text-[13px] font-bold text-ink-1">
            {title}
          </strong>
          <small id="next-task-description" className="block truncate text-xs text-ink-3">
            {description}
          </small>
        </div>
        <button
          id="next-task-action"
          type="button"
          disabled={busy}
          onClick={action}
          className="primary-action inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-accent px-3.5 py-2 text-xs font-semibold text-[var(--ink-on-accent)] transition-colors hover:bg-accent-hover"
        >
          {label}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      <div className="sr-only" id="journey-announcement" role="status" aria-live="polite">
        {title}
      </div>
    </>
  );
}
