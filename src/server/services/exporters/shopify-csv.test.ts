import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildShopifyCsv,
  SHOPIFY_EXPORT_COLUMNS,
  shopifyDescription,
  toShopifyRow,
  type ShopifyExportItem,
} from "./shopify-csv";

// The header row of Shopify's official sample product CSV (source and date in the file).
const template = JSON.parse(
  readFileSync(new URL("./__fixtures__/shopify-product-template-columns.json", import.meta.url), "utf8"),
) as { columns: string[] };

function item(overrides: Partial<ShopifyExportItem> = {}): ShopifyExportItem {
  return {
    shopifyHandle: "lampa-solara-de-gradina",
    shopifyTitle: "Lampă solară de grădină",
    longDescription: "<p>Lampa se încarcă ziua și luminează aleea seara.</p><h2>Montaj</h2><p>Se fixează în pământ.</p>",
    bullets: ["Panou solar integrat", "Senzor de mișcare", "Țăruș inclus"],
    seoTitle: "Lampă solară de grădină cu senzor",
    metaDescription: "Lampă solară cu senzor de mișcare și țăruș, fără cabluri.",
    ...overrides,
  };
}

function rowOf(overrides: Partial<ShopifyExportItem> = {}) {
  const result = toShopifyRow(item(overrides));
  if (!result.ok) throw new Error(`excluded: ${result.reason}`);
  return Object.fromEntries(SHOPIFY_EXPORT_COLUMNS.map((column, i) => [column, result.row[i]]));
}

describe("SHOPIFY_EXPORT_COLUMNS", () => {
  it("is exactly Title, URL handle, Description, SEO title, SEO description", () => {
    expect(SHOPIFY_EXPORT_COLUMNS).toEqual(["Title", "URL handle", "Description", "SEO title", "SEO description"]);
  });

  it("uses column names from Shopify's official sample, verbatim and in the sample's order", () => {
    const positions = SHOPIFY_EXPORT_COLUMNS.map((column) => template.columns.indexOf(column));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("has no variant-level column, so an import leaves the variants alone", () => {
    const variantColumns = template.columns.slice(template.columns.indexOf("SKU"), template.columns.indexOf("Gift card"));
    expect(variantColumns.length).toBeGreaterThan(0);
    for (const column of variantColumns) expect(SHOPIFY_EXPORT_COLUMNS).not.toContain(column);
  });
});

describe("toShopifyRow", () => {
  it("maps the approved description onto Shopify's columns", () => {
    expect(rowOf()).toMatchObject({
      Title: "Lampă solară de grădină",
      "URL handle": "lampa-solara-de-gradina",
      "SEO title": "Lampă solară de grădină cu senzor",
      "SEO description": "Lampă solară cu senzor de mișcare și țăruș, fără cabluri.",
    });
  });

  it("sends the Title exactly as Shopify has it, spaces included", () => {
    expect(rowOf({ shopifyTitle: "  Lampă solară  " }).Title).toBe("  Lampă solară  ");
  });

  it("excludes a product whose Title starts with a formula character instead of changing the Title", () => {
    for (const start of ["=", "+", "-", "@", "\t", "\r"]) {
      expect(toShopifyRow(item({ shopifyTitle: `${start}Lampă` }))).toEqual({ ok: false, reason: "unsafeTitle" });
    }
  });

  it("excludes a product whose handle doesn't start with a letter or digit", () => {
    expect(toShopifyRow(item({ shopifyHandle: "=cmd" }))).toEqual({ ok: false, reason: "unsafeHandle" });
    expect(toShopifyRow(item({ shopifyHandle: "-lampa" }))).toEqual({ ok: false, reason: "unsafeHandle" });
  });

  it("strips formula characters from the start of the SEO fields", () => {
    const row = rowOf({ seoTitle: "=+ Lampă solară", metaDescription: "@- Lampă fără cabluri" });
    expect(row["SEO title"]).toBe("Lampă solară");
    expect(row["SEO description"]).toBe("Lampă fără cabluri");
  });

  it("always starts the Description with a tag", () => {
    expect(rowOf().Description.startsWith("<")).toBe(true);
  });
});

describe("shopifyDescription", () => {
  it("is the long description followed by the bullets as a list", () => {
    expect(shopifyDescription("<p>Text.</p>", ["Unu", "Doi", "Trei"])).toBe(
      "<p>Text.</p><ul><li>Unu</li><li>Doi</li><li>Trei</li></ul>",
    );
  });

  it("escapes the bullets' text", () => {
    expect(shopifyDescription("<p>Text.</p>", ["Ceai & lămâie <bio>", "Doi", "Trei"])).toContain(
      "<li>Ceai &amp; lămâie &lt;bio&gt;</li>",
    );
  });

  it("sanitizes the long description: only the allowed tags, no attributes", () => {
    expect(
      shopifyDescription('<p onclick="x()">Text</p><script>alert(1)</script><a href="https://x.example">link</a>', ["Unu", "Doi", "Trei"]),
    ).toBe("<p>Text</p>link<ul><li>Unu</li><li>Doi</li><li>Trei</li></ul>");
  });

  it("keeps Romanian diacritics as characters", () => {
    expect(shopifyDescription("<p>Ușor și sigur.</p>", ["Țăruș", "Doi", "Trei"])).toContain("Ușor și sigur");
  });

  it("adds the bullets when the long description has no list (Prompt v2 output)", () => {
    expect(shopifyDescription("<h2>Montaj</h2><p>Text.</p>", ["Unu", "Doi", "Trei"])).toBe(
      "<h2>Montaj</h2><p>Text.</p><ul><li>Unu</li><li>Doi</li><li>Trei</li></ul>",
    );
  });

  it("doesn't add the bullets when the long description already has a list (pre-v2 versions, edits)", () => {
    expect(shopifyDescription("<p>Text.</p><ul><li>Unu</li><li>Doi</li></ul>", ["Unu", "Doi", "Trei"])).toBe(
      "<p>Text.</p><ul><li>Unu</li><li>Doi</li></ul>",
    );
  });

  it("decides on the sanitized long description: a list inside a removed tag doesn't count", () => {
    expect(shopifyDescription("<p>Text.</p><script><ul><li>x</li></ul></script>", ["Unu", "Doi", "Trei"])).toBe(
      "<p>Text.</p><ul><li>Unu</li><li>Doi</li><li>Trei</li></ul>",
    );
  });

  it("adds no list when there are no bullets", () => {
    expect(shopifyDescription("<p>Text.</p>", [])).toBe("<p>Text.</p>");
  });
});

describe("buildShopifyCsv", () => {
  it("writes the header and one row per product, every field quoted, LF line endings", () => {
    const result = toShopifyRow(item());
    if (!result.ok) throw new Error("excluded");

    const csv = buildShopifyCsv([result.row]);

    const [header, row, end] = csv.split("\n");
    expect(header).toBe('"Title","URL handle","Description","SEO title","SEO description"');
    expect(row.startsWith('"Lampă solară de grădină","lampa-solara-de-gradina","<p>')).toBe(true);
    expect(end).toBe("");
    expect(csv).not.toContain("\r");
  });

  it("writes just the header when there is nothing to export", () => {
    expect(buildShopifyCsv([])).toBe('"Title","URL handle","Description","SEO title","SEO description"\n');
  });
});
