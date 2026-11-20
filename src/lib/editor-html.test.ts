import { describe, expect, it } from "vitest";
import { normalizeEditorHtml } from "./editor-html";

describe("normalizeEditorHtml", () => {
  it("unwraps the single paragraph the editor puts inside a list item", () => {
    expect(normalizeEditorHtml("<ul><li><p>Unu</p></li><li><p>Doi</p></li></ul>")).toBe(
      "<ul><li>Unu</li><li>Doi</li></ul>",
    );
  });

  it("keeps the marks inside an unwrapped list item", () => {
    expect(normalizeEditorHtml("<ul><li><p><strong>350 ml</strong> capacitate</p></li></ul>")).toBe(
      "<ul><li><strong>350 ml</strong> capacitate</li></ul>",
    );
  });

  it("leaves a list item with several paragraphs alone", () => {
    const html = "<ul><li><p>Unu</p><p>Doi</p></li></ul>";
    expect(normalizeEditorHtml(html)).toBe(html);
  });

  it("drops empty paragraphs", () => {
    expect(normalizeEditorHtml("<p>Text</p><p></p><h2>Titlu</h2><p></p>")).toBe("<p>Text</p><h2>Titlu</h2>");
  });

  it("leaves generated HTML unchanged", () => {
    const html =
      "<h2>Cană ceramică</h2><p>O cană de <strong>350 ml</strong>.</p><ul><li>Ceramică</li><li><em>Lavabilă</em></li></ul>";
    expect(normalizeEditorHtml(html)).toBe(html);
  });

  it("is idempotent", () => {
    const once = normalizeEditorHtml("<ul><li><p>Unu</p></li></ul><p></p>");
    expect(normalizeEditorHtml(once)).toBe(once);
  });
});
