import type { ProviderInfo } from "@/types/order";

export function normalizeManualDimension(value: string): string {
  if (/(?:cm|inch|in)(?![a-z])|厘米|英寸|["″]/i.test(value)) {
    throw new Error("手工尺寸请使用 mm；其他单位可在对话中输入并自动换算。");
  }
  if (/^\s*\d+(?:\.\d+)?\s*[×x*]\s*\d+(?:\.\d+)?(?:\s*[×x*]\s*\d+(?:\.\d+)?)?\s*$/i.test(value)) {
    return `${value} mm`;
  }
  return value;
}

export function formatProviderStatus(provider: ProviderInfo | null | undefined): string {
  if (!provider) return "供应商未配置";
  if (provider.connectionStatus === "unconfigured") return "未配置 · 仅生成本地草稿";
  if (provider.mode === "export_only") return "仅导出 · 无网络请求";
  if (provider.mode === "sandbox") return "沙箱数据 · 不产生真实订单";
  return provider.verified && provider.networkEnabled ? "实时接口已配置" : "未验证 · 需供应商确认";
}
