import { useEffect, useState } from "react";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import { NativeDialog } from "./NativeDialog";

export function ConfirmResetDialog() {
  const open = useUiStore((s) => s.resetDialogOpen);
  const close = useUiStore((s) => s.closeResetDialog);
  const createNewOrder = useSessionStore((s) => s.createNewOrder);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (open) setConfirmed(false);
  }, [open]);

  const handleConfirm = async () => {
    setConfirmed(true);
    close();
    const layout = useLayoutStore.getState();
    if (!layout.isDesktop) {
      layout.setSidebarCollapsed(true);
      layout.setMobilePane("chat");
    }
    layout.setView("intake");
    await createNewOrder();
    requestAnimationFrame(() => {
      document.getElementById("message-input")?.focus({ preventScroll: true });
    });
  };

  return (
    <NativeDialog
      id="confirm-reset-dialog"
      open={open}
      onClose={close}
      ariaLabelledBy="confirm-reset-title"
      returnFocusSelector="#reset-order"
      skipReturnFocus={confirmed}
      className="confirm-dialog w-[min(420px,calc(100vw-32px))] rounded-lg border-t-4 border-t-accent"
    >
      <div className="confirm-card space-y-4 p-5">
        <div className="space-y-1.5">
          <h2 id="confirm-reset-title" className="m-0 font-serif text-lg font-bold text-ink-1">
            开始一份新订单？
          </h2>
          <p className="m-0 text-xs leading-relaxed text-ink-2">
            当前订单及对话保留在历史中，可以随时继续。
          </p>
        </div>
        <div className="confirm-actions flex justify-end gap-2 pt-1">
          <button
            id="confirm-reset-cancel"
            type="button"
            onClick={close}
            className="secondary-action rounded-sm border border-border-2 bg-card px-3.5 py-2 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
          >
            取消
          </button>
          <button
            id="confirm-reset-ok"
            type="button"
            onClick={() => void handleConfirm()}
            className="primary-action rounded-sm bg-accent px-4 py-2 text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-accent-hover"
          >
            确认重置
          </button>
        </div>
      </div>
    </NativeDialog>
  );
}
