import { useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  Check,
  Contrast,
  Cpu,
  History,
  LayoutGrid,
  Moon,
  Palette,
  Sun,
  Wrench,
  X,
} from "lucide-react";
import {
  CATEGORY_EXAMPLES,
  STEP_LABELS,
  TOOL_CODES,
  TOOL_DISPLAY_LABELS,
  TOOL_LABELS,
  fmtMs,
} from "@/constants/domain";
import { formatApiErrorText } from "@/engines/errors";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore, type SettingsTab } from "@/stores/useUiStore";
import type { ProbeTestResult } from "@/types/api";
import type { ThemeMode } from "@/types/order";
import { formatHistoryTime, formatOrderTitle } from "../sidebar/Sidebar";
import { NativeDialog } from "./NativeDialog";

const NAV_TABS: ReadonlyArray<{
  id: SettingsTab;
  title: string;
  desc: string;
  icon: typeof LayoutGrid;
}> = [
  { id: "overview", title: "总览", desc: "在线状态与集成功能", icon: LayoutGrid },
  { id: "appearance", title: "界面显示", desc: "三套主题与对比度偏好", icon: Palette },
  { id: "interface", title: "接口设置", desc: "模型连接与能力检测", icon: Cpu },
  { id: "history", title: "历史订单", desc: "批量归档、导出与清理", icon: History },
  { id: "products", title: "产品索引", desc: "常用品类入口", icon: BookOpen },
  { id: "tools", title: "工具箱", desc: "工具与本次运行", icon: Wrench },
];

const THEME_CARDS: ReadonlyArray<{
  id: ThemeMode;
  title: string;
  subtitle: string;
  icon: typeof Sun;
  swatches: [string, string, string, string];
}> = [
  {
    id: "paper",
    title: "暖纸标准",
    subtitle: "经典印刷纸张底色与朱印强调",
    icon: Sun,
    swatches: ["#efe7d8", "#fffdf8", "#221f1b", "#a34a3e"],
  },
  {
    id: "dark",
    title: "暗房校样",
    subtitle: "低眩光深炭纸底，适合长时间审稿",
    icon: Moon,
    swatches: ["#151310", "#28241f", "#f0e9dd", "#df7d6a"],
  },
  {
    id: "high-contrast",
    title: "高对比无障碍",
    subtitle: "WCAG AAA 纯白黑字与强轮廓描边",
    icon: Contrast,
    swatches: ["#ffffff", "#f2f2f2", "#000000", "#a01f10"],
  },
];

function modelCapabilityPresentation(test: ProbeTestResult): { label: string; tone: "ready" | "warning" | "error" } {
  const raw = test as Record<string, unknown>;
  const agentReady = Boolean(raw.agentReady);
  const chosenProtocol = String(raw.chosenProtocol || "");
  const chat = Boolean(raw.chat);
  const message = typeof raw.message === "string" ? raw.message : "";
  if (agentReady && chosenProtocol === "native_tools") {
    return { label: "Agent 工具链可用 · 原生工具", tone: "ready" };
  }
  if (agentReady && chosenProtocol === "json_fallback") {
    return { label: "Agent 工具链可用 · JSON 兼容", tone: "ready" };
  }
  if (chosenProtocol === "chat_only" || (chat && !agentReady)) {
    return { label: "仅支持聊天 · 不满足 Agent 协议", tone: "warning" };
  }
  if (chosenProtocol === "unreachable" && message) {
    return { label: message, tone: "error" };
  }
  if (!raw.ok && message && (message.includes("鉴权") || message.includes("API Key"))) {
    return { label: message, tone: "error" };
  }
  return { label: "接口不可用", tone: "error" };
}

function formatProbeDetail(test: ProbeTestResult | null): string {
  if (!test) return "";
  const raw = test as Record<string, unknown>;
  const timings = (raw.probeTimings || {}) as Record<string, unknown>;
  const sec = (label: string, val: unknown) => {
    const ms = Number(val);
    return Number.isFinite(ms) && ms > 0 ? `${label} ${(ms / 1000).toFixed(1)}s` : "";
  };
  const hops = [
    sec("聊天", timings.chatMs),
    sec("JSON", timings.jsonMs),
    sec("工具链", timings.nativeMs),
  ].filter(Boolean);
  const parts: string[] = [];
  if (hops.length) parts.push(`并行探测 · ${hops.join(" · ")}`);
  const total = Number(raw.latencyMs);
  if (Number.isFinite(total) && total > 0) parts.push(`合计 ${(total / 1000).toFixed(1)}s`);
  if (raw.cached) {
    const left = Math.max(1, Math.round((Number(raw.cacheTtlMs) || 0) / 1000));
    parts.push(`复用 ${left} 秒前的不可达判定，再点一次将强制重测`);
  }
  return parts.join(" · ");
}

export function SettingsDialog() {
  const open = useUiStore((s) => s.settingsOpen);
  const tab = useUiStore((s) => s.settingsTab);
  const close = useUiStore((s) => s.closeSettings);
  const setTab = useUiStore((s) => s.setSettingsTab);
  const showToast = useUiStore((s) => s.showToast);

  const theme = useLayoutStore((s) => s.theme);
  const setTheme = useLayoutStore((s) => s.setTheme);
  const toggleHighContrast = useLayoutStore((s) => s.toggleHighContrast);

  const connectionStatus = useSessionStore((s) => s.connectionStatus);
  const storageInfo = useSessionStore((s) => s.storageInfo);
  const state = useSessionStore((s) => s.state);
  const catalog = useSessionStore((s) => s.catalog);
  const llm = useSessionStore((s) => s.llmSettings);
  const lastProbe = useSessionStore((s) => s.lastProbeResult);
  const toolStats = useSessionStore((s) => s.toolStats);
  const settingsOrders = useSessionStore((s) => s.settingsOrders);
  const serverOrderHistory = useSessionStore((s) => s.serverOrderHistory);
  const selection = useSessionStore((s) => s.settingsHistorySelection);
  const includeArchived = useSessionStore((s) => s.includeArchivedInSidebar);
  const isSending = useSessionStore((s) => s.isSending);

  const refreshSettingsOrders = useSessionStore((s) => s.refreshSettingsOrders);
  const refreshToolStats = useSessionStore((s) => s.refreshToolStats);
  const toggleSelectOrder = useSessionStore((s) => s.toggleSettingsOrderSelection);
  const toggleSelectAll = useSessionStore((s) => s.toggleSelectAllSettingsOrders);
  const setIncludeArchived = useSessionStore((s) => s.setIncludeArchivedInSidebar);
  const switchOrder = useSessionStore((s) => s.switchOrder);
  const archiveOrder = useSessionStore((s) => s.archiveOrder);
  const purgeOrder = useSessionStore((s) => s.purgeOrder);
  const exportOrderBackup = useSessionStore((s) => s.exportOrderBackup);
  const bulkHistoryAction = useSessionStore((s) => s.bulkHistoryAction);
  const sendMessage = useSessionStore((s) => s.sendMessage);
  const callTool = useSessionStore((s) => s.callTool);
  const saveLlmSettings = useSessionStore((s) => s.saveLlmSettings);
  const testLlmSettings = useSessionStore((s) => s.testLlmSettings);
  const clearLlmSettings = useSessionStore((s) => s.clearLlmSettings);

  const [urlInput, setUrlInput] = useState("");
  const [modelInput, setModelInput] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historySynced, setHistorySynced] = useState(false);
  const [probeSnapshot, setProbeSnapshot] = useState<ProbeTestResult | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput(llm.url || "");
      setModelInput(llm.model || "");
      setKeyInput("");
      setProbeSnapshot(null);
      void refreshSettingsOrders().finally(() => setHistorySynced(true));
      if (tab === "tools") void refreshToolStats();
    } else {
      setHistorySynced(false);
    }
  }, [open, llm.url, llm.model, tab, refreshSettingsOrders, refreshToolStats]);

  const handleTabChange = (next: SettingsTab) => {
    setTab(next);
    if (next === "history") void refreshSettingsOrders().finally(() => setHistorySynced(true));
    if (next === "tools") void refreshToolStats();
  };

  const handleNavKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const idx = NAV_TABS.findIndex((t) => t.id === tab);
    const nextIdx =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? NAV_TABS.length - 1
          : (idx + (event.key === "ArrowDown" ? 1 : -1) + NAV_TABS.length) % NAV_TABS.length;
    const nextTab = NAV_TABS[nextIdx]!.id;
    handleTabChange(nextTab);
    requestAnimationFrame(() => {
      document.getElementById(`settings-view-${nextTab}`)?.focus();
    });
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (Boolean(urlInput.trim()) !== Boolean(modelInput.trim())) {
      showToast("URL 和模型名需要同时填写", "error");
      return;
    }
    setSaving(true);
    try {
      await saveLlmSettings({ url: urlInput.trim(), model: modelInput.trim(), key: keyInput.trim() });
      setKeyInput("");
      setProbeSnapshot(null);
      close();
    } catch (err) {
      showToast(formatApiErrorText(err, "保存接口设置失败"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!urlInput.trim() || !modelInput.trim()) {
      showToast("URL 和模型名需要同时填写", "error");
      return;
    }
    setTesting(true);
    try {
      const res = await testLlmSettings({
        url: urlInput.trim(),
        model: modelInput.trim(),
        key: keyInput.trim(),
      });
      setProbeSnapshot(res);
    } catch (err) {
      showToast(formatApiErrorText(err, "连接测试失败"), "error");
    } finally {
      setTesting(false);
    }
  };

  const handleClear = async () => {
    try {
      await clearLlmSettings();
      setUrlInput("");
      setModelInput("");
      setKeyInput("");
      setProbeSnapshot(null);
    } catch (err) {
      showToast(formatApiErrorText(err, "清空配置失败"), "error");
    }
  };

  const activeProbe = probeSnapshot ?? lastProbe;
  const probePresentation = activeProbe ? modelCapabilityPresentation(activeProbe) : null;
  const probeRaw = (activeProbe || {}) as Record<string, unknown>;
  const protocolLabels: Record<string, string> = {
    native_tools: "原生工具",
    json_fallback: "JSON 兼容",
    error: "连接异常",
  };
  const protocolLabel = protocolLabels[String(llm.protocolMode || "")] || "自动协议";
  const settingsStateText = probePresentation
    ? `${probePresentation.label}${Number.isFinite(Number(probeRaw.latencyMs)) ? ` · ${Number(probeRaw.latencyMs)}ms` : ""}（尚未保存）`
    : llm.enabled
      ? llm.lastError
        ? `已配置：${llm.model}（上次调用失败，已回退 · ${protocolLabel}）`
        : `已启用：${llm.model} · ${protocolLabel}`
      : "当前使用规则模式";

  const availableTools = state.availableTools || [];
  const interactiveTools = availableTools.filter((tool) => Boolean(TOOL_LABELS[tool.name]));
  const runTrace = state.runTrace || [];
  const archived = state.status === "archived" || state.orderStatus === "archived";
  const displayedHistoryOrders =
    historySynced || settingsOrders.length > 0 ? settingsOrders : serverOrderHistory;
  const allSelected =
    displayedHistoryOrders.length > 0 && selection.length === displayedHistoryOrders.length;
  const catalogNames = catalog
    .map((entry) => (typeof entry === "string" ? entry : entry?.name || ""))
    .filter(Boolean);
  const statsTools = toolStats?.tools || [];
  const statsTotals = toolStats?.totals;
  const statsHasData = statsTools.length > 0 || (statsTotals?.calls ?? 0) > 0;
  const statsReasons = toolStats?.blockedReasons || [];
  const statsLlm = toolStats?.llmSummary;

  const connLabel =
    connectionStatus === "online"
      ? "智能体在线"
      : connectionStatus === "busy"
        ? "正在处理"
        : connectionStatus === "recovery"
          ? "操作尚未完成"
          : connectionStatus === "auth-error"
            ? "访问凭据需要更新"
            : connectionStatus === "offline"
              ? "连接尚未就绪"
              : "正在连接";

  return (
    <NativeDialog
      id="settings-dialog"
      open={open}
      onClose={close}
      ariaLabelledBy="settings-title"
      returnFocusSelector="#settings-button"
      className="settings-dialog h-[min(640px,calc(100dvh-28px))] w-[min(860px,calc(100vw-24px))] rounded-lg border-t-4 border-t-accent"
    >
      <form
        id="settings-form"
        onSubmit={(e) => void handleSave(e)}
        className="settings-card flex h-full flex-col"
      >
        {/* Header */}
        <div className="settings-heading flex items-start justify-between gap-3 border-b border-border-1 px-5 py-4">
          <div>
            <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.16em] text-brass">
              WORKSPACE SETTINGS
            </p>
            <h2 id="settings-title" className="m-0 mt-0.5 font-serif text-xl font-bold text-ink-1">
              设置与能力
            </h2>
            <p className="m-0 mt-1 text-xs text-ink-3">
              把低频配置集中到这里，保持订单工作区和对话区清爽。
            </p>
          </div>
          <button
            id="settings-cancel"
            type="button"
            aria-label="关闭设置与能力"
            title="关闭"
            onClick={close}
            className="settings-close inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-border-1 text-ink-2 hover:border-accent hover:bg-accent-soft hover:text-accent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Two-column Body */}
        <div className="settings-layout grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden md:grid-cols-[204px_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
          {/* Vertical Rail on Desktop / Clean 3-Col Grid on Mobile (zero horizontal clipping) */}
          <nav
            id="settings-nav"
            aria-label="设置分类"
            role="tablist"
            aria-orientation="vertical"
            onKeyDown={handleNavKeyDown}
            className="settings-nav grid shrink-0 grid-cols-3 gap-1 border-b border-border-1 bg-subtle/50 p-2 md:flex md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:p-2.5"
          >
            {NAV_TABS.map((item) => {
              const Icon = item.icon;
              const selected = tab === item.id;
              return (
                <button
                  key={item.id}
                  id={`settings-view-${item.id}`}
                  type="button"
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  aria-selected={selected}
                  aria-controls={`settings-panel-${item.id}`}
                  data-settings-view={item.id}
                  onClick={() => handleTabChange(item.id)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-sm border px-2 py-2 text-left transition-colors md:w-full md:justify-start md:gap-2.5 md:px-2.5",
                    selected
                      ? "border-border-accent bg-card text-ink-1 shadow-card"
                      : "border-transparent text-ink-2 hover:bg-card/60 hover:text-ink-1",
                  )}
                >
                  <Icon
                    className={cn("h-4 w-4 shrink-0", selected ? "text-accent" : "text-ink-3")}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <strong className="block text-xs font-bold">{item.title}</strong>
                    <small className="hidden truncate text-[10.5px] text-ink-3 md:block">
                      {item.desc}
                    </small>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Tab Panels */}
          <div className="settings-panels min-h-0 overflow-y-auto p-5">
            {/* 1. Overview */}
            <section
              id="settings-panel-overview"
              data-settings-panel="overview"
              role="tabpanel"
              aria-labelledby="settings-view-overview"
              tabIndex={0}
              hidden={tab !== "overview"}
              className="settings-panel space-y-5"
            >
              <div className="settings-panel-heading flex items-center justify-between">
                <div>
                  <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.14em] text-brass">
                    SYSTEM STATUS
                  </p>
                  <h3 className="m-0 font-serif text-base font-bold">当前工作台</h3>
                </div>
                <span className="settings-badge rounded-full border border-border-ok bg-ok-soft px-2.5 py-0.5 text-[11px] font-semibold text-ok">
                  本机模式
                </span>
              </div>

              <div className="settings-status-grid grid grid-cols-2 gap-2.5">
                <div className="settings-status-card rounded-sm border border-border-1 bg-stage p-3">
                  <span className="block text-[11px] text-ink-3">智能体状态</span>
                  <strong
                    id="agent-status"
                    role="status"
                    className="connection-status mt-1 flex items-center gap-2 text-xs font-bold text-ink-1"
                  >
                    <span
                      className={cn(
                        "status-dot inline-block h-2 w-2 rounded-full",
                        connectionStatus === "offline" ||
                        connectionStatus === "auth-error" ||
                        connectionStatus === "recovery"
                          ? "offline bg-danger"
                          : connectionStatus === "busy"
                            ? "thinking bg-brass"
                            : "bg-ok",
                      )}
                    />
                    {connLabel}
                  </strong>
                </div>
                <div className="settings-status-card rounded-sm border border-border-1 bg-stage p-3">
                  <span className="block text-[11px] text-ink-3">订单存储</span>
                  <strong id="storage-status" className="mt-1 block text-xs font-bold text-ink-1">
                    {storageInfo.persistent ? "本机自动保存 · SQLite" : "仅当前进程保存"}
                  </strong>
                </div>
                <div className="settings-status-card rounded-sm border border-border-1 bg-stage p-3">
                  <span className="block text-[11px] text-ink-3">可用工具</span>
                  <strong
                    id="settings-tool-summary"
                    className="tabular-nums mt-1 block text-xs font-bold text-ink-1"
                  >
                    {interactiveTools.length} 项
                  </strong>
                </div>
                <div className="settings-status-card rounded-sm border border-border-1 bg-stage p-3">
                  <span className="block text-[11px] text-ink-3">产品分类</span>
                  <strong
                    id="settings-product-summary"
                    className="tabular-nums mt-1 block text-xs font-bold text-ink-1"
                  >
                    {catalogNames.length ? `${catalogNames.length} 类` : "正在读取"}
                  </strong>
                </div>
              </div>

              <div>
                <div className="integration-heading mb-2 flex items-center justify-between">
                  <h3 className="m-0 font-serif text-sm font-bold">已集成功能</h3>
                  <span className="text-[11px] text-ink-3">当前工作区可用</span>
                </div>
                <div className="integration-grid grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    ["订单对话整理", "从自然语言识别品类、数量、尺寸、材料、工艺与交期。"],
                    ["本机订单记忆", "保存草稿、历史、版本和审计信息，支持继续编辑。"],
                    ["文件预检", "上传 PDF 后在本地解析对象流、尺寸、出血与多页一致性。"],
                    ["示例计价与试算", "提供可解释的本地估算与只读量价拐点模拟。"],
                    ["交接资料导出", "支持 JSON、CSV、Markdown、A4 打印与工单小卡 PNG。"],
                    ["历史备份与归档", "低频订单操作集中在更多菜单与历史管理页。"],
                  ].map(([title, desc]) => (
                    <article
                      key={title}
                      className="rounded-sm border border-border-1 bg-stage/70 p-2.5"
                    >
                      <strong className="block text-xs font-bold text-ink-1">{title}</strong>
                      <small className="mt-0.5 block text-[11px] leading-relaxed text-ink-3">
                        {desc}
                      </small>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            {/* 2. Appearance — 3 First-Class Theme Cards */}
            <section
              id="settings-panel-appearance"
              data-settings-panel="appearance"
              role="tabpanel"
              aria-labelledby="settings-view-appearance"
              tabIndex={0}
              hidden={tab !== "appearance"}
              className="settings-panel space-y-4"
            >
              <div className="settings-panel-heading">
                <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.14em] text-brass">
                  APPEARANCE
                </p>
                <h3 className="m-0 font-serif text-base font-bold">界面显示</h3>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="界面主题选择">
                {THEME_CARDS.map((card) => {
                  const Icon = card.icon;
                  const active = theme === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      data-theme-choice={card.id}
                      onClick={() => setTheme(card.id)}
                      className={cn(
                        "flex flex-col gap-2.5 rounded-md border p-3 text-left transition-all",
                        active
                          ? "border-accent bg-accent-soft/50 shadow-card"
                          : "border-border-1 bg-stage hover:border-border-2",
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <Icon className="h-4 w-4 text-accent" aria-hidden="true" />
                        {active && (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-accent text-[var(--ink-on-accent)]">
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1.5">
                        {card.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="h-4 flex-1 rounded-xs border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <div>
                        <strong className="block text-xs font-bold text-ink-1">{card.title}</strong>
                        <small className="mt-0.5 block text-[11px] leading-snug text-ink-3">
                          {card.subtitle}
                        </small>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Legacy high-contrast toggle preserved for accessibility & E2E */}
              <div className="appearance-setting flex items-center justify-between gap-3 rounded-sm border border-border-1 bg-stage px-3.5 py-3">
                <div>
                  <strong className="block text-xs font-bold text-ink-1">高对比模式快捷开关</strong>
                  <small className="block text-[11px] text-ink-3">
                    提高文字、边框和操作控件的辨识度。
                  </small>
                </div>
                <button
                  id="theme-toggle"
                  type="button"
                  aria-pressed={theme === "high-contrast"}
                  title={theme === "high-contrast" ? "切换回标准对比模式" : "切换到高对比模式"}
                  onClick={toggleHighContrast}
                  className="icon-button rounded-sm border border-border-2 bg-card px-3 py-1.5 text-xs font-semibold text-ink-1 hover:border-accent hover:bg-accent-soft hover:text-accent"
                >
                  {theme === "high-contrast" ? "标准对比" : "高对比"}
                </button>
              </div>
            </section>

            {/* 3. Model Interface & 3-Hop Capability Probe */}
            <section
              id="settings-panel-interface"
              data-settings-panel="interface"
              role="tabpanel"
              aria-labelledby="settings-view-interface"
              tabIndex={0}
              hidden={tab !== "interface"}
              className="settings-panel space-y-4"
            >
              <div className="settings-panel-heading">
                <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.14em] text-brass">
                  MODEL CONNECTION
                </p>
                <h3 className="m-0 font-serif text-base font-bold">接口设置</h3>
              </div>

              <p
                id="settings-state"
                className={cn(
                  "settings-state m-0 rounded-sm border px-3 py-2 text-xs font-semibold",
                  probePresentation?.tone === "ready"
                    ? "is-ready border-border-ok bg-ok-soft text-ok"
                    : probePresentation?.tone === "warning"
                      ? "is-warning border-border-warn bg-warn-soft text-warn"
                      : probePresentation?.tone === "error"
                        ? "is-error border-border-accent bg-danger-soft text-danger"
                        : "border-border-1 bg-stage text-ink-1",
                )}
              >
                {settingsStateText}
              </p>

              <dl
                id="settings-capabilities"
                aria-label="模型能力检测结果"
                hidden={!activeProbe}
                className="settings-capabilities m-0 grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {[
                  ["capability-agent", "Agent 工具链", Boolean(probeRaw.agentReady), probeRaw.agentReady ? "可用" : "不可用"],
                  ["capability-json", "JSON 规划", Boolean(probeRaw.jsonPlan), probeRaw.jsonPlan ? "支持" : "不支持"],
                  ["capability-native", "原生工具", Boolean(probeRaw.nativeTools), probeRaw.nativeTools ? "支持" : "不支持"],
                  ["capability-chat", "基础聊天", Boolean(probeRaw.chat), probeRaw.chat ? "支持" : "不支持"],
                ].map(([id, label, ok, text]) => (
                  <div key={String(id)} className="rounded-sm border border-border-1 bg-stage p-2.5">
                    <dt className="text-[11px] text-ink-3">{String(label)}</dt>
                    <dd
                      id={String(id)}
                      className={cn(
                        "m-0 mt-1 text-xs font-bold",
                        ok ? "is-supported text-ok" : "is-unsupported text-danger",
                      )}
                    >
                      {String(text)}
                    </dd>
                  </div>
                ))}
              </dl>

              <p
                id="settings-probe-detail"
                hidden={!formatProbeDetail(activeProbe)}
                className="settings-probe-detail m-0 font-mono text-[11px] text-ink-3"
              >
                {formatProbeDetail(activeProbe)}
              </p>

              <div className="settings-fields grid gap-3">
                <label className="settings-field grid gap-1" htmlFor="settings-url">
                  <span className="text-xs font-semibold text-ink-2">API URL</span>
                  <input
                    id="settings-url"
                    type="url"
                    inputMode="url"
                    autoComplete="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://your-endpoint.example/v1"
                    className="rounded-sm border border-border-2 bg-card px-3 py-2 text-xs text-ink-1"
                  />
                </label>
                <label className="settings-field grid gap-1" htmlFor="settings-model">
                  <span className="text-xs font-semibold text-ink-2">模型名称</span>
                  <input
                    id="settings-model"
                    type="text"
                    autoComplete="off"
                    value={modelInput}
                    onChange={(e) => setModelInput(e.target.value)}
                    placeholder="例如：your-model-name"
                    className="rounded-sm border border-border-2 bg-card px-3 py-2 text-xs text-ink-1"
                  />
                </label>
                <label className="settings-field grid gap-1" htmlFor="settings-key">
                  <span className="text-xs font-semibold text-ink-2">
                    API Key <small className="font-normal text-ink-3">可选</small>
                  </span>
                  <input
                    id="settings-key"
                    type="password"
                    autoComplete="new-password"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder={
                      llm.keyConfigured ? "已配置，留空保持不变" : "可选，不填也可使用规则模式"
                    }
                    className="rounded-sm border border-border-2 bg-card px-3 py-2 text-xs text-ink-1"
                  />
                </label>
              </div>

              <p id="settings-note" className="settings-note m-0 text-[11.5px] leading-relaxed text-ink-3">
                {llm.privateHostsAllowed
                  ? "当前已允许访问本机或公司内网模型地址；不要把此服务暴露到公网。Key 仅由本机服务保存。"
                  : "Key 仅由本机服务保存，不会显示在页面或接口响应中。内网模型地址默认拦截；URL 与模型留空即可继续使用规则模式。"}
              </p>

              <div className="settings-actions flex flex-wrap items-center gap-2 pt-1">
                <button
                  id="settings-clear"
                  type="button"
                  onClick={() => void handleClear()}
                  className="secondary-action settings-clear rounded-sm border border-border-2 bg-card px-3 py-1.5 text-xs font-semibold text-danger hover:border-danger hover:bg-danger-soft"
                >
                  清空配置
                </button>
                <span className="settings-action-spacer flex-1" />
                <button
                  id="settings-test"
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTest()}
                  className="secondary-action rounded-sm border border-border-2 bg-card px-3 py-1.5 text-xs font-semibold text-ink-1 hover:border-accent hover:text-accent"
                >
                  {testing ? "检测中…" : "测试连接"}
                </button>
                <button
                  id="settings-cancel-secondary"
                  type="button"
                  onClick={close}
                  className="secondary-action rounded-sm border border-border-1 bg-card px-3 py-1.5 text-xs font-semibold text-ink-2 hover:text-ink-1"
                >
                  取消
                </button>
                <button
                  id="settings-save"
                  type="submit"
                  disabled={saving}
                  className="secondary-action settings-save rounded-sm bg-accent px-3.5 py-1.5 text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-accent-hover"
                >
                  {saving ? "保存中…" : "保存设置"}
                </button>
              </div>
            </section>

            {/* 4. History & Bulk Archive */}
            <section
              id="settings-panel-history"
              data-settings-panel="history"
              role="tabpanel"
              aria-labelledby="settings-view-history"
              tabIndex={0}
              hidden={tab !== "history"}
              className="settings-panel space-y-3"
            >
              <div className="settings-panel-heading">
                <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.14em] text-brass">
                  HISTORY &amp; ARCHIVE
                </p>
                <h3 className="m-0 font-serif text-base font-bold">历史订单管理</h3>
              </div>

              <div
                id="settings-history-toolbar"
                className="settings-history-toolbar flex flex-wrap items-center gap-2.5 rounded-sm border border-border-1 bg-stage px-3 py-2"
              >
                <label
                  htmlFor="settings-history-select-all"
                  className="settings-history-select inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold"
                >
                  <input
                    type="checkbox"
                    id="settings-history-select-all"
                    checked={allSelected}
                    onChange={toggleSelectAll}
                  />
                  <span>全选</span>
                </label>
                <span
                  id="settings-history-selection-count"
                  className="settings-history-selection tabular-nums font-mono text-xs text-ink-3"
                >
                  已选 {selection.length}
                </span>
                <span className="settings-history-bulk-actions ml-auto flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    data-history-bulk="archive"
                    disabled={selection.length === 0}
                    onClick={() => void bulkHistoryAction("archive")}
                    className="settings-history-action settings-history-bulk rounded-xs border border-border-2 bg-card px-2.5 py-1 text-xs font-medium text-ink-1 hover:border-accent hover:text-accent"
                  >
                    归档所选
                  </button>
                  <button
                    type="button"
                    data-history-bulk="export"
                    disabled={selection.length === 0}
                    onClick={() => void bulkHistoryAction("export")}
                    className="settings-history-action settings-history-bulk rounded-xs border border-border-2 bg-card px-2.5 py-1 text-xs font-medium text-ink-1 hover:border-accent hover:text-accent"
                  >
                    导出所选
                  </button>
                  <button
                    type="button"
                    data-history-bulk="delete"
                    disabled={selection.length === 0}
                    onClick={() => void bulkHistoryAction("delete")}
                    className="settings-history-action settings-history-bulk danger rounded-xs border border-border-accent bg-danger-soft px-2.5 py-1 text-xs font-medium text-danger"
                  >
                    删除所选
                  </button>
                </span>
              </div>

              <div
                id="settings-history-list"
                aria-label="全部订单（含归档）"
                className="settings-history-list max-h-64 space-y-1.5 overflow-y-auto"
              >
                {!displayedHistoryOrders.length ? (
                  <p className="settings-history-empty m-0 py-4 text-center text-xs text-ink-3">
                    还没有订单记录。开始对话后会自动出现在这里，可归档、导出或永久删除。
                  </p>
                ) : (
                  displayedHistoryOrders.map((item) => {
                    const title = formatOrderTitle(item.order);
                    const isArch = item.status === "archived";
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "settings-history-row flex items-center gap-2 rounded-sm border border-border-1 bg-stage px-2.5 py-2",
                          isArch && "is-archived opacity-80",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="settings-history-check h-4 w-4 accent-[var(--accent)]"
                          data-order-id={item.id}
                          checked={selection.includes(item.id)}
                          aria-label={`选择 ${title}`}
                          onChange={() => toggleSelectOrder(item.id)}
                        />
                        <button
                          type="button"
                          data-order-id={item.id}
                          onClick={() => {
                            close();
                            void switchOrder(item.id);
                          }}
                          className="settings-history-view min-w-0 flex-1 text-left"
                        >
                          <strong className="block truncate text-xs font-semibold text-ink-1 hover:text-accent">
                            {title}
                          </strong>
                          <small className="block text-[11px] text-ink-3">
                            {isArch ? `已归档 · ${formatHistoryTime(item.updatedAt)}` : formatHistoryTime(item.updatedAt)}
                          </small>
                        </button>
                        <button
                          type="button"
                          data-history-action="export"
                          data-order-id={item.id}
                          onClick={() => void exportOrderBackup(item.id)}
                          className="settings-history-action rounded-xs border border-border-1 bg-card px-2 py-1 text-[11px] text-ink-2 hover:border-accent hover:text-accent"
                        >
                          导出
                        </button>
                        {!isArch && (
                          <button
                            type="button"
                            data-history-action="archive"
                            data-order-id={item.id}
                            onClick={() => void archiveOrder(item.id)}
                            className="settings-history-action rounded-xs border border-border-1 bg-card px-2 py-1 text-[11px] text-ink-2 hover:border-accent hover:text-accent"
                          >
                            归档
                          </button>
                        )}
                        <button
                          type="button"
                          data-history-action="purge"
                          data-order-id={item.id}
                          onClick={() => void purgeOrder(item.id)}
                          className="settings-history-action danger rounded-xs border border-border-accent bg-card px-2 py-1 text-[11px] text-danger hover:bg-danger-soft"
                        >
                          永久删除
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <label
                htmlFor="history-include-archived"
                className="settings-history-option flex cursor-pointer items-start gap-2.5 rounded-sm border border-border-1 bg-stage px-3 py-2.5"
              >
                <input
                  type="checkbox"
                  id="history-include-archived"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                />
                <span>
                  <strong className="block text-xs font-semibold text-ink-1">
                    在左侧历史列表显示已归档订单
                  </strong>
                  <small className="block text-[11px] text-ink-3">
                    归档订单只读；这里不勾选时仍可在上方列表查看、导出或永久删除。
                  </small>
                </span>
              </label>
            </section>

            {/* 5. Product Catalog */}
            <section
              id="settings-panel-products"
              data-settings-panel="products"
              role="tabpanel"
              aria-labelledby="settings-view-products"
              tabIndex={0}
              hidden={tab !== "products"}
              className="settings-panel space-y-3"
            >
              <div className="settings-panel-heading flex items-center justify-between">
                <div>
                  <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.14em] text-brass">
                    PRODUCT CATALOG
                  </p>
                  <h3 className="m-0 font-serif text-base font-bold">产品索引</h3>
                </div>
                <span id="product-count" className="settings-count tabular-nums font-mono text-xs text-ink-3">
                  {catalogNames.length ? `${catalogNames.length} 类` : "--"}
                </span>
              </div>
              <p className="settings-panel-note m-0 text-xs text-ink-3">
                从常用品类开始一条新需求，系统会把用途、规格和工艺继续补齐。
              </p>
              <details
                className="catalog-panel side-fold rounded-sm border border-border-1 bg-stage p-3"
                open={open && tab === "products"}
              >
                <summary className="tool-panel-heading flex cursor-pointer items-center justify-between text-xs font-bold text-ink-1">
                  <span>官网分类</span>
                  <span id="catalog-count" className="tabular-nums font-mono text-ink-3">
                    {catalogNames.length ? `${catalogNames.length} 类` : "--"}
                  </span>
                </summary>
                <div id="catalog-list" className="catalog-list mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {catalogNames.map((catName) => {
                    const prompt = CATEGORY_EXAMPLES[catName] || `我想印${catName}`;
                    return (
                      <button
                        key={catName}
                        type="button"
                        disabled={archived || isSending}
                        title={prompt}
                        onClick={() => {
                          close();
                          void sendMessage(prompt);
                        }}
                        className="catalog-chip rounded-sm border border-border-1 bg-card px-3 py-2 text-left text-xs font-semibold text-ink-1 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
                      >
                        {catName}
                      </button>
                    );
                  })}
                </div>
              </details>
            </section>

            {/* 6. Agent Toolbox & 30-Day Stats */}
            <section
              id="settings-panel-tools"
              data-settings-panel="tools"
              role="tabpanel"
              aria-labelledby="settings-view-tools"
              tabIndex={0}
              hidden={tab !== "tools"}
              className="settings-panel space-y-3"
            >
              <div className="settings-panel-heading flex items-center justify-between">
                <div>
                  <p className="eyebrow m-0 font-mono text-[10.5px] font-bold tracking-[0.14em] text-brass">
                    AGENT TOOLBOX
                  </p>
                  <h3 className="m-0 font-serif text-base font-bold">工具箱</h3>
                </div>
                <span id="tool-count" className="settings-count tabular-nums font-mono text-xs text-ink-3">
                  {interactiveTools.length} 项
                </span>
              </div>
              <p className="settings-panel-note m-0 text-xs text-ink-3">
                这里展示可直接手动触发的智能体工具；文件预检请通过上传 PDF 自动完成。
              </p>

              <details
                className="tool-panel side-fold rounded-sm border border-border-1 bg-stage p-3"
                open={open && tab === "tools"}
              >
                <summary className="tool-panel-heading flex cursor-pointer items-center justify-between text-xs font-bold text-ink-1">
                  <span>可调用工具</span>
                  <span id="tool-count-label" className="tabular-nums font-mono text-ink-3">
                    {interactiveTools.length} 项
                  </span>
                </summary>

                <div id="tool-list" className="tool-list mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {interactiveTools.map((tool) => {
                    const [label, desc] = TOOL_LABELS[tool.name]!;
                    const code = TOOL_CODES[tool.name] || "TL";
                    return (
                      <button
                        key={tool.name}
                        type="button"
                        disabled={archived || isSending}
                        data-tool={tool.name}
                        onClick={() => {
                          if (tool.name === "recommend_processes") close();
                          void callTool(tool.name);
                        }}
                        className="tool-item flex items-center gap-2.5 rounded-sm border border-border-1 bg-card px-2.5 py-2 text-left transition-colors hover:border-accent hover:bg-accent-soft"
                      >
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xs bg-subtle font-mono text-[11px] font-bold text-brass">
                          {code}
                        </span>
                        <span className="min-w-0">
                          <strong className="block truncate text-xs font-bold text-ink-1">
                            {label}
                          </strong>
                          <small className="block truncate text-[11px] text-ink-3">{desc}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <details id="run-panel" className="run-panel mt-3 rounded-xs border border-border-1 bg-card p-2.5">
                  <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-ink-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-brass" aria-hidden="true" />
                      本次运行记录
                    </span>
                    <small id="run-id" className="font-mono text-[11px] text-ink-3">
                      {state.runId || "等待运行"}
                    </small>
                  </summary>
                  <div id="run-trace-list" className="run-trace-list mt-2 space-y-1.5 text-xs">
                    {!runTrace.length ? (
                      <p className="m-0 text-[11px] text-ink-3">发送需求后会展示每一步的执行轨迹。</p>
                    ) : (
                      runTrace.map((ev, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded-xs bg-stage px-2 py-1 text-[11.5px]"
                        >
                          <span className="font-semibold text-ink-1">
                            {STEP_LABELS[ev.step] || ev.step}
                            {ev.tool ? ` · ${TOOL_DISPLAY_LABELS[ev.tool]?.[0] || ev.tool}` : ""}
                          </span>
                          <span className="tabular-nums font-mono text-[11px] text-ink-3">
                            {fmtMs(ev.durationMs ?? ev.latencyMs)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </details>
              </details>

              <details
                id="tool-stats-panel"
                aria-label="工具调用统计"
                className="side-fold rounded-sm border border-border-1 bg-stage p-3"
                open
              >
                <summary className="tool-panel-heading flex cursor-pointer items-center justify-between text-xs font-bold text-ink-1">
                  <span>调用统计（近 30 天）</span>
                  <span id="tool-stats-scope" className="text-[11px] font-normal text-ink-3">
                    仅本机数据
                  </span>
                </summary>
                <p
                  id="tool-stats-empty"
                  hidden={statsHasData}
                  className="run-empty m-0 mt-2 text-[11.5px] text-ink-3"
                >
                  暂无记录：发送需求或点击工具后，这里会显示调用量、成功率与耗时。
                </p>
                <div id="tool-stats-list" className="run-trace-list mt-2 space-y-1.5" hidden={!statsHasData}>
                  {statsTotals && (
                    <div className="run-event run-ok flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border-1 bg-card px-2.5 py-1.5 text-[11.5px]">
                      <span className="run-event-body flex flex-wrap items-center justify-between gap-2 w-full">
                        <strong className="text-ink-1">
                          全部工具 · {Number(statsTotals.calls) || 0} 次
                        </strong>
                        <small className="tabular-nums font-mono text-[11px] text-ink-3">
                          成功率 {Math.round(Number(statsTotals.successRate) || 0)}% · 平均{" "}
                          {fmtMs(statsTotals.avgMs)} · p95 {fmtMs(statsTotals.p95Ms)}
                        </small>
                      </span>
                    </div>
                  )}
                  {statsTools.map((row) => {
                    const count = Number(row.calls ?? row.total ?? 0);
                    const rate = Math.round(Number(row.successRate) || 0);
                    const localized = TOOL_DISPLAY_LABELS[row.tool]?.[0];
                    const parts = [
                      `成功率 ${rate}%`,
                      `平均 ${fmtMs(row.avgMs)}`,
                      `p95 ${fmtMs(row.p95Ms)}`,
                    ];
                    if (Number(row.blocked)) parts.push(`阻断 ${row.blocked}`);
                    if (Number(row.failed)) parts.push(`失败 ${row.failed}`);
                    if (Number(row.rejected)) parts.push(`拒绝 ${row.rejected}`);
                    return (
                      <div
                        key={row.tool}
                        className={cn(
                          "run-event flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border-1 bg-card px-2.5 py-1.5 text-[11.5px]",
                          row.blocked || row.failed || row.rejected ? "run-fallback" : "run-ok",
                        )}
                      >
                        <span className="run-event-body flex flex-wrap items-center justify-between gap-2 w-full">
                          <strong className="text-ink-1">
                            {localized ? `${localized} (${row.tool})` : row.tool} · {count} 次
                          </strong>
                          <small className="tabular-nums font-mono text-[11px] text-ink-3">
                            {parts.join(" · ")}
                          </small>
                        </span>
                      </div>
                    );
                  })}
                  {statsReasons.length > 0 && (
                    <div className="run-event run-fallback flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border-1 bg-card px-2.5 py-1.5 text-[11.5px]">
                      <span className="run-event-body flex flex-wrap items-center justify-between gap-2 w-full">
                        <strong className="text-ink-1">阻断原因</strong>
                        <small className="text-[11px] text-ink-3">
                          {statsReasons
                            .slice(0, 6)
                            .map((r) => `${r.reason || "未注明"} ×${Number(r.count) || 0}`)
                            .join("、")}
                        </small>
                      </span>
                    </div>
                  )}
                  {statsLlm && Number(statsLlm.calls) > 0 && (
                    <div
                      className={cn(
                        "run-event flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border-1 bg-card px-2.5 py-1.5 text-[11.5px]",
                        statsLlm.fallbackCalls || statsLlm.truncatedCalls ? "run-fallback" : "run-ok",
                      )}
                    >
                      <span className="run-event-body flex flex-wrap items-center justify-between gap-2 w-full">
                        <strong className="text-ink-1">模型调用 · {Number(statsLlm.calls)} 次</strong>
                        <small className="tabular-nums font-mono text-[11px] text-ink-3">
                          降级/异常率 {Number(statsLlm.fallbackRate) || 0}% · 裁剪{" "}
                          {Number(statsLlm.truncatedCalls) || 0} 次 · 平均 {fmtMs(statsLlm.avgLatencyMs)}
                          {Number(statsLlm.totalTokens) > 0 ? ` · ${statsLlm.totalTokens} tokens` : ""}
                        </small>
                      </span>
                    </div>
                  )}
                </div>
              </details>
            </section>
          </div>
        </div>
      </form>
    </NativeDialog>
  );
}
