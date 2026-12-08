import type { ApiError } from "@/types/api";

export const FAILURE_HINT = "输入已保留，先读取最新状态再继续。";

/**
 * TD-19 single source of truth for user-facing failure copy.
 * Bucket keys match status classes; named keys match explicit server codes.
 */
export const ERROR_TEXTS: Record<string, { title: string; hint: string }> = {
  conflict: { title: "订单已有更新，请先核对差异", hint: FAILURE_HINT },
  credentials: { title: "本地访问凭据已失效", hint: FAILURE_HINT },
  timeout: { title: "操作超时，保存结果尚未确认", hint: FAILURE_HINT },
  server: { title: "本地服务暂时无法完成操作", hint: FAILURE_HINT },
  client: { title: "这项内容需要调整", hint: FAILURE_HINT },
  offline: { title: "连接中断，保存结果尚未确认", hint: FAILURE_HINT },
  noDetail: { title: "", hint: "请检查本地服务是否运行。" },
  messageTooLong: { title: "消息过长，请拆分后发送", hint: "请把内容拆成几条消息分别发送。" },
  ADDRESS_VALIDATION_TIMEOUT: {
    title: "域名解析超时，请检查本机 DNS 或代理后重试",
    hint: "请检查本机 DNS 或代理后重试。",
  },
  settingsUrlModel: { title: "URL 和模型名需要同时填写", hint: FAILURE_HINT },
  settingsPrivateHost: {
    title: "该接口解析到本机或内网地址，当前安全策略不允许",
    hint: FAILURE_HINT,
  },
};

export function resolveErrorTitle(error: Partial<ApiError> | null | undefined): string {
  const code = error?.code;
  if (code && ERROR_TEXTS[code]?.title) {
    return ERROR_TEXTS[code].title;
  }
  const status = error?.status;
  if (status === 409) return ERROR_TEXTS.conflict!.title;
  if (status === 401 || status === 403) return ERROR_TEXTS.credentials!.title;
  if (status === 408) return ERROR_TEXTS.timeout!.title;
  if (status !== undefined && status >= 500) return ERROR_TEXTS.server!.title;
  if (status !== undefined && status >= 400) return ERROR_TEXTS.client!.title;
  return ERROR_TEXTS.offline!.title;
}

export function formatApiErrorText(error: Partial<ApiError> | unknown, fallback: string): string {
  const err = (error ?? {}) as Partial<ApiError>;
  const known = err.code ? ERROR_TEXTS[err.code] : undefined;
  const base = known?.title || err.message || fallback;
  return err.requestId ? `${base}（请求号 ${err.requestId}）` : base;
}
