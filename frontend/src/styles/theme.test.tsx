import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { App } from "../App";
import { cn } from "../lib/cn";

describe("PrintOps 2.0 App mount smoke", () => {
  it("merges Tailwind classes via cn()", () => {
    const disabled = false;
    expect(cn("px-2 py-1", "px-4", disabled && "hidden")).toBe("py-1 px-4");
  });

  it("renders PrintOps 2.0 full workbench shell", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      const body = url.includes("/api/platforms")
        ? { platforms: [{ id: "generic", name: "通用印刷平台", connectionStatus: "unconfigured" }] }
        : url.includes("/api/products")
          ? { categories: [] }
          : url.includes("/api/tools")
            ? { tools: [] }
            : url.includes("/api/settings")
              ? { llm: { enabled: false, url: "", model: "", keyConfigured: false } }
              : url.includes("/api/storage")
                ? { mode: "sqlite", persistent: true }
                : url.includes("/api/orders")
                  ? { orders: [] }
                  : { sessionId: "smoke01", revision: 0, order: {}, history: [] };
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    render(<App />);
    await waitFor(() => {
      expect(document.getElementById("order-number")).toHaveTextContent("SMOKE01");
    });
    expect(screen.getByText("印刷订单智能体")).toBeInTheDocument();
    expect(document.getElementById("order-panel")).toBeInTheDocument();
    expect(document.getElementById("message-input")).toBeInTheDocument();
    spy.mockRestore();
  });
});
