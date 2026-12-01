import { describe, expect, it } from "vitest";
import type { DescriptionOutput } from "@/lib/description-output";
import { checkDescription, type CheckFacts, type CheckId } from "./description-checks";

const FACTS: CheckFacts = {
  name: "Lampă solară de grădină",
  category: "Iluminat exterior",
  sku: "GRD-0135",
  price: "63.90",
};

// A description that follows every rule.
function clean(overrides: Partial<DescriptionOutput> = {}): DescriptionOutput {
  return {
    title: "Lampă solară de grădină cu senzor de mișcare",
    shortDescription: "Lampa se încarcă ziua de la soare și se aprinde singură seara, fără cabluri.",
    longDescription:
      "<p>Lampa solară de grădină se încarcă în timpul zilei și luminează aleea când se întunecă.</p>" +
      "<h2>Montaj simplu</h2><p>O fixezi în pământ cu țărușul inclus; nu are nevoie de cabluri.</p>",
    bullets: ["Panou solar integrat", "Senzor de mișcare", "Țăruș pentru montaj inclus"],
    metaDescription: "Lampă solară de grădină cu senzor de mișcare, fără cabluri, cu țăruș pentru montaj.",
    ...overrides,
  };
}

const ids = (output: DescriptionOutput, facts = FACTS, language: "ro" | "en" = "ro") =>
  [...new Set(checkDescription(output, facts, language).map((flag) => flag.id))].sort();

const only = (id: CheckId) => [id];

describe("checkDescription", () => {
  // Task 5: talk about the photo instead of the product.
  describe("photo mentions (photoMention)", () => {
    it.each([
      ["ro", { shortDescription: "În imagine se vede o lampă cu panou solar." }],
      ["ro", { longDescription: "<p>După cum se vede în fotografie, lampa are un țăruș.</p>" }],
      ["ro", { bullets: ["Panou solar integrat", "Fotografia arată un senzor", "Țăruș inclus"] }],
      ["ro", { metaDescription: "Lampă solară, ca în poză, cu senzor de mișcare." }],
      ["en", { shortDescription: "As shown in the photo, the lamp has a stake." }],
      ["en", { longDescription: "<p>The image shows a solar panel on top.</p>" }],
      ["en", { metaDescription: "Solar garden lamp (pictured) with a motion sensor." }],
      // The vision measurement (docs/measurements/vision.md): any of these
      // words as a whole word, also without a "shows" or "as seen" around it.
      ["ro", { longDescription: "<p>Pentru că fotografia nu oferă dimensiuni exacte, alege locul cu grijă.</p>" }],
      ["ro", { shortDescription: "Detaliile din fotografie arată un panou solar." }],
      ["ro", { bullets: ["Panou solar integrat", "Imaginea redă un țăruș", "Senzor de mișcare"] }],
      ["ro", { shortDescription: "Lampa are o imagine curată, modernă, potrivită pe alee." }],
      ["en", { shortDescription: "The photo has a stake at the bottom." }],
      ["en", { shortDescription: "A lamp with a clean, modern image for your path." }],
    ] satisfies Array<["ro" | "en", Partial<DescriptionOutput>]>)("flags a %s mention", (language, overrides) => {
      expect(ids(clean(overrides), FACTS, language)).toEqual(only("photoMention"));
    });

    it("doesn't flag longer words that start with the same letters", () => {
      expect(ids(clean({ shortDescription: "Un design imaginativ, cu o lumină de fotograf." }))).toEqual([]);
      expect(ids(clean({ shortDescription: "Lampa lasă loc imaginației tale în grădină." }))).toEqual([]);
      expect(
        ids(clean({ shortDescription: "Photography-ready light with photographic imagery." }), FACTS, "en"),
      ).toEqual([]);
    });

    it("uses each language's words only", () => {
      // "imagine" is a Romanian noun but an ordinary English verb.
      expect(ids(clean({ shortDescription: "Imagine your path lit all night." }), FACTS, "en")).toEqual([]);
      // "photo" is not a Romanian word.
      expect(ids(clean({ shortDescription: "Lampa are un senzor photo integrat." }))).toEqual([]);
    });
  });

  // Phrases match whole words only, never inside a longer word (the vision
  // measurement flagged "retur" inside "șireturi" in every sneaker output).
  describe("whole-word matching of phrases", () => {
    it("doesn't flag shop filler inside a longer word", () => {
      expect(ids(clean({ shortDescription: "Pantofi sport cu șireturi albe și talpă groasă." }))).toEqual([]);
      expect(ids(clean({ shortDescription: "Lampa are un design garantat modern." }))).toEqual([]);
    });

    it.each([
      "Retur gratuit în 30 de zile.",
      "Returul este gratuit.",
      "Livrarea durează două zile.",
      "Livrare rapidă în toată țara.",
      "Garanția este de doi ani.",
      "Produsul este în stoc.",
    ])("still flags the filler word itself and its common forms: %s", (text) => {
      expect(ids(clean({ shortDescription: text }))).toEqual(only("shopFiller"));
    });

    it("doesn't flag a source phrase inside a longer word", () => {
      expect(ids(clean({ shortDescription: "Lampa este descrisă cu grijă, datele primitești nu contează." }))).not.toContain(
        "sourceMention",
      );
    });
  });

  it("flags nothing in a description that follows the rules", () => {
    expect(checkDescription(clean(), FACTS, "ro")).toEqual([]);
  });

  describe("price and SKU (problem 1)", () => {
    it.each([
      ["the SKU", { bullets: ["Panou solar integrat", "Cod produs GRD-0135", "Senzor"] }],
      ["the SKU in lower case", { shortDescription: "Modelul grd-0135 se încarcă de la soare." }],
      ["the price with a dot", { metaDescription: "Lampă solară la doar 63.90." }],
      ["the price with a comma", { longDescription: "<p>Costă 63,90 și se încarcă de la soare.</p>" }],
      ["an amount in lei", { shortDescription: "Se încarcă ziua, la un preț de 59 lei." }],
      ["an amount in RON", { metaDescription: "Lampă solară, 120 RON." }],
    ])("flags %s", (_label, overrides) => {
      expect(ids(clean(overrides))).toEqual(only("priceOrSku"));
    });

    it("doesn't flag other numbers or a SKU-like part of a longer word", () => {
      expect(ids(clean({ shortDescription: "Autonomie de 8 ore, 2 moduri de lumină." }))).toEqual([]);
      // "grad" is only ever part of "grădină".
      expect(ids(clean(), { ...FACTS, sku: "GRAD" })).toEqual([]);
    });
  });

  it("flags mentions of the source data (problem 2)", () => {
    expect(ids(clean({ shortDescription: "Din descrierea produsului reținem că se încarcă de la soare." }))).toEqual(
      only("sourceMention"),
    );
    expect(ids(clean({ longDescription: "<p>The lamp is described as weatherproof.</p>" }), FACTS, "en")).toEqual(
      only("sourceMention"),
    );
  });

  it("flags shop filler (problem 3)", () => {
    expect(ids(clean({ metaDescription: "Vă mulțumim că ați ales lampa noastră." }))).toContain("shopFiller");
    expect(ids(clean({ longDescription: "<p>Pentru întrebări, contactează-ne oricând.</p>" }))).toEqual(
      only("shopFiller"),
    );
    expect(ids(clean({ shortDescription: "Thank you for choosing our lamp." }), FACTS, "en")).toEqual(
      only("shopFiller"),
    );
  });

  it("flags pointers to instructions or the label (problem 4 hint)", () => {
    expect(
      ids(clean({ longDescription: "<p>Pentru îngrijire, verifică instrucțiunile producătorului.</p>" })),
    ).toEqual(only("instructionHint"));
    expect(ids(clean({ shortDescription: "Check the label before use." }), FACTS, "en")).toEqual(
      only("instructionHint"),
    );
  });

  describe("form of address (problem 5, Romanian only)", () => {
    it("flags the formal form", () => {
      expect(ids(clean({ shortDescription: "Lampa vă luminează aleea fără cabluri." }))).toEqual(only("addressForm"));
      expect(ids(clean({ shortDescription: "Puteți monta lampa în câteva minute." }))).toEqual(only("addressForm"));
    });

    it("doesn't take the future tense (va fi) for the formal vă", () => {
      expect(ids(clean({ shortDescription: "Aleea va fi luminată toată noaptea." }))).toEqual([]);
    });

    it("doesn't check English", () => {
      expect(ids(clean({ shortDescription: "You can mount it in minutes." }), FACTS, "en")).toEqual([]);
    });
  });

  describe("category in the title (problem 6)", () => {
    it("flags the category in the title", () => {
      expect(ids(clean({ title: "Lampă solară de grădină – Iluminat exterior" }))).toEqual(only("categoryInTitle"));
      expect(ids(clean({ title: "Lampă solară cu senzor | Iluminat Exterior" }))).toEqual(only("categoryInTitle"));
    });

    it("flags a separator in the title", () => {
      expect(ids(clean({ title: "Lampă solară de grădină | Natura" }))).toEqual(only("categoryInTitle"));
    });
  });

  describe("bullets repeated in the long description (problem 8)", () => {
    it("flags a list in the long description", () => {
      expect(
        ids(clean({ longDescription: "<p>Lampa se încarcă ziua.</p><ul><li>Fără cabluri</li><li>Rezistă la ploaie</li></ul>" })),
      ).toEqual(only("bulletsRepeated"));
    });

    it("flags a key-features heading", () => {
      expect(ids(clean({ longDescription: "<p>Lampa se încarcă ziua.</p><h2>Caracteristici principale</h2><p>Rezistă la ploaie.</p>" }))).toEqual(
        only("bulletsRepeated"),
      );
      expect(ids(clean({ longDescription: "<p>It charges by day.</p><h3>Key features</h3><p>Weatherproof.</p>" }), FACTS, "en")).toEqual(
        only("bulletsRepeated"),
      );
    });

    it("flags a bullet's text repeated in the long description", () => {
      expect(ids(clean({ longDescription: "<p>Are un țăruș pentru montaj inclus în cutie.</p>" }))).toEqual(
        only("bulletsRepeated"),
      );
    });
  });

  describe("product name repeated (problem 9)", () => {
    it("flags the name in a bullet", () => {
      expect(ids(clean({ bullets: ["Lampă solară de grădină rezistentă", "Senzor de mișcare", "Țăruș"] }))).toEqual(
        only("nameRepeated"),
      );
    });

    it("flags the name more than once in the long description", () => {
      expect(
        ids(clean({ longDescription: "<p>Lampa solară de grădină se încarcă ziua.</p><p>Lampa solară de grădină luminează noaptea.</p>" })),
      ).toEqual(only("nameRepeated"));
    });

    it("flags the name in more than 3 fields", () => {
      expect(ids(clean({ shortDescription: "Lampa solară de grădină se încarcă ziua de la soare." }))).toEqual(
        only("nameRepeated"),
      );
    });

    it("matches the name without regard to case or diacritics", () => {
      // The same text is also in the long description, so it's a repeated bullet too.
      expect(ids(clean({ bullets: ["LAMPA SOLARA DE GRADINA", "Senzor de mișcare", "Țăruș"] }))).toContain(
        "nameRepeated",
      );
    });
  });

  describe("phrases seen in the v1 baseline", () => {
    it("flags a mention of the existing description (problem 2)", () => {
      expect(ids(clean({ longDescription: "<p>Descrierea existentă menționează un senzor.</p>" }))).toEqual(
        only("sourceMention"),
      );
    });

    it("flags the shop recommending (problem 3)", () => {
      expect(ids(clean({ longDescription: "<p>Pentru o viață lungă, recomandăm ștergerea panoului.</p>" }))).toEqual(
        only("shopFiller"),
      );
    });

    it.each([
      ["a usage section", "<h2>Mod de utilizare</h2><p>Se fixează în pământ.</p>"],
      ["an application instruction", "<p>Aplică o cantitate mică pe panou.</p>"],
      ["a pointer to the packaging", "<p>Detaliile sunt pe ambalaj; consultă ambalajul.</p>"],
      ["the manufacturer's specifications", "<p>Verifică specificațiile furnizate de producător.</p>"],
    ])("flags %s (problem 4 hint)", (_label, longDescription) => {
      expect(ids(clean({ longDescription }))).toEqual(only("instructionHint"));
    });

    it.each([["Aplicați"], ["Descoperiți"], ["simțiți"], ["Repetați"]])(
      "flags the formal verb form %s (problem 5)",
      (verb) => {
        expect(ids(clean({ shortDescription: `${verb} lumina caldă a lămpii.` }))).toEqual(only("addressForm"));
      },
    );

    it("doesn't take nouns in -ăți or the participle aflați for the formal form (v2 holdout false positives)", () => {
      expect(ids(clean({ longDescription: "<p>Lampa are proprietăți și calități utile pentru puii aflați afară.</p>" }))).toEqual([]);
    });

    it("doesn't take plural nouns ending in -ți for the formal form", () => {
      expect(ids(clean({ shortDescription: "Lampa le place și bărbaților, și băieților; frații o montează ușor." }))).toEqual([]);
      expect(ids(clean({ shortDescription: "Potrivită pentru bărbați, frați și prieteni." }))).toEqual([]);
    });
  });

  it("flags cedilla diacritics (ş, ţ) without changing anything", () => {
    const output = clean({ shortDescription: "Lampa se încarcă uşor şi luminează aleea." });
    expect(ids(output)).toEqual(only("cedilla"));
    expect(output.shortDescription).toContain("ş");
  });

  it("says which field each flag is in", () => {
    const flags = checkDescription(clean({ bullets: ["Panou", "Cod GRD-0135", "Senzor"] }), FACTS, "ro");
    expect(flags).toEqual([expect.objectContaining({ id: "priceOrSku", field: "bullets", problem: 1 })]);
  });
});
