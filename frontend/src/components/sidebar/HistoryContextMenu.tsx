import { useEffect, useRef } from "react";
import { Archive, Download, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";

export function HistoryContextMenu() {
  const menu = useUiStore((s) => s.historyMenu);
  const closeHistoryMenu = useUiStore((s) => s.closeHistoryMenu);
  const history = useSessionStore((s) => s.serverOrderHistory);
  const exportOrderBackup = useSessionStore((s) => s.exportOrderBackup);
  const archiveOrder = useSessionStore((s) => s.archiveOrder);
  const purgeOrder = useSessionStore((s) => s.purgeOrder);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const target = history.find((item) => item.id === menu.orderId);

  const entries: Array<{ action: "export" | "archive" | "purge"; label: string; danger?: boolean }> =
    !target
      ? []
      : target.status !== "archived"
        ? [
            { action: "export", label: "导出备份" },
            { action: "archive", label: "归档订单" },
            { action: "purge", label: "永久删除", danger: true },
          ]
        : [
            { action: "export", label: "导出备份" },
            { action: "purge", label: "永久删除记录", danger: true },
          ];

  useEffect(() => {
    if (!menu.open) return;
    const node = menuRef.current;
    if (node) {
      const margin = 8;
      const rect = node.getBoundingClientRect();
      const left = Math.max(margin, Math.min(menu.x, window.innerWidth - rect.width - margin));
      const top = Math.max(margin, Math.min(menu.y, window.innerHeight - rect.height - margin));
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
      const firstBtn = node.querySelector("button") as HTMLButtonElement | null;
      firstBtn?.focus({ preventScroll: true });
    }

    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        closeHistoryMenu();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeHistoryMenu();
        if (menu.orderId) {
          const trigger = document.querySelector(
            `.history-item[data-session-id="${menu.orderId}"]`,
          ) as HTMLElement | null;
          trigger?.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu.open, menu.orderId, menu.x, menu.y, closeHistoryMenu]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll("button") || [],
    ) as HTMLButtonElement[];
    if (!buttons.length) return;
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      buttons[(idx + 1) % buttons.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      buttons[(idx - 1 + buttons.length) % buttons.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      buttons[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      buttons[buttons.length - 1]?.focus();
    }
  };

  const runAction = (action: "export" | "archive" | "purge") => {
    if (!menu.orderId) return;
    const id = menu.orderId;
    closeHistoryMenu();
    if (action === "export") void exportOrderBackup(id);
    else if (action === "archive") void archiveOrder(id);
    else void purgeOrder(id);
  };

  return (
    <div
      ref={menuRef}
      id="history-context-menu"
      role="menu"
      aria-label="订单历史操作"
      hidden={!menu.open || !entries.length}
      onKeyDown={onKeyDown}
      className="history-context-menu fixed z-50 min-w-[152px] rounded-md border border-border-2 bg-card p-1 shadow-float"
      style={{ left: menu.x, top: menu.y }}
    >
      {entries.map((item) => (
        <button
          key={item.action}
          type="button"
          role="menuitem"
          data-history-menu-action={item.action}
          onClick={() => runAction(item.action)}
          className={cn(
            "history-context-action flex w-full items-center gap-2 rounded-xs px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
            item.danger
              ? "text-danger hover:bg-danger-soft"
              : "text-ink-1 hover:bg-subtle",
          )}
        >
          {item.action === "export" && <Download className="h-3.5 w-3.5" aria-hidden="true" />}
          {item.action === "archive" && <Archive className="h-3.5 w-3.5" aria-hidden="true" />}
          {item.action === "purge" && <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
