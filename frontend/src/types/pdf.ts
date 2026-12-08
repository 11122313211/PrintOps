import type { PreflightResult } from "./order";

export type PdfRect = [number, number, number, number];

export interface PdfBoxes {
  media: PdfRect | null;
  crop: PdfRect | null;
  trim: PdfRect | null;
  bleed: PdfRect | null;
}

export interface PdfPageVariant {
  widthMm: number;
  heightMm: number;
  orientation: "portrait" | "landscape" | "square";
  count: number;
  samplePages: number[];
}

export interface PdfPageSummary {
  analyzedPages: number;
  uniformSize: boolean;
  mixedOrientation: boolean;
  variants: PdfPageVariant[];
  mismatchPages: number[];
}

export interface PdfBleedAnalysis {
  source: "bleed_vs_trim" | "media_vs_trim" | "none";
  minMm: number | null;
  maxMm: number | null;
  sidesMm?: {
    left: number;
    right: number;
    bottom: number;
    top: number;
  };
}

export interface PdfLowResSuspect {
  widthPx: number;
  heightPx: number;
  estimatedDpi: number | null;
}

export interface PdfImageSummary {
  count: number;
  minWidthPx: number | null;
  minHeightPx: number | null;
  lowResCount: number;
  lowResSuspects: PdfLowResSuspect[];
}

export interface PdfInspection {
  readable: boolean;
  isPdf: boolean;
  pdfVersion: string | null;
  pageCount: number | null;
  encrypted: boolean;
  hasEof: boolean;
  boxes: PdfBoxes;
  colorSpaces: string[];
  fontEmbedding: "embedded" | "unknown";
  imageCount: number;
  hasTransparency: boolean;
  hasOverprint: boolean;
  compressedStreams: {
    detected: number;
    decoded: number;
    objStmCount: number;
  };
  pageSummary: PdfPageSummary;
  bleedAnalysis: PdfBleedAnalysis;
  imageSummary: PdfImageSummary;
}

export interface LocalPdfPreview {
  url: string;
  fileName: string;
  size: number;
  type: string;
  lastModified: number;
  inspection: PdfInspection;
  preflight: PreflightResult | null;
  itemId: string | null;
  sessionId: string;
}
