import { create } from "zustand";
import { ERROR_TEXTS, FAILURE_HINT, resolveErrorTitle } from "@/engines/errors";
import type { ApiError, FailedRequestContext } from "@/types/api";
import type { HandoffDocument, OrderSnapshot } from "@/types/order";

export type SettingsTab = "overview" | "appearance" | "interface" | "history" | "products" | "tools";

export interface ToastState {
  id: number;
  message: string;
  tone: "info" | "error";
}

export interface OperationErrorState {
  visible: boolean;
  title: string;
  message: string;
  detail: string;
  status?: number;
  request: FailedRequestContext | null;
  diffLines: string[];
  recovered: boolean;
  canRetry: boolean;
  canRefreshCredentials: boolean;
  canDismiss: boolean;
  retryPayload?: {
    request: FailedRequestContext;
    latestRevision: number;
  } | null;
}

export interface ChangeNoticeState {
  visible: boolean;
  kind: "info" | "undo";
  text: string;
  revision?: number;
}

export interface HistoryContextMenuState {
  open: boolean;
  orderId: string | null;
  x: number;
  y: number;
}

export interface UiStoreState {
  saveStatus: { text: string; tone: "saved" | "saving" | "error" };
  toast: ToastState | null;
  operationError: OperationErrorState;
  changeNotice: ChangeNoticeState;
  activeUndoNoticeRevision: number | null;
  starterOpen: boolean;

  settingsOpen: boolean;
  settingsTab: SettingsTab;
  paletteOpen: boolean;
  resetDialogOpen: boolean;
  workcardHandoff: HandoffDocument | null;
  presetDrawerOpen: boolean;
  highlightedPresetId: string | null;
  historyMenu: HistoryContextMenuState;

  announcement: string;
  focusRequest: { fieldPath: string; nonce: number } | null;
  reviewFocusRequest: { fieldId: string; nonce: number } | null;

  setSaveStatus: (text: string, tone?: "saved" | "saving" | "error") => void;
  showToast: (message: string, tone?: "info" | "error") => void;
  clearToast: () => void;

  showOperationFailure: (error: ApiError, request: FailedRequestContext) => void;
  showOperationRecovered: (request: FailedRequestContext, latest: OrderSnapshot) => void;
  showOfflineBootstrapError: () => void;
  clearOperationError: () => void;

  showInfoNotice: (text: string) => void;
  showUndoBanner: (opts: {
    label: string;
    before: unknown;
    after: unknown;
    revision: number;
  }) => void;
  dismissChangeNotice: () => void;

  setStarterOpen: (open: boolean) => void;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  setSettingsTab: (tab: SettingsTab) => void;
  openPalette: () => void;
  closePalette: () => void;
  openResetDialog: () => void;
  closeResetDialog: () => void;
  openWorkcard: (doc: HandoffDocument) => void;
  closeWorkcard: () => void;
  setPresetDrawerOpen: (open: boolean, highlightId?: string | null) => void;
  openHistoryMenu: (orderId: string, x: number, y: number) => void;
  closeHistoryMenu: () => void;
  setAnnouncement: (text: string) => void;
  requestFieldFocus: (fieldPath: string) => void;
  requestReviewFocus: (fieldId: string) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastSeq = 0;
let focusSeq = 0;

const EMPTY_ERROR: OperationErrorState = {
  visible: false,
  title: "",
  message: "",
  detail: "",
  request: null,
  diffLines: [],
  recovered: false,
  canRetry: false,
  canRefreshCredentials: false,
  canDismiss: false,
  retryPayload: null,
};

export const useUiStore = create<UiStoreState>((set) => ({
  saveStatus: { text: "正在读取保存状态", tone: "saved" },
  toast: null,
  operationError: { ...EMPTY_ERROR },
  changeNotice: { visible: false, kind: "info", text: "" },
  activeUndoNoticeRevision: null,
  starterOpen: false,

  settingsOpen: false,
  settingsTab: "overview",
  paletteOpen: false,
  resetDialogOpen: false,
  workcardHandoff: null,
  presetDrawerOpen: false,
  highlightedPresetId: null,
  historyMenu: { open: false, orderId: null, x: 0, y: 0 },

  announcement: "",
  focusRequest: null,
  reviewFocusRequest: null,

  setSaveStatus: (text, tone = "saved") => set({ saveStatus: { text, tone } }),

  showToast: (message, tone = "info") => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = ++toastSeq;
    set({ toast: { id, message, tone } });
    toastTimer = setTimeout(() => {
      set((state) => (state.toast?.id === id ? { toast: null } : state));
    }, 3400);
  },

  clearToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },

  showOperationFailure: (error, request) => {
    const conflict = error.status === 409;
    const status = error.status;
    const detail = [error.code, error.requestId].filter(Boolean).join(" · ") || "没有服务器请求号";
    const fallbackHint = (error.code && ERROR_TEXTS[error.code]?.hint) || ERROR_TEXTS.noDetail!.hint;
    set({
      operationError: {
        visible: true,
        title: resolveErrorTitle(error),
        message: `${error.message || fallbackHint} ${FAILURE_HINT}`,
        detail,
        status,
        request,
        diffLines: [],
        recovered: false,
        canRetry: false,
        canRefreshCredentials: status === 401 || status === 403,
        canDismiss: status !== undefined && status >= 400 && status < 500 && status !== 408,
        retryPayload: null,
      },
      saveStatus: {
        text: conflict ? "有版本冲突，尚未保存" : "尚未确认保存成功",
        tone: "error",
      },
    });
  },

  showOperationRecovered: (request, latest) => {
    const diffLines: string[] = [];
    const values = (request.body.values || request.body.patch || {}) as Record<string, unknown>;
    const itemId = typeof request.body.itemId === "string" ? request.body.itemId : undefined;
    const fields = latest.review?.fields || [];

    for (const [path, proposed] of Object.entries(values)) {
      const field = fields.find((f) => f.fieldPath === path && (!itemId || f.itemId === itemId));
      diffLines.push(
        `${field?.label || path}：当前 ${String(field?.value ?? "未填写")}；本次输入 ${String(proposed || "清空")}`,
      );
    }

    const fieldList = Array.isArray(request.body.fields) ? (request.body.fields as string[]) : [];
    const actionNames: Record<string, string> = {
      clear: "清空",
      confirm: "确认候选",
      reject: "拒绝候选",
    };
    const actionKey = typeof request.body.action === "string" ? request.body.action : "";
    for (const path of fieldList) {
      const field = fields.find((f) => f.fieldPath === path && (!itemId || f.itemId === itemId));
      const before = request.fieldBefore.find((entry) => entry.fieldPath === path);
      diffLines.push(
        `${field?.label || before?.label || path}：操作前 ${String(before?.value ?? "未填写")}；当前 ${String(field?.value ?? field?.candidateValue ?? "未填写")}；本次操作 ${actionNames[actionKey] || actionKey}`,
      );
    }

    const candidateAction = actionKey === "confirm" || actionKey === "reject";
    const canRetry =
      Boolean(request.conflict) &&
      !candidateAction &&
      (request.path === "/api/fields" || request.path === "/api/chat");

    set((state) => ({
      operationError: {
        ...state.operationError,
        visible: true,
        recovered: true,
        diffLines,
        message: candidateAction
          ? "已读取服务器最新状态。确认或拒绝必须重新核对当前候选值，请回到对应字段操作。"
          : "已读取服务器最新状态。核对已保存内容后，决定是否重新应用本次输入。",
        canRetry,
        canRefreshCredentials: false,
        canDismiss: true,
        retryPayload:
          canRetry && Number.isInteger(latest.revision)
            ? { request, latestRevision: latest.revision as number }
            : null,
      },
    }));
  },

  showOfflineBootstrapError: () =>
    set({
      operationError: {
        visible: true,
        title: "请通过本地服务打开 PrintOps",
        message:
          "在项目目录运行 python server.py（或双击 start.bat），然后访问 http://localhost:4174。直接打开 HTML 文件无法保存订单或调用本地工具。",
        detail: "file:// protocol",
        request: null,
        diffLines: [],
        recovered: false,
        canRetry: false,
        canRefreshCredentials: false,
        canDismiss: false,
        retryPayload: null,
      },
      saveStatus: { text: "当前未连接本地存储", tone: "error" },
    }),

  clearOperationError: () => set({ operationError: { ...EMPTY_ERROR } }),

  showInfoNotice: (text) =>
    set({
      changeNotice: { visible: true, kind: "info", text },
      activeUndoNoticeRevision: null,
    }),

  showUndoBanner: ({ label, before, after, revision }) => {
    const beforeText = before != null && String(before).trim() !== "" ? String(before) : "空";
    const afterText = after != null && String(after).trim() !== "" ? String(after) : "已清空";
    set({
      activeUndoNoticeRevision: revision,
      changeNotice: {
        visible: true,
        kind: "undo",
        revision,
        text: `${label}：${beforeText} → ${afterText}，相关结果需按当前版本核对。`,
      },
    });
  },

  dismissChangeNotice: () =>
    set({
      changeNotice: { visible: false, kind: "info", text: "" },
      activeUndoNoticeRevision: null,
    }),

  setStarterOpen: (open) => set({ starterOpen: open }),
  openSettings: (tab = "overview") => set({ settingsOpen: true, settingsTab: tab }),
  closeSettings: () => set({ settingsOpen: false }),
  setSettingsTab: (tab) => set({ settingsTab: tab }),
  openPalette: () => set({ paletteOpen: true }),
  closePalette: () => set({ paletteOpen: false }),
  openResetDialog: () => set({ resetDialogOpen: true }),
  closeResetDialog: () => set({ resetDialogOpen: false }),
  openWorkcard: (doc) => set({ workcardHandoff: doc }),
  closeWorkcard: () => set({ workcardHandoff: null }),
  setPresetDrawerOpen: (open, highlightId = null) =>
    set({ presetDrawerOpen: open, highlightedPresetId: highlightId }),
  openHistoryMenu: (orderId, x, y) => set({ historyMenu: { open: true, orderId, x, y } }),
  closeHistoryMenu: () => set({ historyMenu: { open: false, orderId: null, x: 0, y: 0 } }),
  setAnnouncement: (text) => set({ announcement: text }),
  requestFieldFocus: (fieldPath) => set({ focusRequest: { fieldPath, nonce: ++focusSeq } }),
  requestReviewFocus: (fieldId) => set({ reviewFocusRequest: { fieldId, nonce: ++focusSeq } }),
}));
