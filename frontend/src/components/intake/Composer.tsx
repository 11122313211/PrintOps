import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Eye, Paperclip, Slash, Square } from "lucide-react";
import { renderMarkdown } from "@/engines/markdown";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";

interface SlashCommandSpec {
  cmd: string;
  aliases: string[];
  code: string;
  title: string;
  desc: string;
  write: boolean;
  acceptsArg?: boolean;
  run: (arg: string) => void;
}

interface ComposerProps {
  value: string;
  onChange: (next: string) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

function parseSlashInput(rawValue: string): { query: string; arg: string; hasArg: boolean } | null {
  if (!rawValue.startsWith("/") || rawValue.includes("\n")) return null;
  const trimmed = rawValue.slice(1);
  const spaceIndex = trimmed.search(/\s/);
  if (spaceIndex === -1) {
    return { query: trimmed.toLowerCase(), arg: "", hasArg: false };
  }
  return {
    query: trimmed.slice(0, spaceIndex).toLowerCase(),
    arg: trimmed.slice(spaceIndex + 1).trim(),
    hasArg: true,
  };
}

export function Composer({ value, onChange, fileInputRef }: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [previewActive, setPreviewActive] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [resizing, setResizing] = useState(false);

  const composerH = useLayoutStore((s) => s.composerH);
  const setComposerHeight = useLayoutStore((s) => s.setComposerHeight);
  const resetComposerHeight = useLayoutStore((s) => s.resetComposerHeight);
  const setView = useLayoutStore((s) => s.setView);

  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const viewLoading = useSessionStore((s) => s.viewLoading);
  const sendMessage = useSessionStore((s) => s.sendMessage);
  const stopChat = useSessionStore((s) => s.stopChat);
  const callTool = useSessionStore((s) => s.callTool);
  const uploadPdfFile = useSessionStore((s) => s.uploadPdfFile);

  const openResetDialog = useUiStore((s) => s.openResetDialog);

  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending || viewLoading;

  const commands = useMemo<SlashCommandSpec[]>(
    () => [
      {
        cmd: "/推荐",
        aliases: ["rec", "recommend", "options", "方案", "工艺"],
        code: "RF",
        title: "推荐工艺方案",
        desc: "按当前参数生成可对比的工艺与材料方案",
        write: true,
        run: () => void callTool("recommend_processes"),
      },
      {
        cmd: "/估价",
        aliases: ["price", "est", "estimate", "估算", "费用"],
        code: "PR",
        title: "估算本地参考费用",
        desc: "生成分项本地示例估算（非供应商正式报价）",
        write: true,
        run: () => void callTool("estimate_price"),
      },
      {
        cmd: "/校验",
        aliases: ["check", "val", "validate", "检查", "风控"],
        code: "CK",
        title: "校验订单完整性",
        desc: "检查必填缺口、尺寸规范与生产风险",
        write: true,
        run: () => void callTool("validate_order"),
      },
      {
        cmd: "/对比",
        aliases: ["compare", "cmp", "比较"],
        code: "V2",
        title: "查看工艺方案对比",
        desc: "切换到方案对比视图（只读，不修改订单）",
        write: false,
        run: () => setView("compare"),
      },
      {
        cmd: "/交接",
        aliases: ["review", "handoff", "核对", "导出"],
        code: "V3",
        title: "查看核对与交接资料",
        desc: "切换到核对与交接视图（只读，不自动生成）",
        write: false,
        run: () => setView("review"),
      },
      {
        cmd: "/询价",
        aliases: ["quote", "qt", "报价"],
        code: "QT",
        title: "准备供应商询价草稿",
        desc: "生成待人工确认的本地询价请求",
        write: true,
        run: () => void callTool("request_supplier_quote"),
      },
      {
        cmd: "/匹配",
        aliases: ["supplier", "cap", "供应商", "平台"],
        code: "CP",
        title: "检查目标平台能力",
        desc: "核对当前平台支持范围与待确认项",
        write: true,
        run: () => void callTool("match_supplier_capability"),
      },
      {
        cmd: "/解释",
        aliases: ["explain", "kb", "术语", "纸张", "出血"],
        code: "KB",
        title: "解释印刷专业术语",
        desc: "可附带问题，例如：/解释 出血与模切",
        write: true,
        acceptsArg: true,
        run: (arg) => void callTool("explain_print_term", arg ? { question: arg } : {}),
      },
      {
        cmd: "/新建",
        aliases: ["new", "reset", "新订单"],
        code: "NW",
        title: "新建一份订单",
        desc: "打开新建确认框，当前订单保留在历史中",
        write: false,
        run: () => openResetDialog(),
      },
    ],
    [callTool, openResetDialog, setView],
  );

  const parsedSlash = useMemo(() => parseSlashInput(value), [value]);
  const slashMatches = useMemo(() => {
    if (!parsedSlash || slashDismissed) return [];
    const q = parsedSlash.query;
    return commands.filter((item) => {
      if (!q) return true;
      return (
        item.cmd.slice(1).toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.aliases.some((alias) => alias.toLowerCase().includes(q))
      );
    });
  }, [commands, parsedSlash, slashDismissed]);

  const slashOpen = Boolean(parsedSlash && !slashDismissed && slashMatches.length > 0 && !archived && !busy);
  const safeSlashIndex = slashMatches.length ? Math.min(slashIndex, slashMatches.length - 1) : 0;

  useEffect(() => {
    if (!value.startsWith("/")) setSlashDismissed(false);
  }, [value]);

  const executeSlash = (item: SlashCommandSpec | undefined) => {
    if (!item || (item.write && (archived || busy))) return;
    const arg = parsedSlash?.arg || "";
    onChange("");
    setSlashDismissed(false);
    setSlashIndex(0);
    item.run(arg);
  };

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (archived || busy) return;
    if (slashOpen && slashMatches[safeSlashIndex]) {
      executeSlash(slashMatches[safeSlashIndex]);
      return;
    }
    const trimmed = value.trim();
    if (!trimmed) return;
    onChange("");
    setPreviewActive(false);
    void sendMessage(trimmed).then((ok) => {
      if (!ok) {
        onChange(trimmed);
      }
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (slashOpen) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashIndex((safeSlashIndex + 1) % slashMatches.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex((safeSlashIndex - 1 + slashMatches.length) % slashMatches.length);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setSlashDismissed(true);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        executeSlash(slashMatches[safeSlashIndex]);
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const onResizePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    setResizing(true);
    document.body.classList.add("is-resizing-rows");
    const startY = event.clientY;
    const startH = composerH;

    const onMove = (moveEvent: PointerEvent) => {
      setComposerHeight(startH + (startY - moveEvent.clientY), false);
    };
    const finish = () => {
      setResizing(false);
      document.body.classList.remove("is-resizing-rows");
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("pointercancel", finish);
      const curr = useLayoutStore.getState();
      curr.setComposerHeight(curr.composerH, true);
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("pointercancel", finish);
  };

  const hasContent = Boolean(value.trim());
  const showPreview = hasContent && previewActive;

  return (
    <div className="shrink-0 border-t border-border-1/80 bg-stage px-4 pt-2 pb-3 sm:px-6">
      <form
        id="message-form"
        onSubmit={handleSubmit}
        className="composer relative mx-auto max-w-[780px] rounded-lg border border-border-2 bg-card shadow-card transition-shadow focus-within:border-accent focus-within:shadow-[0_0_0_3px_rgba(163,74,62,0.14)]"
      >
        {/* Slash Command Popover */}
        <div
          id="slash-menu"
          role="listbox"
          aria-label="快捷斜杠命令"
          hidden={!slashOpen}
          className="slash-menu absolute right-0 bottom-full left-0 z-30 mb-2 max-h-64 overflow-y-auto rounded-md border border-border-2 bg-card p-1.5 shadow-float"
        >
          {slashMatches.map((item, idx) => {
            const active = idx === safeSlashIndex;
            return (
              <button
                key={item.cmd}
                type="button"
                role="option"
                aria-selected={active}
                onMouseEnter={() => setSlashIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  executeSlash(item);
                }}
                className={cn(
                  "slash-menu-item flex w-full items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-xs transition-colors",
                  active ? "is-active bg-accent-soft text-ink-1" : "text-ink-2 hover:bg-subtle",
                )}
              >
                <span className="inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-xs border border-border-1 bg-card font-mono text-[10.5px] font-bold text-brass">
                  {item.code}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="font-mono font-bold text-accent">{item.cmd}</strong>
                  <span className="ml-2 font-semibold text-ink-1">{item.title}</span>
                  <small className="block truncate text-[11px] text-ink-3">{item.desc}</small>
                </span>
              </button>
            );
          })}
        </div>

        {/* Vertical Resize Handle */}
        <div
          role="separator"
          aria-orientation="horizontal"
          tabIndex={0}
          aria-label="调整输入框高度：拖动、双击恢复默认、上下方向键微调"
          aria-valuemin={44}
          aria-valuemax={280}
          aria-valuenow={composerH}
          onPointerDown={onResizePointerDown}
          onDoubleClick={resetComposerHeight}
          onKeyDown={(e) => {
            const step = e.key === "ArrowUp" ? 16 : e.key === "ArrowDown" ? -16 : 0;
            if (!step) return;
            e.preventDefault();
            setComposerHeight(composerH + step, true);
          }}
          className={cn(
            "composer-resize group absolute -top-1.5 right-0 left-0 z-10 flex h-3 cursor-ns-resize items-center justify-center touch-none",
            resizing && "is-dragging",
          )}
        >
          <span
            className={cn(
              "h-[3px] w-11 rounded-full transition-opacity",
              resizing ? "bg-accent opacity-100" : "bg-border-2 opacity-0 group-hover:opacity-100",
            )}
          />
        </div>

        {/* Optional Markdown Send Preview */}
        <div
          id="composer-preview"
          hidden={!showPreview}
          className="composer-preview border-b border-border-1 bg-stage/70 px-3.5 py-2.5"
        >
          <span className="composer-preview-label mb-1 block font-mono text-[10.5px] font-bold tracking-wider text-brass">
            发送预览
          </span>
          <div
            id="composer-preview-body"
            className="bubble markdown-body text-ink-1"
            dangerouslySetInnerHTML={{
              __html: showPreview ? renderMarkdown(value) : "",
            }}
          />
        </div>

        <label className="sr-only" htmlFor="message-input">
          输入印刷需求
        </label>
        <textarea
          ref={textareaRef}
          id="message-input"
          rows={2}
          disabled={archived || busy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          style={{ height: `${composerH}px` }}
          placeholder="说说想印什么，或输入 / 调用工具命令"
          className="block w-full resize-none bg-transparent px-3.5 pt-3 pb-1.5 text-[13.5px] leading-relaxed text-ink-1 outline-none placeholder:text-ink-3"
        />

        {/* Composer Toolbar */}
        <div className="composer-footer flex flex-wrap items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="composer-tools flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              id="file-input"
              type="file"
              accept="application/pdf,.pdf"
              disabled={archived}
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void uploadPdfFile(file);
              }}
            />

            <button
              id="upload-button"
              type="button"
              disabled={archived || busy}
              title="上传 PDF 文件"
              onClick={() => fileInputRef.current?.click()}
              className="tool-button inline-flex h-7 items-center gap-1 rounded-xs border border-border-1 bg-stage px-2 text-xs font-medium text-ink-2 transition-colors hover:border-border-2 hover:bg-subtle hover:text-ink-1"
            >
              <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
              <span>上传文件</span>
            </button>

            <button
              id="slash-trigger"
              type="button"
              disabled={archived || busy}
              aria-haspopup="listbox"
              aria-expanded={slashOpen}
              title="插入或执行斜杠工具命令（也可直接输入 /）"
              onClick={() => {
                setSlashDismissed(false);
                if (!value.startsWith("/")) onChange("/");
                textareaRef.current?.focus();
              }}
              className="tool-button slash-trigger inline-flex h-7 items-center gap-1 rounded-xs border border-border-1 bg-stage px-2 text-xs font-medium text-ink-2 transition-colors hover:border-border-2 hover:bg-subtle hover:text-ink-1"
            >
              <Slash className="h-3 w-3" aria-hidden="true" />
              <span>命令</span>
            </button>

            <button
              id="preview-toggle"
              type="button"
              hidden={!hasContent}
              disabled={archived || busy}
              aria-pressed={previewActive}
              title="按 Markdown 预览输入内容"
              onClick={() => setPreviewActive((p) => !p)}
              className={cn(
                "tool-button inline-flex h-7 items-center gap-1 rounded-xs border px-2 text-xs font-medium transition-colors",
                previewActive
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border-1 bg-stage text-ink-2 hover:border-border-2 hover:text-ink-1",
              )}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>预览</span>
            </button>

            <button
              id="chat-cancel"
              type="button"
              hidden={!isSending}
              title="停止等待当前回复"
              onClick={stopChat}
              className="tool-button inline-flex h-7 items-center gap-1 rounded-xs border border-border-accent bg-danger-soft px-2.5 text-xs font-semibold text-danger hover:opacity-90"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>停止</span>
            </button>

            <span className="tool-hint hidden text-[11px] text-ink-3 sm:inline">
              支持 PDF（≤20MB） · 输入 / 调工具
            </span>
          </div>

          <button
            type="submit"
            disabled={archived || busy}
            aria-busy={isSending}
            className={cn(
              "send-button inline-flex h-8 items-center gap-1.5 rounded-sm bg-accent px-3.5 text-xs font-semibold text-[var(--ink-on-accent)] transition-colors hover:bg-accent-hover",
              isSending && "is-loading cursor-wait",
            )}
          >
            <span className="send-label">{isSending ? "处理中" : "发送"}</span>
            <ArrowUpRight className="send-icon h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
