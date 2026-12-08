import { Activity, ArrowLeft, Cpu, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";

interface JourneyMetaBarProps {
  onJumpLatestTrace: () => void;
}

export function JourneyMetaBar({ onJumpLatestTrace }: JourneyMetaBarProps) {
  const view = useLayoutStore((s) => s.view);
  const setView = useLayoutStore((s) => s.setView);
  const state = useSessionStore((s) => s.state);
  const llm = useSessionStore((s) => s.llmSettings);
  const saveStatus = useUiStore((s) => s.saveStatus);

  const items = state.order?.items || [];
  const activeIdx = typeof state.activeItemIndex === "number" ? state.activeItemIndex : -1;
  const activeItem = activeIdx >= 0 ? items[activeIdx] : undefined;
  const contextText =
    items.length > 1
      ? activeItem
        ? `正在处理：第 ${activeIdx + 1} 项 · ${activeItem.productType || "产品"}`
        : "多产品订单 · 请先选择处理项"
      : `当前产品：${state.order?.productType || "尚未填写"}`;

  const revision = Number.isInteger(state.revision) ? (state.revision as number) : 0;
  const hasRun = Boolean(state.runId || (state.runTrace && state.runTrace.length > 0));

  let modeText = "规则引擎";
  let modeAttr: "rules" | "llm" | "fallback" = "rules";
  let modeTitle = "当前使用本地确定性规则引擎（零外部依赖）";
  if (llm.enabled && llm.model) {
    const shortModel = llm.model.length > 18 ? `${llm.model.slice(0, 16)}…` : llm.model;
    if (llm.lastError) {
      modeText = "回退规则";
      modeAttr = "fallback";
      modeTitle = "上次模型调用异常，已安全回退规则引擎";
    } else {
      modeText = `模型 · ${shortModel}`;
      modeAttr = "llm";
      modeTitle = `当前模型规划：${llm.model}`;
    }
  }

  return (
    <div className="journey-meta flex shrink-0 items-center justify-between gap-2 border-b border-border-1/80 bg-stage/90 px-4 py-1.5 text-xs sm:px-5">
      <div className="flex min-w-0 items-center gap-2 overflow-hidden">
        <strong
          id="active-item-context"
          className="min-w-0 truncate text-xs font-semibold text-ink-1"
        >
          {contextText}
        </strong>

        <span className="harness-meta-badges inline-flex shrink-0 items-center gap-1.5">
          <span
            id="mode-badge"
            data-mode={modeAttr}
            title={modeTitle}
            className={cn(
              "harness-meta-pill inline-flex h-[22px] max-w-[138px] items-center gap-1 truncate rounded-full border px-2 text-[11px] font-semibold whitespace-nowrap sm:max-w-none",
              modeAttr === "llm" && "border-border-ok bg-ok-soft text-ok",
              modeAttr === "fallback" && "border-border-warn bg-warn-soft text-warn",
              modeAttr === "rules" && "border-border-1 bg-subtle text-ink-2",
            )}
          >
            {modeAttr === "llm" ? (
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{modeText}</span>
          </span>

          <span
            id="revision-badge"
            title={`当前订单状态版本号：revision ${revision}`}
            className="harness-meta-pill is-mono tabular-nums hidden h-[22px] items-center rounded-full border border-border-1 bg-subtle px-2 font-mono text-[11px] font-semibold text-ink-2 sm:inline-flex"
          >
            r{revision}
          </span>

          <button
            id="trace-jump"
            type="button"
            disabled={!hasRun}
            title={hasRun ? "查看最新一轮运行轨迹" : "发送需求后可查看运行轨迹"}
            onClick={onJumpLatestTrace}
            className="harness-meta-pill is-action inline-flex h-[22px] items-center gap-1 rounded-full border border-border-2 bg-card px-2.5 text-[11px] font-semibold text-accent transition-colors hover:border-accent hover:bg-accent-soft"
          >
            <Activity className="h-3 w-3" aria-hidden="true" />
            轨迹
          </button>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span
          id="save-status"
          role="status"
          data-state={saveStatus.tone}
          title={saveStatus.text}
          className={cn(
            "text-[11px] font-medium whitespace-nowrap",
            view !== "intake" && "hidden md:inline",
            saveStatus.tone === "error" && "font-semibold text-danger",
            saveStatus.tone === "saving" && "text-brass",
            saveStatus.tone === "saved" && "text-ink-3",
          )}
        >
          <span className="sm:hidden">已保存</span>
          <span className="hidden sm:inline">{saveStatus.text}</span>
        </span>

        {view !== "intake" && (
          <button
            id="phase-back"
            type="button"
            data-view="intake"
            onClick={() => {
              setView("intake");
              setTimeout(() => document.getElementById("message-input")?.focus({ preventScroll: true }), 0);
            }}
            className="tool-button phase-back inline-flex h-7 items-center gap-1 rounded-sm border border-border-2 bg-card px-2.5 text-xs font-semibold text-ink-1 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            返回对话
          </button>
        )}
      </div>
    </div>
  );
}
