import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { applyThemeToDocument, useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import type { ReviewIssue } from "@/types/order";
import { CommandPalette } from "../dialogs/CommandPalette";
import { ConfirmResetDialog } from "../dialogs/ConfirmResetDialog";
import { SettingsDialog } from "../dialogs/SettingsDialog";
import { WorkcardDialog } from "../dialogs/WorkcardDialog";
import { HistoryContextMenu } from "../sidebar/HistoryContextMenu";
import { Sidebar } from "../sidebar/Sidebar";
import { JourneyMetaBar } from "./JourneyMetaBar";
import { OperationErrorCard } from "./OperationErrorCard";
import { PaneSplitter } from "./PaneSplitter";
import { TaskBar } from "./TaskBar";
import { ToastHost } from "./ToastHost";
import { UndoBanner } from "./UndoBanner";
import { WorkspaceHeader } from "./WorkspaceHeader";

interface AppShellProps {
  intakeSlot: React.ReactNode;
  compareSlot: React.ReactNode;
  reviewSlot: React.ReactNode;
  orderPanelSlot: React.ReactNode;
  onLocateIssue: (issue: ReviewIssue) => void;
}

export function AppShell({
  intakeSlot,
  compareSlot,
  reviewSlot,
  orderPanelSlot,
  onLocateIssue,
}: AppShellProps) {
  const workspaceRef = useRef<HTMLElement | null>(null);

  const sidebarW = useLayoutStore((s) => s.sidebarW);
  const orderW = useLayoutStore((s) => s.orderW);
  const sidebarCollapsed = useLayoutStore((s) => s.sidebarCollapsed);
  const orderCollapsed = useLayoutStore((s) => s.orderCollapsed);
  const isDesktop = useLayoutStore((s) => s.isDesktop);
  const mobilePane = useLayoutStore((s) => s.mobilePane);
  const view = useLayoutStore((s) => s.view);
  const theme = useLayoutStore((s) => s.theme);
  const syncViewport = useLayoutStore((s) => s.syncViewport);
  const setSidebarCollapsed = useLayoutStore((s) => s.setSidebarCollapsed);
  const setView = useLayoutStore((s) => s.setView);

  const openPalette = useUiStore((s) => s.openPalette);
  const openSettings = useUiStore((s) => s.openSettings);

  // Sync theme to <html data-theme>
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Global responsive viewport sync + Ctrl/Cmd+K shortcut + Escape mobile drawer
  const lastFocusedPaneRef = useRef<"order" | "sidebar" | "main" | null>(null);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("#order-panel")) {
        lastFocusedPaneRef.current = "order";
      } else if (target.closest("#sidebar-panel")) {
        lastFocusedPaneRef.current = "sidebar";
      } else {
        lastFocusedPaneRef.current = "main";
      }
    };
    const onResize = () => {
      const active = document.activeElement;
      const bodyFallback = !active || active === document.body || active === document.documentElement;
      const inOrder =
        Boolean(active?.closest("#order-panel")) ||
        (bodyFallback && lastFocusedPaneRef.current === "order");
      const inSidebar =
        Boolean(active?.closest("#sidebar-panel")) ||
        (bodyFallback && lastFocusedPaneRef.current === "sidebar");
      syncViewport();
      requestAnimationFrame(() => {
        const next = useLayoutStore.getState();
        if (inOrder && ((!next.isDesktop && next.mobilePane !== "order") || next.orderCollapsed)) {
          lastFocusedPaneRef.current = "main";
          document.getElementById("order-toggle")?.focus({ preventScroll: true });
        } else if (inSidebar && next.sidebarCollapsed) {
          lastFocusedPaneRef.current = "main";
          document.getElementById("sidebar-toggle")?.focus({ preventScroll: true });
        }
      });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openPalette();
        return;
      }
      if (event.key === "Tab") {
        const s = useLayoutStore.getState();
        if (!s.isDesktop && !s.sidebarCollapsed && !document.querySelector("dialog[open]")) {
          const sidebar = document.getElementById("sidebar-panel");
          if (sidebar) {
            const focusable = Array.from(
              sidebar.querySelectorAll<HTMLElement>(
                'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
              ),
            ).filter((el) => el.getClientRects().length > 0 && el.offsetParent !== null);
            if (focusable.length > 0) {
              const first = focusable[0]!;
              const last = focusable[focusable.length - 1]!;
              const active = document.activeElement as HTMLElement | null;
              if (event.shiftKey && (active === first || !sidebar.contains(active))) {
                event.preventDefault();
                last.focus({ preventScroll: true });
              } else if (!event.shiftKey && (active === last || !sidebar.contains(active))) {
                event.preventDefault();
                first.focus({ preventScroll: true });
              }
            }
          }
        }
        return;
      }
      if (event.key === "Escape") {
        const s = useLayoutStore.getState();
        if (!s.isDesktop && !s.sidebarCollapsed && !document.querySelector("dialog[open]")) {
          s.setSidebarCollapsed(true);
          requestAnimationFrame(() =>
            document.getElementById("sidebar-toggle")?.focus({ preventScroll: true }),
          );
        }
      }
    };
    document.addEventListener("focusin", onFocusIn, true);
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("focusin", onFocusIn, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [syncViewport, openPalette]);

  const handleJumpLatestTrace = () => {
    const capsules = document.querySelectorAll("#chat-feed .harness-capsule");
    if (capsules.length) {
      setView("intake");
      const latest = capsules[capsules.length - 1] as HTMLDetailsElement;
      latest.open = true;
      latest.scrollIntoView({ block: "nearest", behavior: "smooth" });
      (latest.querySelector("summary") as HTMLElement | null)?.focus({ preventScroll: true });
      return;
    }
    openSettings("tools");
    requestAnimationFrame(() => {
      const panel = document.getElementById("run-panel") as HTMLDetailsElement | null;
      if (panel) panel.open = true;
    });
  };

  const showMobileBackdrop = !isDesktop && !sidebarCollapsed;

  return (
    <div className="app-shell h-full">
      <main
        ref={workspaceRef}
        id="workspace"
        data-view={view}
        data-mobile-pane={mobilePane === "chat" ? "work" : mobilePane}
        style={
          {
            "--sidebar-w": `${sidebarW}px`,
            "--order-w": `${orderW}px`,
          } as React.CSSProperties
        }
        className={cn(
          "workspace",
          sidebarCollapsed && "sidebar-collapsed",
          orderCollapsed && "order-collapsed",
        )}
      >
        <Sidebar />
        <PaneSplitter pane="sidebar" workspaceRef={workspaceRef} />

        <section
          className="chat-section flex min-h-0 flex-col overflow-hidden bg-stage"
          aria-label="智能订单对话"
        >
          <WorkspaceHeader />
          <JourneyMetaBar onJumpLatestTrace={handleJumpLatestTrace} />
          <OperationErrorCard />
          <UndoBanner />

          {/* Main Stage Panes (preserve DOM nodes & unsent draft across view switches) */}
          <div
            id="phase-intake"
            tabIndex={-1}
            hidden={view !== "intake"}
            className="journey-pane intake-pane flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            {intakeSlot}
          </div>

          <section
            id="phase-compare"
            tabIndex={-1}
            aria-label="比较工艺方案"
            hidden={view !== "compare"}
            className="journey-pane min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
          >
            {compareSlot}
          </section>

          <section
            id="phase-review"
            tabIndex={-1}
            aria-label="核对与交接"
            hidden={view !== "review"}
            className="journey-pane min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
          >
            {reviewSlot}
          </section>

          <TaskBar onLocateIssue={onLocateIssue} />
        </section>

        <PaneSplitter pane="order" workspaceRef={workspaceRef} />
        {orderPanelSlot}
      </main>

      <div
        id="workspace-backdrop"
        hidden={!showMobileBackdrop}
        onClick={() => {
          setSidebarCollapsed(true);
          requestAnimationFrame(() =>
            document.getElementById("sidebar-toggle")?.focus({ preventScroll: true }),
          );
        }}
        className="workspace-backdrop"
      />

      <HistoryContextMenu />
      <ConfirmResetDialog />
      <CommandPalette />
      <SettingsDialog />
      <WorkcardDialog />
      <ToastHost />
    </div>
  );
}

/** Shared hook to kick off backend session bootstrap once on mount. */
export function useBootstrapSession(): void {
  const bootedRef = useRef(false);
  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    void useSessionStore.getState().bootstrap();
  }, []);
}
