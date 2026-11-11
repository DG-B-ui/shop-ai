import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generateSeedCsv } from "../../../../scripts/generate-seed-csv";
import { parseProductCsv } from "./csv";
import type { Product } from "./types";

// The seed CSV (scripts/data/seed-products.csv) must import cleanly through the
// CSV importer and keep the mix of descriptions described in docs/PRD.md §10.

const file = readFileSync(new URL("../../../../scripts/data/seed-products.csv", import.meta.url));
const csv = file.toString("utf8");
const parsed = parseProductCsv(file);
const products = parsed.rows.flatMap((row) => (row.product ? [row.product] : []));
const errors = [...parsed.fileErrors, ...parsed.rows.flatMap((row) => row.errors)];

type DescriptionKind = "english" | "poorRomanian" | "empty" | "goodRomanian";

const ENGLISH = /\b(the|with|and|for|your)\b/i;
const DIACRITICS = /[ăâîșțĂÂÎȘȚ]/;

function descriptionKind(product: Product): DescriptionKind {
  const text = product.currentDescription;
  if (!text) return "empty";
  if (ENGLISH.test(text)) return "english";
  if (DIACRITICS.test(text)) return "goodRomanian";
  return "poorRomanian";
}

function variantRows(product: Product) {
  return product.raw.filter((row) => row["Variant Price"]?.trim());
}

function imageOnlyRows(product: Product) {
  return product.raw.filter((row) => !row["Variant Price"]?.trim() && row["Image Src"]?.trim());
}

describe("seed-products.csv", () => {
  it("imports as a Shopify export with no errors", () => {
    expect(errors).toEqual([]);
    expect(parsed.source).toBe("shopify-csv");
    expect(products.length).toBeGreaterThanOrEqual(190);
    expect(products.length).toBeLessThanOrEqual(210);
  });

  it("matches the output of scripts/generate-seed-csv.ts", () => {
    expect(csv).toBe(generateSeedCsv());
  });

  it("mixes English, poor Romanian, empty and good Romanian descriptions", () => {
    const counts: Record<DescriptionKind, number> = {
      english: 0,
      poorRomanian: 0,
      empty: 0,
      goodRomanian: 0,
    };
    for (const product of products) counts[descriptionKind(product)]++;

    const share = (kind: DescriptionKind) => counts[kind] / products.length;
    expect(share("english")).toBeCloseTo(0.4, 1);
    expect(share("poorRomanian")).toBeCloseTo(0.3, 1);
    expect(share("empty")).toBeCloseTo(0.2, 1);
    expect(share("goodRomanian")).toBeCloseTo(0.1, 1);
  });

  it("has about 30 products with 2–4 variants and some with extra image rows", () => {
    const withVariants = products.filter((p) => variantRows(p).length >= 2);
    expect(withVariants.length).toBeGreaterThanOrEqual(25);
    expect(withVariants.length).toBeLessThanOrEqual(35);
    for (const product of withVariants) {
      expect(variantRows(product).length).toBeLessThanOrEqual(4);
    }

    const withExtraImages = products.filter((p) => imageOnlyRows(p).length > 0);
    expect(withExtraImages.length).toBeGreaterThanOrEqual(10);
  });

  it("never uses a size or colour to tell products apart; those are variants", () => {
    const measurement = /\b\d+([.,]\d+)?\s?(ml|l|cm|m|kg|g)\b/i;
    const colour =
      /(?<!\p{L})(alb|albă|albe|negru|neagră|gri|roșu|roșie|albastru|albastră|verde|bej|bleumarin|galben|galbenă|roz|bordo|crem)(?!\p{L})/iu;
    for (const product of products) {
      expect(product.name).not.toMatch(measurement);
      expect(product.name).not.toMatch(colour);
    }
  });

  it("gives every product its own description", () => {
    const descriptions = products.flatMap((p) => (p.currentDescription ? [p.currentDescription] : []));
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });

  it("gives every product a price in lei and a placeholder image keyed by handle", () => {
    for (const product of products) {
      expect(Number(product.price)).toBeGreaterThan(0);
      expect(product.imageUrl).toBe(`https://picsum.photos/seed/${product.handle}/800/800`);
    }
  });
});
