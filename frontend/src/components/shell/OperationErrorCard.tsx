import { AlertTriangle, KeyRound, RefreshCw, X } from "lucide-react";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";

export function OperationErrorCard() {
  const err = useUiStore((s) => s.operationError);
  const clearOperationError = useUiStore((s) => s.clearOperationError);
  const recoverOperation = useSessionStore((s) => s.recoverOperation);
  const retryRecoveredOperation = useSessionStore((s) => s.retryRecoveredOperation);
  const refreshCredentials = useSessionStore((s) => s.refreshCredentials);

  return (
    <section
      id="operation-error"
      role="alert"
      hidden={!err.visible}
      className="operation-error mx-4 mt-2.5 shrink-0 rounded-md border border-border-accent bg-danger-soft/90 px-3.5 py-3 text-xs text-ink-1 shadow-card sm:mx-5"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <strong id="operation-error-title" className="block text-[13px] font-bold text-danger">
            {err.title}
          </strong>
          <p id="operation-error-message" className="m-0 leading-relaxed text-ink-2">
            {err.message}
          </p>

          <div id="operation-error-diff" className="space-y-1">
            {err.diffLines.map((line, i) => (
              <p
                key={i}
                className="m-0 rounded-xs border border-border-1 bg-card px-2.5 py-1 font-mono text-[11.5px] text-ink-1"
              >
                {line}
              </p>
            ))}
          </div>

          <div id="operation-error-actions" className="recovery-actions flex flex-wrap gap-2 pt-1">
            {!err.recovered && err.request && (
              <button
                type="button"
                onClick={() => void recoverOperation(err.request!)}
                className="secondary-action inline-flex items-center gap-1.5 rounded-sm border border-border-2 bg-card px-2.5 py-1 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                读取最新状态
              </button>
            )}
            {!err.recovered && err.canRefreshCredentials && (
              <button
                type="button"
                onClick={() => void refreshCredentials(err.request)}
                className="secondary-action inline-flex items-center gap-1.5 rounded-sm border border-border-2 bg-card px-2.5 py-1 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                重新加载凭据
              </button>
            )}
            {!err.recovered && err.canDismiss && (
              <button
                type="button"
                onClick={clearOperationError}
                className="secondary-action inline-flex items-center gap-1 rounded-sm border border-border-1 bg-card px-2.5 py-1 text-xs font-medium text-ink-2 hover:text-ink-1"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                收起提示
              </button>
            )}
            {err.recovered && err.canRetry && (
              <button
                type="button"
                onClick={() => void retryRecoveredOperation()}
                className="primary-action inline-flex items-center gap-1.5 rounded-sm bg-accent px-3 py-1 text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-accent-hover"
              >
                核对后重新应用
              </button>
            )}
            {err.recovered && (
              <button
                type="button"
                onClick={clearOperationError}
                className="secondary-action inline-flex items-center gap-1 rounded-sm border border-border-2 bg-card px-2.5 py-1 text-xs font-semibold text-ink-1 hover:border-accent"
              >
                保留当前服务器内容
              </button>
            )}
            {!err.request && typeof location !== "undefined" && location.protocol === "file:" && (
              <button
                type="button"
                onClick={() => {
                  location.href = "http://localhost:4174";
                }}
                className="secondary-action inline-flex items-center gap-1 rounded-sm border border-border-2 bg-card px-2.5 py-1 text-xs font-semibold text-ink-1"
              >
                打开本地工作台
              </button>
            )}
          </div>

          <details className="pt-0.5 text-[11px] text-ink-3">
            <summary className="cursor-pointer select-none hover:text-ink-2">技术详情</summary>
            <code
              id="operation-error-detail"
              className="mt-1 block rounded-xs bg-card/80 px-2 py-1 font-mono text-[11px] text-ink-2"
            >
              {err.detail}
            </code>
          </details>
        </div>
      </div>
    </section>
  );
}
