import { count, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../db/index";
import { productDescriptions, products, shops, type ShopRow } from "../db/schema";
import { addDescription, createProduct, createShop } from "../db/test/fixtures";
import { listProducts } from "../services/products";
import { seedSampleDescriptions } from "./sample-descriptions";

async function statusCounts(shopId: string) {
  const result = await listProducts({ shopId, status: "all", page: 1, pageSize: 100, sort: "name" });
  return result.counts;
}

async function descriptionCount(): Promise<number> {
  const [row] = await db.select({ n: count() }).from(productDescriptions);
  return row.n;
}

async function createProducts(shopId: string, n: number) {
  for (let i = 0; i < n; i++) {
    await createProduct(shopId, { handle: `produs-${String(i).padStart(2, "0")}`, name: `Produs ${i}` });
  }
}

describe("seedSampleDescriptions", () => {
  let shop: ShopRow;

  beforeEach(async () => {
    shop = await createShop();
  });

  it("gives a third of the products drafts, a third an approved version, and leaves the rest", async () => {
    await createProducts(shop.id, 9);

    const result = await seedSampleDescriptions(shop.id);

    expect(result).toEqual({ draft: 3, approved: 3, skipped: 0 });
    expect(await statusCounts(shop.id)).toEqual({ all: 9, none: 3, draft: 3, approved: 3 });
  });

  it("gives some drafts two versions and every approved product exactly one approved version", async () => {
    await createProducts(shop.id, 9);
    await seedSampleDescriptions(shop.id);

    const rows = await db
      .select({ productId: productDescriptions.productId, status: productDescriptions.status, version: productDescriptions.version })
      .from(productDescriptions);
    const byProduct = Map.groupBy(rows, (row) => row.productId);

    const drafts = [...byProduct.values()].filter((versions) => versions.every((v) => v.status === "draft"));
    expect(drafts.some((versions) => versions.length === 2)).toBe(true);
    expect(drafts.some((versions) => versions.length === 1)).toBe(true);

    const approved = [...byProduct.values()].filter((versions) => versions.some((v) => v.status === "approved"));
    for (const versions of approved) {
      expect(versions.filter((v) => v.status === "approved")).toHaveLength(1);
    }
  });

  it("marks every sample row as source sample, without a parent", async () => {
    await createProducts(shop.id, 6);
    await seedSampleDescriptions(shop.id);

    const rows = await db
      .select({ source: productDescriptions.source, parentId: productDescriptions.parentId })
      .from(productDescriptions);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.source === "sample" && row.parentId === null)).toBe(true);
  });

  it("writes valid sample content in the shop's description language", async () => {
    await db.update(shops).set({ descriptionLanguage: "en" }).where(eq(shops.id, shop.id));
    await createProducts(shop.id, 3);
    await seedSampleDescriptions(shop.id);

    const rows = await db.select().from(productDescriptions);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.language).toBe("en");
      expect(row.model).toBe("sample");
      expect(row.title.length).toBeLessThanOrEqual(70);
      expect(row.shortDescription.length).toBeLessThanOrEqual(300);
      expect(row.metaDescription.length).toBeLessThanOrEqual(160);
      expect(row.bullets.length).toBeGreaterThanOrEqual(3);
      expect(row.approvedAt === null).toBe(row.status === "draft");
    }
  });

  it("is idempotent: a second run inserts nothing and changes no status", async () => {
    await createProducts(shop.id, 9);
    await seedSampleDescriptions(shop.id);
    const countsAfterFirst = await statusCounts(shop.id);
    const rowsAfterFirst = await descriptionCount();

    const second = await seedSampleDescriptions(shop.id);

    expect(second).toEqual({ draft: 0, approved: 0, skipped: 6 });
    expect(await descriptionCount()).toBe(rowsAfterFirst);
    expect(await statusCounts(shop.id)).toEqual(countsAfterFirst);
  });

  it("skips products that already have a description", async () => {
    await createProducts(shop.id, 3);
    const [first] = await db.select().from(products).where(eq(products.handle, "produs-00"));
    const existing = await addDescription(first.id, 1, "draft", { title: "Generat de Claude" });

    const result = await seedSampleDescriptions(shop.id);

    expect(result.skipped).toBe(1);
    const rows = await db.select().from(productDescriptions).where(eq(productDescriptions.productId, first.id));
    expect(rows).toEqual([existing]);
  });

  it("leaves other shops' products untouched", async () => {
    const other = await createShop("Alt magazin");
    await createProducts(shop.id, 3);
    await createProduct(other.id, { handle: "strain" });

    await seedSampleDescriptions(shop.id);

    expect(await statusCounts(other.id)).toEqual({ all: 1, none: 1, draft: 0, approved: 0 });
  });
});
