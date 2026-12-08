import { AlertCircle, CheckCircle2, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import type { ReviewIssue } from "@/types/order";

interface RiskPanelProps {
  onLocateIssue: (issue: ReviewIssue) => void;
}

const ONBOARDING_TAGS = ["印刷品", "数量", "尺寸", "材料", "印刷颜色", "交期"] as const;

export function RiskPanel({ onLocateIssue }: RiskPanelProps) {
  const state = useSessionStore((s) => s.state);
  const setView = useLayoutStore((s) => s.setView);
  const setStarterOpen = useUiStore((s) => s.setStarterOpen);

  const issues = state.review?.issues || [];
  const isBlankOrder =
    !state.order?.productType &&
    !state.order?.quantity &&
    !(state.order?.items?.length) &&
    !state.uploadedFile &&
    !(state.history?.length);

  if (isBlankOrder) {
    return (
      <div
        id="risk-panel"
        className="risk-panel is-onboarding rounded-md border border-border-1 bg-card p-3.5 shadow-card"
      >
        <div className="risk-heading mb-2 flex items-center justify-between gap-2">
          <h3 className="m-0 inline-flex items-center gap-1.5 font-serif text-sm font-bold text-ink-1">
            <Sparkles className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
            待处理清单
          </h3>
          <span
            id="risk-count"
            className="risk-count rounded-full border border-border-ok bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok"
          >
            准备就绪
          </span>
        </div>
        <div id="risk-list" className="risk-list">
          <div className="risk-onboarding-card space-y-2.5 text-xs">
            <p className="risk-onboarding-copy m-0 leading-relaxed text-ink-2">
              直接告诉智能体你要印什么，系统会自动提取参数并逐项核验，无需手动逐格填表。
            </p>
            <div className="risk-onboarding-tags flex flex-wrap gap-1">
              {ONBOARDING_TAGS.map((tag) => (
                <span
                  key={tag}
                  className="risk-onboarding-tag rounded-full border border-border-1 bg-stage px-2 py-0.5 text-[11px] font-medium text-ink-2"
                >
                  {tag}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setView("intake");
                setStarterOpen(true);
                setTimeout(() => document.getElementById("message-input")?.focus(), 0);
              }}
              className="issue-action risk-onboarding-btn secondary-action w-full rounded-xs border border-border-2 bg-stage px-2.5 py-1.5 text-xs font-semibold text-ink-1 hover:border-accent hover:bg-accent-soft hover:text-accent"
            >
              查看输入示例
            </button>
          </div>
        </div>
      </div>
    );
  }

  const blockingCount = issues.filter((i) => i.blocking).length;
  const nowIssues = issues.filter((i) => (i.section || (i.blocking ? "now" : "handoff")) === "now");
  const handoffIssues = issues.filter(
    (i) => (i.section || (i.blocking ? "now" : "handoff")) === "handoff",
  );

  return (
    <div
      id="risk-panel"
      hidden={!issues.length}
      className="risk-panel rounded-md border border-border-1 bg-card p-3.5 shadow-card"
    >
      <div className="risk-heading mb-2.5 flex items-center justify-between gap-2">
        <h3 className="m-0 font-serif text-sm font-bold text-ink-1">待处理清单</h3>
        <span
          id="risk-count"
          className={cn(
            "risk-count tabular-nums rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold",
            blockingCount > 0 ? "bg-danger-soft text-danger" : "bg-ok-soft text-ok",
          )}
        >
          {blockingCount} 项需处理
        </span>
      </div>

      <div id="risk-list" className="risk-list max-h-[210px] space-y-2 overflow-y-auto pr-0.5">
        {[
          ["现在需要处理", nowIssues] as const,
          ["交接时说明", handoffIssues] as const,
        ].map(([heading, list]) => {
          if (!list.length) return null;
          return (
            <div key={heading} className="space-y-1">
              <h4 className="risk-section-heading m-0 text-[11px] font-bold tracking-wide text-ink-3">
                {heading}
              </h4>
              {list.map((issue, idx) => (
                <div
                  key={issue.id || `${heading}-${idx}`}
                  className={cn(
                    "risk-item grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-sm border px-2.5 py-1.5 text-xs",
                    issue.blocking
                      ? "risk-missing border-border-accent/60 bg-danger-soft/45 text-ink-1"
                      : "risk-info border-border-1 bg-stage text-ink-2",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    {issue.blocking ? (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-info" aria-hidden="true" />
                    )}
                    <strong className="truncate text-[11.5px] font-semibold leading-snug" title={issue.message}>
                      {issue.message}
                    </strong>
                  </div>
                  {(issue.fieldPath || issue.action === "compare") ? (
                    <button
                      type="button"
                      onClick={() => onLocateIssue(issue)}
                      className="issue-action min-h-[26px] shrink-0 rounded-xs border border-border-2 bg-card px-2 py-0.5 text-[11px] font-semibold text-accent hover:bg-accent hover:text-[var(--ink-on-accent)]"
                    >
                      去处理
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
