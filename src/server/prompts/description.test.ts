import { describe, expect, it } from "vitest";
import { ALLOWED_DESCRIPTION_TAGS } from "@/lib/description-html";
import {
  buildDescriptionPrompt,
  DESCRIPTION_SYSTEM_PROMPT,
  DESCRIPTION_SYSTEM_PROMPT_EN,
  descriptionSystemPrompt,
  type DescriptionPromptProduct,
} from "./description";

function product(
  overrides: Partial<DescriptionPromptProduct> = {},
): DescriptionPromptProduct {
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

  it("includes every product fact", () => {
    const prompt = buildDescriptionPrompt(product());

    for (const fact of [
      "Cană ceramică albastră",
      "Atelier Nord",
      "Căni",
      "ceramică",
      "bucătărie",
      "CANA-001",
      "49.90",
      "Blue ceramic mug, 350 ml, dishwasher safe.",
    ]) {
      expect(prompt).toContain(fact);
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
