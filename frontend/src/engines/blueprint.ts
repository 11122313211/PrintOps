export {
  PAPER_BULK_FACTORS,
  parseSizeMm,
  parsePaperGsm,
  estimateSpineMm,
  buildBlueprintModel,
  renderBlueprintPanel,
} from "./core/blueprintCore.mjs";

export type {
  BlueprintBadge,
  BlueprintModel,
  BlueprintPdfOverlay,
  PaperGsmInfo,
  SpineEstimate,
} from "./core/blueprintCore.d.mts";
