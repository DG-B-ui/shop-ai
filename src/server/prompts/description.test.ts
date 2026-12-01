import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALLOWED_DESCRIPTION_TAGS } from "@/lib/description-html";
import {
  buildDescriptionPrompt,
  DESCRIPTION_SYSTEM_PROMPT,
  DESCRIPTION_SYSTEM_PROMPT_EN,
  descriptionSystemPrompt,
  type DescriptionPromptProduct,
} from "./description";

// A product as callers pass it (a full row): it has a SKU and a price, which
// the prompt must leave out.
type TestProduct = DescriptionPromptProduct & { sku: string | null; price: string | null };

function product(overrides: Partial<TestProduct> = {}): TestProduct {
  return {
    name: "Cană ceramică albastră",
    brand: "Atelier Nord",
    category: "Căni",
    tags: ["ceramică", "bucătărie"],
    sku: "CANA-001",
    price: "49.90",
    currentDescription: "Blue ceramic mug, 350 ml, dishwasher safe.",
    ...overrides,
  };
}

describe("DESCRIPTION_SYSTEM_PROMPT", () => {
  it("lists every allowed HTML tag", () => {
    for (const tag of ALLOWED_DESCRIPTION_TAGS) {
      expect(DESCRIPTION_SYSTEM_PROMPT).toContain(`<${tag}>`);
    }
  });

  it("states the diacritics rule and the length limits", () => {
    expect(DESCRIPTION_SYSTEM_PROMPT).toContain("ș");
    expect(DESCRIPTION_SYSTEM_PROMPT).toContain("ț");
    expect(DESCRIPTION_SYSTEM_PROMPT).toContain("160");
    expect(DESCRIPTION_SYSTEM_PROMPT).toContain("70");
  });

  it("uses only comma-below diacritics itself", () => {
    expect(DESCRIPTION_SYSTEM_PROMPT).not.toMatch(/[şţŞŢ]/);
  });
});

describe("DESCRIPTION_SYSTEM_PROMPT_EN", () => {
  it("asks for English descriptions", () => {
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).toMatch(/in English/);
  });

  it("lists every allowed HTML tag", () => {
    for (const tag of ALLOWED_DESCRIPTION_TAGS) {
      expect(DESCRIPTION_SYSTEM_PROMPT_EN).toContain(`<${tag}>`);
    }
  });

  it("states the same length limits as the Romanian prompt", () => {
    for (const limit of ["70", "160", "300", "120–250", "3", "6"]) {
      expect(DESCRIPTION_SYSTEM_PROMPT_EN).toContain(limit);
      expect(DESCRIPTION_SYSTEM_PROMPT).toContain(limit);
    }
  });

  it("allows only the facts provided", () => {
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).toMatch(/only the facts/i);
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).toMatch(/never invent/i);
  });

  it("has no Romanian diacritics rule", () => {
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).not.toMatch(/U\+02(19|1B|18|1A)|U\+01(5F|63)/);
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).not.toMatch(/[șțşţȘȚŞŢ]/);
  });

  it("translates generic Romanian product words but keeps brands, models and codes", () => {
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).toMatch(/may be in Romanian/);
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).toMatch(
      /translate generic product words and categories into English/,
    );
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).toMatch(
      /keep brand names, model names and codes exactly as given/,
    );
  });
});

describe("descriptionSystemPrompt", () => {
  it("returns the unchanged Romanian prompt for ro", () => {
    expect(descriptionSystemPrompt("ro")).toBe(DESCRIPTION_SYSTEM_PROMPT);
  });

  it("returns the English prompt for en", () => {
    expect(descriptionSystemPrompt("en")).toBe(DESCRIPTION_SYSTEM_PROMPT_EN);
    expect(DESCRIPTION_SYSTEM_PROMPT_EN).not.toBe(DESCRIPTION_SYSTEM_PROMPT);
  });
});

describe("buildDescriptionPrompt", () => {
  it("defaults to the Romanian lead sentence", () => {
    expect(buildDescriptionPrompt(product())).toBe(buildDescriptionPrompt(product(), "ro"));
    expect(buildDescriptionPrompt(product(), "ro")).toMatch(
      /^Scrie descrierea pentru produsul de mai jos\./,
    );
  });

  it("uses an English lead sentence and the same facts for en", () => {
    const ro = buildDescriptionPrompt(product(), "ro");
    const en = buildDescriptionPrompt(product(), "en");

    expect(en).toMatch(/^Write the description for the product below\./);
    const factsBlock = (prompt: string) => prompt.slice(prompt.indexOf("<product>"));
    expect(factsBlock(en)).toBe(factsBlock(ro));
  });

  it("includes every product fact the description may use", () => {
    const prompt = buildDescriptionPrompt(product());

    for (const fact of [
      "Cană ceramică albastră",
      "Atelier Nord",
      "Căni",
      "ceramică",
      "bucătărie",
      "Blue ceramic mug, 350 ml, dishwasher safe.",
    ]) {
      expect(prompt).toContain(fact);
    }
  });

  it("never sends the SKU or the price to the model (task 6b)", () => {
    for (const language of ["ro", "en"] as const) {
      const prompt = buildDescriptionPrompt(product(), language);
      expect(prompt).not.toContain("CANA-001");
      expect(prompt).not.toContain("49.90");
      expect(prompt).not.toMatch(/<sku>|<price>/);
    }
  });

  it("omits empty fields", () => {
    const prompt = buildDescriptionPrompt(
      product({
        brand: null,
        category: "",
        tags: [],
        sku: null,
        price: null,
        currentDescription: "   ",
      }),
    );

    expect(prompt).toContain("Cană ceramică albastră");
    for (const tag of ["brand", "category", "tags", "sku", "price", "current_description"]) {
      expect(prompt).not.toContain(`<${tag}>`);
    }
  });
});

// Prompt v2 (task 6b): one rule per problem seen in the v1 measurement, in
// both prompts (docs/measurements/prompt-v1.md).
describe("Prompt v2 rules", () => {
  const RO = DESCRIPTION_SYSTEM_PROMPT;
  const EN = DESCRIPTION_SYSTEM_PROMPT_EN;

  it.each([
    ["1: no price or SKU", /prețul, moneda[\s\S]*codul produsului sau SKU-ul/i, /price, currency[\s\S]*product code or SKU/i],
    ["2: no talk about the data", /„din descriere reiese”[\s\S]*„face parte din categoria/, /"the description says"[\s\S]*"part of the … category"/],
    ["3: no shop voice", /Vocea magazinului: mulțumiri/, /The shop's voice: thanks/],
    ["4: no invented instructions", /Instrucțiuni de folosire, aplicare, îngrijire, păstrare/, /Instructions for use, application, care, storage/],
    ["4: nothing inferred from the name", /Nu deduce detalii din numele produsului/, /Don't infer details from the product name/],
    ["6: no category in the title", /fără categorie și fără separatoare/, /no category and no separators/],
    ["8: no lists in the long description", /Nu folosi liste \(<ul>, <li>\)/, /Don't use lists \(<ul>, <li>\)/],
    ["9: the name only where it belongs", /nu în shortDescription și nu în bullets/, /not in shortDescription and not in bullets/],
    // Tuning round 2 (docs/measurements/prompt-v2-round1.md):
    ["2: say nothing about missing data", /dacă un detaliu lipsește, nu-l pomeni/, /if a detail is missing, leave it out/],
    ["3/4: never send the reader elsewhere", /Nu trimite cititorul nicăieri/, /Don't send the reader anywhere/],
    ["6: an example title without a separator", /„Rucsac de drumeție Trekko, 30 l”/, /"Trekko hiking backpack, 30 l"/],
  ])("states rule %s in Romanian and English", (_label, ro, en) => {
    expect(RO).toMatch(ro);
    expect(EN).toMatch(en);
  });

  it("5: addresses the reader with tu in Romanian, never dumneavoastră", () => {
    expect(RO).toMatch(/Te adresezi cititorului cu „tu”/);
    expect(RO).toMatch(/Nu folosi niciodată „dumneavoastră”, „vă”/);
    expect(EN).toMatch(/Address the reader as "you"/);
    expect(EN).not.toMatch(/dumneavoastră|„tu”/);
  });

  it("7: gives the Romanian grammar rules (article at the start, agreement)", () => {
    expect(RO).toMatch(/La începutul propoziției, substantivul are articol/);
    // Round 2: the product name opening a sentence needs it too.
    expect(RO).toMatch(/inclusiv când propoziția începe cu numele produsului/);
    expect(RO).toMatch(/acordul și cazul/);
  });

  // A section heading is a line ending in ":" that isn't a rule ("- …").
  const HEADING = /^([^\s-][^\n]*):$/gm;

  it("keeps the two prompts mirrored: the same sections in the same order", () => {
    const headings = (prompt: string) => [...prompt.matchAll(HEADING)].map((match) => match[1]);
    expect(headings(RO)).toEqual(["Fapte", "Ce nu apare niciodată în text", "Ton și adresare", "Limbă", "Nume și cuvinte cheie", "Câmpuri"]);
    expect(headings(EN)).toEqual(["Facts", "Never in the text", "Tone and address", "Language", "Name and keywords", "Fields"]);
  });

  it("has the same number of rules in each mirrored section", () => {
    const rules = (prompt: string) =>
      prompt
        .split(HEADING)
        // split with a capture group alternates [text, heading, text, …]: keep the section bodies.
        .filter((_, i) => i > 0 && i % 2 === 0)
        .map((section) => section.split("\n").filter((line) => line.startsWith("- ")).length);
    const [ro, en] = [rules(RO), rules(EN)];
    // Language differs on purpose: the ș/ț rule and the grammar rules are Romanian only.
    const LANGUAGE = 3;
    expect(ro.filter((_, i) => i !== LANGUAGE)).toEqual(en.filter((_, i) => i !== LANGUAGE));
  });

  it("uses no measured or holdout product as an example", () => {
    for (const prompt of [RO, EN]) {
      expect(prompt).not.toMatch(/gălbenele|papagal|bambus|eucalipt|câini|pisici|calendula|parrot|bamboo|eucalyptus|dog bed|cat food/i);
    }
  });
});

// Task 5: rules for the product photo, appended only when a photo is sent.
describe("photo rules", () => {
  const RO = descriptionSystemPrompt("ro", { photo: true });
  const EN = descriptionSystemPrompt("en", { photo: true });
  const HEADING = /^([^\s-][^\n]*):$/gm;
  const lastSection = (prompt: string) => prompt.split(HEADING).at(-1) ?? "";
  const rules = (section: string) => section.split("\n").filter((line) => line.startsWith("- "));

  it("leaves both prompts unchanged without a photo", () => {
    expect(descriptionSystemPrompt("ro", { photo: false })).toBe(DESCRIPTION_SYSTEM_PROMPT);
    expect(descriptionSystemPrompt("en", { photo: false })).toBe(DESCRIPTION_SYSTEM_PROMPT_EN);
    expect(descriptionSystemPrompt("ro")).not.toMatch(/Fotografie:/);
    expect(descriptionSystemPrompt("en")).not.toMatch(/^Photo:$/m);
  });

  it("appends a mirrored photo section after the existing ones", () => {
    expect(RO.startsWith(DESCRIPTION_SYSTEM_PROMPT)).toBe(true);
    expect(EN.startsWith(DESCRIPTION_SYSTEM_PROMPT_EN)).toBe(true);
    expect([...RO.matchAll(HEADING)].at(-1)?.[1]).toBe("Fotografie");
    expect([...EN.matchAll(HEADING)].at(-1)?.[1]).toBe("Photo");
    expect(rules(lastSection(RO)).length).toBeGreaterThanOrEqual(5);
    expect(rules(lastSection(RO))).toHaveLength(rules(lastSection(EN)).length);
  });

  it.each([
    ["only what is clearly visible", /doar ce se vede clar/i, /only what is clearly visible/i],
    ["the data wins", /datele au prioritate/i, /the data wins/i],
    ["never inferred from the photo", /marca[\s\S]*materialul[\s\S]*dimensiunile[\s\S]*ingredientele/i, /brand[\s\S]*material[\s\S]*dimensions[\s\S]*ingredients/i],
    ["no copied label text", /textul de pe etichetă sau ambalaj/i, /text from labels or packaging/i],
    ["ignore background and staging", /fundalul/i, /background/i],
    ["no talk about the photo", /„în imagine se vede”[\s\S]*„după cum se vede în fotografie”/, /"as shown in the photo"[\s\S]*"the image shows"/],
  ])("states the rule %s in Romanian and English", (_label, ro, en) => {
    expect(lastSection(RO)).toMatch(ro);
    expect(lastSection(EN)).toMatch(en);
  });

  it("uses only comma-below diacritics in the Romanian photo rules", () => {
    expect(RO).not.toMatch(/[şţŞŢ]/);
  });

  it("says in the user message that the photo is attached, only when it is", () => {
    expect(buildDescriptionPrompt(product(), "ro", { photo: true })).toMatch(
      /^Scrie descrierea pentru produsul de mai jos\. Fotografia produsului este atașată\./,
    );
    expect(buildDescriptionPrompt(product(), "en", { photo: true })).toMatch(
      /^Write the description for the product below\. The product photo is attached\./,
    );
    expect(buildDescriptionPrompt(product(), "ro", { photo: false })).toBe(buildDescriptionPrompt(product(), "ro"));
  });

  it("uses no vision fixture product as an example", () => {
    const fixtures = JSON.parse(
      readFileSync(path.resolve("scripts/data/vision-fixtures/fixtures.json"), "utf8"),
    ) as { products: Array<{ product: { name: string } }> };
    expect(fixtures.products.length).toBeGreaterThanOrEqual(3);
    for (const { product: fixture } of fixtures.products) {
      for (const prompt of [RO, EN]) expect(prompt).not.toContain(fixture.name);
    }
  });
});
