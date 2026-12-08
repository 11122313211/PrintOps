import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { STARTER_EXAMPLES } from "@/constants/domain";
import { renderMarkdown } from "@/engines/markdown";
import { cn } from "@/lib/cn";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import { Composer } from "./Composer";
import { PendingMessage } from "./PendingMessage";
import { TurnHarnessBlock } from "./TurnHarnessBlock";

interface IntakePaneProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export function IntakePane({ fileInputRef }: IntakePaneProps) {
  const [composerText, setComposerText] = useState("");
  const feedRef = useRef<HTMLDivElement | null>(null);

  const state = useSessionStore((s) => s.state);
  const messages = useSessionStore((s) => s.messages);
  const pendingTurn = useSessionStore((s) => s.pendingTurn);
  const isSending = useSessionStore((s) => s.isSending);
  const sendMessage = useSessionStore((s) => s.sendMessage);

  const starterOpen = useUiStore((s) => s.starterOpen);
  const setStarterOpen = useUiStore((s) => s.setStarterOpen);

  const archived = state.status === "archived" || state.orderStatus === "archived";
  const hasOrderStarted = Boolean(
    state.order?.productType || state.order?.quantity || (state.order?.items?.length ?? 0) > 0,
  );
  const quickReplies = state.quickReplies || [];

  // Auto-stick feed to bottom when new messages or streaming deltas arrive
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    const distance = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
    if (distance < 160 || pendingTurn) {
      feed.scrollTop = feed.scrollHeight;
    }
  }, [messages.length, pendingTurn?.streamPreview, pendingTurn]);

  const fillExample = (exampleText: string) => {
    setComposerText(exampleText);
    requestAnimationFrame(() => {
      document.getElementById("message-input")?.focus();
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Centered Optimal-Measure Chat Feed */}
      <div
        ref={feedRef}
        id="chat-feed"
        aria-label="订单对话记录"
        className="chat-feed min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
      >
        <div className="mx-auto flex max-w-[780px] flex-col gap-4">
          {/* Collapsible Starter Guide (scrolls with feed so composer stays clear on short viewports) */}
          <div hidden={hasOrderStarted}>
            <details
              id="starter-panel"
              open={starterOpen}
              onToggle={(e) => setStarterOpen((e.currentTarget as HTMLDetailsElement).open)}
              aria-label="开始整理印刷需求"
              className="starter-panel rounded-md border border-border-1 bg-card px-4 py-2.5 shadow-card"
            >
              <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-2 select-none hover:text-accent">
                <Sparkles className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
                <span>查看输入示例与 3 步引导</span>
              </summary>

              <div className="starter-content mt-3 space-y-2.5 border-t border-border-1/70 pt-3">
                <div>
                  <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.14em] text-brass">
                    10 分钟完成下单前置整理
                  </p>
                  <h3 className="m-0 mt-0.5 font-serif text-base font-bold text-ink-1">
                    先说你要用它做什么
                  </h3>
                  <p className="m-0 mt-1 text-xs leading-relaxed text-ink-2">
                    ① 说出数量、用途、尺寸或交期；② 在“选择方案”核对 SVG 印前蓝图与量价拐点试算；③ 人工确认后导出本地交接单。
                  </p>
                </div>
                <div className="starter-options grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {STARTER_EXAMPLES.map((ex) => (
                    <button
                      key={ex.title}
                      type="button"
                      data-example={ex.text}
                      onClick={() => fillExample(ex.text)}
                      className="rounded-sm border border-border-1 bg-stage px-3 py-2 text-left transition-colors hover:border-accent hover:bg-accent-soft"
                    >
                      <strong className="block text-xs font-bold text-ink-1">{ex.title}</strong>
                      <small className="mt-0.5 block text-[11px] text-ink-3">{ex.subtitle}</small>
                    </button>
                  ))}
                </div>
                <small className="block text-[11px] leading-relaxed text-ink-3">
                  点选后填入示例文字，你可以修改后发送；参考估算基于本地公开参数，不等于供应商正式报价，导出也不会自动发送。
                </small>
              </div>
            </details>
          </div>
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={cn(
                  "message flex items-start gap-2.5",
                  isUser ? "user flex-row-reverse" : "assistant",
                )}
              >
                <div
                  className={cn(
                    "avatar grid h-7 w-7 shrink-0 place-items-center rounded-[8px_3px_8px_3px] border text-[11px] font-bold",
                    isUser
                      ? "border-border-accent bg-accent text-[var(--ink-on-accent)]"
                      : "border-border-2 bg-subtle font-mono text-ink-2",
                  )}
                >
                  {isUser ? "我" : "AI"}
                </div>

                <div
                  className={cn(
                    "message-content min-w-0 max-w-[min(86%,680px)]",
                    isUser && "flex flex-col items-end",
                  )}
                >
                  <div
                    className={cn(
                      "bubble markdown-body rounded-md border px-3.5 py-2.5 shadow-card",
                      isUser
                        ? "border-border-accent/60 bg-[var(--bg-user-bubble)] text-ink-1"
                        : "border-border-1 bg-card text-ink-1",
                    )}
                    dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.text) }}
                  />

                  {!isUser && msg.turnMeta && <TurnHarnessBlock turnMeta={msg.turnMeta} />}

                  <div className="message-meta mt-1 px-1 text-[10.5px] text-ink-3">
                    {isUser ? "我" : "印刷订单智能体"} · {msg.timestamp}
                  </div>
                </div>
              </div>
            );
          })}

          {pendingTurn && <PendingMessage pending={pendingTurn} />}
        </div>
      </div>

      {/* Quick Replies Bar */}
      <div
        id="quick-replies"
        aria-label="快捷回答"
        className="quick-replies mx-auto flex w-full max-w-[780px] shrink-0 flex-wrap gap-1.5 px-4 pb-2 sm:px-6"
      >
        {quickReplies.map((item, idx) => (
          <button
            key={`${item.label}-${idx}`}
            type="button"
            disabled={archived || isSending}
            onClick={() => void sendMessage(item.label, item.data)}
            className="quick-reply rounded-full border border-border-2 bg-card px-3 py-1 text-xs font-semibold text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Floating Card Composer */}
      <Composer value={composerText} onChange={setComposerText} fileInputRef={fileInputRef} />
    </div>
  );
}
