import { describe, expect, it } from "vitest";
import { parsePartialJson } from "./partial-json";

const full = JSON.stringify({
  title: 'Cană "albă" 350 ml',
  shortDescription: "Săpun cu ș și ț",
  longDescription: "<h2>Cană</h2><p>Text</p>",
  bullets: ["Unu", "Doi", "Trei"],
  metaDescription: "Meta",
});

describe("parsePartialJson", () => {
  it("parses a complete object exactly like JSON.parse", () => {
    expect(parsePartialJson(full)).toEqual(JSON.parse(full));
  });

  it("returns every prefix as an object or undefined, never throwing", () => {
    for (let i = 0; i <= full.length; i++) {
      const value = parsePartialJson(full.slice(0, i));
      expect(value === undefined || (typeof value === "object" && value !== null)).toBe(true);
    }
  });

  it("returns undefined for empty or whitespace input", () => {
    expect(parsePartialJson("")).toBeUndefined();
    expect(parsePartialJson("  \n")).toBeUndefined();
  });

  it("returns undefined for text that is not JSON", () => {
    expect(parsePartialJson("Iată descrierea: nu este JSON")).toBeUndefined();
  });

  it("returns an empty object while the first key is being written", () => {
    expect(parsePartialJson("{")).toEqual({});
    expect(parsePartialJson('{"tit')).toEqual({});
    expect(parsePartialJson('{"title"')).toEqual({});
    expect(parsePartialJson('{"title":')).toEqual({});
  });

  it("keeps a string value that is still being written", () => {
    expect(parsePartialJson('{"title":"')).toEqual({ title: "" });
    expect(parsePartialJson('{"title":"Cană alb')).toEqual({ title: "Cană alb" });
  });

  it("decodes escapes and drops an escape that is cut off", () => {
    expect(parsePartialJson('{"title":"Cană \\"al')).toEqual({ title: 'Cană "al' });
    expect(parsePartialJson('{"title":"Cană \\')).toEqual({ title: "Cană " });
    expect(parsePartialJson('{"title":"S\\u021')).toEqual({ title: "S" });
    expect(parsePartialJson('{"title":"S\\u0219a')).toEqual({ title: "Sșa" });
    expect(parsePartialJson('{"t":"a\\nb\\t\\/\\\\"}')).toEqual({ t: "a\nb\t/\\" });
  });

  it("keeps complete fields when the next key is cut off", () => {
    expect(parsePartialJson('{"title":"A","shortDesc')).toEqual({ title: "A" });
  });

  it("keeps the bullets written so far, including the one being written", () => {
    expect(parsePartialJson('{"bullets":[')).toEqual({ bullets: [] });
    expect(parsePartialJson('{"bullets":["Unu","Do')).toEqual({ bullets: ["Unu", "Do"] });
    expect(parsePartialJson('{"bullets":["Unu",')).toEqual({ bullets: ["Unu"] });
  });

  it("drops numbers and literals that may still be growing", () => {
    expect(parsePartialJson('{"n":12')).toEqual({});
    expect(parsePartialJson('{"n":12,')).toEqual({ n: 12 });
    expect(parsePartialJson('{"b":tr')).toEqual({});
    expect(parsePartialJson('{"b":true,"c":null}')).toEqual({ b: true, c: null });
  });

  it("returns undefined when the text breaks JSON syntax", () => {
    expect(parsePartialJson('{"title" "A"}')).toBeUndefined();
    expect(parsePartialJson('{"title":"A"}x')).toBeUndefined();
  });
});
