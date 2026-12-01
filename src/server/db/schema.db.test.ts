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
const FOREIGN_KEY_VIOLATION = "23503";
const CHECK_VIOLATION = "23514";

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

describe("product_descriptions versions (review)", () => {
  type Insert = Partial<typeof productDescriptions.$inferInsert> & { productId: string; version: number };

  async function insert(values: Insert) {
    const [row] = await db
      .insert(productDescriptions)
      .values({ ...descriptionValues(values.productId, values.version), ...values })
      .returning();
    return row;
  }

  it("default to source generated, without a parent", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);

    const row = await insert({ productId: product.id, version: 1 });

    expect(row.source).toBe("generated");
    expect(row.parentId).toBeNull();
  });

  it("store an edited version with its parent and without model or tokens", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const parent = await insert({ productId: product.id, version: 1 });

    const edited = await insert({
      productId: product.id,
      version: 2,
      source: "edited",
      parentId: parent.id,
      model: null,
      inputTokens: null,
      outputTokens: null,
    });

    expect(edited).toMatchObject({ source: "edited", parentId: parent.id, model: null, inputTokens: null });
  });

  it("reject an edited version without a parent", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);

    await expectPgError(insert({ productId: product.id, version: 1, source: "edited" }), CHECK_VIOLATION);
  });

  it("reject a parent on a generated or sample version", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const parent = await insert({ productId: product.id, version: 1 });

    await expectPgError(insert({ productId: product.id, version: 2, parentId: parent.id }), CHECK_VIOLATION);
    await expectPgError(
      insert({ productId: product.id, version: 2, source: "sample", parentId: parent.id }),
      CHECK_VIOLATION,
    );
  });

  it("reject a parent that belongs to another product", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const other = await createProduct(shop.id, "farfurie");
    const otherVersion = await insert({ productId: other.id, version: 1 });

    await expectPgError(
      insert({ productId: product.id, version: 1, source: "edited", parentId: otherVersion.id }),
      FOREIGN_KEY_VIOLATION,
    );
  });

  it("require model and token usage on generated versions", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);

    await expectPgError(insert({ productId: product.id, version: 1, model: null }), CHECK_VIOLATION);
    await expectPgError(insert({ productId: product.id, version: 1, inputTokens: null }), CHECK_VIOLATION);
    await expectPgError(insert({ productId: product.id, version: 1, outputTokens: null }), CHECK_VIOLATION);
  });

  it("reject a source outside the enum", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);

    await expectPgError(
      db.execute(sql`
        insert into product_descriptions
          (product_id, version, title, short_description, long_description, bullets,
           meta_description, language, model, input_tokens, output_tokens, source)
        values
          (${product.id}, 1, 'Titlu', 'Scurt', '<p>Lung</p>', array['a', 'b', 'c'],
           'Meta', 'ro', 'claude-haiku-5-5', 1, 1, 'imported')
      `),
      INVALID_TEXT_REPRESENTATION,
    );
  });

  it("are deleted with their product even when edited versions point at parents", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const parent = await insert({ productId: product.id, version: 1 });
    await insert({ productId: product.id, version: 2, source: "edited", parentId: parent.id, model: null });

    await db.delete(products).where(eq(products.id, product.id));

    expect(
      await db.select().from(productDescriptions).where(eq(productDescriptions.productId, product.id)),
    ).toHaveLength(0);
  });
});

// Task 5, migration 0010: additive, so code deployed before it keeps inserting.
describe("photo input columns", () => {
  it("default an attempt inserted without them to photo off, with no details", async () => {
    const rows = await db.execute<Record<string, unknown>>(
      sql`insert into generation_attempts (model) values ('claude-haiku-5-5')
          returning photo_status, photo_url, photo_error, photo_width, photo_height, photo_bytes, photo_tokens`,
    );
    expect([...rows][0]).toEqual({
      photo_status: "off",
      photo_url: null,
      photo_error: null,
      photo_width: null,
      photo_height: null,
      photo_bytes: null,
      photo_tokens: null,
    });
  });

  it("reject a photo status outside the enum", async () => {
    await expectPgError(
      db.execute(sql`insert into generation_attempts (model, photo_status) values ('m', 'maybe')`),
      INVALID_TEXT_REPRESENTATION,
    );
  });

  it("default a description inserted without photo_used to false", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const rows = await db.execute<{ photo_used: boolean }>(
      sql`insert into product_descriptions
            (product_id, version, title, short_description, long_description, bullets, meta_description, language, model, input_tokens, output_tokens)
          values (${product.id}, 1, 't', 's', '<p>l</p>', array['a','b','c'], 'm', 'ro', 'claude-haiku-5-5', 1, 1)
          returning photo_used`,
    );
    expect([...rows][0]).toEqual({ photo_used: false });
  });

  it("store photo_used on a generated version", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const [row] = await db
      .insert(productDescriptions)
      .values({ ...descriptionValues(product.id, 1), photoUsed: true })
      .returning();
    expect(row.photoUsed).toBe(true);
  });
});
