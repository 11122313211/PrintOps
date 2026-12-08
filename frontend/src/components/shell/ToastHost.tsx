import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useUiStore } from "@/stores/useUiStore";

export function ToastHost() {
  const toast = useUiStore((s) => s.toast);

  if (!toast) {
    return <div id="toast" role="status" aria-live="polite" hidden className="toast sr-only" />;
  }

  return (
    <div
      id="toast"
      role="status"
      aria-live="polite"
      className={cn(
        "toast pointer-events-none fixed bottom-[104px] left-1/2 z-50 flex max-w-[min(460px,calc(100vw-32px))] -translate-x-1/2 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold shadow-float transition-all duration-200",
        toast.tone === "error"
          ? "border-border-accent bg-danger-soft text-danger"
          : "border-border-2 bg-card text-ink-1",
      )}
    >
      {toast.tone === "error" ? (
        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden="true" />
      )}
      <span>{toast.message}</span>
    </div>
  );
}
