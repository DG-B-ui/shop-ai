import { describe, expect, it } from "vitest";
import { toCsv } from "./csv-writer";

describe("toCsv", () => {
  it("quotes every field and separates fields with commas and rows with LF", () => {
    expect(toCsv([["a", "b"], ["c", ""]])).toBe('"a","b"\n"c",""\n');
  });

  it("doubles quotes inside a field", () => {
    expect(toCsv([['Cana "Nord"']])).toBe('"Cana ""Nord"""\n');
  });

  it("keeps commas and line breaks inside a field", () => {
    expect(toCsv([["<p>Unu, doi</p>\n<p>Trei</p>"]])).toBe('"<p>Unu, doi</p>\n<p>Trei</p>"\n');
  });

  it("writes only LF line endings: CRLF and CR inside a field become LF", () => {
    const csv = toCsv([["a\r\nb\rc"], ["d"]]);
    expect(csv).toBe('"a\nb\nc"\n"d"\n');
    expect(csv).not.toContain("\r");
  });

  it("starts with the first field, without a byte order mark", () => {
    expect(toCsv([["Title"]]).charCodeAt(0)).toBe('"'.charCodeAt(0));
  });

  it("keeps Romanian diacritics as UTF-8", () => {
    const bytes = Buffer.from(toCsv([["șțăîâ ȘȚ"]]), "utf8");
    expect(bytes.toString("utf8")).toBe('"șțăîâ ȘȚ"\n');
    // ș is U+0219, two bytes in UTF-8: C8 99.
    expect([...bytes.subarray(1, 3)]).toEqual([0xc8, 0x99]);
  });

  it("writes nothing for no rows", () => {
    expect(toCsv([])).toBe("");
  });
});
