import type { ProcessOptionEstimate } from "./order";

export interface PricingTierPoint {
  quantity: number;
  unit?: string;
  status: "ready" | "partial" | "blocked" | string;
  displayRange?: string;
  unitMid?: number | string | null;
  isCurrent?: boolean;
  isSweetSpot?: boolean;
  deltaFromCurrentUnitPct?: number | null;
  deltaFromCurrentTotalPct?: number | null;
  note?: string;
}

export interface PricingSweetSpot {
  quantity: number;
  unit?: string;
  summary?: string;
}

export interface PricingDeltaSummary {
  comparable?: boolean;
  direction?: "up" | "down" | "flat" | string;
  midDiff?: string;
  midPct?: number | null;
  unitBaseline?: string | number | null;
  unitSimulated?: string | number | null;
  unitDiffPct?: number | null;
}

export interface PricingAdjustableConfig {
  materialField?: string;
  printModes?: string[];
  materials?: string[];
  printings?: string[];
  bindings?: string[];
  finishings?: string[];
  specOptions?: Record<string, string[]>;
  specLabels?: Record<string, string>;
}

export interface PricingValueSnapshot {
  quantity?: number;
  unit?: string;
  material?: string;
  paper?: string;
  finishing?: string[];
  binding?: string;
  printMode?: string;
  printing?: string;
  pages?: string | number;
  productSpecs?: Record<string, string>;
}

export interface PricingSimulationResponse {
  ok?: boolean;
  productType?: string;
  unit?: string;
  baselineQuantity?: number | null;
  currentQuantity?: number | null;
  hasOverrides?: boolean;
  baselineValues?: PricingValueSnapshot;
  simulatedValues?: PricingValueSnapshot;
  baseline?: ProcessOptionEstimate & {
    displayRange?: string;
    knownSubtotal?: string;
    reasonDetail?: string;
    missing?: string[];
    unpriced?: string[];
  };
  simulated?: ProcessOptionEstimate & {
    displayRange?: string;
    knownSubtotal?: string;
    reasonDetail?: string;
    missing?: string[];
    unpriced?: string[];
  };
  delta?: PricingDeltaSummary;
  sweetSpot?: PricingSweetSpot | null;
  tiers?: PricingTierPoint[];
  adjustable?: PricingAdjustableConfig;
  disclaimer?: string;
}
