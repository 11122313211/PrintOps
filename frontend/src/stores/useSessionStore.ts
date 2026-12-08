import { create } from "zustand";
import { FIELD_LABELS, STORAGE_KEYS, hasValue } from "@/constants/domain";
import { handoffCsvDocument } from "@/engines/csvExport";
import { normalizeManualDimension } from "@/engines/dimensions";
import { formatApiErrorText } from "@/engines/errors";
import { inspectPdfFile } from "@/engines/pdfParser";
import { buildTurnMeta, type ChatMessageEntry } from "@/engines/turnMeta";
import {
  RESPONSE_VIEW_SYMBOL,
  apiRequest,
  registerApiHooks,
  streamChatRequest,
} from "@/services/apiClient";
import {
  cloneData,
  loadReviewDrafts,
  loadSpecPresets,
  reviewDraftKey,
  saveReviewDrafts,
  saveSpecPresets,
  type ReviewDraftEntry,
} from "@/services/storage";
import { fetchLocalAccessToken } from "@/services/tokenRefresh";
import type {
  ApiError,
  FailedRequestContext,
  ProbeTestResult,
  StorageInfo,
  ToolStatsResponse,
} from "@/types/api";
import type {
  HandoffDocument,
  LlmSettingsState,
  OrderData,
  OrderHistorySummary,
  OrderItem,
  OrderSnapshot,
  PreflightResult,
  ProcessOptionEstimate,
  ProductCatalogCategory,
  ProviderInfo,
  ReviewField,
  SpecPreset,
} from "@/types/order";
import type { LocalPdfPreview } from "@/types/pdf";
import { useLayoutStore } from "./useLayoutStore";
import { useSimulatorStore } from "./useSimulatorStore";
import { useUiStore } from "./useUiStore";

export interface PendingTurnState {
  startedAt: number;
  modeLabel: string;
  stageLabel: string;
  streamPreview: string;
}

export interface FileFeedbackState {
  ok: boolean;
  fileName?: string;
  message: string;
}

export interface UndoChangeRecord {
  field: ReviewField;
  before: unknown;
  sessionId: string;
  revision: number;
}

const EMPTY_ORDER_STATE: OrderSnapshot = {
  order: {},
  stage: "collect",
  workflowStage: "collect",
  quickReplies: [],
  options: [],
  selectedOption: null,
  activeItemSelectedOption: null,
  orderGenerated: false,
  handoff: null,
  handoffDocument: null,
  confirmation: { status: "not_ready" },
  quoteRequest: null,
  quoteRequests: [],
  activeQuoteRequestId: null,
  toolTrace: [],
  runTrace: [],
  availableTools: [],
  productProfile: null,
  fieldMeta: {},
  conflicts: [],
  activeItemIndex: null,
  revision: 0,
};

const EMPTY_LLM: LlmSettingsState = {
  enabled: false,
  url: "",
  model: "",
  keyConfigured: false,
};

function nowClock(): string {
  return new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit" }).format(
    new Date(),
  );
}

let msgSeq = 0;
function makeMsg(
  role: "user" | "assistant",
  text: string,
  turnMeta?: ChatMessageEntry["turnMeta"],
): ChatMessageEntry {
  return {
    id: `m-${++msgSeq}-${Date.now()}`,
    role,
    text,
    timestamp: nowClock(),
    turnMeta: turnMeta ?? null,
  };
}

function previewKeyFor(sessionId: string, itemId: string | null | undefined): string {
  return `${sessionId || "default"}::${itemId || "single"}`;
}

export function resolveActiveOrderSnapshot(state: OrderSnapshot): {
  order: OrderData | OrderItem;
  itemIndex: number | null;
  itemId: string | null;
  isMulti: boolean;
} {
  const order = state.order || {};
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length > 1) {
    if (typeof state.activeItemIndex === "number" && items[state.activeItemIndex]) {
      const item = items[state.activeItemIndex] || ({} as OrderItem);
      return {
        order: item,
        itemIndex: state.activeItemIndex,
        itemId: item.itemId || state.activeItemId || null,
        isMulti: true,
      };
    }
    return {
      order: {},
      itemIndex: null,
      itemId: null,
      isMulti: true,
    };
  }
  return {
    order,
    itemIndex: null,
    itemId: items[0]?.itemId || null,
    isMulti: false,
  };
}

function revokePreviewEntry(
  entry: LocalPdfPreview | null | undefined,
  map?: Map<string, LocalPdfPreview>,
): void {
  if (!entry?.url || typeof URL?.revokeObjectURL !== "function") return;
  if (map) {
    for (const existing of map.values()) {
      if (existing !== entry && existing.url === entry.url) return;
    }
  }
  URL.revokeObjectURL(entry.url);
}

export interface SessionStoreState {
  sessionId: string;
  state: OrderSnapshot;
  messages: ChatMessageEntry[];
  pendingTurn: PendingTurnState | null;
  connectionStatus: "connecting" | "online" | "busy" | "offline" | "auth-error" | "recovery";
  agentTraceText: string;

  isSending: boolean;
  orderWritePending: boolean;
  viewLoading: boolean;
  viewEpoch: number;

  providers: ProviderInfo[];
  catalog: ProductCatalogCategory[];
  storageInfo: StorageInfo;
  llmSettings: LlmSettingsState;
  lastProbeResult: ProbeTestResult | null;
  toolStats: ToolStatsResponse | null;
  latestEstimateResult: ProcessOptionEstimate | null;

  serverOrderHistory: OrderHistorySummary[];
  historySyncError: boolean;
  includeArchivedInSidebar: boolean;
  settingsOrders: OrderHistorySummary[];
  settingsHistorySelection: string[];

  specPresets: SpecPreset[];
  reviewDrafts: Record<string, ReviewDraftEntry>;
  fileFeedback: FileFeedbackState | null;
  pdfPreviews: Map<string, LocalPdfPreview>;
  activePdfPreview: LocalPdfPreview | null;

  updatedOrderKeys: string[];
  updatedSpecKeys: string[];
  undoChange: UndoChangeRecord | null;

  // Actions
  bootstrap: () => Promise<void>;
  applySnapshot: (data: Partial<OrderSnapshot>, showMessages?: boolean) => void;
  appendMessage: (role: "user" | "assistant", text: string) => void;
  sendMessage: (text: string, patch?: Record<string, unknown>) => Promise<boolean>;
  stopChat: () => void;
  changeField: (
    field: ReviewField,
    action: "set" | "clear" | "confirm" | "reject",
    value?: unknown,
  ) => Promise<void>;
  undoLastField: () => Promise<void>;
  focusItem: (itemId: string) => Promise<void>;
  callTool: (tool: string, args?: Record<string, unknown>) => Promise<void>;
  chooseOption: (optionId: string) => Promise<void>;
  generateOrder: () => Promise<void>;
  confirmOrder: () => Promise<void>;
  copyOrderSummary: () => Promise<void>;
  exportOrder: (format: "json" | "csv" | "markdown" | "print" | "card") => Promise<void>;
  setPlatform: (platformId: string) => Promise<void>;
  refreshQuoteStatus: () => Promise<void>;
  cancelQuoteRequest: () => Promise<void>;
  uploadPdfFile: (file: File) => Promise<void>;
  applySimulatorOverrides: (fieldValues: Record<string, unknown>) => Promise<void>;

  refreshOrderHistory: (includeArchived?: boolean) => Promise<void>;
  setIncludeArchivedInSidebar: (include: boolean) => void;
  refreshSettingsOrders: () => Promise<void>;
  toggleSettingsOrderSelection: (orderId: string) => void;
  toggleSelectAllSettingsOrders: () => void;
  switchOrder: (orderId: string) => Promise<void>;
  createNewOrder: () => Promise<void>;
  archiveOrder: (orderId: string, skipConfirm?: boolean) => Promise<void>;
  purgeOrder: (orderId: string, skipConfirm?: boolean) => Promise<void>;
  bulkHistoryAction: (action: "archive" | "export" | "delete") => Promise<void>;
  exportOrderBackup: (orderId: string) => Promise<void>;

  saveCurrentSpecPreset: () => void;
  applySpecPreset: (presetId: string) => Promise<void>;
  removeSpecPreset: (presetId: string) => void;

  setReviewDraft: (orderId: string, fieldId: string, value: string, baseValue: unknown) => void;
  clearReviewDraft: (orderId: string, fieldId: string, expectedValue?: unknown) => void;

  saveLlmSettings: (payload: { url: string; model: string; key: string }) => Promise<void>;
  testLlmSettings: (payload: { url: string; model: string; key: string }) => Promise<ProbeTestResult | null>;
  clearLlmSettings: () => Promise<void>;
  refreshToolStats: () => Promise<void>;

  recoverOperation: (request: FailedRequestContext) => Promise<void>;
  retryRecoveredOperation: () => Promise<void>;
  refreshCredentials: (request: FailedRequestContext | null) => Promise<void>;
}

// Non-reactive internal guards (abort controllers, sequence counters, diff cache)
let chatRequestSeq = 0;
let historyRequestSeq = 0;
let activeChatController: AbortController | null = null;
let stoppedChatSettling = false;
let activeChatSettle: Promise<void> | null = null;
let chatSettleWait = false;
let previousOrder: OrderData = {};
let suppressOrderDiff = true;
let lastRenderedSessionId = "";
let lastRenderedRevision: number | undefined = undefined;
const unresolvedWrites = new Map<string, { error: ApiError; request: FailedRequestContext }>();
const pendingWriteCounts = new Map<string, number>();

function syncActiveWritePending(): void {
  const active = useSessionStore.getState().sessionId;
  const count = active ? (pendingWriteCounts.get(active) ?? 0) : 0;
  useSessionStore.setState({ orderWritePending: count > 0 });
}

export const useSessionStore = create<SessionStoreState>((set, get) => ({
  sessionId: (() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.session) || "";
    } catch {
      return "";
    }
  })(),
  state: { ...EMPTY_ORDER_STATE },
  messages: [],
  pendingTurn: null,
  connectionStatus: "connecting",
  agentTraceText: "等待输入",

  isSending: false,
  orderWritePending: false,
  viewLoading: false,
  viewEpoch: 0,

  providers: [],
  catalog: [],
  storageInfo: { mode: "sqlite", persistent: true },
  llmSettings: { ...EMPTY_LLM },
  lastProbeResult: null,
  toolStats: null,
  latestEstimateResult: null,

  serverOrderHistory: [],
  historySyncError: false,
  includeArchivedInSidebar: false,
  settingsOrders: [],
  settingsHistorySelection: [],

  specPresets: loadSpecPresets(),
  reviewDrafts: loadReviewDrafts(),
  fileFeedback: null,
  pdfPreviews: new Map(),
  activePdfPreview: null,

  updatedOrderKeys: [],
  updatedSpecKeys: [],
  undoChange: null,

  appendMessage: (role, text) => {
    set((s) => ({ messages: [...s.messages, makeMsg(role, text)] }));
  },

  applySnapshot: (data, showMessages = true) => {
    const current = get();
    const stampedEpoch = (data as Record<symbol, unknown>)[RESPONSE_VIEW_SYMBOL];
    if (stampedEpoch !== undefined && stampedEpoch !== current.viewEpoch) return;
    if (
      data.sessionId === current.sessionId &&
      Number.isInteger(data.revision) &&
      Number.isInteger(current.state.revision) &&
      (data.revision as number) < (current.state.revision as number)
    ) {
      return;
    }

    const prevOrderSnapshot = cloneData(current.state.order || {});
    const switchingSession = Boolean(data.sessionId && data.sessionId !== current.sessionId);
    const nextSessionId = data.sessionId || current.sessionId;

    if (switchingSession) {
      suppressOrderDiff = true;
      useUiStore.getState().dismissChangeNotice();
      useSimulatorStore.getState().reset();
      useLayoutStore.getState().setView("intake");
    }

    const mergedState: OrderSnapshot = {
      ...(switchingSession ? { ...current.state, status: null, orderStatus: null } : current.state),
      ...data,
      order: data.order || current.state.order,
    };

    // Track order field diff for inline highlight + TurnMeta delta bar
    let updatedOrderSet = new Set<string>();
    let updatedSpecSet = new Set<string>();
    if (suppressOrderDiff) {
      previousOrder = cloneData(mergedState.order || {});
      suppressOrderDiff = false;
    } else {
      const prevSpecs = previousOrder.productSpecs || {};
      const currSpecs = mergedState.order?.productSpecs || {};
      updatedOrderSet = new Set(
        Object.keys(mergedState.order || {}).filter(
          (key) =>
            key !== "productSpecs" &&
            JSON.stringify(previousOrder[key]) !== JSON.stringify(mergedState.order[key]),
        ),
      );
      updatedSpecSet = new Set(
        Object.keys(currSpecs).filter((key) => prevSpecs[key] !== currSpecs[key]),
      );
      previousOrder = cloneData(mergedState.order || {});
    }

    if (nextSessionId) {
      try {
        localStorage.setItem(STORAGE_KEYS.session, nextSessionId);
      } catch {
        // ignore
      }
    }

    // Sync active local PDF preview for current session + active item
    const activeScope = resolveActiveOrderSnapshot(mergedState);
    const activePreview =
      current.pdfPreviews.get(previewKeyFor(nextSessionId, activeScope.itemId)) || null;

    // Append incoming turn messages + Harness metadata
    let nextMessages = current.messages;
    if (showMessages && Array.isArray(data.messages) && data.messages.length) {
      const incoming = data.messages;
      const lastAssistantIdx = incoming.reduce((found, msg, idx) => {
        const role = typeof msg === "string" ? "assistant" : msg?.role || "assistant";
        return role === "assistant" ? idx : found;
      }, -1);
      let turnMeta =
        lastAssistantIdx >= 0
          ? buildTurnMeta(mergedState, prevOrderSnapshot, updatedOrderSet, updatedSpecSet)
          : null;
      if (turnMeta && turnMeta.pendingCandidates.length > 0 && !switchingSession) {
        const shownCandidates = new Set<string>();
        for (const msg of current.messages) {
          for (const prevCand of msg.turnMeta?.pendingCandidates || []) {
            shownCandidates.add(`${prevCand.fieldId}::${prevCand.candidateValue}`);
          }
        }
        const novel = turnMeta.pendingCandidates.filter(
          (cand) => !shownCandidates.has(`${cand.fieldId}::${cand.candidateValue}`),
        );
        if (novel.length !== turnMeta.pendingCandidates.length) {
          turnMeta = { ...turnMeta, pendingCandidates: novel };
        }
      }
      const added = incoming.map((msg, idx) => {
        const role: "user" | "assistant" =
          typeof msg === "string"
            ? "assistant"
            : msg.role === "user"
              ? "user"
              : "assistant";
        const text = typeof msg === "string" ? msg : msg.text || "";
        return makeMsg(role, text, idx === lastAssistantIdx ? turnMeta : null);
      });
      nextMessages = [...current.messages, ...added];
    }

    // Extract estimate tool result if present (clear on session or active item switch)
    const prevItemsLen = current.state.order?.items?.length ?? 0;
    const nextItemsLen = mergedState.order?.items?.length ?? 0;
    const switchedItem =
      (prevItemsLen > 1 || nextItemsLen > 1) &&
      (current.state.activeItemIndex !== mergedState.activeItemIndex ||
        current.state.activeItemId !== mergedState.activeItemId);
    const orderChanged = updatedOrderSet.size > 0 || updatedSpecSet.size > 0;
    let nextEstimate = current.latestEstimateResult;
    if (switchingSession || switchedItem || orderChanged) nextEstimate = null;
    const toolRes = data.toolResult as Record<string, unknown> | null | undefined;
    if (toolRes && toolRes.type === "estimate") {
      nextEstimate = toolRes as unknown as ProcessOptionEstimate;
    }

    const nextLlm = data.llm ? { ...current.llmSettings, ...data.llm } : current.llmSettings;

    set({
      sessionId: nextSessionId,
      state: mergedState,
      messages: nextMessages,
      llmSettings: nextLlm,
      activePdfPreview: activePreview,
      latestEstimateResult: nextEstimate,
      updatedOrderKeys: [...updatedOrderSet],
      updatedSpecKeys: [...updatedSpecSet],
      connectionStatus: "online",
      agentTraceText: mergedState.workflowLabel || "本地订单整理",
    });

    // Only surface revision notice banner when a generated handoff / confirmation was invalidated
    const ui = useUiStore.getState();
    const newOrder = lastRenderedSessionId !== nextSessionId;
    const prevGenerated = Boolean(current.state.orderGenerated || current.state.confirmation?.status === "confirmed");
    const nextGenerated = Boolean(mergedState.orderGenerated || mergedState.confirmation?.status === "confirmed");
    if (
      !newOrder &&
      lastRenderedRevision !== undefined &&
      mergedState.revision !== lastRenderedRevision &&
      ui.activeUndoNoticeRevision !== mergedState.revision
    ) {
      if (prevGenerated && !nextGenerated) {
        ui.showInfoNotice("订单已调整，之前生成的交接资料需重新生成并确认。");
      } else if (mergedState.orderGenerated && prevGenerated) {
        ui.showInfoNotice("交接内容已更新，请核对当前版本。");
      }
    }
    lastRenderedSessionId = nextSessionId;
    lastRenderedRevision = mergedState.revision;

    if (nextSessionId) {
      void get().refreshOrderHistory();
    }
  },

  bootstrap: async () => {
    if (typeof location !== "undefined" && location.protocol === "file:") {
      set({ connectionStatus: "offline" });
      useUiStore.getState().showOfflineBootstrapError();
      return;
    }

    try {
      const [platforms, products, tools, settings, storage] = await Promise.all([
        apiRequest<{ platforms: ProviderInfo[] }>("/api/platforms", undefined, "GET"),
        apiRequest<{ categories: ProductCatalogCategory[] }>("/api/products", undefined, "GET"),
        apiRequest<{ tools: OrderSnapshot["availableTools"] }>("/api/tools", undefined, "GET"),
        apiRequest<{ llm?: LlmSettingsState }>("/api/settings", undefined, "GET"),
        apiRequest<StorageInfo>("/api/storage", undefined, "GET"),
      ]);

      const normalizedCatalog: ProductCatalogCategory[] = (products.categories || [])
        .map((entry: unknown) =>
          typeof entry === "string"
            ? { name: entry }
            : entry && typeof entry === "object"
              ? (entry as ProductCatalogCategory)
              : { name: String(entry || "") },
        )
        .filter((entry) => Boolean(entry.name));

      set({
        providers: platforms.platforms || [],
        catalog: normalizedCatalog,
        storageInfo: storage,
        llmSettings: settings.llm ? { ...EMPTY_LLM, ...settings.llm } : { ...EMPTY_LLM },
      });

      useUiStore
        .getState()
        .setSaveStatus(
          storage.persistent ? "本机自动保存 · SQLite" : "仅当前进程保存 · 退出后丢失",
          "saved",
        );

      // Migrate legacy browser localStorage history if present
      try {
        const legacy = localStorage.getItem(STORAGE_KEYS.orderHistory);
        if (legacy) {
          const migrated = await apiRequest<{ errors?: unknown[] }>(
            "/api/orders/import-local-history",
            { orders: JSON.parse(legacy) },
          );
          if (!migrated.errors?.length) localStorage.removeItem(STORAGE_KEYS.orderHistory);
          else useUiStore.getState().showToast("部分旧历史未迁移，原始备份仍保留在浏览器中", "error");
        }
      } catch {
        // non-fatal
      }

      const existingId = get().sessionId;
      const snapshot = await apiRequest<OrderSnapshot>(
        "/api/session",
        existingId ? { sessionId: existingId } : {},
      );
      const hasMemory = Boolean(snapshot.order?.productType || snapshot.order?.quantity);
      const history = Array.isArray(snapshot.history) ? snapshot.history : [];

      set({ messages: [] });
      get().applySnapshot({ ...snapshot, availableTools: tools.tools || [] }, false);

      if (history.length) {
        const restored: ChatMessageEntry[] = [
          makeMsg("assistant", "已恢复上次订单记忆。你可以继续补充、修改，或切换目标平台。"),
          ...history.map((m) =>
            makeMsg(m.role === "user" ? "user" : "assistant", m.text || ""),
          ),
        ];
        set({ messages: restored });
      } else {
        set({
          messages: [
            makeMsg("assistant", "你好，我会把你的想法整理成印刷订单。直接说用途、数量、效果或预算即可。"),
          ],
        });
      }

      if (!hasMemory) {
        get().applySnapshot(
          {
            quickReplies: [
              { label: "做一本宣传册", data: { productType: "宣传册" } },
              { label: "做一批名片", data: { productType: "名片" } },
              { label: "做一批包装盒", data: { productType: "包装盒" } },
            ],
          },
          false,
        );
      }
    } catch (error) {
      const err = error as ApiError;
      set({
        connectionStatus: err.status === 401 || err.status === 403 ? "auth-error" : "offline",
      });
      get().appendMessage(
        "assistant",
        "本地服务未能完成初始化。请查看上方恢复提示；启动命令为 python server.py 或 start.bat。",
      );
    }
  },

  sendMessage: async (text, patch) => {
    const trimmed = text?.trim();
    if (!trimmed || get().isSending || chatSettleWait) return true;
    const requestSession = get().sessionId;

    if (stoppedChatSettling && activeChatSettle) {
      chatSettleWait = true;
      const settle = activeChatSettle;
      stoppedChatSettling = false;
      activeChatSettle = null;
      set({ agentTraceText: "正在等待上一条回复完成…" });
      try {
        await settle;
      } catch {
        // already handled
      }
      chatSettleWait = false;
      if (get().sessionId !== requestSession) return true;
    }

    const requestSeq = ++chatRequestSeq;
    const controller = new AbortController();
    activeChatController?.abort();
    activeChatController = controller;

    const curr = get();
    const modeLabel =
      curr.llmSettings.enabled && curr.llmSettings.model
        ? `模型 · ${curr.llmSettings.model}`
        : "本地规则引擎";
    const items = curr.state.order?.items || [];
    const activeIdx = curr.state.activeItemIndex;
    const targetLabel =
      items.length > 1 && typeof activeIdx === "number" && items[activeIdx]
        ? `正在处理第 ${activeIdx + 1} 项（${items[activeIdx]?.productType || "产品"}）`
        : "正在解析需求并校验规格";

    const userMsg = makeMsg("user", trimmed);
    set({
      isSending: true,
      connectionStatus: "busy",
      agentTraceText: "正在分析需求…",
      messages: [...curr.messages, userMsg],
      pendingTurn: {
        startedAt: performance.now(),
        modeLabel,
        stageLabel: targetLabel,
        streamPreview: "",
      },
    });

    let succeeded = false;
    let wasDetached = false;
    const settle = (async () => {
      try {
        const useStream =
          Boolean(get().llmSettings.enabled) && !window.__PRINTOPS_NO_STREAM__;
        const payload: Record<string, unknown> = {
          sessionId: requestSession,
          text: trimmed,
        };
        if (patch) payload.patch = patch;

        const result = useStream
          ? await streamChatRequest(payload, {
              signal: controller.signal,
              onStage: (stage) => {
                if (requestSeq !== chatRequestSeq || stoppedChatSettling) return;
                const detail = stage.tool
                  ? `${stage.detail || "执行工具"}（${stage.tool}）`
                  : stage.detail || "";
                if (detail) {
                  set((s) => ({
                    agentTraceText: detail,
                    pendingTurn: s.pendingTurn
                      ? { ...s.pendingTurn, stageLabel: detail }
                      : null,
                  }));
                }
              },
              onDelta: (delta) => {
                if (requestSeq !== chatRequestSeq || stoppedChatSettling || !delta.text) return;
                set((s) => ({
                  pendingTurn: s.pendingTurn
                    ? {
                        ...s.pendingTurn,
                        streamPreview: s.pendingTurn.streamPreview + delta.text,
                      }
                    : null,
                }));
              },
            })
          : await apiRequest<OrderSnapshot>("/api/chat", payload, "POST", {
              signal: controller.signal,
            });

        succeeded = true;
        if (requestSession !== get().sessionId) return;
        if (requestSeq !== chatRequestSeq) return;
        stoppedChatSettling = false;
        set({ pendingTurn: null });
        get().applySnapshot(result, true);
      } catch (error) {
        if (stoppedChatSettling) {
          wasDetached = true;
          return;
        }
        if (requestSeq !== chatRequestSeq || requestSession !== get().sessionId) return;
        const err = error as ApiError;
        set((s) => ({
          pendingTurn: null,
          messages: s.messages.filter((m) => m.id !== userMsg.id),
        }));
        if (err.name === "AbortError") return;
        const msg = formatApiErrorText(err, "对话请求未完成，请重试");
        useUiStore.getState().showToast(msg, "error");
        const isUnresolved =
          Boolean(unresolvedWrites.get(requestSession)) || msg.includes("尚未确认");
        set({
          connectionStatus:
            err.status === 401 || err.status === 403
              ? "auth-error"
              : isUnresolved
                ? "recovery"
                : "online",
        });
      } finally {
        if (requestSeq === chatRequestSeq) {
          activeChatController = null;
          if (requestSession === get().sessionId) {
            set({ isSending: false, pendingTurn: null });
          }
        }
      }
    })();

    activeChatSettle = settle;
    await settle;
    return succeeded || wasDetached;
  },

  stopChat: () => {
    if (!get().isSending) return;
    stoppedChatSettling = true;
    set({
      isSending: false,
      orderWritePending: false,
      pendingTurn: null,
      connectionStatus: "online",
      agentTraceText: "已停止等待回复",
    });
    useUiStore.getState().showToast("已停止等待回复，你可以继续输入或查看当前订单。");
    requestAnimationFrame(() => {
      document.getElementById("message-input")?.focus({ preventScroll: true });
    });
  },

  changeField: async (field, action, rawValue) => {
    const s = get();
    const archived = s.state.status === "archived" || s.state.orderStatus === "archived";
    if (s.isSending || s.orderWritePending || s.viewLoading || archived) return;

    let value = rawValue;
    if (action === "set" && typeof value === "string" && /(?:size|bleed|thickness)/i.test(field.fieldPath)) {
      try {
        value = normalizeManualDimension(value);
      } catch (err) {
        useUiStore.getState().showToast((err as Error).message, "error");
        return;
      }
    }

    const before = field.value;
    const origin = s.sessionId;
    set({ isSending: true });
    try {
      const body: Record<string, unknown> = {
        sessionId: origin,
        itemId: field.itemId,
        action,
      };
      if (action === "set") body.values = { [field.fieldPath]: value };
      else body.fields = [field.fieldPath];

      const result = await apiRequest<OrderSnapshot>("/api/fields", body);
      if (origin !== get().sessionId) return;

      if (action === "set" || action === "clear") {
        get().clearReviewDraft(origin, field.fieldId);
      }
      get().applySnapshot(result, false);
      if ((action === "set" || action === "clear") && Number.isInteger(result.revision)) {
        const rev = result.revision as number;
        set({
          undoChange: { field, before, sessionId: origin, revision: rev },
        });
        useUiStore.getState().showUndoBanner({
          label: field.label,
          before,
          after: action === "clear" ? "" : value,
          revision: rev,
        });
      }
    } catch {
      // Recovery card retains request and values
    } finally {
      set({ isSending: false });
    }
  },

  undoLastField: async () => {
    const change = get().undoChange;
    if (
      !change ||
      change.sessionId !== get().sessionId ||
      change.revision !== get().state.revision
    ) {
      useUiStore.getState().showToast("订单已有其他修改，请重新核对字段后编辑。", "error");
      return;
    }
    set({ undoChange: null });
    const isEmpty = change.before == null || change.before === "";
    await get().changeField(change.field, isEmpty ? "clear" : "set", change.before);
  },

  focusItem: async (itemId) => {
    const s = get();
    if (s.isSending || s.orderWritePending) return;
    const epoch = s.viewEpoch + 1;
    const originSession = s.sessionId;
    set({ viewEpoch: epoch, viewLoading: true, fileFeedback: null });
    try {
      const nextState = await apiRequest<OrderSnapshot>("/api/focus", {
        sessionId: originSession,
        itemId,
        expectedRevision: s.state.revision,
      });
      const latest = get();
      if (latest.viewEpoch !== epoch || latest.sessionId !== originSession) return;
      get().applySnapshot(nextState, false);
    } catch {
      // Error card shown
    } finally {
      if (get().viewEpoch === epoch) set({ viewLoading: false });
    }
  },

  callTool: async (tool, args = {}) => {
    const s = get();
    if (s.isSending || s.orderWritePending || s.viewLoading) return;
    const originSession = s.sessionId;
    let payloadArgs = args;
    if (tool === "explain_print_term" && !payloadArgs.question) {
      const pType = s.state.order?.productType;
      payloadArgs = {
        ...payloadArgs,
        question: pType ? `${pType}的纸张和工艺怎么选？` : "纸张和印刷工艺怎么选？",
      };
    }
    set({ isSending: true, connectionStatus: "busy" });
    try {
      const result = await apiRequest<OrderSnapshot>("/api/tools/call", {
        sessionId: originSession,
        toolName: tool,
        payload: payloadArgs,
      });
      if (originSession !== get().sessionId) return;
      get().applySnapshot(result, true);
      if (tool === "recommend_processes" && result.options?.length) {
        useLayoutStore.getState().setView("compare");
      }
    } catch (err) {
      if (originSession === get().sessionId) {
        useUiStore.getState().showToast(formatApiErrorText(err, "工具调用失败"), "error");
      }
    } finally {
      if (originSession === get().sessionId) {
        set({ isSending: false });
      }
    }
  },

  chooseOption: async (optionId) => {
    const s = get();
    if (s.isSending || s.orderWritePending || s.viewLoading) return;
    const originSession = s.sessionId;
    set({ isSending: true });
    try {
      const result = await apiRequest<OrderSnapshot>("/api/choose", {
        sessionId: originSession,
        optionId,
      });
      if (originSession !== get().sessionId) return;
      get().applySnapshot(result, true);
      useUiStore.getState().showToast("已选择该工艺方案");
    } catch (err) {
      if (originSession === get().sessionId) {
        useUiStore.getState().showToast(formatApiErrorText(err, "方案选择失败"), "error");
      }
    } finally {
      if (originSession === get().sessionId) {
        set({ isSending: false });
      }
    }
  },

  generateOrder: async () => {
    const s = get();
    if (s.isSending || s.orderWritePending || s.viewLoading) return;
    const originSession = s.sessionId;
    set({ isSending: true });
    try {
      const result = await apiRequest<OrderSnapshot>("/api/generate", {
        sessionId: originSession,
      });
      if (originSession !== get().sessionId) return;
      get().applySnapshot(result, true);
      useLayoutStore.getState().setView("review");
      useUiStore.getState().showToast("交接单草稿已生成，请核对后人工确认。");
    } catch (err) {
      if (originSession === get().sessionId) {
        useUiStore.getState().showToast(formatApiErrorText(err, "生成订单草稿失败"), "error");
      }
    } finally {
      if (originSession === get().sessionId) {
        set({ isSending: false });
      }
    }
  },

  confirmOrder: async () => {
    const s = get();
    if (s.isSending || s.orderWritePending || s.viewLoading) return;
    const originSession = s.sessionId;
    set({ isSending: true });
    try {
      const result = await apiRequest<OrderSnapshot>("/api/confirm", {
        sessionId: originSession,
        confirmed: true,
      });
      if (originSession !== get().sessionId) return;
      get().applySnapshot(result, true);
      useUiStore.getState().showToast("已人工确认当前版本交接单（尚未发送供应商）。");
    } catch (err) {
      if (originSession === get().sessionId) {
        useUiStore.getState().showToast(formatApiErrorText(err, "确认交接单失败"), "error");
      }
    } finally {
      if (originSession === get().sessionId) {
        set({ isSending: false });
      }
    }
  },

  copyOrderSummary: async () => {
    try {
      const doc = await fetchCurrentHandoff(get());
      const text = doc.markdown || doc.text || JSON.stringify(doc, null, 2);
      await navigator.clipboard.writeText(text);
      useUiStore.getState().showToast("当前版本交接单已复制到剪贴板；尚未发送供应商。");
    } catch (err) {
      useUiStore.getState().showToast((err as Error).message || "复制失败", "error");
    }
  },

  exportOrder: async (format) => {
    try {
      const doc = await fetchCurrentHandoff(get());
      if (format === "card") {
        useUiStore.getState().openWorkcard(doc);
        return;
      }
      if (format === "print") {
        useLayoutStore.getState().setView("review");
        setTimeout(() => window.print(), 60);
        return;
      }
      let content: string;
      let extension: string;
      let contentType: string;
      if (format === "json") {
        content = JSON.stringify(doc, null, 2);
        extension = "json";
        contentType = "application/json";
      } else if (format === "csv") {
        content = handoffCsvDocument(doc);
        extension = "csv";
        contentType = "text/csv";
      } else {
        content = doc.markdown || doc.text || "";
        extension = "md";
        contentType = "text/markdown";
      }
      const blob = new Blob([(format === "csv" ? "\ufeff" : "") + content], {
        type: `${contentType};charset=utf-8`,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `printops-handoff-${doc.orderId}-r${doc.revision}.${extension}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      useUiStore
        .getState()
        .showToast(`已生成 ${extension.toUpperCase()} 下载文件，请打开核对；尚未发送供应商。`);
    } catch (err) {
      useUiStore.getState().showToast((err as Error).message || "交接单导出失败", "error");
    }
  },

  setPlatform: async (platformId) => {
    const s = get();
    if (s.isSending || s.orderWritePending || s.viewLoading) return;
    const originSession = s.sessionId;
    set({ isSending: true });
    try {
      const result = await apiRequest<OrderSnapshot>("/api/platform", {
        sessionId: originSession,
        platformId,
      });
      if (originSession !== get().sessionId) return;
      get().applySnapshot(result, true);
    } catch (err) {
      if (originSession === get().sessionId) {
        useUiStore.getState().showToast(formatApiErrorText(err, "切换平台失败"), "error");
      }
    } finally {
      if (originSession === get().sessionId) {
        set({ isSending: false });
      }
    }
  },

  refreshQuoteStatus: async () => {
    const s = get();
    const requestId = s.state.activeQuoteRequestId || s.state.quoteRequest?.requestId;
    if (!requestId) return;
    try {
      const result = await apiRequest<OrderSnapshot>("/api/quote/status", {
        sessionId: s.sessionId,
        requestId,
      });
      get().applySnapshot(result, false);
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "刷新询价状态失败"), "error");
    }
  },

  cancelQuoteRequest: async () => {
    const s = get();
    const requestId = s.state.activeQuoteRequestId || s.state.quoteRequest?.requestId;
    if (!requestId) return;
    try {
      const result = await apiRequest<OrderSnapshot>("/api/quote/cancel", {
        sessionId: s.sessionId,
        requestId,
      });
      get().applySnapshot(result, true);
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "取消询价失败"), "error");
    }
  },

  uploadPdfFile: async (file) => {
    const s = get();
    if (s.isSending || s.orderWritePending) return;
    const activeScope = resolveActiveOrderSnapshot(s.state);
    const isMulti = (s.state.order?.items?.length ?? 0) > 1;
    const itemId = isMulti ? activeScope.itemId : undefined;
    if (isMulti && !itemId) {
      useUiStore.getState().showToast("请先在订单摘要中选择处理的产品项，再上传文件。", "error");
      return;
    }

    const uploadScope = {
      sessionId: s.sessionId,
      expectedRevision: s.state.revision,
      ...(itemId ? { itemId } : {}),
    };
    const scopeKey = previewKeyFor(uploadScope.sessionId, activeScope.itemId);
    const nextMap = new Map(s.pdfPreviews);
    const prevEntry = nextMap.get(scopeKey);
    if (prevEntry) {
      nextMap.delete(scopeKey);
      revokePreviewEntry(prevEntry, nextMap);
    }
    set({ pdfPreviews: nextMap, activePdfPreview: null });

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      const fb = { ok: false, fileName: file.name, message: "目前仅支持上传 PDF 文件。" };
      set({ fileFeedback: fb });
      get().appendMessage("user", `上传文件：${file.name}`);
      useUiStore.getState().showToast(fb.message, "error");
      return;
    }
    get().appendMessage("user", `上传文件：${file.name}`);
    if (file.size > 20 * 1024 * 1024) {
      const fb = { ok: false, fileName: file.name, message: "文件超过 20 MB，请压缩后再上传。" };
      set({ fileFeedback: fb });
      useUiStore.getState().showToast(fb.message, "error");
      return;
    }

    set({
      fileFeedback: { ok: true, fileName: file.name, message: "文件已加载，正在做本地深度预检。" },
    });

    const inspection = await inspectPdfFile(file);
    if (!inspection.readable || !inspection.isPdf) {
      const fb = {
        ok: false,
        fileName: file.name,
        message: "文件不是有效的 PDF，或内容无法读取。",
      };
      set({ fileFeedback: fb });
      get().appendMessage("assistant", fb.message);
      return;
    }

    const previewEntry: LocalPdfPreview = {
      url: URL.createObjectURL(file),
      fileName: file.name,
      size: file.size,
      type: file.type || "application/pdf",
      lastModified: file.lastModified,
      inspection,
      preflight: null,
      itemId: activeScope.itemId,
      sessionId: uploadScope.sessionId,
    };

    const withPreview = new Map(get().pdfPreviews);
    withPreview.set(scopeKey, previewEntry);
    set({ pdfPreviews: withPreview, activePdfPreview: previewEntry });

    try {
      const data = await apiRequest<OrderSnapshot>("/api/preflight", {
        ...uploadScope,
        fileName: file.name,
        sizeBytes: file.size,
        pageCount: inspection.pageCount,
        encrypted: inspection.encrypted,
        readable: inspection.readable,
        inspection,
      });

      const toolRes = data.toolResult as PreflightResult | null | undefined;
      previewEntry.preflight = toolRes || null;

      if (uploadScope.sessionId !== get().sessionId) return;

      const latestScope = resolveActiveOrderSnapshot(get().state);
      if (itemId && latestScope.itemId !== itemId) {
        set({ fileFeedback: null });
        const refocused = await apiRequest<OrderSnapshot>("/api/focus", {
          sessionId: get().sessionId,
          itemId: latestScope.itemId,
          expectedRevision: data.revision,
        });
        get().applySnapshot(refocused, false);
        return;
      }

      let fb: FileFeedbackState | null = null;
      if (toolRes?.status === "blocked") {
        const firstMsg = data.messages?.[0];
        fb = {
          ok: false,
          fileName: file.name,
          message:
            (typeof firstMsg === "string" ? firstMsg : firstMsg?.text) ||
            "请先选择产品项，再绑定文件。",
        };
      } else if (toolRes && toolRes.ok === false) {
        fb = {
          ok: false,
          fileName: file.name,
          message: toolRes.message || "文件预检存在未通过项，请核对。",
        };
      }
      set({ fileFeedback: fb });
      get().applySnapshot(data, true);
    } catch (err) {
      const cleaned = new Map(get().pdfPreviews);
      const bad = cleaned.get(scopeKey);
      if (bad) {
        cleaned.delete(scopeKey);
        revokePreviewEntry(bad, cleaned);
      }
      const message = formatApiErrorText(err, "文件预检调用失败，请重试");
      set({
        pdfPreviews: cleaned,
        activePdfPreview: null,
        fileFeedback: { ok: false, fileName: file.name, message },
      });
      useUiStore.getState().showToast(message, "error");
    }
  },

  applySimulatorOverrides: async (fieldValues) => {
    if (!fieldValues || !Object.keys(fieldValues).length) return;
    const s = get();
    if (s.isSending || s.orderWritePending || s.viewLoading) return;
    if (s.state.status === "archived" || s.state.orderStatus === "archived") {
      useUiStore.getState().showToast("已归档订单仅支持只读试算，不能写入修改。", "error");
      return;
    }
    const origin = s.sessionId;
    const { itemId, isMulti } = resolveActiveOrderSnapshot(s.state);
    set({ isSending: true });
    useSimulatorStore.getState().setApplying(true);
    try {
      const body: Record<string, unknown> = {
        sessionId: origin,
        action: "set",
        values: fieldValues,
      };
      if (isMulti && itemId) body.itemId = itemId;
      const result = await apiRequest<OrderSnapshot>("/api/fields", body);
      if (origin !== get().sessionId) return;
      for (const [path, val] of Object.entries(fieldValues)) {
        const field = findReviewField(get().state, path, isMulti ? itemId : undefined);
        get().clearReviewDraft(origin, field.fieldId, val);
      }
      get().applySnapshot(result, false);
      useUiStore
        .getState()
        .showToast("已将试算配置写入订单草稿，请按当前版本重新核对方案与交接单");
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "试算配置写入失败，请重试"), "error");
      throw err;
    } finally {
      set({ isSending: false });
      useSimulatorStore.getState().setApplying(false);
    }
  },

  refreshOrderHistory: async (includeArchived) => {
    const flag = includeArchived ?? get().includeArchivedInSidebar;
    const seq = ++historyRequestSeq;
    try {
      const result = await apiRequest<{ orders: Array<OrderHistorySummary & { orderId: string }> }>(
        `/api/orders?limit=100&includeArchived=${flag ? "true" : "false"}`,
        undefined,
        "GET",
      );
      if (seq !== historyRequestSeq) return;
      const mapped = (result.orders || []).map((entry) => ({ ...entry, id: entry.orderId }));
      set({ serverOrderHistory: mapped, historySyncError: false });
    } catch {
      if (seq === historyRequestSeq) set({ historySyncError: true });
    }
  },

  setIncludeArchivedInSidebar: (include) => {
    set({ includeArchivedInSidebar: include });
    void get().refreshOrderHistory(include);
  },

  refreshSettingsOrders: async () => {
    try {
      const result = await apiRequest<{ orders: Array<OrderHistorySummary & { orderId: string }> }>(
        "/api/orders?limit=100&includeArchived=true",
        undefined,
        "GET",
      );
      const mapped = (result.orders || []).map((entry) => ({ ...entry, id: entry.orderId }));
      const validIds = new Set(mapped.map((item) => item.id));
      set((s) => ({
        settingsOrders: mapped,
        settingsHistorySelection: s.settingsHistorySelection.filter((id) => validIds.has(id)),
      }));
    } catch {
      // keep previous
    }
  },

  toggleSettingsOrderSelection: (orderId) =>
    set((s) => {
      const has = s.settingsHistorySelection.includes(orderId);
      return {
        settingsHistorySelection: has
          ? s.settingsHistorySelection.filter((id) => id !== orderId)
          : [...s.settingsHistorySelection, orderId],
      };
    }),

  toggleSelectAllSettingsOrders: () =>
    set((s) => {
      const allIds = s.settingsOrders.map((o) => o.id);
      const allSelected = allIds.length > 0 && s.settingsHistorySelection.length === allIds.length;
      return { settingsHistorySelection: allSelected ? [] : allIds };
    }),

  switchOrder: async (orderId) => {
    const s = get();
    if (!orderId || orderId === s.sessionId) return;
    const epoch = s.viewEpoch + 1;
    const pendingForTarget = (pendingWriteCounts.get(orderId) ?? 0) > 0;
    set({
      viewEpoch: epoch,
      viewLoading: true,
      isSending: false,
      orderWritePending: pendingForTarget,
      pendingTurn: null,
      fileFeedback: null,
      undoChange: null,
    });
    useUiStore.getState().closeHistoryMenu();
    useUiStore.getState().clearOperationError();
    try {
      const snapshot = await apiRequest<OrderSnapshot>(
        `/api/orders/${encodeURIComponent(orderId)}`,
        undefined,
        "GET",
      );
      if (get().viewEpoch !== epoch) return;
      const history = Array.isArray(snapshot.history) ? snapshot.history : [];
      const msgs = history.length
        ? history.map((m) => makeMsg(m.role === "user" ? "user" : "assistant", m.text || ""))
        : [makeMsg("assistant", "已切换到该订单，可以继续补充参数或查看交接单。")];
      set({
        messages: msgs,
        orderWritePending: (pendingWriteCounts.get(orderId) ?? 0) > 0,
      });
      get().applySnapshot(snapshot, false);
      const unresolved = unresolvedWrites.get(orderId);
      if (unresolved) {
        set({ connectionStatus: "recovery" });
        useUiStore.getState().showOperationFailure(unresolved.error, unresolved.request);
      }
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "切换订单失败"), "error");
    } finally {
      if (get().viewEpoch === epoch) set({ viewLoading: false });
    }
  },

  createNewOrder: async () => {
    const s = get();
    if (s.isSending || s.orderWritePending) return;
    const epoch = s.viewEpoch + 1;
    set({ viewEpoch: epoch, viewLoading: true, fileFeedback: null, undoChange: null });
    useUiStore.getState().clearOperationError();
    useUiStore.getState().dismissChangeNotice();
    try {
      const snapshot = await apiRequest<OrderSnapshot>("/api/session", { forceNew: true });
      if (get().viewEpoch !== epoch) return;
      set({
        messages: [
          makeMsg("assistant", "已创建新订单。直接告诉我你要印什么、数量、尺寸或交期即可。"),
        ],
      });
      get().applySnapshot(snapshot, false);
      get().applySnapshot(
        {
          quickReplies: [
            { label: "做一本宣传册", data: { productType: "宣传册" } },
            { label: "做一批名片", data: { productType: "名片" } },
            { label: "做一批包装盒", data: { productType: "包装盒" } },
          ],
        },
        false,
      );
      useUiStore.getState().showToast("已新建一份空白订单，原订单保留在历史中");
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "新建订单失败"), "error");
    } finally {
      if (get().viewEpoch === epoch) set({ viewLoading: false });
    }
  },

  archiveOrder: async (orderId, skipConfirm = false) => {
    if (
      !skipConfirm &&
      typeof window !== "undefined" &&
      !window.confirm("确认归档这份订单？归档后将变为只读，可导出或在设置中恢复查看。")
    ) {
      return;
    }
    try {
      const known =
        get().settingsOrders.find((o) => o.id === orderId) ||
        get().serverOrderHistory.find((o) => o.id === orderId);
      let expectedRevision =
        orderId === get().sessionId && Number.isInteger(get().state.revision)
          ? (get().state.revision as number)
          : known?.revision;
      if (!Number.isInteger(expectedRevision)) {
        const fresh = await apiRequest<OrderSnapshot>(
          `/api/orders/${encodeURIComponent(orderId)}`,
          undefined,
          "GET",
        );
        expectedRevision = fresh.revision ?? 0;
      }
      await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/archive`, {
        expectedRevision,
      });
      if (orderId === get().sessionId) {
        const latest = await apiRequest<OrderSnapshot>(
          `/api/orders/${encodeURIComponent(orderId)}`,
          undefined,
          "GET",
        );
        get().applySnapshot(latest, false);
      }
      await Promise.all([get().refreshOrderHistory(), get().refreshSettingsOrders()]);
      useUiStore.getState().showToast("订单已归档为只读");
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "归档订单失败"), "error");
    }
  },

  purgeOrder: async (orderId, skipConfirm = false) => {
    if (
      !skipConfirm &&
      typeof window !== "undefined" &&
      !window.confirm("确认永久删除这份订单记录？删除后无法恢复（建议先导出 JSON 备份）。")
    ) {
      return;
    }
    try {
      const fresh = await apiRequest<OrderSnapshot>(
        `/api/orders/${encodeURIComponent(orderId)}`,
        undefined,
        "GET",
      );
      let rev = Number.isInteger(fresh.revision) ? (fresh.revision as number) : 0;
      const isArchived = fresh.status === "archived" || fresh.orderStatus === "archived";
      if (!isArchived) {
        const archivedRes = await apiRequest<{ revision?: number }>(
          `/api/orders/${encodeURIComponent(orderId)}/archive`,
          { expectedRevision: rev },
        );
        if (Number.isInteger(archivedRes.revision)) rev = archivedRes.revision as number;
      }
      await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/purge`, {
        confirm: true,
        expectedRevision: rev,
      });
      // Release any local PDF object URLs belonging to the purged session
      const nextMap = new Map(get().pdfPreviews);
      for (const [k, entry] of [...nextMap.entries()]) {
        if (entry.sessionId === orderId || k.startsWith(`${orderId}::`)) {
          nextMap.delete(k);
          revokePreviewEntry(entry, nextMap);
        }
      }
      set({ pdfPreviews: nextMap });

      if (orderId === get().sessionId) {
        await get().createNewOrder();
      }
      await Promise.all([get().refreshOrderHistory(), get().refreshSettingsOrders()]);
      useUiStore.getState().showToast("订单记录已永久删除");
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "删除订单失败"), "error");
    }
  },

  exportOrderBackup: async (orderId) => {
    try {
      const backup = await apiRequest<Record<string, unknown>>(
        `/api/orders/${encodeURIComponent(orderId)}/export`,
        undefined,
        "GET",
      );
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `printops-backup-${orderId}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      useUiStore.getState().showToast("已导出订单完整备份 JSON");
    } catch (err) {
      useUiStore.getState().showToast(formatApiErrorText(err, "导出备份失败"), "error");
    }
  },

  bulkHistoryAction: async (action) => {
    const ids = [...get().settingsHistorySelection];
    if (!ids.length) return;
    if (action === "export") {
      for (const id of ids) await get().exportOrderBackup(id);
      return;
    }
    if (action === "archive") {
      if (
        typeof window !== "undefined" &&
        !window.confirm(`确认归档选中的 ${ids.length} 份订单？归档后将变为只读。`)
      ) {
        return;
      }
      for (const id of ids) await get().archiveOrder(id, true);
      set({ settingsHistorySelection: [] });
      return;
    }
    if (action === "delete") {
      if (
        typeof window !== "undefined" &&
        !window.confirm(`确认永久删除选中的 ${ids.length} 个订单？删除后无法恢复。`)
      ) {
        return;
      }
      for (const id of ids) await get().purgeOrder(id, true);
      set({ settingsHistorySelection: [] });
    }
  },

  saveCurrentSpecPreset: () => {
    const order = get().state.order || {};
    const fields = {
      paper: order.paper || "",
      printing: order.printing || "",
      finishing: order.finishing || "",
      binding: order.binding || "",
    };
    if (!Object.values(fields).some(hasValue)) {
      useUiStore.getState().showToast("请先补充纸张、颜色、工艺或装订");
      return;
    }
    const existing = [...get().specPresets];
    const sig = JSON.stringify(fields);
    const idx = existing.findIndex((item) => JSON.stringify(item.fields) === sig);
    if (idx >= 0) existing.splice(idx, 1);
    const saved: SpecPreset = {
      id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`,
      fields,
      createdAt: Date.now(),
    };
    const next = [saved, ...existing].slice(0, 8);
    if (!saveSpecPresets(next)) {
      useUiStore.getState().showToast("常用规格保存空间已满，请清理浏览器数据");
      return;
    }
    set({ specPresets: next });
    useUiStore.getState().setPresetDrawerOpen(true, saved.id);
    useUiStore.getState().showToast("常用规格已保存，点击列表中的组合即可复用");
  },

  applySpecPreset: async (presetId) => {
    const preset = get().specPresets.find((p) => p.id === presetId);
    if (!preset || get().isSending) return;
    const patch = Object.fromEntries(
      Object.entries(preset.fields).filter(([, value]) => hasValue(value)),
    );
    if (!Object.keys(patch).length) return;
    useUiStore.getState().setPresetDrawerOpen(false);
    await get().sendMessage("沿用常用规格", patch);
  },

  removeSpecPreset: (presetId) => {
    const next = get().specPresets.filter((p) => p.id !== presetId);
    saveSpecPresets(next);
    set({ specPresets: next });
    useUiStore.getState().showToast("常用规格已删除");
  },

  setReviewDraft: (orderId, fieldId, value, baseValue) => {
    const key = reviewDraftKey(orderId, fieldId);
    const next = { ...get().reviewDrafts };
    if (value === String(baseValue ?? "")) delete next[key];
    else next[key] = { value, baseValue: next[key]?.baseValue ?? baseValue ?? null };
    saveReviewDrafts(next);
    set({ reviewDrafts: next });
  },

  clearReviewDraft: (orderId, fieldId, expectedValue) => {
    const key = reviewDraftKey(orderId, fieldId);
    const curr = get().reviewDrafts;
    const existing = curr[key];
    if (!existing) return;
    if (expectedValue !== undefined && existing.value.trim() !== String(expectedValue).trim()) {
      return;
    }
    const next = { ...curr };
    delete next[key];
    saveReviewDrafts(next);
    set({ reviewDrafts: next });
  },

  saveLlmSettings: async ({ url, model, key }) => {
    const result = await apiRequest<{ llm: LlmSettingsState }>("/api/settings", {
      url,
      model,
      key,
    });
    set({ llmSettings: { ...EMPTY_LLM, ...result.llm } });
    useUiStore.getState().showToast("接口设置已保存");
  },

  testLlmSettings: async ({ url, model, key }) => {
    const result = await apiRequest<{ llm?: LlmSettingsState; test?: ProbeTestResult }>(
      "/api/model/test",
      { url, model, key },
    );
    if (result.llm) {
      set({ llmSettings: { ...EMPTY_LLM, ...result.llm } });
    }
    const probe = result.test || null;
    set({ lastProbeResult: probe });
    return probe;
  },

  clearLlmSettings: async () => {
    const result = await apiRequest<{ llm: LlmSettingsState }>("/api/settings", {
      url: "",
      model: "",
      key: "",
      clearKey: true,
    });
    set({ llmSettings: { ...EMPTY_LLM, ...result.llm }, lastProbeResult: null });
    useUiStore.getState().showToast("模型配置已清空，已切回本地规则模式");
  },

  refreshToolStats: async () => {
    try {
      const stats = await apiRequest<ToolStatsResponse>(
        "/api/tools/stats?window=30d",
        undefined,
        "GET",
      );
      set({ toolStats: stats });
    } catch {
      // optional telemetry
    }
  },

  recoverOperation: async (request) => {
    try {
      const id = (typeof request.body.sessionId === "string" && request.body.sessionId) || get().sessionId;
      if (!id) {
        await get().bootstrap();
        return;
      }
      const latest = await apiRequest<OrderSnapshot>(
        `/api/orders/${encodeURIComponent(id)}`,
        undefined,
        "GET",
      );
      if (id !== get().sessionId) return;
      unresolvedWrites.delete(id);
      get().applySnapshot(latest, false);
      useUiStore.getState().showOperationRecovered(request, latest);
    } catch {
      // Keep error card visible
    }
  },

  retryRecoveredOperation: async () => {
    const retry = useUiStore.getState().operationError.retryPayload;
    if (!retry) return;
    const { request, latestRevision } = retry;
    const id = get().sessionId;
    const actionKey = typeof request.body.action === "string" ? request.body.action : "";
    if (actionKey === "confirm" || actionKey === "reject") return;
    try {
      const result = await apiRequest<OrderSnapshot>(
        request.path,
        {
          ...request.body,
          operationId: crypto.randomUUID(),
          expectedRevision: latestRevision,
        },
        request.method === "GET" ? "GET" : "POST",
      );
      if (id !== get().sessionId) return;
      if (request.path === "/api/fields") {
        const fields = Array.isArray(request.body.fields)
          ? (request.body.fields as string[])
          : Object.keys((request.body.values || {}) as Record<string, unknown>);
        const itemId = typeof request.body.itemId === "string" ? request.body.itemId : undefined;
        for (const path of fields) {
          const rf = findReviewField(get().state, path, itemId);
          get().clearReviewDraft(
            id,
            rf.fieldId,
            actionKey === "clear"
              ? undefined
              : (request.body.values as Record<string, unknown> | undefined)?.[path],
          );
        }
      }
      useUiStore.getState().clearOperationError();
      get().applySnapshot(result, true);
    } catch {
      // Error card remains visible
    }
  },

  refreshCredentials: async (request) => {
    try {
      await fetchLocalAccessToken();
      if (!get().state.sessionId) {
        await get().bootstrap();
      } else if (request) {
        await get().recoverOperation(request);
      }
    } catch (error) {
      if (request) {
        useUiStore.getState().showOperationFailure(error as ApiError, request);
      }
    }
  },
}));

export function findReviewField(
  state: OrderSnapshot,
  path: string,
  itemId?: string | null,
): ReviewField {
  const existing = state.review?.fields?.find(
    (field) =>
      field.fieldPath === path &&
      (itemId
        ? field.itemId === itemId
        : field.itemId == null || (state.order?.items?.length ?? 0) <= 1),
  );
  if (existing) return existing;
  return {
    fieldId: itemId ? `${itemId}:${path}` : path,
    fieldPath: path,
    key: path,
    label: FIELD_LABELS[path] || path,
    itemId: itemId ?? null,
    status: "missing",
  };
}

async function fetchCurrentHandoff(store: SessionStoreState): Promise<HandoffDocument> {
  const id = store.sessionId;
  const revision = store.state.revision ?? 0;
  const doc = await apiRequest<HandoffDocument>(
    `/api/orders/${encodeURIComponent(id)}/handoff?revision=${revision}`,
    undefined,
    "GET",
  );
  if (id !== useSessionStore.getState().sessionId || revision !== useSessionStore.getState().state.revision) {
    throw new Error("订单已变化，请重新核对并导出当前版本。");
  }
  if (!doc.exportable) {
    throw new Error("交接单尚未就绪，请处理待确认字段并重新生成。");
  }
  useSessionStore.setState((s) => ({
    state: { ...s.state, handoffDocument: doc },
  }));
  return doc;
}

// Register transport hooks once at module evaluation
registerApiHooks({
  getSessionId: () => useSessionStore.getState().sessionId,
  getState: () => useSessionStore.getState().state,
  getViewEpoch: () => useSessionStore.getState().viewEpoch,
  isViewLoading: () => useSessionStore.getState().viewLoading,
  isOrderWritePending: (targetSession) => {
    const key = targetSession || useSessionStore.getState().sessionId;
    return Boolean(key && (pendingWriteCounts.get(key) ?? 0) > 0);
  },
  setOrderWritePending: (pending, targetSession) => {
    const key = targetSession || useSessionStore.getState().sessionId;
    if (key) {
      const prev = pendingWriteCounts.get(key) ?? 0;
      const next = pending ? prev + 1 : Math.max(0, prev - 1);
      if (next > 0) pendingWriteCounts.set(key, next);
      else pendingWriteCounts.delete(key);
    }
    syncActiveWritePending();
  },
  hasUnresolvedWrite: (sessionId) => {
    const entry = unresolvedWrites.get(sessionId);
    return entry ? { ...entry.request, error: entry.error } : undefined;
  },
  setUnresolvedWrite: (sessionId, entry) => unresolvedWrites.set(sessionId, entry),
  isStoragePersistent: () => useSessionStore.getState().storageInfo.persistent,
  resolveFieldSnapshot: (fieldPath, itemId) => {
    const field = findReviewField(useSessionStore.getState().state, fieldPath, itemId);
    return { label: field.label, value: field.value ?? field.candidateValue ?? null };
  },
  onSavingStatus: (text, tone) => useUiStore.getState().setSaveStatus(text, tone),
  onFailure: (error, request) => useUiStore.getState().showOperationFailure(error, request),
  onClearFailure: () => useUiStore.getState().clearOperationError(),
});
