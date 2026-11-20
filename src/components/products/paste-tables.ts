// Pasted tables (e.g. a supplier's spec sheet) have no place in a description:
// the editor has no table nodes and would run every cell's text together. This
// turns each table row into one paragraph, its non-empty cells' text joined
// with " – ", before the editor parses the pasted HTML. Browser only
// (DOMParser); used as the editor's transformPastedHTML.

const CELL_SEPARATOR = " – ";

const cellText = (cell: Element) => (cell.textContent ?? "").replace(/\s+/g, " ").trim();

export function tablesToParagraphs(html: string): string {
  if (!/<table\b/i.test(html)) return html;

  const document = new DOMParser().parseFromString(html, "text/html");
  // Innermost tables first, so a nested table is flattened before its parent.
  const tables = [...document.querySelectorAll("table")].reverse();
  for (const table of tables) {
    const paragraphs = [...table.querySelectorAll(":scope > tr, :scope > * > tr")].flatMap((row) => {
      const cells = [...row.children].filter((cell) => cell.matches("td, th")).map(cellText).filter(Boolean);
      if (cells.length === 0) return [];
      const paragraph = document.createElement("p");
      paragraph.textContent = cells.join(CELL_SEPARATOR);
      return [paragraph];
    });
    table.replaceWith(...paragraphs);
  }
  return document.body.innerHTML;
}
