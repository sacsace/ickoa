/** The editor places the caret in the marked table after insertHTML. */
export function blankTableHtml(rows: number, columns: number, header: boolean) {
  const headings = '<th scope="col"><br></th>'.repeat(columns);
  const row = `<tr>${"<td><br></td>".repeat(columns)}</tr>`;
  const first = header ? `<tr>${headings}</tr>` : "";
  return `<table class="editor-table" data-editor-insert><tbody>${first}${row.repeat(header ? rows - 1 : rows)}</tbody></table>`;
}

/** Spreadsheets sometimes provide only tab-separated text on the clipboard. */
export function tabularTextHtml(text: string) {
  if (!text.includes("\t")) return "";
  const rows = text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
  if (rows.length < 2 || !rows.every((row) => row.includes("\t"))) return "";
  const body = rows.map((row) => {
    const cells = row.split("\t").map((value) => {
      const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      return `<td>${escaped || "<br>"}</td>`;
    });
    return `<tr>${cells.join("")}</tr>`;
  });
  return `<table class="editor-table"><tbody>${body.join("")}</tbody></table>`;
}

export function moveTableCaret(editor: HTMLElement, backwards: boolean) {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  if (!node || !editor.contains(node)) return false;
  const cell = (node instanceof Element ? node : node.parentElement)?.closest("td,th");
  const table = cell?.closest("table");
  if (!cell || !table || !editor.contains(table)) return false;
  const cells = Array.from(table.rows).flatMap((row) => Array.from(row.cells));
  const index = cells.findIndex((item) => item === cell);
  const target = cells[index + (backwards ? -1 : 1)];
  if (target) {
    selection.collapse(target, 0);
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }
  if (!backwards && table.nextElementSibling?.matches("p,div")) {
    selection.collapse(table.nextElementSibling, 0);
    return true;
  }
  return false;
}
