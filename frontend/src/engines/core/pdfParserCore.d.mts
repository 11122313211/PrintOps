import type { PdfInspection } from "@/types/pdf";

export function inspectPdfBytes(
  input: Uint8Array | ArrayBuffer | ArrayBufferView,
): Promise<PdfInspection>;
