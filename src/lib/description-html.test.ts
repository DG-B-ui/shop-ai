import { describe, expect, it } from "vitest";
import {
  ALLOWED_DESCRIPTION_TAGS,
  hasDescriptionText,
  sanitizeDescriptionHtml,
} from "./description-html";

describe("ALLOWED_DESCRIPTION_TAGS", () => {
  it("is exactly p, h2, h3, ul, li, strong, em", () => {
    expect([...ALLOWED_DESCRIPTION_TAGS].sort()).toEqual(
      ["em", "h2", "h3", "li", "p", "strong", "ul"],
    );
  });
});

describe("sanitizeDescriptionHtml", () => {
  it("keeps the allowed tags unchanged", () => {
    const html =
      "<h2>Cană ceramică</h2><p>Un text cu <strong>accent</strong> și <em>stil</em>.</p>" +
      "<h3>Detalii</h3><ul><li>Capacitate 350 ml</li><li>Lavabilă</li></ul>";

    expect(sanitizeDescriptionHtml(html)).toBe(html);
  });

  it("removes script and style elements together with their content", () => {
    const html =
      "<p>Text</p><script>alert('x')</script><style>p { color: red; }</style>";

    expect(sanitizeDescriptionHtml(html)).toBe("<p>Text</p>");
  });

  it("strips disallowed tags but keeps their text", () => {
    const html =
      '<h1>Titlu</h1><div><span>Primul</span> <a href="https://example.com">link</a></div>' +
      '<p>Poză<img src="x.jpg" alt="cană" /></p><table><tr><td>Celulă</td></tr></table>';

    const result = sanitizeDescriptionHtml(html);

    expect(result).not.toMatch(/<(h1|div|span|a|img|table|tr|td)\b/);
    for (const text of ["Titlu", "Primul", "link", "Poză", "Celulă"]) {
      expect(result).toContain(text);
    }
  });

  it("removes every attribute from allowed tags", () => {
    const html =
      '<p class="lead" style="color:red" onclick="alert(1)">Text</p>' +
      '<ul id="lista"><li data-x="1">Unu</li></ul>';

    expect(sanitizeDescriptionHtml(html)).toBe(
      "<p>Text</p><ul><li>Unu</li></ul>",
    );
  });

  it("preserves Romanian diacritics", () => {
    const html = "<p>Ușoară, rezistentă și ținută în mână.</p>";

    expect(sanitizeDescriptionHtml(html)).toBe(html);
  });
});

describe("hasDescriptionText", () => {
  it("is true when any visible text remains", () => {
    expect(hasDescriptionText("<p>Text</p>")).toBe(true);
    expect(hasDescriptionText("<ul><li><strong>a</strong></li></ul>")).toBe(true);
  });

  it("is false for tags with only whitespace or non-breaking spaces", () => {
    expect(hasDescriptionText("")).toBe(false);
    expect(hasDescriptionText("<p></p><h2> </h2>")).toBe(false);
    expect(hasDescriptionText("<p>&nbsp;</p><p> &nbsp;&nbsp; </p>")).toBe(false);
  });
});
