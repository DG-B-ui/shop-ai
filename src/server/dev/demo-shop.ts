import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { sanitizeDescriptionHtml } from "@/lib/description-html";
import { db } from "../db/index";
import { productDescriptions, products, shops, type NewProductRow } from "../db/schema";
import { demoFixturesSchema, demoImageUrl, type DemoFixtures, type DemoVersion } from "./demo-fixtures";

// Loads the public read-only demo shop (task 7.5) from its fixtures: one
// transaction that upserts the single demo shop (is_demo, no owner), deletes
// only that shop's products (their versions cascade) and inserts them again.
// Ids and timestamps come from the fixtures, so every run writes the same
// rows and shared demo links never break. Used by scripts/seed-demo.ts.

// Ids are UUIDs derived from a namespaced key, so they can't collide with the
// random ids of other shops.
const ID_NAMESPACE = "casa-livezii";

function uuidFromKey(key: string): string {
  const hash = createHash("sha1").update(key).digest();
  // The layout of an RFC 9562 name-based UUID: version 5, variant 10xx.
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const demoShopId = (): string => uuidFromKey(`${ID_NAMESPACE}:shop`);
export const demoProductId = (handle: string): string => uuidFromKey(`${ID_NAMESPACE}:${handle}`);
export const demoDescriptionId = (handle: string, version: number): string =>
  uuidFromKey(`${ID_NAMESPACE}:${handle}:v${version}`);

// Products are dated before their first description, one minute apart in
// fixture order.
const PRODUCTS_CREATED_AT = Date.parse("2026-11-01T08:00:00.000Z");
const SHOP_CREATED_AT = new Date(PRODUCTS_CREATED_AT);

export interface SeedDemoResult {
  shopId: string;
  products: number;
  versions: number;
}

export async function seedDemoShop(input: DemoFixtures): Promise<SeedDemoResult> {
  // Checked before anything is written; the transaction covers the rest.
  const fixtures = demoFixturesSchema.parse(input);

  return db.transaction(async (tx) => {
    const shopValues = {
      name: fixtures.shop.name,
      descriptionLanguage: fixtures.shop.descriptionLanguage,
      ownerId: null,
      createdAt: SHOP_CREATED_AT,
      updatedAt: SHOP_CREATED_AT,
    };
    // At most one demo shop (partial unique index shops_single_demo): an
    // existing one keeps its id and gets the fixture's values.
    const [shop] = await tx
      .insert(shops)
      .values({ id: demoShopId(), isDemo: true, ...shopValues })
      .onConflictDoUpdate({ target: shops.isDemo, targetWhere: sql`${shops.isDemo}`, set: shopValues })
      .returning({ id: shops.id });

    await tx.delete(products).where(eq(products.shopId, shop.id));

    const productRows: NewProductRow[] = fixtures.products.map((product, index) => {
      const createdAt = new Date(PRODUCTS_CREATED_AT + index * 60_000);
      return {
        id: demoProductId(product.handle),
        shopId: shop.id,
        handle: product.handle,
        name: product.name,
        currentDescription: product.currentDescription,
        brand: product.brand,
        category: product.category,
        tags: product.tags,
        sku: product.sku,
        price: product.price,
        imageUrl: demoImageUrl(product),
        source: "demo",
        shopifyHandle: product.shopifyHandle,
        shopifyTitle: product.shopifyTitle,
        raw: product,
        createdAt,
        updatedAt: createdAt,
      };
    });
    await tx.insert(products).values(productRows);

    const versionRows = fixtures.products.flatMap((product) =>
      (fixtures.descriptions[product.handle] ?? []).map((version) =>
        versionRow(product.handle, version, fixtures.shop.descriptionLanguage),
      ),
    );
    // Parents first: the parent foreign key checks every row as it goes in.
    const ordered = [...versionRows].sort((a, b) => a.version - b.version);
    if (ordered.length > 0) await tx.insert(productDescriptions).values(ordered);

    return { shopId: shop.id, products: productRows.length, versions: versionRows.length };
  });
}

function versionRow(handle: string, version: DemoVersion, language: DemoFixtures["shop"]["descriptionLanguage"]) {
  const createdAt = new Date(version.createdAt);
  return {
    id: demoDescriptionId(handle, version.version),
    productId: demoProductId(handle),
    status: version.status,
    version: version.version,
    title: version.title,
    shortDescription: version.shortDescription,
    longDescription: sanitizeDescriptionHtml(version.longDescription),
    bullets: version.bullets,
    metaDescription: version.metaDescription,
    language,
    source: version.source,
    parentId: version.parentVersion === null ? null : demoDescriptionId(handle, version.parentVersion),
    model: version.model,
    inputTokens: version.inputTokens,
    outputTokens: version.outputTokens,
    photoUsed: false,
    approvedAt: version.status === "approved" ? createdAt : null,
    createdAt,
    updatedAt: createdAt,
  };
}
