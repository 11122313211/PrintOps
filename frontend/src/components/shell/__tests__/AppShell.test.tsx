import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppShell } from "../AppShell";

describe("Step 2 AppShell, Sidebar & Dialogs", () => {
  it("renders three-column shell, switches stages view-only, and opens Settings & Palette", () => {
    render(
      <AppShell
        intakeSlot={<div data-testid="intake-slot">intake</div>}
        compareSlot={<div data-testid="compare-slot">compare</div>}
        reviewSlot={<div data-testid="review-slot">review</div>}
        orderPanelSlot={<aside id="order-panel" className="order-section" />}
        onLocateIssue={() => {}}
      />,
    );

    expect(screen.getByText("印刷订单智能体")).toBeInTheDocument();
    expect(document.getElementById("phase-intake")).not.toHaveAttribute("hidden");
    expect(document.getElementById("phase-compare")).toHaveAttribute("hidden");

    // Stepper switches to compare view
    fireEvent.click(screen.getByRole("button", { name: /选择方案/ }));
    expect(document.getElementById("phase-compare")).not.toHaveAttribute("hidden");
    expect(document.getElementById("workspace-title")).toHaveTextContent("比较效果与成本");

    // Open Settings and test 3 theme cards
    fireEvent.click(document.getElementById("settings-button")!);
    expect(document.getElementById("settings-dialog")).toHaveAttribute("open");
    fireEvent.click(document.getElementById("settings-view-appearance")!);
    fireEvent.click(screen.getByRole("radio", { name: /暗房校样/ }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    fireEvent.click(document.getElementById("theme-toggle")!);
    expect(document.documentElement.dataset.theme).toBe("high-contrast");
    fireEvent.click(document.getElementById("settings-cancel")!);
  });
});
