import { useEffect, useRef, useState } from "react";
import { Copy, Download, X } from "lucide-react";
import { cardFileName, renderCard, toPngBlob } from "@/engines/workcard";
import { useUiStore } from "@/stores/useUiStore";
import { NativeDialog } from "./NativeDialog";

export function WorkcardDialog() {
  const handoff = useUiStore((s) => s.workcardHandoff);
  const close = useUiStore((s) => s.closeWorkcard);
  const showToast = useUiStore((s) => s.showToast);

  const previewRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canCopy] = useState(
    () => typeof window !== "undefined" && Boolean(window.ClipboardItem && navigator.clipboard?.write),
  );

  useEffect(() => {
    const slot = previewRef.current;
    if (!handoff || !slot) {
      canvasRef.current = null;
      return;
    }
    try {
      const canvas = renderCard(handoff);
      canvas.className =
        "block h-auto w-full max-w-full rounded-sm border border-border-1 bg-card shadow-card";
      canvasRef.current = canvas;
      slot.replaceChildren(canvas);
    } catch (err) {
      showToast((err as Error).message || "工单小卡渲染失败", "error");
      close();
    }
  }, [handoff, close, showToast]);

  const handleDownload = async () => {
    if (!canvasRef.current || !handoff) return;
    try {
      const blob = await toPngBlob(canvasRef.current);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = cardFileName(handoff);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("已生成工单图像版 PNG，请打开核对；尚未发送供应商。");
    } catch (err) {
      showToast((err as Error).message || "工单图像版导出失败，请重试。", "error");
    }
  };

  const handleCopy = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await toPngBlob(canvasRef.current);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("工单图像版已复制，可直接粘贴给同事或供应商。");
    } catch {
      showToast("复制失败，浏览器未授权剪贴板；请改用下载 PNG。", "error");
    }
  };

  return (
    <NativeDialog
      id="workcard-dialog"
      open={Boolean(handoff)}
      onClose={close}
      ariaLabelledBy="workcard-title"
      className="workcard-dialog max-h-[calc(100dvh-32px)] w-[min(660px,calc(100vw-28px))] rounded-lg border-t-4 border-t-accent"
    >
      <div className="workcard-card flex max-h-[calc(100dvh-40px)] flex-col gap-3 p-5">
        <div className="settings-heading workcard-heading flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.16em] text-brass">
              WORK CARD
            </p>
            <h2 id="workcard-title" className="m-0 mt-0.5 font-serif text-lg font-bold text-ink-1">
              工单小卡预览
            </h2>
            <p className="m-0 mt-1 text-xs leading-relaxed text-ink-3">
              卡面即下载内容，与交接单同详：确认无误后下载 PNG 或复制图片，可直接粘贴到聊天工具发给同事或供应商。
            </p>
          </div>
          <button
            id="workcard-close"
            type="button"
            aria-label="关闭工单小卡预览"
            title="关闭"
            onClick={close}
            className="settings-close inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-border-1 text-ink-2 hover:border-accent hover:bg-accent-soft hover:text-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          ref={previewRef}
          id="workcard-preview"
          aria-label="工单小卡画面"
          className="workcard-preview min-h-0 flex-1 overflow-y-auto rounded-sm bg-subtle/40 p-2"
        />

        <div className="workcard-actions flex shrink-0 justify-end gap-2">
          <button
            id="workcard-copy"
            type="button"
            hidden={!canCopy}
            onClick={() => void handleCopy()}
            className="secondary-action inline-flex items-center gap-1.5 rounded-sm border border-border-2 bg-card px-3.5 py-2 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            复制图片
          </button>
          <button
            id="workcard-download"
            type="button"
            onClick={() => void handleDownload()}
            className="primary-action inline-flex items-center gap-1.5 rounded-sm bg-accent px-4 py-2 text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-accent-hover"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            下载 PNG
          </button>
        </div>
      </div>
    </NativeDialog>
  );
}
