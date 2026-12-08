import { AlertTriangle, CheckCircle2, ExternalLink, FileText } from "lucide-react";
import { cn } from "@/lib/cn";
import { resolveActiveOrderSnapshot, useSessionStore } from "@/stores/useSessionStore";
import type { PreflightResult } from "@/types/order";

function fmtSize(bytes: number): string {
  if (!Number.isFinite(bytes)) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtTime(val: unknown): string {
  if (!val) return "";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(val as string | number));
  } catch {
    return String(val);
  }
}

export function FileStatePanel() {
  const state = useSessionStore((s) => s.state);
  const fileFeedback = useSessionStore((s) => s.fileFeedback);
  const localPreview = useSessionStore((s) => s.activePdfPreview);

  const items = Array.isArray(state.order?.items) ? state.order.items : [];
  const activeSnap = resolveActiveOrderSnapshot(state);
  const activeItem = activeSnap.isMulti && activeSnap.itemIndex != null ? items[activeSnap.itemIndex] : null;

  const rawStoredFile = activeSnap.isMulti
    ? (activeItem?.uploadedFile ?? null)
    : state.uploadedFile;
  const storedFileName =
    typeof rawStoredFile === "string"
      ? rawStoredFile
      : rawStoredFile && typeof rawStoredFile === "object"
        ? rawStoredFile.fileName || ""
        : "";

  const rawPre = state.preflightResults;
  const storedCheck: PreflightResult | null = activeSnap.isMulti
    ? activeItem && rawPre && typeof rawPre === "object"
      ? ((rawPre as Record<string, PreflightResult>)[activeItem.itemId] ?? null)
      : null
    : (rawPre as PreflightResult | null);

  const feedback =
    fileFeedback ||
    (storedFileName
      ? {
          ok: Boolean(storedCheck?.ok && !storedCheck?.stale),
          fileName: storedFileName,
          message: storedCheck?.stale
            ? "规格已修改，原基础检查已过期，请重新选择文件检查。"
            : storedCheck?.ok
              ? "基础检查已通过；不替代专业印前验收。"
              : "文件已记录，基础检查仍需核对。",
        }
      : null);

  const activePreview =
    localPreview &&
    (items.length <= 1 || !storedFileName || storedFileName === localPreview.fileName) &&
    (!feedback || !feedback.fileName || localPreview.fileName === feedback.fileName)
      ? localPreview
      : null;

  const visible = Boolean(feedback || activePreview);
  const isOk = Boolean(feedback?.ok && activePreview?.preflight?.ok !== false);
  const preflight = activePreview?.preflight || storedCheck;
  const checks = Array.isArray(preflight?.checks) ? preflight.checks : [];
  const warnings = Array.isArray(preflight?.warnings) ? preflight.warnings : [];

  return (
    <div
      id="file-state"
      hidden={!visible}
      className={cn(
        "file-state mt-2.5 rounded-sm border p-3 text-xs",
        isOk
          ? "ok border-border-ok bg-ok-soft/45"
          : "error border-border-accent bg-danger-soft/45",
      )}
    >
      {visible && (
        <div className="file-state-heading space-y-2">
          <div className="flex items-start gap-2">
            {isOk ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <strong className="block truncate font-semibold text-ink-1">
                {activePreview?.fileName || feedback?.fileName || "未命名文件"}
              </strong>
              <small className="block text-[11px] text-ink-3">
                所属产品：{activeItem?.productType || state.order?.productType || "当前订单"} ·{" "}
                {storedCheck?.updatedAt
                  ? `检查时间 ${fmtTime(storedCheck.updatedAt)}`
                  : "尚无有效检查时间"}
              </small>
            </div>
          </div>

          {feedback?.message && (
            <p className="m-0 text-[11.5px] leading-relaxed text-ink-2">{feedback.message}</p>
          )}

          {activePreview && (
            <div className="file-meta grid grid-cols-3 gap-1.5 rounded-xs border border-border-1 bg-card p-2 text-[11px]">
              <div>
                <span className="block text-ink-3">大小</span>
                <strong className="tabular-nums font-mono text-ink-1">
                  {fmtSize(activePreview.size)}
                </strong>
              </div>
              <div>
                <span className="block text-ink-3">类型</span>
                <strong className="font-mono text-ink-1">PDF</strong>
              </div>
              <div>
                <span className="block text-ink-3">修改时间</span>
                <strong className="text-ink-1">{fmtTime(activePreview.lastModified)}</strong>
              </div>
            </div>
          )}

          {checks.length > 0 && (
            <div className="file-checks space-y-1">
              {checks.map((check, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "file-check flex items-baseline justify-between gap-2 rounded-xs border px-2 py-1 text-[11.5px]",
                    `check-${check.status}`,
                    check.status === "ok"
                      ? "border-border-ok/60 bg-card text-ink-1"
                      : check.status === "error"
                        ? "border-border-accent bg-danger-soft/60 text-danger"
                        : "border-border-warn bg-warn-soft/60 text-warn",
                  )}
                >
                  <span className="shrink-0 text-ink-2">{check.label}</span>
                  <strong className="text-right font-semibold">{check.detail}</strong>
                </div>
              ))}
              {warnings.length > 0 && (
                <p className="file-warning m-0 rounded-xs bg-warn-soft px-2 py-1 text-[11px] text-warn">
                  需要确认：{warnings.join("；")}
                </p>
              )}
            </div>
          )}

          {activePreview && (
            <div className="space-y-1.5">
              <iframe
                className="pdf-viewer h-56 w-full rounded-xs border border-border-1 bg-card"
                title={`${activePreview.fileName} 预览`}
                src={activePreview.url}
              />
              <div className="pdf-preview-fallback flex items-center gap-1 text-[11px] text-ink-3">
                <FileText className="h-3 w-3" aria-hidden="true" />
                <span>内置预览不可用时，</span>
                <a
                  href={activePreview.url}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline"
                >
                  在新窗口打开 PDF
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
