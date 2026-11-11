import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "./index";
import {
  productDescriptions,
  products,
  shops,
  type NewProductRow,
  type ShopRow,
} from "./schema";

const UNIQUE_VIOLATION = "23505";
const NOT_NULL_VIOLATION = "23502";
const INVALID_TEXT_REPRESENTATION = "22P02";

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

function descriptionValues(
  productId: string,
  version: number,
  status: "draft" | "approved" = "draft",
) {
  return {
    productId,
    status,
    version,
    title: "Titlu SEO",
    shortDescription: "Descriere scurtă",
    longDescription: "<p>Descriere</p>",
    bullets: ["Primul", "Al doilea", "Al treilea"],
    metaDescription: "Descriere SEO",
    language: "ro" as const,
    model: "claude-haiku-5-5",
    inputTokens: 100,
    outputTokens: 200,
  };
}

// Drizzle wraps driver errors; the Postgres error with its SQLSTATE code is the cause.
async function expectPgError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ cause: { code } });
}

async function expectUniqueViolation(promise: Promise<unknown>) {
  await expectPgError(promise, UNIQUE_VIOLATION);
}

describe("shops", () => {
  it("default to Romanian descriptions", async () => {
    const shop = await createShop();

    expect(shop.descriptionLanguage).toBe("ro");
  });

  it("reject a description language outside the enum", async () => {
    await expectPgError(
      db.execute(sql`insert into shops (name, description_language) values ('Magazin', 'de')`),
      INVALID_TEXT_REPRESENTATION,
    );
  });
});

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

  it("rejects a duplicate SKU in the same shop", async () => {
    const shop = await createShop();
    await db.insert(products).values({ ...productValues(shop.id, "a"), sku: "SKU-1" });

    await expectUniqueViolation(
      db.insert(products).values({ ...productValues(shop.id, "b"), sku: "SKU-1" }),
    );
  });

  it("allows the same SKU in two shops and any number of products without a SKU", async () => {
    const first = await createShop("Primul magazin");
    const second = await createShop("Al doilea magazin");

    await db.insert(products).values([
      { ...productValues(first.id, "a"), sku: "SKU-1" },
      { ...productValues(second.id, "a"), sku: "SKU-1" },
      { ...productValues(first.id, "b"), sku: null },
      { ...productValues(first.id, "c"), sku: null },
    ]);

    expect(await db.select().from(products)).toHaveLength(4);
  });
});

describe("product_descriptions", () => {
  it("allows at most one approved description per product", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    await db.insert(productDescriptions).values(descriptionValues(product.id, 1, "approved"));

    await expectUniqueViolation(
      db.insert(productDescriptions).values(descriptionValues(product.id, 2, "approved")),
    );

    await db
      .insert(productDescriptions)
      .values([descriptionValues(product.id, 3), descriptionValues(product.id, 4)]);
    const rows = await db
      .select()
      .from(productDescriptions)
      .where(eq(productDescriptions.productId, product.id));
    expect(rows).toHaveLength(3);
  });

  it("rejects a duplicate version for the same product", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const other = await createProduct(shop.id, "farfurie");
    await db.insert(productDescriptions).values(descriptionValues(product.id, 1));

    await expectUniqueViolation(
      db.insert(productDescriptions).values(descriptionValues(product.id, 1)),
    );
    await db.insert(productDescriptions).values(descriptionValues(other.id, 1));
  });

  it("require a language: there is no default", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);

    // Raw SQL: Drizzle's insert type already requires language.
    await expectPgError(
      db.execute(sql`
        insert into product_descriptions
          (product_id, version, title, short_description, long_description, bullets,
           meta_description, model, input_tokens, output_tokens)
        values
          (${product.id}, 1, 'Titlu', 'Scurt', '<p>Lung</p>', array['a', 'b', 'c'],
           'Meta', 'claude-haiku-5-5', 1, 1)
      `),
      NOT_NULL_VIOLATION,
    );
  });

  it("save the language they were generated in", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);

    const [row] = await db
      .insert(productDescriptions)
      .values({ ...descriptionValues(product.id, 1), language: "en" })
      .returning();

    expect(row.language).toBe("en");
  });

  it("are deleted together with their product", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    await db
      .insert(productDescriptions)
      .values([descriptionValues(product.id, 1), descriptionValues(product.id, 2)]);

    await db.delete(products).where(eq(products.id, product.id));

    const rows = await db
      .select()
      .from(productDescriptions)
      .where(eq(productDescriptions.productId, product.id));
    expect(rows).toHaveLength(0);
  });
});
