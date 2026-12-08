import { RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";

export function UndoBanner() {
  const notice = useUiStore((s) => s.changeNotice);
  const dismiss = useUiStore((s) => s.dismissChangeNotice);
  const undoLastField = useSessionStore((s) => s.undoLastField);

  const isUndo = notice.kind === "undo";

  return (
    <div
      id="change-notice"
      role="status"
      hidden={!notice.visible}
      className={cn(
        "change-notice mx-4 mt-2 shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-sm border px-3 py-1.5 text-xs sm:mx-5",
        isUndo
          ? "is-undo-banner border-border-brass bg-brass-soft text-ink-1"
          : "border-border-1 bg-subtle text-ink-2",
      )}
    >
      {isUndo ? (
        <>
          <div className="change-notice-copy flex min-w-0 items-center gap-2">
            {Number.isInteger(notice.revision) && (
              <span className="change-notice-rev tabular-nums rounded-xs bg-card px-1.5 py-0.5 font-mono text-[11px] font-bold text-brass">
                r{notice.revision}
              </span>
            )}
            <span className="change-notice-text truncate">{notice.text}</span>
          </div>
          <div className="change-notice-actions flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void undoLastField()}
              className="secondary-action change-notice-undo inline-flex items-center gap-1 rounded-xs border border-border-2 bg-card px-2 py-1 text-xs font-semibold text-ink-1 transition-colors hover:border-accent hover:text-accent"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              撤销本次修改
            </button>
            <button
              type="button"
              aria-label="收起修改提示"
              title="收起提示"
              onClick={dismiss}
              className="change-notice-dismiss inline-flex h-6 w-6 items-center justify-center rounded-xs text-ink-3 hover:bg-card hover:text-ink-1"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate">{notice.text}</span>
          <button
            type="button"
            aria-label="收起提示"
            title="收起提示"
            onClick={dismiss}
            className="change-notice-dismiss inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-xs text-ink-3 hover:bg-card hover:text-ink-1"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
