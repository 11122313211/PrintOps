import type { ProcessOptionEstimate } from "@/types/order";

interface PriceDetailsDisclosureProps {
  estimate: ProcessOptionEstimate;
}

export function PriceDetailsDisclosure({ estimate }: PriceDetailsDisclosureProps) {
  const basis = estimate.basis || {};
  const lines = estimate.lineItems || [];
  const missing = estimate.missing || [];
  const unknown = estimate.coverage?.unknownProcesses || [];

  return (
    <details
      className="price-details mt-2 rounded-sm border border-border-1 bg-stage/75 px-3 py-2 text-xs text-ink-2"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <summary className="cursor-pointer font-semibold text-ink-1 select-none hover:text-accent">
        查看计价依据与费用组成
      </summary>
      <div className="mt-2 space-y-1.5 border-t border-border-1/70 pt-2 text-[11.5px] leading-relaxed">
        <p className="m-0 font-medium text-ink-1">
          {basis.sourceDescription || "本地参考参数"} · {basis.version || "未标定"} ·{" "}
          {basis.region || "未指定区域"}
        </p>
        <small className="block text-[11px] text-ink-3">
          有效期：{basis.effectiveFrom || "未注明"} — {basis.expiresAt || "未设失效日"} ·{" "}
          {basis.confidence === "illustrative"
            ? "示例参数，未经市场报价校准"
            : basis.confidence || "未验证"}
        </small>
        {lines.length > 0 && (
          <dl className="m-0 space-y-1 rounded-xs bg-card p-2">
            {lines.map((line, i) => (
              <div key={i} className="flex items-baseline justify-between gap-3">
                <dt className="text-ink-2">{line.name}</dt>
                <dd className="tabular-nums m-0 font-mono text-ink-1">
                  ¥{line.amount}
                  {line.basis ? ` · ${line.basis}` : ""}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {missing.length > 0 && <p className="m-0 text-warn">待补充：{missing.join("、")}</p>}
        {unknown.length > 0 && <p className="m-0 text-warn">未标定工艺：{unknown.join("、")}</p>}
        <p className="m-0">包含：{(estimate.includes || []).join("、") || "见成本明细"}</p>
        <p className="m-0">未包含：{(estimate.excludes || []).join("、") || "无"}</p>
        <p className="m-0 text-[11px] text-ink-3">
          {estimate.disclaimer || "示例参数估算，不构成报价，以供应商回复为准。"}
        </p>
      </div>
    </details>
  );
}
