import { create } from "zustand";
import {
  COMPOSER_RANGE,
  DESKTOP_MIN_WIDTH,
  LAYOUT_DEFAULTS,
  ORDER_RANGE,
  SIDEBAR_RANGE,
  STORAGE_KEYS,
} from "@/constants/domain";
import {
  clampRange,
  loadPersistedLayout,
  loadThemePreference,
  savePersistedLayout,
  saveThemePreference,
} from "@/services/storage";
import type { ThemeMode, ViewName } from "@/types/order";

function isDesktopViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia(`(min-width: ${DESKTOP_MIN_WIDTH}px)`).matches;
}

function savedDesktopSidebarPref(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.sidebar);
    if (saved === "collapsed") return true;
  } catch {
    // ignore
  }
  return false;
}

function initialSidebarCollapsed(): boolean {
  return isDesktopViewport() ? savedDesktopSidebarPref() : true;
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme === "paper" ? "" : theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      "content",
      theme === "dark" ? "#151310" : theme === "high-contrast" ? "#ffffff" : "#efe7d8",
    );
  }
}

export interface LayoutStoreState {
  sidebarW: number;
  orderW: number;
  orderCollapsed: boolean;
  composerH: number;
  sidebarCollapsed: boolean;
  isDesktop: boolean;
  mobilePane: "chat" | "order";
  view: ViewName;
  theme: ThemeMode;
  lastStandardTheme: "paper" | "dark";
  draftGroupsOpen: { overview: boolean; specs: boolean; process: boolean };

  setSidebarWidth: (width: number, persist?: boolean) => void;
  setOrderWidth: (width: number, persist?: boolean) => void;
  resetPaneWidth: (pane: "sidebar" | "order") => void;
  setComposerHeight: (height: number, persist?: boolean) => void;
  resetComposerHeight: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  setOrderCollapsed: (collapsed: boolean) => void;
  toggleOrderPanel: () => void;
  setMobilePane: (pane: "chat" | "order") => void;
  syncViewport: () => void;
  setView: (view: ViewName) => void;
  setTheme: (theme: ThemeMode) => void;
  toggleHighContrast: () => void;
  cycleTheme: () => void;
  setDraftGroupOpen: (group: "overview" | "specs" | "process", open: boolean) => void;
  toggleAllDraftGroups: () => void;
}

const persisted = loadPersistedLayout();
const initialTheme = loadThemePreference();

export const useLayoutStore = create<LayoutStoreState>((set, get) => ({
  sidebarW: persisted.sidebarW,
  orderW: persisted.orderW,
  orderCollapsed: persisted.orderCollapsed,
  composerH: persisted.composerH,
  sidebarCollapsed: initialSidebarCollapsed(),
  isDesktop: isDesktopViewport(),
  mobilePane: "chat",
  view: "intake",
  theme: initialTheme,
  lastStandardTheme: initialTheme === "dark" ? "dark" : "paper",
  draftGroupsOpen: { overview: true, specs: false, process: false },

  setSidebarWidth: (width, persist = false) => {
    const sidebarW = clampRange(width, SIDEBAR_RANGE);
    set({ sidebarW });
    if (persist) {
      const s = get();
      savePersistedLayout({
        sidebarW,
        orderW: s.orderW,
        orderCollapsed: s.orderCollapsed,
        composerH: s.composerH,
      });
    }
  },

  setOrderWidth: (width, persist = false) => {
    const orderW = clampRange(width, ORDER_RANGE);
    set({ orderW });
    if (persist) {
      const s = get();
      savePersistedLayout({
        sidebarW: s.sidebarW,
        orderW,
        orderCollapsed: s.orderCollapsed,
        composerH: s.composerH,
      });
    }
  },

  resetPaneWidth: (pane) => {
    const s = get();
    const next =
      pane === "sidebar"
        ? { sidebarW: LAYOUT_DEFAULTS.sidebarW }
        : { orderW: LAYOUT_DEFAULTS.orderW };
    set(next);
    savePersistedLayout({
      sidebarW: next.sidebarW ?? s.sidebarW,
      orderW: next.orderW ?? s.orderW,
      orderCollapsed: s.orderCollapsed,
      composerH: s.composerH,
    });
  },

  setComposerHeight: (height, persist = false) => {
    const composerH = clampRange(height, COMPOSER_RANGE);
    set({ composerH });
    if (persist) {
      const s = get();
      savePersistedLayout({
        sidebarW: s.sidebarW,
        orderW: s.orderW,
        orderCollapsed: s.orderCollapsed,
        composerH,
      });
    }
  },

  resetComposerHeight: () => {
    const s = get();
    set({ composerH: LAYOUT_DEFAULTS.composerH });
    savePersistedLayout({
      sidebarW: s.sidebarW,
      orderW: s.orderW,
      orderCollapsed: s.orderCollapsed,
      composerH: LAYOUT_DEFAULTS.composerH,
    });
  },

  setSidebarCollapsed: (collapsed) => {
    set({ sidebarCollapsed: collapsed });
    if (get().isDesktop) {
      try {
        localStorage.setItem(STORAGE_KEYS.sidebar, collapsed ? "collapsed" : "expanded");
      } catch {
        // ignore
      }
    }
  },

  toggleSidebar: () => {
    const s = get();
    s.setSidebarCollapsed(!s.sidebarCollapsed);
  },

  setOrderCollapsed: (collapsed) => {
    const s = get();
    set({ orderCollapsed: collapsed });
    savePersistedLayout({
      sidebarW: s.sidebarW,
      orderW: s.orderW,
      orderCollapsed: collapsed,
      composerH: s.composerH,
    });
  },

  toggleOrderPanel: () => {
    const s = get();
    if (s.isDesktop) {
      s.setOrderCollapsed(!s.orderCollapsed);
    } else {
      set({ mobilePane: s.mobilePane === "order" ? "chat" : "order" });
    }
  },

  setMobilePane: (pane) => set({ mobilePane: pane }),

  syncViewport: () => {
    const nowDesktop = isDesktopViewport();
    const prevDesktop = get().isDesktop;
    if (prevDesktop && !nowDesktop) {
      set({ isDesktop: nowDesktop, sidebarCollapsed: true });
      return;
    }
    if (!prevDesktop && nowDesktop) {
      set({ isDesktop: nowDesktop, sidebarCollapsed: savedDesktopSidebarPref() });
      return;
    }
    set({ isDesktop: nowDesktop });
  },

  setView: (view) => set({ view }),

  setTheme: (theme) => {
    applyThemeToDocument(theme);
    saveThemePreference(theme);
    set((prev) => ({
      theme,
      lastStandardTheme: theme === "high-contrast" ? prev.lastStandardTheme : theme,
    }));
  },

  toggleHighContrast: () => {
    const s = get();
    const next: ThemeMode = s.theme === "high-contrast" ? s.lastStandardTheme : "high-contrast";
    s.setTheme(next);
  },

  cycleTheme: () => {
    const order: ThemeMode[] = ["paper", "dark", "high-contrast"];
    const idx = order.indexOf(get().theme);
    const next = order[(idx + 1) % order.length] ?? "paper";
    get().setTheme(next);
  },

  setDraftGroupOpen: (group, open) =>
    set((prev) => ({ draftGroupsOpen: { ...prev.draftGroupsOpen, [group]: open } })),

  toggleAllDraftGroups: () =>
    set((prev) => {
      const { overview, specs, process } = prev.draftGroupsOpen;
      const allOpen = overview && specs && process;
      const next = !allOpen;
      return { draftGroupsOpen: { overview: next, specs: next, process: next } };
    }),
}));
