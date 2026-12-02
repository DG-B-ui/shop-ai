import { describe, expect, it } from "vitest";
import { descriptionOutputSchema } from "@/lib/description-output";
import { buildDescriptionPrompt } from "@/server/prompts/description";
import { fakeDescriptionOutput, productNameFromPrompt } from "./fake-description-output";

describe("fakeDescriptionOutput", () => {
  it.each(["Cană", "Lumânare parfumată din ceară de soia cu fitil din bumbac, set de trei bucăți mari e2e-x1y2z3"])(
    "is a valid description output for %j",
    (name) => {
      for (const call of [1, 2, 37]) {
        expect(descriptionOutputSchema.safeParse(fakeDescriptionOutput(name, call)).success).toBe(true);
      }
    },
  );

  it("names the product and the call, so each regenerate differs", () => {
    const first = fakeDescriptionOutput("Cană ceramică", 1);
    const second = fakeDescriptionOutput("Cană ceramică", 2);

    expect(first.title).toContain("Cană ceramică");
    expect(first.title).toContain("varianta 1");
    expect(second.title).toContain("varianta 2");
    expect(second).not.toEqual(first);
  });

  it("uses comma-below ș/ț, never the cedilla forms", () => {
    const text = JSON.stringify(fakeDescriptionOutput("Cană", 1));

    expect(text).toMatch(/[șț]/);
    expect(text).not.toMatch(/[şţŞŢ]/);
  });
});

describe("productNameFromPrompt", () => {
  it("reads the name from the prompt the service sends", () => {
    const prompt = buildDescriptionPrompt({
      name: "Cană ceramică albastră",
      brand: "Nordic Home",
      category: "Căni",
      tags: ["ceramică"],
      currentDescription: "<p>Cană de 350 ml.</p>",
    });

    expect(productNameFromPrompt(prompt)).toBe("Cană ceramică albastră");
  });

  it("is null for a prompt without a name", () => {
    expect(productNameFromPrompt("Salut")).toBeNull();
  });
});
