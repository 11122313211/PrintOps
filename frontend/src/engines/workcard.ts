import {
  renderCard,
  cardFileName,
  toPngBlob,
  open,
} from "./core/workcardCore.mjs";

export { renderCard, cardFileName, toPngBlob, open };

if (typeof window !== "undefined") {
  (window as unknown as Record<string, unknown>).PrintOpsWorkCard = {
    renderCard,
    cardFileName,
    toPngBlob,
    open,
  };
}
