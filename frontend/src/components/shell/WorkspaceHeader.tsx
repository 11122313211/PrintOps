import { Command, Contrast, Moon, PanelLeft, PanelRight, Sun } from "lucide-react";
import { VIEW_TITLES } from "@/constants/domain";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/useLayoutStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUiStore } from "@/stores/useUiStore";

export function WorkspaceHeader() {
  const view = useLayoutStore((s) => s.view);
  const isDesktop = useLayoutStore((s) => s.isDesktop);
  const sidebarCollapsed = useLayoutStore((s) => s.sidebarCollapsed);
  const orderCollapsed = useLayoutStore((s) => s.orderCollapsed);
  const mobilePane = useLayoutStore((s) => s.mobilePane);
  const theme = useLayoutStore((s) => s.theme);
  const toggleSidebar = useLayoutStore((s) => s.toggleSidebar);
  const toggleOrderPanel = useLayoutStore((s) => s.toggleOrderPanel);
  const cycleTheme = useLayoutStore((s) => s.cycleTheme);

  const agentTraceText = useSessionStore((s) => s.agentTraceText);
  const openPalette = useUiStore((s) => s.openPalette);

  const orderHidden = isDesktop ? orderCollapsed : mobilePane !== "order";
  const sidebarLabel = sidebarCollapsed ? "展开导航栏" : "收起导航栏";
  const orderLabel = orderHidden ? "展开订单栏" : "收起订单栏";

  const themeMeta =
    theme === "dark"
      ? { icon: Moon, title: "当前：暗房深色（点击切换主题）" }
      : theme === "high-contrast"
        ? { icon: Contrast, title: "当前：高对比模式（点击切换主题）" }
        : { icon: Sun, title: "当前：暖纸标准（点击切换主题）" };
  const ThemeIcon = themeMeta.icon;

  return (
    <header className="section-title flex shrink-0 items-center justify-between gap-2 border-b border-border-1 bg-stage px-4 py-2.5 sm:px-5">
      <div className="section-title-main flex min-w-0 items-center gap-2.5">
        <button
          id="sidebar-toggle"
          type="button"
          className={cn(
            "panel-toggle inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-2 bg-card px-2.5 text-xs font-semibold text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent",
          )}
          aria-controls="sidebar-panel"
          aria-expanded={!sidebarCollapsed}
          aria-label={sidebarLabel}
          data-collapsed={String(sidebarCollapsed)}
          title={sidebarLabel}
          onClick={toggleSidebar}
        >
          <PanelLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="panel-toggle-label hidden sm:inline">导航</span>
        </button>

        <h2
          id="workspace-title"
          className="m-0 truncate font-serif text-[18px] font-bold tracking-tight text-ink-1 sm:text-[20px]"
        >
          {VIEW_TITLES[view]}
        </h2>
      </div>

      <div className="section-title-actions flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span
          id="agent-trace"
          className="section-note hidden max-w-[160px] truncate text-[11px] font-medium text-ink-3 lg:inline-block"
        >
          {agentTraceText}
        </span>

        <button
          type="button"
          className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-border-1 bg-card text-ink-2 transition-colors hover:border-border-2 hover:bg-subtle hover:text-ink-1"
          aria-label={themeMeta.title}
          title={themeMeta.title}
          onClick={cycleTheme}
        >
          <ThemeIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          id="cmd-palette-trigger"
          type="button"
          className="cmd-palette-trigger inline-flex h-8 items-center gap-1 rounded-sm border border-border-2 bg-card px-2 font-mono text-[11px] font-bold text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
          aria-label="打开快捷命令面板"
          title="快捷命令与订单切换（Ctrl+K / ⌘K）"
          onClick={openPalette}
        >
          <Command className="h-3 w-3" aria-hidden="true" />
          <span aria-hidden="true">K</span>
        </button>

        <button
          id="order-toggle"
          type="button"
          className="panel-toggle inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-2 bg-card px-2.5 text-xs font-semibold text-ink-2 transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
          aria-controls="order-panel"
          aria-expanded={!orderHidden}
          aria-label={orderLabel}
          data-collapsed={String(orderHidden)}
          title={orderLabel}
          onClick={toggleOrderPanel}
        >
          <span className="panel-toggle-label hidden sm:inline">订单</span>
          <PanelRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
