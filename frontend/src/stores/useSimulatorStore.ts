import { create } from "zustand";
import { apiRequest } from "@/services/apiClient";
import { formatApiErrorText } from "@/engines/errors";
import type { PricingSimulationResponse } from "@/types/pricing";

export interface SimulatorScope {
  sessionId: string;
  revision: number;
  itemId: string | null;
  itemIndex: number | null;
  productType?: string;
}

export interface SimulatorStoreState {
  signature: string;
  baselineData: PricingSimulationResponse | null;
  data: PricingSimulationResponse | null;
  overrides: Record<string, unknown>;
  loading: boolean;
  applying: boolean;
  error: string;
  notice: string;
  collapsed: boolean;
  requestSeq: number;

  reset: () => void;
  setCollapsed: (collapsed: boolean) => void;
  loadInitial: (scope: SimulatorScope, force?: boolean) => Promise<void>;
  simulateOverrides: (scope: SimulatorScope, nextOverrides: Record<string, unknown>) => Promise<void>;
  resetOverrides: () => void;
  setApplying: (applying: boolean) => void;
  setNotice: (notice: string) => void;
}

function makeSignature(scope: SimulatorScope): string {
  return `${scope.sessionId}::${scope.itemId ?? scope.itemIndex ?? "single"}::r${scope.revision}::${scope.productType ?? ""}`;
}

export const useSimulatorStore = create<SimulatorStoreState>((set, get) => ({
  signature: "",
  baselineData: null,
  data: null,
  overrides: {},
  loading: false,
  applying: false,
  error: "",
  notice: "",
  collapsed: false,
  requestSeq: 0,

  reset: () =>
    set({
      signature: "",
      baselineData: null,
      data: null,
      overrides: {},
      loading: false,
      applying: false,
      error: "",
      notice: "",
      requestSeq: get().requestSeq + 1,
    }),

  setCollapsed: (collapsed) => set({ collapsed }),

  loadInitial: async (scope, force = false) => {
    if (!scope.sessionId) return;
    const sig = makeSignature(scope);
    const current = get();
    if (!force && current.signature === sig && (current.data || current.loading)) {
      return;
    }
    const seq = current.requestSeq + 1;
    set({
      signature: sig,
      loading: true,
      error: "",
      notice: "",
      overrides: {},
      requestSeq: seq,
    });
    try {
      const params = new URLSearchParams({ sessionId: scope.sessionId });
      if (scope.itemId) params.set("itemId", scope.itemId);
      else if (scope.itemIndex !== null) params.set("itemIndex", String(scope.itemIndex));
      // Strictly GET on initial load / view switch (zero POST!)
      const res = await apiRequest<PricingSimulationResponse>(
        `/api/pricing/simulate?${params.toString()}`,
        undefined,
        "GET",
      );
      if (get().requestSeq !== seq) return;
      set({ baselineData: res, data: res, loading: false, error: "" });
    } catch (err) {
      if (get().requestSeq !== seq) return;
      set({
        loading: false,
        error: formatApiErrorText(err, "量价试算加载失败，请重试"),
      });
    }
  },

  simulateOverrides: async (scope, nextOverrides) => {
    if (!scope.sessionId) return;
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(nextOverrides)) {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        clean[k] = v;
      }
    }
    if (!Object.keys(clean).length) {
      set({ overrides: {}, data: get().baselineData, error: "", notice: "" });
      return;
    }
    const seq = get().requestSeq + 1;
    set({ overrides: clean, loading: true, error: "", notice: "", requestSeq: seq });
    try {
      const body: Record<string, unknown> = {
        sessionId: scope.sessionId,
        overrides: clean,
      };
      if (scope.itemId) body.itemId = scope.itemId;
      else if (scope.itemIndex !== null) body.itemIndex = scope.itemIndex;
      const res = await apiRequest<PricingSimulationResponse>("/api/pricing/simulate", body, "POST");
      if (get().requestSeq !== seq) return;
      set({ data: res, loading: false, error: "" });
    } catch (err) {
      if (get().requestSeq !== seq) return;
      set({
        loading: false,
        error: formatApiErrorText(err, "工艺试算失败，请重试"),
      });
    }
  },

  resetOverrides: () =>
    set((state) => ({
      overrides: {},
      data: state.baselineData,
      error: "",
      notice: "",
    })),

  setApplying: (applying) => set({ applying }),
  setNotice: (notice) => set({ notice }),
}));
