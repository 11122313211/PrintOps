import {
  COMPOSER_RANGE,
  LAYOUT_DEFAULTS,
  ORDER_RANGE,
  SIDEBAR_RANGE,
  STORAGE_KEYS,
} from "@/constants/domain";
import type { SpecPreset, ThemeMode } from "@/types/order";

export interface PersistedLayout {
  sidebarW: number;
  orderW: number;
  orderCollapsed: boolean;
  composerH: number;
}

export interface ReviewDraftEntry {
  value: string;
  baseValue: unknown;
}

export function clampRange(value: number, [min, max]: readonly [number, number]): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function loadPersistedLayout(): PersistedLayout {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.layout) || "{}") as Partial<PersistedLayout>;
    return {
      sidebarW: clampRange(Number(raw.sidebarW) || LAYOUT_DEFAULTS.sidebarW, SIDEBAR_RANGE),
      orderW: clampRange(Number(raw.orderW) || LAYOUT_DEFAULTS.orderW, ORDER_RANGE),
      orderCollapsed: Boolean(raw.orderCollapsed),
      composerH: clampRange(Number(raw.composerH) || LAYOUT_DEFAULTS.composerH, COMPOSER_RANGE),
    };
  } catch {
    return { ...LAYOUT_DEFAULTS };
  }
}

export function savePersistedLayout(layout: PersistedLayout): void {
  try {
    localStorage.setItem(STORAGE_KEYS.layout, JSON.stringify(layout));
  } catch {
    // Non-fatal enhancement storage
  }
}

export function loadThemePreference(): ThemeMode {
  try {
    const value = localStorage.getItem(STORAGE_KEYS.theme);
    if (value === "high-contrast" || value === "dark" || value === "paper") return value;
    return "paper";
  } catch {
    return "paper";
  }
}

export function saveThemePreference(theme: ThemeMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme === "paper" ? "standard" : theme);
  } catch {
    // Non-fatal
  }
}

export function loadSpecPresets(): SpecPreset[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.specPresets) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SpecPreset => Boolean(item?.id && item?.fields));
  } catch {
    return [];
  }
}

export function saveSpecPresets(presets: SpecPreset[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.specPresets, JSON.stringify(presets.slice(0, 8)));
    return true;
  } catch {
    return false;
  }
}

export function loadReviewDrafts(): Record<string, ReviewDraftEntry> {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.reviewDrafts) || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, ReviewDraftEntry>;
    }
  } catch {
    // Optional session persistence
  }
  return {};
}

export function saveReviewDrafts(drafts: Record<string, ReviewDraftEntry>): void {
  try {
    sessionStorage.setItem(STORAGE_KEYS.reviewDrafts, JSON.stringify(drafts));
  } catch {
    // Keep in-memory copy
  }
}

export function reviewDraftKey(orderId: string, fieldId: string): string {
  return JSON.stringify([orderId, fieldId]);
}

export function cloneData<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}
