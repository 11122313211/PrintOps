import { useState } from "react";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useUiStore } from "@/stores/useUiStore";

interface PaneSplitterProps {
  pane: "sidebar" | "order";
  workspaceRef: React.RefObject<HTMLElement | null>;
}

export function PaneSplitter({ pane, workspaceRef }: PaneSplitterProps) {
  const [dragging, setDragging] = useState(false);
  const isDesktop = useLayoutStore((s) => s.isDesktop);
  const sidebarCollapsed = useLayoutStore((s) => s.sidebarCollapsed);
  const sidebarW = useLayoutStore((s) => s.sidebarW);
  const orderW = useLayoutStore((s) => s.orderW);
  const setSidebarWidth = useLayoutStore((s) => s.setSidebarWidth);
  const setOrderWidth = useLayoutStore((s) => s.setOrderWidth);
  const resetPaneWidth = useLayoutStore((s) => s.resetPaneWidth);
  const showToast = useUiStore((s) => s.showToast);

  const label = pane === "sidebar" ? "调整导航栏宽度" : "调整订单栏宽度";

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDesktop || (pane === "sidebar" && sidebarCollapsed)) return;
    event.preventDefault();
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    setDragging(true);
    document.body.classList.add("is-resizing");

    const rect = workspaceRef.current?.getBoundingClientRect();
    if (!rect) return;

    const onMove = (moveEvent: PointerEvent) => {
      if (pane === "sidebar") {
        setSidebarWidth(moveEvent.clientX - rect.left, false);
      } else {
        setOrderWidth(rect.right - moveEvent.clientX, false);
      }
    };

    const finish = () => {
      setDragging(false);
      document.body.classList.remove("is-resizing");
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", finish);
      el.removeEventListener("pointercancel", finish);
      const s = useLayoutStore.getState();
      if (pane === "sidebar") s.setSidebarWidth(s.sidebarW, true);
      else s.setOrderWidth(s.orderW, true);
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", finish);
    el.addEventListener("pointercancel", finish);
  };

  const onDoubleClick = () => {
    resetPaneWidth(pane);
    showToast("栏宽已重置");
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 16 : event.key === "ArrowLeft" ? -16 : 0;
    if (!step) return;
    event.preventDefault();
    if (pane === "sidebar") {
      if (sidebarCollapsed) return;
      setSidebarWidth(sidebarW + step, true);
    } else {
      setOrderWidth(orderW + step, true);
    }
  };

  return (
    <div
      className={cn("pane-splitter", dragging && "is-dragging")}
      data-pane={pane}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      title="拖动调整宽度，双击重置"
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
    />
  );
}
