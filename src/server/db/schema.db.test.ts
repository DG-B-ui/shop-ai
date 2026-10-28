import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "./index";
import {
  generations,
  products,
  shops,
  type NewProductRow,
  type ShopRow,
} from "./schema";

const UNIQUE_VIOLATION = "23505";

async function createShop(name = "Magazin de test"): Promise<ShopRow> {
  const [shop] = await db.insert(shops).values({ name }).returning();
  return shop;
}

function productValues(shopId: string, handle: string): NewProductRow {
  return {
    shopId,
    handle,
    name: "Cană ceramică",
    source: "shopify-csv",
    raw: { Handle: handle },
  };
}

async function createProduct(shopId: string, handle = "cana-ceramica") {
  const [product] = await db
    .insert(products)
    .values(productValues(shopId, handle))
    .returning();
  return product;
}

function generationValues(
  productId: string,
  status: "draft" | "approved" = "draft",
) {
  return {
    productId,
    status,
    descriptionHtml: "<p>Descriere</p>",
    seoTitle: "Titlu SEO",
    seoDescription: "Descriere SEO",
    model: "claude-haiku-5-5",
    inputTokens: 100,
    outputTokens: 200,
  };
}

// Drizzle wraps driver errors; the Postgres error with its SQLSTATE code is the cause.
async function expectUniqueViolation(promise: Promise<unknown>) {
  await expect(promise).rejects.toMatchObject({
    cause: { code: UNIQUE_VIOLATION },
  });
}

describe("products", () => {
  it("rejects a duplicate handle in the same shop", async () => {
    const shop = await createShop();
    await createProduct(shop.id, "cana-ceramica");

    await expectUniqueViolation(createProduct(shop.id, "cana-ceramica"));
  });

  it("allows the same handle in two different shops", async () => {
    const first = await createShop("Primul magazin");
    const second = await createShop("Al doilea magazin");

    await createProduct(first.id, "cana-ceramica");
    await createProduct(second.id, "cana-ceramica");

    const rows = await db
      .select()
      .from(products)
      .where(eq(products.handle, "cana-ceramica"));
    expect(rows).toHaveLength(2);
  });
});

describe("generations", () => {
  it("allows at most one approved generation per product", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    await db.insert(generations).values(generationValues(product.id, "approved"));

    await expectUniqueViolation(
      db.insert(generations).values(generationValues(product.id, "approved")),
    );

    await db
      .insert(generations)
      .values([generationValues(product.id), generationValues(product.id)]);
    const rows = await db
      .select()
      .from(generations)
      .where(eq(generations.productId, product.id));
    expect(rows).toHaveLength(3);
  });

  it("are deleted together with their product", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    await db
      .insert(generations)
      .values([generationValues(product.id), generationValues(product.id)]);

    await db.delete(products).where(eq(products.id, product.id));

    const rows = await db
      .select()
      .from(generations)
      .where(eq(generations.productId, product.id));
    expect(rows).toHaveLength(0);
  });
});
