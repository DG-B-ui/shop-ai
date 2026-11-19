import { describe, expect, it } from "vitest";
import { htmlToPlainText } from "./description-text";

describe("htmlToPlainText", () => {
  it("turns paragraphs and headings into blocks separated by a blank line", () => {
    expect(htmlToPlainText("<h2>Material</h2><p>Ceramică <strong>glazurată</strong>.</p><p>Doi.</p>")).toBe(
      "Material\n\nCeramică glazurată.\n\nDoi.",
    );
  });

  it("turns list items into bullet lines", () => {
    expect(htmlToPlainText("<p>Avantaje:</p><ul><li>Unu</li><li><em>Doi</em></li></ul>")).toBe(
      "Avantaje:\n\n• Unu\n• Doi",
    );
  });

  it("drops nested inline tags and their attributes", () => {
    expect(htmlToPlainText('<p><span class="x"><a href="/y">Cană</a> <b>nouă</b></span></p>')).toBe("Cană nouă");
  });

  it("handles <br> as a line break", () => {
    expect(htmlToPlainText("<p>Unu<br>Doi<br/>Trei</p>")).toBe("Unu\nDoi\nTrei");
  });

  it("drops a tag that is still being written at the end", () => {
    expect(htmlToPlainText("<p>Cană din ceramică</p><p>Se poa")).toBe("Cană din ceramică\n\nSe poa");
    expect(htmlToPlainText("<p>Cană <stro")).toBe("Cană");
    expect(htmlToPlainText("<p>Cană</p><")).toBe("Cană");
  });

  it("decodes the basic entities", () => {
    expect(htmlToPlainText("<p>Tom &amp; Jerry &lt;3 &quot;da&quot; l&#39;eau&nbsp;x &#x219;</p>")).toBe(
      "Tom & Jerry <3 \"da\" l'eau x ș",
    );
  });

  it("collapses source whitespace inside HTML", () => {
    expect(htmlToPlainText("<p>\n  Cană\n  albastră\n</p>\n\n<p>Doi</p>")).toBe("Cană albastră\n\nDoi");
  });

  it("leaves plain text (no tags) as it is, line breaks included", () => {
    expect(htmlToPlainText("Cană albastră.\nSe spală ușor.")).toBe("Cană albastră.\nSe spală ușor.");
    expect(htmlToPlainText("Preț < 50 lei")).toBe("Preț < 50 lei");
  });

  it("returns an empty string for empty input", () => {
    expect(htmlToPlainText("")).toBe("");
    expect(htmlToPlainText("<p></p>")).toBe("");
  });
});
