import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

interface NativeDialogProps {
  id: string;
  open: boolean;
  onClose: () => void;
  ariaLabelledBy: string;
  className?: string;
  returnFocusSelector?: string;
  skipReturnFocus?: boolean;
  children: React.ReactNode;
}

/**
 * Native <dialog> top-layer wrapper.
 * Preserves native `[open]` attribute, browser focus trapping, Escape dismissal,
 * backdrop click dismissal, and deterministic focus restoration on close.
 */
export function NativeDialog({
  id,
  open,
  onClose,
  ariaLabelledBy,
  className,
  returnFocusSelector,
  skipReturnFocus,
  children,
}: NativeDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      }
    } else if (dialog.open || dialog.hasAttribute("open")) {
      if (typeof dialog.close === "function") {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      if (!skipReturnFocus) {
        const target = returnFocusSelector
          ? (document.querySelector(returnFocusSelector) as HTMLElement | null)
          : previousFocusRef.current;
        if (target && target.isConnected && target.getClientRects().length > 0) {
          requestAnimationFrame(() => target.focus({ preventScroll: true }));
        }
      }
      previousFocusRef.current = null;
    }
  }, [open, returnFocusSelector, skipReturnFocus]);

  const handleCancel = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    onClose();
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDialogElement>) => {
    if (event.target === ref.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={ref}
      id={id}
      aria-labelledby={ariaLabelledBy}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className={cn(
        "m-auto border border-border-1 bg-card p-0 text-ink-1 shadow-float",
        className,
      )}
    >
      {children}
    </dialog>
  );
}
