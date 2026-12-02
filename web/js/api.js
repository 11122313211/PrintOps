/* HTTP API transport with local token header, 409/401 recovery, and unified error phrasing. */

import { appState, actions, responseView } from "./store.js";
import { $, showToast } from "./dom.js";

function prepareApiRequest(path, body, method = "POST") {
  const epoch = appState.viewEpoch;
  const requestSession = body?.sessionId || appState.sessionId;
  const headers = { "Content-Type": "application/json" };
  if (window.__PRINTOPS_TOKEN__) headers["X-PrintOps-Token"] = window.__PRINTOPS_TOKEN__;
  if (method !== "GET" && body?.sessionId === appState.sessionId && Number.isInteger(appState.state.revision) && !["/api/session", "/api/session/context", "/api/pricing/simulate"].includes(path)) {
    body = {...body, expectedRevision: body.expectedRevision ?? appState.state.revision};
  }
  const scoped = ["/api/chat", "/api/chat/stream", "/api/choose", "/api/preflight", "/api/tools/call", "/api/fields"].includes(path);
  if (scoped && body?.itemId == null && body?.itemIndex == null && appState.state.order?.items?.length > 1) {
    body = {...body, itemId: appState.state.order.items[appState.state.activeItemIndex]?.itemId};
  }
  const mutation = method !== "GET" && Boolean(body?.sessionId) && !["/api/session", "/api/session/context", "/api/focus", "/api/pricing/simulate"].includes(path);
  if (mutation && appState.viewLoading) throw new Error("正在切换订单或产品，请稍后继续。");
  if (mutation && requestSession === appState.sessionId && (appState.state.status === "archived" || appState.state.orderStatus === "archived")) throw new Error("已归档订单只能查看或导出。");
  if (mutation && appState.unresolvedWrites.has(body.sessionId)) {
    const unresolved = appState.unresolvedWrites.get(body.sessionId);
    PrintOpsJourney.failure(unresolved.error, unresolved.request, recoverOperation);
    throw new Error("上次保存结果尚未确认，请先使用恢复提示读取最新状态。");
  }
  if (mutation && appState.orderWritePending) throw new Error("上一项修改正在保存，请稍后继续。");
  if (mutation) body = {...body, operationId: body.operationId || crypto.randomUUID()};
  const fieldBefore = path === "/api/fields" ? (body.fields || Object.keys(body.values || {})).map(fieldPath => {
    const field = actions.reviewField(fieldPath, body.itemId);
    return {fieldPath, label: field.label, value: field.value ?? field.candidateValue ?? null};
  }) : [];
  if (mutation) { appState.orderWritePending = true; PrintOpsJourney.saved("正在保存…", "saving"); }
  return { epoch, requestSession, headers, body, mutation, fieldBefore };
}

function finalizeApiSuccess(result, ctx) {
  if (result && typeof result === "object") result[responseView] = ctx.epoch;
  if (result?.needsReconciliation) {
    const error = new Error("这次请求已有执行记录，但尚无最终完成回执。请先读取最新订单并核对内容。");
    error.status = 408; error.code = "OPERATION_RECONCILIATION_REQUIRED";
    throw error;
  }
  if (ctx.mutation && ctx.epoch === appState.viewEpoch && ctx.requestSession === appState.sessionId) {
    PrintOpsJourney.clearFailure();
    PrintOpsJourney.saved(appState.storageInfo.persistent ? "已保存到本机" : "仅当前进程保存 · 退出后丢失");
  }
  return result;
}

function handleApiFailure(error, path, ctx) {
  if (error.name !== "AbortError") {
    const request = {path, body: structuredClone(ctx.body || {}), method: "POST", conflict: error.status === 409, fieldBefore: ctx.fieldBefore};
    if (ctx.mutation && (!error.status || error.status >= 500 || error.status === 408)) appState.unresolvedWrites.set(ctx.body.sessionId, {error, request});
    if (ctx.epoch === appState.viewEpoch) PrintOpsJourney.failure(error, request, recoverOperation);
  }
}

export async function api(path, body, method = "POST", options = {}) {
  const ctx = prepareApiRequest(path, body, method);
  try {
  const response = await fetch(path, {
    method,
    headers: ctx.headers,
    body: method === "GET" ? undefined : JSON.stringify(ctx.body || {}),
    signal: options.signal
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    const error = new Error(detail.message || detail.error || `API ${response.status}`);
    error.code = detail.code;
    error.status = response.status;
    error.requestId = detail.requestId || response.headers.get("X-Request-ID") || "";
    throw error;
  }
  return finalizeApiSuccess(await response.json(), ctx);
  } catch (error) {
    if (error.name !== "AbortError") {
      const request = {path, body: structuredClone(ctx.body || {}), method, conflict: error.status === 409, fieldBefore: ctx.fieldBefore};
      if (ctx.mutation && (!error.status || error.status >= 500 || error.status === 408)) appState.unresolvedWrites.set(ctx.body.sessionId, {error, request});
      if (ctx.epoch === appState.viewEpoch) PrintOpsJourney.failure(error, request, recoverOperation);
    }
    throw error;
  } finally {
    if (ctx.mutation) {
      appState.orderWritePending = false;
      actions.setComposerBusy(appState.isSending || appState.viewLoading);
    }
  }
}

export async function streamChat(body, options = {}) {
  const path = "/api/chat/stream";
  const ctx = prepareApiRequest(path, body, "POST");
  const headers = { ...ctx.headers, Accept: "text/event-stream, application/json" };
  try {
    const response = await fetch(path, {
      method: "POST",
      headers,
      body: JSON.stringify(ctx.body || {}),
      signal: options.signal,
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      const error = new Error(detail.message || detail.error || `API ${response.status}`);
      error.code = detail.code;
      error.status = response.status;
      error.requestId = detail.requestId || response.headers.get("X-Request-ID") || "";
      throw error;
    }
    const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
    if (!contentType.includes("text/event-stream") || !response.body?.getReader) {
      return finalizeApiSuccess(await response.json(), ctx);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let finalResult = null;
    const dispatchBlock = (block) => {
      const lines = block.split(/\r?\n/);
      let eventName = "message";
      const dataLines = [];
      for (const line of lines) {
        if (!line || line.startsWith(":")) continue;
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) return;
      const parsed = JSON.parse(dataLines.join("\n"));
      if (eventName === "stage") options.onStage?.(parsed);
      else if (eventName === "delta") options.onDelta?.(parsed);
      else if (eventName === "final") finalResult = parsed;
      else if (eventName === "error") {
        const err = new Error(parsed?.message || "流式处理未完成");
        err.code = parsed?.code;
        err.status = parsed?.status || 500;
        err.requestId = parsed?.requestId || response.headers.get("X-Request-ID") || "";
        throw err;
      }
    };
    while (true) {
      const { value, done } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: !done });
      else if (done) buffer += decoder.decode();
      let sepIndex;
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
      const err = new Error("流式连接提前中断，请核对最新订单状态后重试。");
      err.code = "STREAM_INCOMPLETE";
      err.status = 408;
      throw err;
    }
    return finalizeApiSuccess(finalResult, ctx);
  } catch (error) {
    handleApiFailure(error, path, ctx);
    throw error;
  } finally {
    if (ctx.mutation) {
      appState.orderWritePending = false;
      actions.setComposerBusy(appState.isSending || appState.viewLoading);
    }
  }
}

export async function recoverOperation(request) {
  try {
    const id = request.body.sessionId || appState.sessionId;
    if (!id) { await actions.bootstrap(); return; }
    const latest = await api(`/api/orders/${encodeURIComponent(id)}`, undefined, "GET");
    if (id !== appState.sessionId || latest[responseView] !== appState.viewEpoch) return;
    appState.unresolvedWrites.delete(id);
    actions.render(latest, false);
    PrintOpsJourney.recovered(request, latest, async () => {
      if (id !== appState.sessionId || ["confirm", "reject"].includes(request.body.action)) return;
      try {
        const result = await api(request.path, {...request.body, operationId: crypto.randomUUID(), expectedRevision: latest.revision}, request.method);
        if (id !== appState.sessionId || result[responseView] !== appState.viewEpoch) return;
        if (request.path === "/api/fields") {
          for (const path of request.body.fields || Object.keys(request.body.values || {})) {
            PrintOpsJourney.fieldSaved(actions.reviewField(path, request.body.itemId), id, request.body.action === "clear" ? undefined : request.body.values[path]);
          }
        }
        actions.render(result);
      }
      catch { /* The persistent recovery card carries the error. */ }
    });
  } catch { /* Keep the error visible until the service can be read. */ }
}

export async function fetchLocalAccessToken(signal) {
  // The homepage is same-origin and carries the server's current local token.
  // Parse only its JSON string; never execute scripts or discard the document.
  const response = await fetch("/", {cache: "no-store", credentials: "same-origin", signal});
  if (!response.ok) throw new Error("暂时无法读取本地访问凭据，请确认服务已启动。");
  const html = await response.text();
  const match = html.match(/window\.__PRINTOPS_TOKEN__\s*=\s*("(?:\\.|[^"\\])*")\s*;/);
  if (!match) throw new Error("本地服务未返回有效凭据，输入仍保留在当前页面。");
  const token = JSON.parse(match[1]);
  if (typeof token !== "string" || !token) throw new Error("本地访问凭据无效。");
  window.__PRINTOPS_TOKEN__ = token;
  return token;
}

export async function refreshCredentials(request) {
  try {
    await fetchLocalAccessToken();
    if (!appState.state.sessionId) await actions.bootstrap();
    else await recoverOperation(request);
  } catch (error) { PrintOpsJourney.failure(error, request, recoverOperation); }
}

export function apiErrorText(error, fallback) {
  // TD-19: a code with dedicated copy in PrintOpsJourney.ERROR_TEXTS keeps
  // that copy; everything else falls back to the server message, then the
  // caller's per-site fallback.
  const known = PrintOpsJourney.ERROR_TEXTS?.[error?.code];
  const base = known?.title || error?.message || fallback;
  return error?.requestId ? `${base}（请求号 ${error.requestId}）` : base;
}
