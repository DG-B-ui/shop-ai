import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { DESCRIPTION_LIMITS } from "@/lib/description-limits";
import {
  DEMO_FIXTURES_DIR,
  DEMO_IMAGES_DIR,
  demoImageUrl,
  loadDemoFixtures,
  parseDemoFixtures,
  type DemoFixtures,
} from "./demo-fixtures";

// The committed demo shop data (scripts/data/demo-shop/, task 7.5), checked as
// it is on disk: the seed refuses anything these tests would reject.

const fixtures: DemoFixtures = loadDemoFixtures();
const { shop, products, descriptions } = fixtures;

const CEDILLA = /[ŞşŢţ]/; // Ş ş Ţ ţ; Romanian uses Ș ș Ț ț (comma below)

const versionsOf = (handle: string) => descriptions[handle] ?? [];
const stateCount = (state: string) => products.filter((product) => product.demoState === state).length;

describe("demo fixtures: products.json", () => {
  it("is the Casa Livezii shop in Romanian", () => {
    expect(shop).toEqual({ name: "Casa Livezii", descriptionLanguage: "ro" });
  });

  it("has 20 products, 4 in each of 5 categories", () => {
    expect(products).toHaveLength(20);
    const perCategory = new Map<string, number>();
    for (const product of products) perCategory.set(product.category, (perCategory.get(product.category) ?? 0) + 1);
    expect(Object.fromEntries(perCategory)).toEqual({
      Bucătărie: 4,
      Cămară: 4,
      "Cosmetice naturale": 4,
      "Casă și decor": 4,
      Accesorii: 4,
    });
  });

  it.each([
    ["handle", (p: DemoFixtures["products"][number]) => p.handle],
    ["sku", (p: DemoFixtures["products"][number]) => p.sku],
    ["shopifyHandle", (p: DemoFixtures["products"][number]) => p.shopifyHandle],
  ])("has unique %s values", (_field, value) => {
    const values = products.map(value);
    expect(new Set(values).size).toBe(values.length);
  });

  it("gives every product a Shopify handle and Title that the export accepts", () => {
    for (const product of products) {
      expect(product.shopifyHandle, product.handle).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(product.shopifyTitle.trim(), product.handle).not.toBe("");
      expect(product.shopifyTitle, product.handle).not.toMatch(/^[=+\-@]/);
    }
  });

  it("gives every product a price, a SKU and a brand", () => {
    for (const product of products) {
      expect(product.price, product.handle).toMatch(/^\d+\.\d{2}$/);
      expect(product.sku, product.handle).toMatch(/^CL-[A-Z]{3}-\d{3}$/);
      expect(product.brand.trim(), product.handle).not.toBe("");
    }
  });

  it("serves every photo from public/demo/products/<handle>.jpg", () => {
    for (const product of products) {
      expect(product.image.file, product.handle).toBe(`${product.handle}.jpg`);
      expect(demoImageUrl(product), product.handle).toBe(`/demo/products/${product.handle}.jpg`);
    }
  });

  it("records the source, author and a CC0 / public domain license of every photo", () => {
    for (const { handle, image } of products) {
      expect(image.sourceUrl, handle).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(image.author.trim(), handle).not.toBe("");
      expect(["CC0", "Public domain"], handle).toContain(image.license);
    }
  });

  it("has every photo on disk, a JPEG at most 1200 px on the long side", async () => {
    for (const { handle, image } of products) {
      const path = join(DEMO_IMAGES_DIR, image.file);
      expect(existsSync(path), path).toBe(true);
      const meta = await sharp(path).metadata();
      expect(meta.format, handle).toBe("jpeg");
      expect(Math.max(meta.width ?? 0, meta.height ?? 0), handle).toBeLessThanOrEqual(1200);
      expect(meta.exif, `${handle} keeps EXIF metadata`).toBeUndefined();
    }
  });
});

describe("demo fixtures: Romanian diacritics", () => {
  it.each(["products.json", "descriptions.json"])("%s has no ş/ţ with cedilla", (file) => {
    const text = readFileSync(join(DEMO_FIXTURES_DIR, file), "utf8");
    const line = text.split("\n").findIndex((row) => CEDILLA.test(row));
    expect(line, `${file}:${line + 1}`).toBe(-1);
  });

  it("rejects a fixture with a cedilla, whatever the field", () => {
    const raw = JSON.parse(readFileSync(join(DEMO_FIXTURES_DIR, "products.json"), "utf8"));
    raw.products[0].name = "Cană pictată, ţesută";
    const result = parseDemoFixtures(raw, { products: {} });
    expect(result.success).toBe(false);
  });
});

describe("demo fixtures: descriptions.json", () => {
  it("has descriptions only for products of the shop", () => {
    const handles = new Set(products.map((product) => product.handle));
    for (const handle of Object.keys(descriptions)) expect(handles.has(handle), handle).toBe(true);
  });

  it("numbers every product's versions 1, 2, 3… with at most one approved", () => {
    for (const { handle } of products) {
      const versions = versionsOf(handle);
      expect(versions.map((v) => v.version), handle).toEqual(versions.map((_, index) => index + 1));
      expect(versions.filter((v) => v.status === "approved").length, handle).toBeLessThanOrEqual(1);
    }
  });

  it("links every edited version to an earlier version of the same product, with no model", () => {
    for (const { handle } of products) {
      for (const version of versionsOf(handle)) {
        if (version.source === "edited") {
          expect(version.parentVersion, handle).not.toBeNull();
          expect(version.parentVersion!, handle).toBeLessThan(version.version);
          expect(version.model, handle).toBeNull();
        } else {
          expect(version.parentVersion, handle).toBeNull();
          expect(version.model, handle).toMatch(/^claude-haiku-5-5/);
        }
      }
    }
  });

  it("matches each product's demoState and version count", () => {
    for (const { handle, demoState, versions: count } of products) {
      const versions = versionsOf(handle);
      expect(versions.length, handle).toBe(count);
      const approved = versions.find((v) => v.status === "approved")?.version ?? null;
      const latest = versions.at(-1);
      switch (demoState) {
        case "none":
          expect(versions, handle).toEqual([]);
          break;
        case "draft":
          expect(approved, handle).toBeNull();
          expect(versions.every((v) => v.source === "generated"), handle).toBe(true);
          break;
        case "approved":
          expect(approved, handle).toBe(latest?.version);
          expect(versions.every((v) => v.source === "generated"), handle).toBe(true);
          break;
        case "approvedNewDraft":
          expect(approved, handle).toBe(1);
          expect(latest?.status, handle).toBe("draft");
          expect(versions.length, handle).toBeGreaterThanOrEqual(2);
          break;
        case "edited":
          expect(latest?.source, handle).toBe("edited");
          expect(latest?.parentVersion, handle).toBe(versions.length - 1);
          break;
      }
    }
  });

  it("covers every state the demo shows", () => {
    expect(stateCount("approved")).toBeGreaterThanOrEqual(7);
    expect(stateCount("draft")).toBeGreaterThanOrEqual(5);
    expect(stateCount("edited")).toBe(3);
    expect(stateCount("approvedNewDraft")).toBe(1);
    expect(stateCount("none")).toBeGreaterThanOrEqual(2);
    expect(stateCount("none")).toBeLessThanOrEqual(3);
    const multi = products.filter((p) => (p.demoState === "approved" || p.demoState === "draft") && p.versions >= 2);
    expect(multi.length).toBeGreaterThanOrEqual(3);
    expect(multi.some((p) => p.versions === 3)).toBe(true);
  });

  it("keeps every version within the generation limits", () => {
    for (const { handle } of products) {
      for (const version of versionsOf(handle)) {
        expect(version.title.length, handle).toBeLessThanOrEqual(DESCRIPTION_LIMITS.title);
        expect(version.shortDescription.length, handle).toBeLessThanOrEqual(DESCRIPTION_LIMITS.shortDescription);
        expect(version.metaDescription.length, handle).toBeLessThanOrEqual(DESCRIPTION_LIMITS.metaDescription);
        expect(version.bullets.length, handle).toBeGreaterThanOrEqual(DESCRIPTION_LIMITS.bullets.min);
        expect(version.bullets.length, handle).toBeLessThanOrEqual(DESCRIPTION_LIMITS.bullets.max);
      }
    }
  });

  it("dates every version in order, after the previous one", () => {
    for (const { handle } of products) {
      const dates = versionsOf(handle).map((v) => Date.parse(v.createdAt));
      expect(dates.every((date) => !Number.isNaN(date)), handle).toBe(true);
      expect([...dates].sort((a, b) => a - b), handle).toEqual(dates);
    }
  });
});
