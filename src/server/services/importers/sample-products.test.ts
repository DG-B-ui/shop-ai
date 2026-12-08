import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProductCsv } from "./csv";

// The sample CSV offered on the import page (public/samples/produse-exemplu.csv,
// task 9): a small, made-up Shopify export a new tester can take through
// import → generate → approve → export. sample-csv.db.test.ts imports it
// through the real import service.

const file = readFileSync(new URL("../../../../public/samples/produse-exemplu.csv", import.meta.url));
const parsed = parseProductCsv(file);
const products = parsed.rows.flatMap((row) => (row.product ? [row.product] : []));
const errors = [...parsed.fileErrors, ...parsed.rows.flatMap((row) => row.errors)];

const demoShop = JSON.parse(
  readFileSync(new URL("../../../../scripts/data/demo-shop/products.json", import.meta.url), "utf8"),
) as { shop: { name: string }; products: { handle: string; shopifyHandle: string; name: string; brand: string }[] };

const textLength = (html: string | null) => (html ?? "").replace(/<[^>]*>/g, "").trim().length;

describe("produse-exemplu.csv", () => {
  it("is UTF-8 without a byte order mark", () => {
    expect([...file.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
  });

  it("imports as a Shopify export with no errors", () => {
    expect(errors).toEqual([]);
    expect(parsed.source).toBe("shopify-csv");
    expect(products.length).toBeGreaterThanOrEqual(5);
    expect(products.length).toBeLessThanOrEqual(10);
  });

  it("has the current Shopify column names, URL handle included", () => {
    expect(parsed.headers).toContain("URL handle");
    expect(parsed.headers).toContain("Title");
    expect(parsed.headers).not.toContain("Handle");
  });

  it("gives every product a unique handle and a Shopify handle and Title, so it can be exported", () => {
    for (const product of products) {
      expect(product.handle).toBeTruthy();
      expect(product.shopifyHandle).toBe(product.handle);
      expect(product.shopifyTitle).toBeTruthy();
    }
    expect(new Set(products.map((p) => p.handle)).size).toBe(products.length);
  });

  it("spans 2–3 categories", () => {
    const categories = new Set(products.map((p) => p.category));
    expect(categories.has(null)).toBe(false);
    expect(categories.size).toBeGreaterThanOrEqual(2);
    expect(categories.size).toBeLessThanOrEqual(3);
  });

  it("writes ș and ț with the comma below, never the cedilla", () => {
    const text = file.toString("utf8");
    expect(text).toMatch(/[șțȘȚ]/);
    expect(text).not.toMatch(/[şţŞŢ]/);
  });

  it("varies the description lengths: one empty, short ones and a long one", () => {
    const lengths = products.map((p) => textLength(p.currentDescription));
    expect(lengths.filter((n) => n === 0)).toHaveLength(1);
    expect(lengths.some((n) => n > 0 && n < 120)).toBe(true);
    expect(lengths.some((n) => n >= 300)).toBe(true);
  });

  it("has a product with variants", () => {
    expect(products.some((p) => p.raw.length >= 2)).toBe(true);
  });

  it("points at no external image host", () => {
    for (const product of products) expect(product.imageUrl).toBeNull();
  });

  it("shares no handle, product name or brand with the Casa Livezii demo shop", () => {
    const demoHandles = new Set(demoShop.products.flatMap((p) => [p.handle, p.shopifyHandle]));
    const demoNames = new Set(demoShop.products.map((p) => p.name));
    const demoBrands = new Set([demoShop.shop.name, ...demoShop.products.map((p) => p.brand)]);
    for (const product of products) {
      expect(demoHandles.has(product.handle)).toBe(false);
      expect(demoNames.has(product.name)).toBe(false);
      expect(demoBrands.has(product.brand ?? "")).toBe(false);
    }
  });
});
