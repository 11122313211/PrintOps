import type { HandoffDocument } from "@/types/order";

export function renderCard(
  handoff: HandoffDocument,
  options?: { scale?: number },
): HTMLCanvasElement;
export function cardFileName(handoff: HandoffDocument): string;
export function toPngBlob(canvas: HTMLCanvasElement): Promise<Blob>;
export function open(
  handoff: HandoffDocument,
  options?: { notify?: (message: string, type?: string) => void },
): boolean;

declare const api: {
  renderCard: typeof renderCard;
  cardFileName: typeof cardFileName;
  toPngBlob: typeof toPngBlob;
  open: typeof open;
};
export default api;
