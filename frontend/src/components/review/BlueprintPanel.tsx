import { useEffect, useMemo, useRef } from "react";
import { renderBlueprintPanel } from "@/engines/blueprint";
import { resolveActiveOrderSnapshot, useSessionStore } from "@/stores/useSessionStore";
import type { PreflightResult } from "@/types/order";

interface BlueprintPanelProps {
  id: string;
  compact: boolean;
}

export function BlueprintPanel({ id, compact }: BlueprintPanelProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const state = useSessionStore((s) => s.state);
  const activePdfPreview = useSessionStore((s) => s.activePdfPreview);

  const activeSnap = resolveActiveOrderSnapshot(state);

  const pdfInfo = useMemo<Record<string, unknown> | null>(() => {
    const rawPre = state.preflightResults;
    const storedCheck: PreflightResult | null = activeSnap.isMulti
      ? activeSnap.itemId && rawPre && typeof rawPre === "object"
        ? ((rawPre as Record<string, PreflightResult>)[activeSnap.itemId] ?? null)
        : null
      : (rawPre as PreflightResult | null);

    if (activePdfPreview?.inspection) {
      const preflight = activePdfPreview.preflight || storedCheck || null;
      return {
        ...activePdfPreview.inspection,
        ...(preflight?.observedSizeMm ? { observedSizeMm: preflight.observedSizeMm } : {}),
        ...(preflight?.measuredBleedMm != null ? { bleedMm: preflight.measuredBleedMm } : {}),
        ...(preflight?.checks ? { checks: preflight.checks } : {}),
      };
    }
    if (
      storedCheck &&
      typeof storedCheck === "object" &&
      !storedCheck.stale &&
      (storedCheck.checks || storedCheck.observedSizeMm)
    ) {
      return {
        ...(storedCheck.observedSizeMm ? { observedSizeMm: storedCheck.observedSizeMm } : {}),
        ...(storedCheck.measuredBleedMm != null ? { bleedMm: storedCheck.measuredBleedMm } : {}),
        checks: storedCheck.checks || [],
      };
    }
    return null;
  }, [activePdfPreview, activeSnap.isMulti, activeSnap.itemId, state.preflightResults]);

  useEffect(() => {
    if (!hostRef.current) return;
    renderBlueprintPanel(hostRef.current, activeSnap.order || {}, pdfInfo, { compact });
  }, [
    compact,
    activeSnap.itemId,
    activeSnap.order,
    pdfInfo,
    state.revision,
  ]);

  return (
    <div
      ref={hostRef}
      id={id}
      aria-label="印前规格示意图"
      hidden
      className="blueprint-host"
    />
  );
}
