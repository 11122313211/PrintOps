import type { OrderData, OrderItem } from "@/types/order";

export const PAPER_BULK_FACTORS: Record<string, number>;

export interface PaperGsmInfo {
  gsm: number | null;
  factor: number;
  label: string;
}

export interface SpineEstimate {
  pages: number;
  sheets: number;
  innerMm: number;
  coverMm: number;
  spineMm: number;
  isSaddle: boolean;
  saddleTooThick: boolean;
  pagesNotMultipleOf4: boolean;
  warning: string | null;
}

export interface BlueprintBadge {
  label: string;
  tone?: "neutral" | "accent" | "ok" | "warn" | "info";
}

export interface BlueprintPdfOverlay {
  status: "match" | "mismatch" | "info";
  summary: string;
  observedMm?: [number, number] | null;
  bleedMm?: number | null;
}

export interface BlueprintModel {
  kind: "empty" | "flat" | "folded" | "booklet" | "box" | "cup";
  title: string;
  subtitle: string;
  badges: BlueprintBadge[];
  notes: string[];
  disclaimer: string;
  flatSizeMm?: [number, number] | null;
  boxSizeMm?: [number, number, number] | null;
  spine?: SpineEstimate | null;
  pdfOverlay?: BlueprintPdfOverlay | null;
  [key: string]: unknown;
}

export function parseSizeMm(raw: unknown): number[] | null;
export function parsePaperGsm(paperText: unknown): PaperGsmInfo;
export function estimateSpineMm(input?: {
  pages?: unknown;
  paper?: unknown;
  coverPaper?: unknown;
  binding?: unknown;
}): SpineEstimate | null;
export function buildBlueprintModel(
  order: OrderData | OrderItem | Record<string, unknown>,
  pdfInspection?: Record<string, unknown> | null,
): BlueprintModel;
export function renderBlueprintPanel(
  container: HTMLElement | null,
  order: OrderData | OrderItem | Record<string, unknown>,
  pdfInspection?: Record<string, unknown> | null,
  options?: { compact?: boolean },
): BlueprintModel;
