import { eq, sql } from "drizzle-orm";
import { sanitizeDescriptionHtml } from "@/lib/description-html";
import { db } from "../db/index";
import { productDescriptions, products, shops, type NewProductRow } from "../db/schema";
import { demoDescriptionId, demoProductId, demoShopId } from "./demo-ids";
import { demoFixturesSchema, demoImageUrl, type DemoFixtures, type DemoVersion } from "./demo-fixtures";

// Loads the public read-only demo shop (task 7.5) from its fixtures: one
// transaction that upserts the single demo shop (is_demo, no owner), deletes
// only that shop's products (their versions cascade) and inserts them again.
// Ids and timestamps come from the fixtures, so every run writes the same
// rows and shared demo links never break. Used by scripts/seed-demo.ts.

export { demoDescriptionId, demoProductId, demoShopId };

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
