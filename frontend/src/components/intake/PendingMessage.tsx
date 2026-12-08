import { useEffect, useState } from "react";
import { renderMarkdown } from "@/engines/markdown";
import type { PendingTurnState } from "@/stores/useSessionStore";

interface PendingMessageProps {
  pending: PendingTurnState;
}

export function PendingMessage({ pending }: PendingMessageProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSec((performance.now() - pending.startedAt) / 1000);
    }, 100);
    return () => clearInterval(timer);
  }, [pending.startedAt]);

  return (
    <div className="message assistant pending-message flex items-start gap-2.5" role="status">
      <div className="avatar pending-avatar grid h-7 w-7 shrink-0 place-items-center rounded-[8px_3px_8px_3px] border border-border-2 bg-subtle font-mono text-[11px] font-bold text-ink-2">
        AI
      </div>
      <div className="message-content min-w-0 max-w-full flex-1">
        <div className="bubble pending-bubble harness-pending rounded-md border border-border-1 bg-card px-3.5 py-3 shadow-card">
          <div className="harness-pending-head flex items-center justify-between gap-2 text-[11px]">
            <span className="harness-pending-mode rounded-full bg-subtle px-2 py-0.5 font-semibold text-ink-2">
              {pending.modeLabel}
            </span>
            <span
              className="harness-pending-elapsed tabular-nums font-mono text-ink-3"
              aria-hidden="true"
            >
              {elapsedSec.toFixed(1)}s
            </span>
          </div>

          <div className="harness-pending-line mt-2 flex items-center gap-2 text-xs font-semibold text-ink-1">
            <span className="harness-pending-label">{pending.stageLabel}</span>
            <span className="thinking-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>

          {pending.streamPreview && (
            <div
              className="harness-pending-preview markdown-body mt-2.5 border-t border-border-1/70 pt-2 text-ink-1"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(pending.streamPreview) }}
            />
          )}

          <small
            hidden={elapsedSec < 2.5}
            className="harness-pending-hint mt-2 block text-[11px] text-ink-3"
          >
            模型响应较慢时，可点击下方「停止」先回到输入。
          </small>
        </div>
      </div>
    </div>
  );
}
