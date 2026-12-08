import {
  EXPORT_CHECK_STATUS_LABELS,
  EXPORT_DOCUMENT_STATUS_LABELS,
  EXPORT_FIELD_STATUS_LABELS,
  EXPORT_FILE_STATUS_LABELS,
} from "@/constants/domain";
import type { HandoffDocument, HandoffItemEntry } from "@/types/order";

/**
 * Pure serializer for the handoff CSV audit export.
 * Wording, column headers, status labels, and spreadsheet formula-injection
 * escaping are pinned by tests/journey_edges.spec.mjs — never reword them.
 */
export function handoffCsvDocument(doc: HandoffDocument): string {
  const escape = (value: unknown): string => {
    let text = String(value ?? "");
    if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };

  const rows: Array<Array<unknown>> = [];
  const add = (
    group: string,
    item: HandoffItemEntry | null | undefined,
    path: string,
    label: string,
    value: unknown,
    status = "",
    fieldId = "",
  ) => {
    rows.push([
      group,
      item?.itemId || "",
      item ? (item.itemIndex == null ? "整单" : item.itemIndex + 1) : "",
      item?.title || "",
      path,
      fieldId,
      label,
      value == null ? "未记录" : typeof value === "boolean" ? (value ? "是" : "否") : value,
      status,
    ]);
  };

  const headerRows: Array<[string, string, unknown]> = [
    ["schemaVersion", "交接文档结构版本", doc.schemaVersion],
    ["documentType", "文档类型", doc.documentType],
    ["orderId", "订单", doc.orderId],
    ["revision", "订单版本", doc.revision],
    ["status", "交接状态", EXPORT_DOCUMENT_STATUS_LABELS[doc.status] || "待核对"],
    ["exportable", "允许导出", doc.exportable],
    ["unitSystem", "尺寸单位", doc.unitSystem],
    ["generatedAt", "生成时间", doc.generatedAt],
    ["confirmedAt", "确认时间", doc.confirmedAt ?? "尚未确认"],
    ["confirmedRevision", "确认版本", doc.confirmedRevision ?? "无"],
    [
      "confirmation.status",
      "人工确认状态",
      EXPORT_DOCUMENT_STATUS_LABELS[doc.confirmation?.status || ""] || "待核对",
    ],
    ["confirmation.scope", "确认范围", doc.confirmation?.scope],
    ["sent", "供应商发送", doc.sent ? "已发送" : "尚未发送"],
  ];
  for (const [path, label, value] of headerRows) add("交接信息", null, path, label, value);

  for (const item of doc.items || []) {
    for (const [path, label] of [
      ["itemId", "产品标识"],
      ["itemIndex", "产品索引（从0开始）"],
      ["title", "产品名称"],
    ] as const) {
      add("产品信息", item, path, label, item[path]);
    }
    for (const field of item.fields || []) {
      add(
        "生产规格",
        item,
        field.key,
        field.label,
        field.value ?? "待补充",
        EXPORT_FIELD_STATUS_LABELS[field.status] || "待核对",
        field.fieldId,
      );
      if (field.aliases) {
        add("字段依据", item, `${field.key}.aliases`, `${field.label}同义字段`, JSON.stringify(field.aliases), "", field.fieldId);
      }
      if (field.semanticConflict != null) {
        add("字段依据", item, `${field.key}.semanticConflict`, `${field.label}同义字段冲突`, field.semanticConflict, "", field.fieldId);
      }
    }
    add("工艺方案", item, "selectedOption", "已选方案标识", item.selectedOption ?? "未选择");
    if (item.selectedOptionDetails) {
      for (const [key, label] of [
        ["id", "方案标识"],
        ["title", "方案名称"],
        ["printMode", "印刷方式"],
        ["composition", "方案组成"],
      ] as const) {
        add("工艺方案", item, `selectedOptionDetails.${key}`, label, item.selectedOptionDetails[key]);
      }
    } else {
      add("工艺方案", item, "selectedOptionDetails", "工艺方案详情", "未选择");
    }

    const file = item.file || {};
    for (const [key, label] of [
      ["fileName", "文件名"],
      ["itemId", "文件所属产品"],
      ["checkedAt", "文件检查时间"],
      ["version", "文件检查记录版本"],
      ["scope", "文件检查范围"],
      ["limitations", "文件检查限制"],
    ] as const) {
      add("印刷文件", item, `file.${key}`, label, file[key]);
    }
    add("印刷文件", item, "file.status", "文件检查状态", EXPORT_FILE_STATUS_LABELS[file.status || ""] || "待核对");
    const inspectionLevels: Record<string, string> = {
      basic: "文件基本属性检查",
      metadata: "文件基本属性与已提供的 PDF 元数据检查",
    };
    add(
      "印刷文件",
      item,
      "file.inspectionLevel",
      "文件检查级别",
      inspectionLevels[file.inspectionLevel || ""] || "未执行基础检查",
    );
    (file.checks || []).forEach((check, index) => {
      add(
        "文件基础检查",
        item,
        `file.checks.${index}`,
        check.label,
        check.detail,
        EXPORT_CHECK_STATUS_LABELS[check.status] || "未确认",
      );
    });
    (file.warnings || []).forEach((warning, index) => {
      add("文件复核提醒", item, `file.warnings.${index}`, "提醒", warning);
    });
  }

  const issueLabels: Record<string, string> = {
    id: "事项标识",
    kind: "事项类型",
    field: "关联字段",
    fieldId: "字段标识",
    fieldPath: "字段路径",
    label: "事项名称",
    itemId: "产品标识",
    itemIndex: "产品索引（从0开始）",
    blocking: "是否阻断",
    section: "处理阶段",
    message: "事项说明",
    action: "处理动作",
  };
  (doc.issues || []).forEach((issue, index) => {
    const item = doc.items?.find((entry) => entry.itemId === issue.itemId);
    for (const [key, value] of Object.entries(issue)) {
      add("交接待办", item, `issues.${index}.${key}`, issueLabels[key] || key, value);
    }
  });
  (doc.notes || []).forEach((note, index) => {
    add("交接时说明", null, `notes.${index}`, "说明", note);
  });

  const header = ["分组", "产品标识", "产品序号", "产品项", "字段路径", "字段标识", "字段", "内容", "状态"];
  return [header, ...rows].map((row) => row.map(escape).join(",")).join("\n");
}
