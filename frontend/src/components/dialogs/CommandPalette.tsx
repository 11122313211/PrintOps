import { useEffect, useMemo, useRef, useState } from "react";
import { Command, Search, X } from "lucide-react";
import { ORDER_STATUS_LABELS, TOOL_CODES } from "@/constants/domain";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";
import { formatOrderTitle } from "../sidebar/Sidebar";
import { NativeDialog } from "./NativeDialog";

interface PaletteItem {
  id: string;
  group: string;
  code: string;
  title: string;
  desc: string;
  keywords: string;
  disabled?: boolean;
  run: () => void;
}

export function CommandPalette() {
  const open = useUiStore((s) => s.paletteOpen);
  const close = useUiStore((s) => s.closePalette);
  const openSettings = useUiStore((s) => s.openSettings);
  const openResetDialog = useUiStore((s) => s.openResetDialog);

  const setView = useLayoutStore((s) => s.setView);
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);
  const toggleOrderPanel = useLayoutStore((s) => s.toggleOrderPanel);
  const theme = useLayoutStore((s) => s.theme);
  const setTheme = useLayoutStore((s) => s.setTheme);
  const toggleHighContrast = useLayoutStore((s) => s.toggleHighContrast);

  const sessionId = useSessionStore((s) => s.sessionId);
  const state = useSessionStore((s) => s.state);
  const isSending = useSessionStore((s) => s.isSending);
  const orderWritePending = useSessionStore((s) => s.orderWritePending);
  const history = useSessionStore((s) => s.serverOrderHistory);
  const callTool = useSessionStore((s) => s.callTool);
  const switchOrder = useSessionStore((s) => s.switchOrder);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const archived = state.status === "archived" || state.orderStatus === "archived";
  const busy = isSending || orderWritePending;

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: "view-intake",
        group: "视图",
        code: "V1",
        title: "切换到收集需求与对话",
        desc: "回到对话视图（只读）",
        keywords: "对话 需求 intake chat",
        run: () => setView("intake"),
      },
      {
        id: "view-compare",
        group: "视图",
        code: "V2",
        title: "查看工艺方案与量价试算",
        desc: "对比工艺方案与量价拐点（只读）",
        keywords: "对比 方案 试算 compare pricing",
        run: () => setView("compare"),
      },
      {
        id: "view-review",
        group: "视图",
        code: "V3",
        title: "查看核对与交接资料",
        desc: "检查印前蓝图、核对清单与导出（只读）",
        keywords: "核对 交接 导出 review handoff",
        run: () => setView("review"),
      },
      {
        id: "tool-recommend",
        group: "工具",
        code: TOOL_CODES.recommend_processes || "RF",
        title: "推荐工艺方案",
        desc: "按当前参数生成工艺方案对比",
        keywords: "/推荐 recommend 工艺 方案",
        disabled: archived || busy,
        run: () => void callTool("recommend_processes"),
      },
      {
        id: "tool-estimate",
        group: "工具",
        code: TOOL_CODES.estimate_price || "PR",
        title: "估算本地参考费用",
        desc: "生成分项本地示例估算",
        keywords: "/估价 estimate price 费用 价格",
        disabled: archived || busy,
        run: () => void callTool("estimate_price"),
      },
      {
        id: "tool-validate",
        group: "工具",
        code: TOOL_CODES.validate_order || "CK",
        title: "校验订单完整性",
        desc: "检查缺失字段与印刷风险",
        keywords: "/校验 validate check 风险",
        disabled: archived || busy,
        run: () => void callTool("validate_order"),
      },
      {
        id: "tool-quote",
        group: "工具",
        code: TOOL_CODES.request_supplier_quote || "QT",
        title: "准备供应商询价草稿",
        desc: "生成待人工确认的本地询价请求",
        keywords: "/询价 quote 报价",
        disabled: archived || busy,
        run: () => void callTool("request_supplier_quote"),
      },
      {
        id: "action-new",
        group: "工作区",
        code: "NW",
        title: "新建一份订单",
        desc: "当前订单保留在历史中",
        keywords: "新建 重置 new reset",
        disabled: busy,
        run: () => openResetDialog(),
      },
      {
        id: "action-hc",
        group: "工作区",
        code: "HC",
        title: theme === "high-contrast" ? "退出高对比模式" : "切换高对比模式",
        desc: "提升文字、边框与控件辨识度（WCAG AAA）",
        keywords: "高对比 contrast 无障碍 theme",
        run: () => toggleHighContrast(),
      },
      {
        id: "action-dark",
        group: "工作区",
        code: "DK",
        title: theme === "dark" ? "切回暖纸标准模式" : "切换到暗房深色模式",
        desc: "在暖纸铅字与暗房校样主题之间切换",
        keywords: "暗色 深色 dark night paper 主题",
        run: () => setTheme(theme === "dark" ? "paper" : "dark"),
      },
      {
        id: "action-sidebar",
        group: "工作区",
        code: "SB",
        title: "展开 / 收起左侧导航栏",
        desc: "调整工作区聚焦视野",
        keywords: "导航 侧栏 sidebar",
        run: () => toggleSidebar(),
      },
      {
        id: "action-order",
        group: "工作区",
        code: "OD",
        title: "展开 / 收起右侧订单草稿栏",
        desc: "切换右侧草稿与预检侧板",
        keywords: "订单 草稿 order panel",
        run: () => toggleOrderPanel(),
      },
      {
        id: "action-settings",
        group: "工作区",
        code: "ST",
        title: "打开设置与能力",
        desc: "主题、接口配置、历史批量管理与工具箱",
        keywords: "设置 接口 模型 settings",
        run: () => openSettings("overview"),
      },
    ];

    for (const order of history) {
      const title = formatOrderTitle(order.order);
      const status = ORDER_STATUS_LABELS[order.status] || "编辑中";
      items.push({
        id: `order-${order.id}`,
        group: "历史订单",
        code: order.id.slice(0, 4).toUpperCase(),
        title,
        desc: `${order.id} · ${status}${order.id === sessionId ? " · 当前订单" : ""}`,
        keywords: `${order.id} ${title} ${status} 历史 订单`,
        run: () => void switchOrder(order.id),
      });
    }
    return items;
  }, [
    archived,
    busy,
    callTool,
    history,
    openResetDialog,
    openSettings,
    sessionId,
    setTheme,
    setView,
    switchOrder,
    theme,
    toggleHighContrast,
    toggleOrderPanel,
    toggleSidebar,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter((item) =>
      `${item.title} ${item.desc} ${item.keywords} ${item.code}`.toLowerCase().includes(q),
    );
  }, [allItems, query]);

  const safeIndex = filtered.length ? Math.min(activeIndex, filtered.length - 1) : 0;

  const executeItem = (item: PaletteItem | undefined) => {
    if (!item || item.disabled) return;
    close();
    item.run();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filtered.length) setActiveIndex((safeIndex + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filtered.length) setActiveIndex((safeIndex - 1 + filtered.length) % filtered.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      executeItem(filtered[safeIndex]);
    }
  };

  return (
    <NativeDialog
      id="command-palette"
      open={open}
      onClose={close}
      ariaLabelledBy="command-palette-title"
      className="command-palette w-[min(560px,calc(100vw-28px))] rounded-lg border-t-4 border-t-accent"
    >
      <div className="command-palette-card flex max-h-[min(520px,80dvh)] flex-col">
        <div className="command-palette-head flex items-center gap-2.5 border-b border-border-1 px-4 py-3">
          <Search className="command-palette-icon h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <label className="sr-only" htmlFor="command-palette-input" id="command-palette-title">
            快捷命令与订单搜索
          </label>
          <input
            ref={inputRef}
            id="command-palette-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="搜索视图、工具命令或历史订单…"
            aria-controls="command-palette-list"
            aria-autocomplete="list"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink-1 outline-none placeholder:text-ink-3"
          />
          <button
            id="command-palette-close"
            type="button"
            aria-label="关闭命令面板"
            title="关闭（Esc）"
            onClick={close}
            className="settings-close command-palette-close inline-flex h-7 w-7 items-center justify-center rounded-xs text-ink-3 hover:bg-subtle hover:text-ink-1"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          id="command-palette-list"
          role="listbox"
          aria-label="可执行命令列表"
          className="command-palette-list min-h-0 flex-1 overflow-y-auto p-2"
        >
          {!filtered.length ? (
            <p className="m-0 px-3 py-6 text-center text-xs text-ink-3">
              没有匹配的命令或订单记录。
            </p>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === safeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  disabled={item.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={cn(
                    "command-palette-item flex w-full items-center gap-3 rounded-sm px-3 py-2 text-left transition-colors",
                    active ? "is-active bg-accent-soft text-ink-1" : "text-ink-2 hover:bg-subtle",
                  )}
                >
                  <span className="inline-flex h-6 min-w-[32px] items-center justify-center rounded-xs border border-border-1 bg-card px-1.5 font-mono text-[10.5px] font-bold text-brass">
                    {item.code}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-[12.5px] font-semibold text-ink-1">
                      {item.title}
                    </strong>
                    <small className="block truncate text-[11px] text-ink-3">{item.desc}</small>
                  </span>
                  <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-[10px] font-medium text-ink-3">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="command-palette-foot flex items-center justify-between border-t border-border-1 bg-subtle/50 px-4 py-2 text-[11px] text-ink-3">
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>Enter 执行</span>
            <span>Esc 关闭</span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-[10.5px]">
            <Command className="h-3 w-3" aria-hidden="true" />K
          </span>
        </div>
      </div>
    </NativeDialog>
  );
}
