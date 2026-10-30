import { describe, expect, it } from "vitest";
import { ALLOWED_DESCRIPTION_TAGS } from "@/lib/description-html";
import {
  buildDescriptionPrompt,
  DESCRIPTION_SYSTEM_PROMPT,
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

describe("buildDescriptionPrompt", () => {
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
