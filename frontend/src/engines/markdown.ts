/**
 * PrintOps zero-dependency safe Markdown renderer.
 *
 * Security & rendering invariants (pinned by tests/test_markdown_render.py + Vitest):
 * 1. Escape raw HTML first — user/model markup never reaches the DOM as raw HTML tags.
 * 2. Do NOT parse `_italic_` underscores so filenames like `a_b_c.pdf` stay intact.
 * 3. Tolerate unclosed/truncated tokens gracefully during streaming.
 * 4. Allow only `http://`, `https://`, and `mailto:` link schemes.
 * 5. Strip literal NUL characters before stashing placeholder tokens (TD-28).
 */

const ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const TOKEN = String.fromCharCode(0);
const TOKEN_PATTERN = new RegExp(`${TOKEN}(\\d+)${TOKEN}`, "g");

const HEADING = /^(#{1,6})[ \t]+(.*)$/;
const BULLET = /^[ \t]{0,3}([-*+])[ \t]+(.*)$/;
const ORDERED = /^[ \t]{0,3}(\d{1,3})[.)][ \t]+(.*)$/;
const QUOTE = /^[ \t]{0,3}>[ \t]?(.*)$/;
const FENCE = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*(.*)$/;
const RULE = /^[ \t]{0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const LANGUAGE = /^[A-Za-z0-9+#._-]{1,24}$/;
const DIVIDER_CELL = /^:?-{2,}:?$/;
const TASK = /^\[([ xX])\][ \t]+(.*)$/;

export function escapeHtml(value: unknown): string {
  return String(value === null || value === undefined ? "" : value).replace(
    /[&<>"']/g,
    (character) => ESCAPE_MAP[character] ?? character,
  );
}

function escapeAttribute(value: unknown): string {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&(?!amp;|lt;|gt;|quot;|#39;)/gi, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeUrl(value: unknown): string {
  const url = String(value === null || value === undefined ? "" : value).trim();
  return /^(?:https?:\/\/|mailto:)[^\s]+$/i.test(url) ? url : "";
}

export function renderInline(source: unknown): string {
  const tokens: string[] = [];
  const stash = (html: string): string => {
    tokens.push(html);
    return TOKEN + String(tokens.length - 1) + TOKEN;
  };

  let text = escapeHtml(
    String(source === null || source === undefined ? "" : source).split(TOKEN).join(""),
  );

  text = text.replace(/`([^`\n]+)`/g, (_match, code: string) => stash(`<code>${code}</code>`));
  text = text.replace(/\[([^\]\n]+)\]\(([^()\s]+)\)/g, (match, label: string, href: string) => {
    const url = safeUrl(href);
    return url
      ? stash(`<a href="${escapeAttribute(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`)
      : match;
  });
  text = text.replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(
    /(^|[\s(（])\*([^\s*](?:[^*]*[^\s*])?)\*(?=$|[\s)）,.、。;；:：!！?？])/g,
    "$1<em>$2</em>",
  );
  text = text.replace(/~~([^\s~](?:[^~]*[^\s~])?)~~/g, "<del>$1</del>");

  for (let guard = 0; guard < 6 && text.includes(TOKEN); guard += 1) {
    text = text.replace(TOKEN_PATTERN, (_match, index: string) => {
      const token = tokens[Number(index)];
      return token === undefined ? "" : token;
    });
  }
  return text;
}

function splitRow(line: string): string[] {
  let value = line.trim();
  if (value.startsWith("|")) value = value.slice(1);
  if (value.endsWith("|")) value = value.slice(0, -1);
  return value.split("|").map((cell) => cell.trim());
}

function isTableDivider(line: string): boolean {
  const cells = splitRow(line);
  return cells.length > 0 && cells.every((cell) => DIVIDER_CELL.test(cell));
}

function isTableStart(lines: string[], index: number): boolean {
  const head = lines[index];
  const div = lines[index + 1];
  if (head === undefined || div === undefined) return false;
  return Boolean(head.trim()) && head.includes("|") && div.includes("|") && isTableDivider(div);
}

function startsBlock(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  return Boolean(
    FENCE.test(line) ||
      HEADING.test(line) ||
      RULE.test(line) ||
      QUOTE.test(line) ||
      BULLET.test(line) ||
      ORDERED.test(line) ||
      isTableStart(lines, index),
  );
}

function renderTable(lines: string[], index: number, blocks: string[]): number {
  const header = splitRow(lines[index] ?? "");
  const aligns = splitRow(lines[index + 1] ?? "").map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "md-center";
    if (right) return "md-right";
    if (left) return "md-left";
    return "";
  });

  let cursor = index + 2;
  const rows: string[][] = [];
  while (cursor < lines.length) {
    const current = lines[cursor] ?? "";
    if (!current.trim() || !current.includes("|")) break;
    const cells = splitRow(current);
    rows.push(header.map((_cell, position) => cells[position] ?? ""));
    cursor += 1;
  }

  const renderCell = (tag: "th" | "td", value: string, position: number): string => {
    const align = aligns[position];
    return `<${tag}${align ? ` class="${align}"` : ""}>${renderInline(value)}</${tag}>`;
  };

  const head = header.map((value, position) => renderCell("th", value, position)).join("");
  const body = rows
    .map((row) => `<tr>${row.map((value, position) => renderCell("td", value, position)).join("")}</tr>`)
    .join("");
  blocks.push(`<div class="md-table"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`);
  return cursor;
}

function renderBlocks(lines: string[]): string[] {
  const blocks: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(FENCE);
    if (fence) {
      const marker = fence[1]?.[0] ?? "`";
      const closer = new RegExp(`^[ \\t]{0,3}${marker === "`" ? "`{3,}" : "~{3,}"}[ \\t]*$`);
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !closer.test(lines[index] ?? "")) {
        code.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      const language = (fence[2] ?? "").trim().split(/\s+/)[0] ?? "";
      const className = language && LANGUAGE.test(language) ? ` class="language-${language}"` : "";
      blocks.push(`<pre><code${className}>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      const level = Math.min((heading[1] ?? "#").length, 6);
      blocks.push(`<h${level}>${renderInline((heading[2] ?? "").trim())}</h${level}>`);
      index += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push("<hr />");
      index += 1;
      continue;
    }

    if (isTableStart(lines, index)) {
      index = renderTable(lines, index, blocks);
      continue;
    }

    const quote = line.match(QUOTE);
    if (quote) {
      const inner: string[] = [];
      while (index < lines.length) {
        const currentLine = lines[index] ?? "";
        const current = currentLine.match(QUOTE);
        if (current) {
          inner.push(current[1] ?? "");
          index += 1;
          continue;
        }
        if (inner.length && currentLine.trim() && !startsBlock(lines, index)) {
          inner.push(currentLine);
          index += 1;
          continue;
        }
        break;
      }
      blocks.push(`<blockquote>${renderBlocks(inner).join("")}</blockquote>`);
      continue;
    }

    const bullet = line.match(BULLET);
    const ordered = bullet ? null : line.match(ORDERED);
    if (bullet || ordered) {
      const isOrdered = Boolean(ordered);
      const items: string[][] = [];
      let start = 1;
      while (index < lines.length) {
        const currentLine = lines[index] ?? "";
        const currentBullet = currentLine.match(BULLET);
        const currentOrdered = !currentBullet && isOrdered ? currentLine.match(ORDERED) : null;
        const matched = isOrdered ? currentOrdered : currentBullet;
        if (matched) {
          if (!items.length && isOrdered && currentOrdered) {
            start = Number(currentOrdered[1]) || 1;
          }
          items.push([matched[2] ?? ""]);
          index += 1;
          continue;
        }
        if (items.length && /^[ \t]+\S/.test(currentLine)) {
          items[items.length - 1]?.push(currentLine.trim());
          index += 1;
          continue;
        }
        break;
      }
      const tag = isOrdered ? "ol" : "ul";
      const attribute = isOrdered && start !== 1 ? ` start="${start}"` : "";
      const body = items
        .map((item) => {
          const [first = "", ...rest] = item;
          const task = first.match(TASK);
          if (!task) {
            return `<li>${renderInline(first)}${rest.map((extra) => `<br />${renderInline(extra)}`).join("")}</li>`;
          }
          const done = (task[1] ?? "").toLowerCase() === "x";
          const content = task[2] ?? "";
          const marker = `<span class="md-task-marker${done ? " is-done" : ""}" aria-hidden="true">${done ? "✓" : "○"}</span>`;
          const taskClass = ` class="md-task-item${done ? " is-done" : ""}"`;
          return `<li${taskClass}>${marker}<span class="md-list-item-content">${renderInline(content)}${rest.map((extra) => `<br />${renderInline(extra)}`).join("")}</span></li>`;
        })
        .join("");
      blocks.push(`<${tag}${attribute}>${body}</${tag}>`);
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length) {
      const currentLine = lines[index] ?? "";
      if (!currentLine.trim() || startsBlock(lines, index)) break;
      paragraph.push(currentLine);
      index += 1;
    }
    if (paragraph.length) {
      blocks.push(`<p>${paragraph.map(renderInline).join("<br />")}</p>`);
    } else {
      index += 1;
    }
  }

  return blocks;
}

export function renderMarkdown(source: unknown): string {
  const normalized = String(source === null || source === undefined ? "" : source)
    .replace(/\r\n?/g, "\n")
    .split(TOKEN)
    .join("");
  if (!normalized.trim()) return "";
  return renderBlocks(normalized.split("\n")).join("");
}

export const render = renderMarkdown;
export const PrintOpsMarkdown = { render: renderMarkdown, renderInline, escapeHtml };
