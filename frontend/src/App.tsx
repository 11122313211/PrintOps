import { useCallback, useRef } from "react";
import { ComparePane } from "./components/compare/ComparePane";
import { IntakePane } from "./components/intake/IntakePane";
import { OrderPanel } from "./components/order/OrderPanel";
import { ReviewPane } from "./components/review/ReviewPane";
import { AppShell, useBootstrapSession } from "./components/shell/AppShell";
import { useLayoutStore } from "./stores/useLayoutStore";
import { useSessionStore } from "./stores/useSessionStore";
import { useUiStore } from "./stores/useUiStore";
import type { ReviewIssue } from "./types/order";

export function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  useBootstrapSession();

  const handleLocateIssue = useCallback(async (issue: ReviewIssue) => {
    const session = useSessionStore.getState();
    const layout = useLayoutStore.getState();
    const ui = useUiStore.getState();

    if (issue.itemId && issue.itemId !== session.state.activeItemId) {
      await session.focusItem(issue.itemId);
    }

    if (issue.action === "compare") {
      layout.setView("compare");
      setTimeout(() => {
        const btn =
          (document.querySelector(".choose-option:not(:disabled)") as HTMLElement | null) ||
          document.getElementById("request-options");
        btn?.focus({ preventScroll: true });
      }, 0);
      return;
    }

    if (issue.action === "upload") {
      layout.setView("intake");
      setTimeout(() => fileInputRef.current?.click(), 0);
      return;
    }

    // Keep simple missing single-product fixes right inside the desktop Order Draft pane
    const latest = useSessionStore.getState().state;
    const isMulti = Array.isArray(latest.order?.items) && latest.order.items.length > 1;
    const reviewEntry = (latest.review?.fields || []).find(
      (f) => f.fieldId === issue.fieldId || f.fieldPath === issue.fieldPath,
    );
    const needsReviewPane =
      reviewEntry?.status === "pending_confirmation" ||
      issue.kind === "candidate" ||
      issue.kind === "stale";

    if (
      layout.view === "intake" &&
      !isMulti &&
      !needsReviewPane &&
      issue.fieldPath &&
      layout.isDesktop &&
      !layout.orderCollapsed
    ) {
      ui.requestFieldFocus(issue.fieldPath);
      return;
    }

    if (issue.kind === "stale" && !issue.fieldId) {
      layout.setView("review");
      void session.generateOrder();
      return;
    }

    if (issue.fieldId) {
      layout.setView("review");
      ui.requestReviewFocus(issue.fieldId);
      return;
    }

    layout.setView("intake");
    setTimeout(() => document.getElementById("message-input")?.focus({ preventScroll: true }), 0);
  }, []);

  return (
    <AppShell
      intakeSlot={<IntakePane fileInputRef={fileInputRef} />}
      compareSlot={<ComparePane />}
      reviewSlot={<ReviewPane />}
      orderPanelSlot={<OrderPanel fileInputRef={fileInputRef} onLocateIssue={handleLocateIssue} />}
      onLocateIssue={(issue) => void handleLocateIssue(issue)}
    />
  );
}
