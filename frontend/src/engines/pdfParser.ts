import type { PdfInspection } from "@/types/pdf";
import { inspectPdfBytes } from "./core/pdfParserCore.mjs";

export { inspectPdfBytes };

export function createFallbackPdfInspection(): PdfInspection {
  return {
    readable: false,
    isPdf: false,
    pdfVersion: null,
    pageCount: null,
    encrypted: false,
    hasEof: false,
    boxes: { media: null, crop: null, trim: null, bleed: null },
    colorSpaces: [],
    fontEmbedding: "unknown",
    imageCount: 0,
    hasTransparency: false,
    hasOverprint: false,
    compressedStreams: { detected: 0, decoded: 0, objStmCount: 0 },
    pageSummary: {
      analyzedPages: 0,
      uniformSize: true,
      mixedOrientation: false,
      variants: [],
      mismatchPages: [],
    },
    bleedAnalysis: { source: "none", minMm: null, maxMm: null },
    imageSummary: {
      count: 0,
      minWidthPx: null,
      minHeightPx: null,
      lowResCount: 0,
      lowResSuspects: [],
    },
  };
}

export async function inspectPdfFile(file: File): Promise<PdfInspection> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return await inspectPdfBytes(bytes);
  } catch {
    return createFallbackPdfInspection();
  }
}
