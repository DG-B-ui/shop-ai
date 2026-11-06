import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db/index";
import { productDescriptions, products, shops, type ShopRow } from "../db/schema";
import type { Product } from "./importers/types";
import { upsertImportedProducts } from "./products";

async function createShop(name = "Magazin de test"): Promise<ShopRow> {
  const [shop] = await db.insert(shops).values({ name }).returning();
  return shop;
}

function product(handle: string, overrides: Partial<Product> = {}): Product {
  return {
    handle,
    name: `Produs ${handle}`,
    currentDescription: "<p>Descriere inițială.</p>",
    brand: "Atelier Nord",
    category: "Căni",
    tags: ["ceramică", "bucătărie"],
    sku: `SKU-${handle}`,
    price: "49.90",
    imageUrl: `https://cdn.example.com/${handle}.jpg`,
    source: "shopify-csv",
    raw: [{ Handle: handle, Title: `Produs ${handle}` }],
    ...overrides,
  };
}

async function productsOf(shopId: string) {
  return db
    .select()
    .from(products)
    .where(eq(products.shopId, shopId))
    .orderBy(asc(products.handle));
}

function descriptionValues(productId: string, status: "draft" | "approved") {
  return {
    productId,
    status,
    version: status === "approved" ? 1 : 2,
    title: `Titlu ${status}`,
    shortDescription: `Descriere scurtă ${status}`,
    longDescription: `<p>Descriere ${status}</p>`,
    bullets: [`Primul ${status}`, `Al doilea ${status}`, `Al treilea ${status}`],
    metaDescription: `Descriere SEO ${status}`,
    language: "ro" as const,
    model: "claude-haiku-5-5",
    inputTokens: 100,
    outputTokens: 200,
    approvedAt: status === "approved" ? new Date() : null,
  };
}

describe("upsertImportedProducts", () => {
  it("inserts every product on the first import", async () => {
    const shop = await createShop();

    const result = await upsertImportedProducts(shop.id, [
      product("cana-ceramica"),
      product("farfurie-adanca", { price: "60.50", tags: [] }),
    ]);

    expect(result).toEqual({ inserted: 2, updated: 0 });
    const rows = await productsOf(shop.id);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      handle: "cana-ceramica",
      name: "Produs cana-ceramica",
      currentDescription: "<p>Descriere inițială.</p>",
      brand: "Atelier Nord",
      category: "Căni",
      tags: ["ceramică", "bucătărie"],
      sku: "SKU-cana-ceramica",
      price: "49.90",
      imageUrl: "https://cdn.example.com/cana-ceramica.jpg",
      source: "shopify-csv",
      raw: [{ Handle: "cana-ceramica", Title: "Produs cana-ceramica" }],
    });
    expect(rows[1]).toMatchObject({ handle: "farfurie-adanca", price: "60.50", tags: [] });
  });

  it("updates instead of duplicating when the same import runs again", async () => {
    const shop = await createShop();
    const batch = [product("cana-ceramica"), product("farfurie-adanca")];
    await upsertImportedProducts(shop.id, batch);
    const before = await productsOf(shop.id);

    const result = await upsertImportedProducts(shop.id, batch);

    expect(result).toEqual({ inserted: 0, updated: 2 });
    const after = await productsOf(shop.id);
    expect(after.map((row) => row.id)).toEqual(before.map((row) => row.id));
  });

  it("counts new and existing handles separately and keeps products missing from the file", async () => {
    const shop = await createShop();
    await upsertImportedProducts(shop.id, [product("a"), product("b")]);

    const result = await upsertImportedProducts(shop.id, [product("b"), product("c")]);

    expect(result).toEqual({ inserted: 1, updated: 1 });
    const rows = await productsOf(shop.id);
    expect(rows.map((row) => row.handle)).toEqual(["a", "b", "c"]);
  });

  it("updates the imported fields and keeps id and createdAt", async () => {
    const shop = await createShop();
    await upsertImportedProducts(shop.id, [product("cana-ceramica")]);
    const [before] = await productsOf(shop.id);

    await upsertImportedProducts(shop.id, [
      product("cana-ceramica", {
        name: "Cană din ceramică 350 ml",
        currentDescription: null,
        brand: null,
        tags: ["cadou"],
        price: "54.90",
        imageUrl: "https://cdn.example.com/cana-noua.jpg",
        raw: [{ Handle: "cana-ceramica", Title: "Cană din ceramică 350 ml" }],
      }),
    ]);

    const [after] = await productsOf(shop.id);
    expect(after).toMatchObject({
      id: before.id,
      name: "Cană din ceramică 350 ml",
      currentDescription: null,
      brand: null,
      category: "Căni",
      tags: ["cadou"],
      price: "54.90",
      imageUrl: "https://cdn.example.com/cana-noua.jpg",
      raw: [{ Handle: "cana-ceramica", Title: "Cană din ceramică 350 ml" }],
    });
    expect(after.createdAt).toEqual(before.createdAt);
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it("leaves the same handle in another shop untouched", async () => {
    const first = await createShop("Primul magazin");
    const second = await createShop("Al doilea magazin");
    await upsertImportedProducts(first.id, [product("cana-ceramica")]);
    await upsertImportedProducts(second.id, [product("cana-ceramica")]);
    const [secondBefore] = await productsOf(second.id);

    const result = await upsertImportedProducts(first.id, [
      product("cana-ceramica", { name: "Nume schimbat", price: "99.00" }),
    ]);

    expect(result).toEqual({ inserted: 0, updated: 1 });
    const [secondAfter] = await productsOf(second.id);
    expect(secondAfter).toEqual(secondBefore);
  });

  it("keeps a product's descriptions when it is imported again", async () => {
    const shop = await createShop();
    await upsertImportedProducts(shop.id, [product("cana-ceramica")]);
    const [row] = await productsOf(shop.id);
    await db
      .insert(productDescriptions)
      .values([descriptionValues(row.id, "approved"), descriptionValues(row.id, "draft")]);
    const before = await db
      .select()
      .from(productDescriptions)
      .where(eq(productDescriptions.productId, row.id))
      .orderBy(asc(productDescriptions.status));

    await upsertImportedProducts(shop.id, [product("cana-ceramica", { name: "Nume nou" })]);

    const after = await db
      .select()
      .from(productDescriptions)
      .where(eq(productDescriptions.productId, row.id))
      .orderBy(asc(productDescriptions.status));
    expect(after).toEqual(before);
    expect(after.map((g) => g.status).sort()).toEqual(["approved", "draft"]);
  });

  it("does nothing for an empty list", async () => {
    const shop = await createShop();

    const result = await upsertImportedProducts(shop.id, []);

    expect(result).toEqual({ inserted: 0, updated: 0 });
    expect(await productsOf(shop.id)).toHaveLength(0);
  });

  it("rejects duplicate handles in one call and writes nothing", async () => {
    const shop = await createShop();

    await expect(
      upsertImportedProducts(shop.id, [product("a"), product("b"), product("a")]),
    ).rejects.toThrow(/duplicate handle "a"/i);

    expect(await productsOf(shop.id)).toHaveLength(0);
  });
});
