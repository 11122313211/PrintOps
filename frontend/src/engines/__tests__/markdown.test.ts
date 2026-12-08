import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../markdown";

describe("markdown safe renderer contract", () => {
  it("returns empty string for blank inputs", () => {
    expect(renderMarkdown("")).toBe("");
    expect(renderMarkdown("   \n\t  ")).toBe("");
    expect(renderMarkdown(null)).toBe("");
  });

  it("escapes raw HTML tags and blocks script/event injection", () => {
    const out = renderMarkdown('<script>alert(1)</script><img src=x onerror=alert(2)>');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;");
    expect(out).toContain("&lt;img");
  });

  it("blocks javascript: and data: links while allowing https and mailto", () => {
    const bad = renderMarkdown("[click](javascript:alert(1)) [data](data:text/html,hi)");
    expect(bad).not.toContain("<a ");
    const good = renderMarkdown("[官网](https://example.com/a?x=1&y=2) [邮件](mailto:a@b.com)");
    expect(good).toContain('href="https://example.com/a?x=1&amp;y=2"');
    expect(good).toContain('rel="noopener noreferrer"');
    expect(good).toContain('href="mailto:a@b.com"');
  });

  it("does not parse underscore italics so filenames stay intact", () => {
    const out = renderMarkdown("请检查 file_v2_final_bleed.pdf");
    expect(out).not.toContain("<em>");
    expect(out).toContain("file_v2_final_bleed.pdf");
  });

  it("strips NUL characters to prevent placeholder token spoofing (TD-28)", () => {
    const out = renderMarkdown("hello \u00000\u0000 `code`");
    expect(out).not.toContain("\u0000");
    expect(out).toContain("<code>code</code>");
  });

  it("renders tables, task items, headings, and tolerates unclosed code fences", () => {
    const md = [
      "### 推荐方案",
      "- [x] 尺寸已核对",
      "- [ ] 纸张待确认",
      "",
      "| 方案 | 金额 |",
      "| :--- | ---: |",
      "| **平衡档** | ¥120 |",
      "",
      "```json",
      '{"qty": 500}',
    ].join("\n");
    const html = renderMarkdown(md);
    expect(html).toContain("<h3>推荐方案</h3>");
    expect(html).toContain("md-task-item is-done");
    expect(html).toContain('<div class="md-table"><table>');
    expect(html).toContain("<strong>平衡档</strong>");
    expect(html).toContain('<pre><code class="language-json">');
  });
});
