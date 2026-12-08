import type { ApiError, FailedRequestContext, StreamDeltaEvent, StreamStageEvent } from "@/types/api";
import type { OrderSnapshot } from "@/types/order";
import { cloneData } from "./storage";
import { fetchLocalAccessToken } from "./tokenRefresh";

export const RESPONSE_VIEW_SYMBOL = Symbol("responseView");

export interface ApiHooks {
  getSessionId: () => string;
  getState: () => OrderSnapshot;
  getViewEpoch: () => number;
  isViewLoading: () => boolean;
  isOrderWritePending: (sessionId?: string) => boolean;
  setOrderWritePending: (pending: boolean, sessionId?: string) => void;
  hasUnresolvedWrite: (sessionId: string) => FailedRequestContext & { error: ApiError } | undefined;
  setUnresolvedWrite: (sessionId: string, entry: { error: ApiError; request: FailedRequestContext }) => void;
  isStoragePersistent: () => boolean;
  resolveFieldSnapshot: (
    fieldPath: string,
    itemId?: string | null,
  ) => { label: string; value: unknown };
  onSavingStatus: (text: string, tone: "saved" | "saving" | "error") => void;
  onFailure: (error: ApiError, request: FailedRequestContext) => void;
  onClearFailure: () => void;
}

let hooks: ApiHooks | null = null;

export function registerApiHooks(nextHooks: ApiHooks): void {
  hooks = nextHooks;
}

function getHooks(): ApiHooks {
  if (!hooks) throw new Error("API hooks not registered");
  return hooks;
}

interface PreparedRequest {
  epoch: number;
  requestSession: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | undefined;
  mutation: boolean;
  fieldBefore: FailedRequestContext["fieldBefore"];
}

const NON_REVISION_PATHS = new Set(["/api/session", "/api/session/context", "/api/pricing/simulate"]);
const ITEM_SCOPED_PATHS = new Set([
  "/api/chat",
  "/api/chat/stream",
  "/api/choose",
  "/api/preflight",
  "/api/tools/call",
  "/api/fields",
]);
const READONLY_POST_PATHS = new Set([
  "/api/session",
  "/api/session/context",
  "/api/focus",
  "/api/pricing/simulate",
]);

function createApiError(
  message: string,
  extra: { code?: string; status?: number; requestId?: string } = {},
): ApiError {
  const err = new Error(message) as ApiError;
  if (extra.code) err.code = extra.code;
  if (extra.status !== undefined) err.status = extra.status;
  if (extra.requestId) err.requestId = extra.requestId;
  return err;
}

function prepareRequest(
  path: string,
  rawBody: Record<string, unknown> | undefined,
  method: "GET" | "POST" = "POST",
): PreparedRequest {
  const h = getHooks();
  const epoch = h.getViewEpoch();
  const currentSessionId = h.getSessionId();
  const state = h.getState();

  let body = rawBody ? { ...rawBody } : undefined;
  const requestSession = (typeof body?.sessionId === "string" && body.sessionId) || currentSessionId;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (window.__PRINTOPS_TOKEN__) {
    headers["X-PrintOps-Token"] = window.__PRINTOPS_TOKEN__;
  }

  if (
    method !== "GET" &&
    body?.sessionId === currentSessionId &&
    Number.isInteger(state.revision) &&
    !NON_REVISION_PATHS.has(path)
  ) {
    body = { ...body, expectedRevision: body.expectedRevision ?? state.revision };
  }

  if (
    ITEM_SCOPED_PATHS.has(path) &&
    body &&
    body.itemId == null &&
    body.itemIndex == null &&
    (state.order?.items?.length ?? 0) > 1
  ) {
    const idx = typeof state.activeItemIndex === "number" ? state.activeItemIndex : -1;
    const activeItem = idx >= 0 ? state.order?.items?.[idx] : undefined;
    if (activeItem?.itemId) {
      body = { ...body, itemId: activeItem.itemId };
    }
  }

  const mutation =
    method !== "GET" &&
    Boolean(body?.sessionId) &&
    !READONLY_POST_PATHS.has(path);

  if (mutation && h.isViewLoading()) {
    throw createApiError("正在切换订单或产品，请稍后继续。");
  }
  if (
    mutation &&
    requestSession === currentSessionId &&
    (state.status === "archived" || state.orderStatus === "archived")
  ) {
    throw createApiError("已归档订单只能查看或导出。");
  }
  if (mutation && typeof body?.sessionId === "string") {
    const unresolved = h.hasUnresolvedWrite(body.sessionId);
    if (unresolved) {
      h.onFailure(unresolved.error, unresolved);
      throw createApiError("上次保存结果尚未确认，请先使用恢复提示读取最新状态。");
    }
  }
  if (mutation && h.isOrderWritePending(requestSession)) {
    throw createApiError("上一项修改正在保存，请稍后继续。");
  }
  if (mutation && body) {
    body = {
      ...body,
      operationId: (typeof body.operationId === "string" && body.operationId) || crypto.randomUUID(),
    };
  }

  const fieldBefore: FailedRequestContext["fieldBefore"] = [];
  if (path === "/api/fields" && body) {
    const paths: string[] = Array.isArray(body.fields)
      ? (body.fields as string[])
      : body.values && typeof body.values === "object"
        ? Object.keys(body.values as Record<string, unknown>)
        : [];
    const itemId = typeof body.itemId === "string" ? body.itemId : undefined;
    for (const fieldPath of paths) {
      const snap = h.resolveFieldSnapshot(fieldPath, itemId);
      fieldBefore.push({ fieldPath, label: snap.label, value: snap.value });
    }
  }

  if (mutation) {
    h.setOrderWritePending(true, requestSession);
    h.onSavingStatus("正在保存…", "saving");
  }

  return { epoch, requestSession, headers, body, mutation, fieldBefore };
}

function finalizeSuccess<T>(result: T, ctx: PreparedRequest): T {
  const h = getHooks();
  if (result && typeof result === "object") {
    (result as Record<symbol, unknown>)[RESPONSE_VIEW_SYMBOL] = ctx.epoch;
  }
  const maybeReconcile = (result as Record<string, unknown> | null)?.needsReconciliation;
  if (maybeReconcile) {
    throw createApiError(
      "这次请求已有执行记录，但尚无最终完成回执。请先读取最新订单并核对内容。",
      { status: 408, code: "OPERATION_RECONCILIATION_REQUIRED" },
    );
  }
  if (ctx.mutation && ctx.epoch === h.getViewEpoch() && ctx.requestSession === h.getSessionId()) {
    h.onClearFailure();
    h.onSavingStatus(
      h.isStoragePersistent() ? "已保存到本机" : "仅当前进程保存 · 退出后丢失",
      "saved",
    );
  }
  return result;
}

function handleFailure(
  error: unknown,
  path: string,
  method: "GET" | "POST",
  ctx: PreparedRequest,
): void {
  const h = getHooks();
  const err = (error instanceof Error ? error : createApiError(String(error))) as ApiError;
  if (err.name === "AbortError") return;
  const request: FailedRequestContext = {
    path,
    body: cloneData(ctx.body || {}),
    method,
    conflict: err.status === 409,
    fieldBefore: ctx.fieldBefore,
  };
  if (
    ctx.mutation &&
    typeof ctx.body?.sessionId === "string" &&
    (!err.status || err.status >= 500 || err.status === 408)
  ) {
    h.setUnresolvedWrite(ctx.body.sessionId, { error: err, request });
  }
  if (ctx.epoch === h.getViewEpoch() && (!ctx.requestSession || ctx.requestSession === h.getSessionId())) {
    h.onFailure(err, request);
  }
}

async function fetchWithTokenRefresh(
  path: string,
  init: { method: "GET" | "POST"; headers: Record<string, string>; body?: string; signal?: AbortSignal },
): Promise<Response> {
  let response = await fetch(path, init);
  if (response.status === 401 && !path.startsWith("/?")) {
    const freshToken = await fetchLocalAccessToken(init.signal);
    const retryHeaders = { ...init.headers, "X-PrintOps-Token": freshToken };
    response = await fetch(path, { ...init, headers: retryHeaders });
  }
  return response;
}

export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  body?: Record<string, unknown>,
  method: "GET" | "POST" = "POST",
  options: { signal?: AbortSignal } = {},
): Promise<T> {
  const ctx = prepareRequest(path, body, method);
  try {
    const response = await fetchWithTokenRefresh(path, {
      method,
      headers: ctx.headers,
      body: method === "GET" ? undefined : JSON.stringify(ctx.body || {}),
      signal: options.signal,
    });
    if (!response.ok) {
      const detail = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      throw createApiError(
        String(detail.message || detail.error || `API ${response.status}`),
        {
          code: typeof detail.code === "string" ? detail.code : undefined,
          status: response.status,
          requestId:
            (typeof detail.requestId === "string" && detail.requestId) ||
            response.headers.get("X-Request-ID") ||
            "",
        },
      );
    }
    const json = (await response.json()) as T;
    return finalizeSuccess(json, ctx);
  } catch (error) {
    handleFailure(error, path, method, ctx);
    throw error;
  } finally {
    if (ctx.mutation) {
      getHooks().setOrderWritePending(false, ctx.requestSession);
    }
  }
}

export async function streamChatRequest(
  body: Record<string, unknown>,
  options: {
    signal?: AbortSignal;
    onStage?: (stage: StreamStageEvent) => void;
    onDelta?: (delta: StreamDeltaEvent) => void;
  } = {},
): Promise<OrderSnapshot> {
  const path = "/api/chat/stream";
  const ctx = prepareRequest(path, body, "POST");
  const headers = { ...ctx.headers, Accept: "text/event-stream, application/json" };
  try {
    const response = await fetchWithTokenRefresh(path, {
      method: "POST",
      headers,
      body: JSON.stringify(ctx.body || {}),
      signal: options.signal,
    });
    if (!response.ok) {
      const detail = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      throw createApiError(
        String(detail.message || detail.error || `API ${response.status}`),
        {
          code: typeof detail.code === "string" ? detail.code : undefined,
          status: response.status,
          requestId:
            (typeof detail.requestId === "string" && detail.requestId) ||
            response.headers.get("X-Request-ID") ||
            "",
        },
      );
    }

    const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
    if (!contentType.includes("text/event-stream") || !response.body?.getReader) {
      const json = (await response.json()) as OrderSnapshot;
      return finalizeSuccess(json, ctx);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let finalResult: OrderSnapshot | null = null;

    const dispatchBlock = (block: string) => {
      const lines = block.split(/\r?\n/);
      let eventName = "message";
      const dataLines: string[] = [];
      for (const line of lines) {
        if (!line || line.startsWith(":")) continue;
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) return;
      const parsed = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
      if (eventName === "stage") options.onStage?.(parsed as StreamStageEvent);
      else if (eventName === "delta") options.onDelta?.(parsed as StreamDeltaEvent);
      else if (eventName === "final") finalResult = parsed as unknown as OrderSnapshot;
      else if (eventName === "error") {
        throw createApiError(
          typeof parsed.message === "string" ? parsed.message : "流式处理未完成",
          {
            code: typeof parsed.code === "string" ? parsed.code : undefined,
            status: typeof parsed.status === "number" ? parsed.status : 500,
            requestId:
              (typeof parsed.requestId === "string" && parsed.requestId) ||
              response.headers.get("X-Request-ID") ||
              "",
          },
        );
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: !done });
      else if (done) buffer += decoder.decode();
      let sepIndex: number;
      while ((sepIndex = buffer.search(/\r?\n\r?\n/)) !== -1) {
        const match = buffer.slice(sepIndex).match(/^\r?\n\r?\n/);
        const block = buffer.slice(0, sepIndex);
        buffer = buffer.slice(sepIndex + (match ? match[0].length : 2));
        if (block.trim()) dispatchBlock(block);
      }
      if (done) break;
    }
    if (buffer.trim()) dispatchBlock(buffer);
    if (!finalResult) {
      throw createApiError("流式连接提前中断，请核对最新订单状态后重试。", {
        code: "STREAM_INCOMPLETE",
        status: 408,
      });
    }
    return finalizeSuccess(finalResult, ctx);
  } catch (error) {
    handleFailure(error, path, "POST", ctx);
    throw error;
  } finally {
    if (ctx.mutation) {
      getHooks().setOrderWritePending(false, ctx.requestSession);
    }
  }
}
