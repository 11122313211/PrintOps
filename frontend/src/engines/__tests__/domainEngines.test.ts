import { describe, expect, it } from "vitest";
import { handoffCsvDocument } from "../csvExport";
import { normalizeManualDimension } from "../dimensions";
import { resolveErrorTitle } from "../errors";
import { buildBlueprintModel, estimateSpineMm, parseSizeMm } from "../blueprint";
import { inspectPdfBytes } from "../pdfParser";
import { buildTurnMeta } from "../turnMeta";
import { useLayoutStore } from "@/stores/useLayoutStore";

describe("domain engines & stores", () => {
  it("escapes CSV formula payloads and preserves audit column headers", () => {
    const csv = handoffCsvDocument({
      orderId: "ord-1",
      revision: 3,
      status: "confirmed",
      exportable: true,
      items: [
        {
          itemId: "i1",
          itemIndex: 0,
          title: "=SUM(A1:A2)",
          fields: [
            {
              key: "quantity",
              fieldId: "quantity",
              label: "数量",
              value: "+500 张",
              status: "confirmed",
            },
          ],
        },
      ],
    });
    expect(csv.split("\n")[0]).toBe('"分组","产品标识","产品序号","产品项","字段路径","字段标识","字段","内容","状态"');
    expect(csv).toContain(`"'=SUM(A1:A2)"`);
    expect(csv).toContain(`"'+500 张"`);
  });

  it("enforces mm units on manual dimensions and appends mm suffix", () => {
    expect(normalizeManualDimension("90×54")).toBe("90×54 mm");
    expect(normalizeManualDimension("A4")).toBe("A4");
    expect(() => normalizeManualDimension("9×5.4 cm")).toThrow(/mm/);
  });

  it("computes blueprint sizes, booklet spine warnings, and 3D box specs", () => {
    expect(parseSizeMm("90×54 mm")).toEqual([90, 54]);
    expect(parseSizeMm("12×8×6 cm")).toEqual([120, 80, 60]);

    const spine = estimateSpineMm({
      pages: "64页",
      paper: "157g 铜版纸",
      binding: "骑马钉",
    });
    expect(spine).not.toBeNull();
    expect(spine?.spineMm).toBeGreaterThan(2);

    const box = buildBlueprintModel({
      productType: "包装盒",
      size: "120×80×60mm",
      paper: "350g白卡纸",
    });
    expect(box.kind).toBe("box");
  });

  it("safely handles malformed PDF bytes without throwing", async () => {
    const res = await inspectPdfBytes(new Uint8Array([1, 2, 3, 4]));
    expect(res.isPdf).toBe(false);
    expect(res.pageCount).toBeNull();
  });

  it("resolves TD-19 error titles consistently", () => {
    expect(resolveErrorTitle({ status: 409 })).toBe("订单已有更新，请先核对差异");
    expect(resolveErrorTitle({ status: 401 })).toBe("本地访问凭据已失效");
    expect(resolveErrorTitle({ code: "messageTooLong" })).toBe("消息过长，请拆分后发送");
  });

  it("builds Harness TurnMeta with deltas and pending confirmation gates", () => {
    const meta = buildTurnMeta(
      {
        runId: "run_1",
        revision: 2,
        order: { productType: "名片", quantity: "1000 张" },
        runTrace: [{ step: "perceive", status: "ok", durationMs: 12 }],
        review: {
          fields: [
            {
              fieldId: "quantity",
              fieldPath: "quantity",
              key: "quantity",
              label: "数量",
              status: "pending_confirmation",
              candidateValue: "1000 张",
              provenance: { confidence: 0.68, evidence: { quote: "大约1k张" } },
            },
          ],
        },
      },
      { productType: "名片" },
      new Set(["quantity"]),
      new Set(),
    );
    expect(meta.deltas).toHaveLength(1);
    expect(meta.deltas[0]?.kind).toBe("add");
    expect(meta.deltas[0]?.pending).toBe(true);
    expect(meta.pendingCandidates).toHaveLength(1);
    expect(meta.pendingCandidates[0]?.confidence).toBe(68);
  });

  it("collapses sidebar on mobile without overwriting desktop preference", () => {
    const store = useLayoutStore.getState();
    store.setSidebarCollapsed(false);
    expect(useLayoutStore.getState().sidebarCollapsed).toBe(false);
    expect(localStorage.getItem("printops_sidebar")).toBe("expanded");

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
    store.syncViewport();
    expect(useLayoutStore.getState().isDesktop).toBe(false);
    expect(useLayoutStore.getState().sidebarCollapsed).toBe(true);

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: () => ({
        matches: true,
        media: "",
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });
    store.syncViewport();
    expect(useLayoutStore.getState().isDesktop).toBe(true);
    expect(useLayoutStore.getState().sidebarCollapsed).toBe(false);
  });

  it("switches paper, dark, and high-contrast themes in layout store", () => {
    const store = useLayoutStore.getState();
    store.setTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    store.toggleHighContrast();
    expect(document.documentElement.dataset.theme).toBe("high-contrast");
    store.toggleHighContrast();
    expect(document.documentElement.dataset.theme).toBe("dark");
    store.setTheme("paper");
    expect(document.documentElement.dataset.theme).toBe("");
  });
});
