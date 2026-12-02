import { and, asc, eq, ne } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../db/index";
import { generationAttempts, productDescriptions, products, shops, type ShopRow } from "../db/schema";
import { addDescription, createProduct, createShop, createUser } from "../db/test/fixtures";
import { approveVersion, saveEditedVersion, unapproveVersion } from "../services/description-review";
import { generateDescription, startDescriptionGeneration } from "../services/descriptions";
import { confirmImport, previewImport } from "../services/csv-import";
import { DemoShopReadOnlyError } from "../services/shop-errors";
import { getDemoShop, updateDescriptionLanguage } from "../services/shops";
import type { DemoFixtures } from "./demo-fixtures";
import { demoDescriptionId, demoProductId, seedDemoShop } from "./demo-shop";

// The public demo shop (task 7.5): every write service refuses it and writes
// nothing; the schema allows one unowned demo shop; the seed replaces only
// that shop's data and is identical on every run.

// Claude is never called: a call would fail the test.
const { stream } = vi.hoisted(() => ({
  stream: vi.fn(() => {
    throw new Error("Claude must not be called for the demo shop");
  }),
}));
vi.mock("@anthropic-ai/sdk", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@anthropic-ai/sdk")>()),
  default: class FakeAnthropic {
    messages = { stream, create: stream };
  },
}));

const CSV = Buffer.from("Handle,Title,Variant SKU,Variant Price\ncana-noua,Cană nouă,NEW-1,10\n");

function version(n: number, overrides: Partial<DemoFixtures["descriptions"][string][number]> = {}) {
  return {
    version: n,
    status: "draft" as const,
    source: "generated" as const,
    parentVersion: null,
    title: `Titlu ${n}`,
    shortDescription: "Descriere scurtă.",
    longDescription: "<h2>Despre</h2><p>Text lung, țesut.</p>",
    bullets: ["Unu", "Doi", "Trei"],
    metaDescription: "Meta.",
    model: "claude-haiku-5-5",
    inputTokens: 900,
    outputTokens: 700,
    createdAt: `2026-11-2${n}T10:00:00.000Z`,
    ...overrides,
  };
}

function product(handle: string, demoState: DemoFixtures["products"][number]["demoState"], versions: number) {
  return {
    handle,
    name: `Produs ${handle}`,
    brand: "Casa Livezii",
    category: "Bucătărie",
    tags: ["test"],
    sku: `CL-TST-${handle.toUpperCase()}`,
    price: "10.00",
    currentDescription: "Date despre produs.",
    shopifyHandle: `shopify-${handle}`,
    shopifyTitle: `Produs ${handle}`,
    demoState,
    versions,
    image: {
      file: `${handle}.jpg`,
      sourceUrl: `https://commons.wikimedia.org/wiki/File:${handle}.jpg`,
      author: "Autor",
      license: "CC0" as const,
    },
  };
}

// Three products: approved v1; v1 generated + v2 edited and approved; none.
const FIXTURES: DemoFixtures = {
  shop: { name: "Casa Livezii", descriptionLanguage: "ro" },
  products: [product("cana", "approved", 1), product("lufa", "edited", 2), product("lingura", "none", 0)],
  descriptions: {
    cana: [version(1, { status: "approved" })],
    lufa: [
      version(1),
      version(2, { status: "approved", source: "edited", parentVersion: 1, model: null, inputTokens: null, outputTokens: null }),
    ],
  },
};

async function demoShop(): Promise<ShopRow> {
  await seedDemoShop(FIXTURES);
  const shop = await getDemoShop();
  if (!shop) throw new Error("no demo shop after seeding");
  return shop;
}

async function snapshot() {
  const [shopRows, productRows, versionRows, attempts] = await Promise.all([
    db.select().from(shops).orderBy(asc(shops.id)),
    db.select().from(products).orderBy(asc(products.id)),
    db.select().from(productDescriptions).orderBy(asc(productDescriptions.id)),
    db.select().from(generationAttempts),
  ]);
  return { shopRows, productRows, versionRows, attempts };
}

async function productIdOf(shopId: string, handle: string): Promise<string> {
  const [row] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.shopId, shopId), eq(products.handle, handle)));
  if (!row) throw new Error(`no product ${handle}`);
  return row.id;
}

beforeEach(() => {
  stream.mockClear();
});

describe("write services refuse the demo shop and write nothing", () => {
  let shop: ShopRow;
  let canaId: string;
  let lufaId: string;
  let lufaV1: string;

  beforeEach(async () => {
    await createUser("visitor");
    shop = await demoShop();
    canaId = await productIdOf(shop.id, "cana");
    lufaId = await productIdOf(shop.id, "lufa");
    lufaV1 = demoDescriptionId("lufa", 1);
  });

  it("startDescriptionGeneration: before the quota, so no attempt row and no Claude call", async () => {
    const before = await snapshot();

    await expect(
      startDescriptionGeneration({ userId: "visitor", shopId: shop.id, productId: canaId }),
    ).rejects.toBeInstanceOf(DemoShopReadOnlyError);

    expect(await snapshot()).toEqual(before);
    expect(before.attempts).toEqual([]);
    expect(stream).not.toHaveBeenCalled();
  });

  it("generateDescription (the JSON door's service)", async () => {
    const before = await snapshot();
    await expect(generateDescription({ userId: "visitor", shopId: shop.id, productId: canaId })).rejects.toBeInstanceOf(
      DemoShopReadOnlyError,
    );
    expect(await snapshot()).toEqual(before);
  });

  it("saveEditedVersion", async () => {
    const before = await snapshot();
    await expect(
      saveEditedVersion({
        shopId: shop.id,
        productId: lufaId,
        parentId: lufaV1,
        values: {
          title: "Alt titlu",
          shortDescription: "Alt text.",
          longDescription: "<p>Alt text lung.</p>",
          bullets: ["a", "b", "c"],
          metaDescription: "Meta.",
        },
      }),
    ).rejects.toBeInstanceOf(DemoShopReadOnlyError);
    expect(await snapshot()).toEqual(before);
  });

  it("approveVersion", async () => {
    const before = await snapshot();
    await expect(approveVersion({ shopId: shop.id, productId: lufaId, descriptionId: lufaV1 })).rejects.toBeInstanceOf(
      DemoShopReadOnlyError,
    );
    expect(await snapshot()).toEqual(before);
  });

  it("unapproveVersion", async () => {
    const before = await snapshot();
    await expect(unapproveVersion({ shopId: shop.id, productId: canaId })).rejects.toBeInstanceOf(DemoShopReadOnlyError);
    expect(await snapshot()).toEqual(before);
  });

  it("previewImport", async () => {
    const before = await snapshot();
    await expect(previewImport({ shopId: shop.id, file: CSV })).rejects.toBeInstanceOf(DemoShopReadOnlyError);
    expect(await snapshot()).toEqual(before);
  });

  it("confirmImport", async () => {
    const before = await snapshot();
    await expect(
      confirmImport({ shopId: shop.id, file: CSV, mapping: ["handle", "name", "sku", "price"] as never }),
    ).rejects.toBeInstanceOf(DemoShopReadOnlyError);
    expect(await snapshot()).toEqual(before);
  });

  it("updateDescriptionLanguage never changes the demo shop", async () => {
    const before = await snapshot();
    expect(await updateDescriptionLanguage("visitor", "en")).toBeNull();
    expect(await snapshot()).toEqual(before);
  });

  it("an ordinary shop still works (the check only refuses demo shops)", async () => {
    const own = await createShop("Magazinul meu");
    const ownProduct = await createProduct(own.id);
    const draft = await addDescription(ownProduct.id, 1);

    await expect(approveVersion({ shopId: own.id, productId: ownProduct.id, descriptionId: draft.id })).resolves.toMatchObject({
      approved: { version: 1, status: "approved" },
    });
  });
});

describe("shops.is_demo constraints (migration 0012)", () => {
  it("defaults to false for every other shop", async () => {
    const shop = await createShop();
    expect(shop.isDemo).toBe(false);
  });

  it("rejects a demo shop with an owner (CHECK)", async () => {
    await createUser("ana");
    await expect(db.insert(shops).values({ name: "Demo", isDemo: true, ownerId: "ana" })).rejects.toMatchObject({
      cause: { code: "23514", constraint_name: "shops_demo_unowned" },
    });
  });

  it("allows at most one demo shop (partial unique index)", async () => {
    await db.insert(shops).values({ name: "Demo 1", isDemo: true });
    await expect(db.insert(shops).values({ name: "Demo 2", isDemo: true })).rejects.toMatchObject({
      cause: { code: "23505", constraint_name: "shops_single_demo" },
    });
    // Ordinary unowned shops are unlimited.
    await createShop("A");
    await createShop("B");
  });

  it("getDemoShop is null without one", async () => {
    await createShop();
    expect(await getDemoShop()).toBeNull();
  });

  it("the dev seed's shop lookup ignores the demo shop", async () => {
    await db.insert(shops).values({ name: "Magazin Demo", isDemo: true });
    const { findSeedShop } = await import("../../../scripts/seed-shop");
    const previous = process.env.SEED_OWNER_EMAIL;
    delete process.env.SEED_OWNER_EMAIL;
    try {
      const found = await findSeedShop({ create: false });
      expect(found.shop).toBeNull();
      const created = await findSeedShop({ create: true });
      expect(created.shop?.isDemo).toBe(false);
    } finally {
      if (previous !== undefined) process.env.SEED_OWNER_EMAIL = previous;
    }
  });
});

describe("seedDemoShop", () => {
  it("creates the one unowned demo shop with the fixture's products and versions", async () => {
    const result = await seedDemoShop(FIXTURES);

    expect(result).toEqual({ shopId: expect.any(String), products: 3, versions: 3 });
    const shop = await getDemoShop();
    expect(shop).toMatchObject({ id: result.shopId, name: "Casa Livezii", ownerId: null, isDemo: true, descriptionLanguage: "ro" });

    const rows = await db.select().from(products).where(eq(products.shopId, result.shopId)).orderBy(asc(products.handle));
    expect(rows.map((row) => [row.handle, row.id])).toEqual([
      ["cana", demoProductId("cana")],
      ["lingura", demoProductId("lingura")],
      ["lufa", demoProductId("lufa")],
    ]);
    expect(rows[0]).toMatchObject({
      name: "Produs cana",
      sku: expect.stringMatching(/^CL-TST-/),
      price: "10.00",
      brand: "Casa Livezii",
      imageUrl: "/demo/products/cana.jpg",
      shopifyHandle: "shopify-cana",
      shopifyTitle: "Produs cana",
    });
  });

  it("stores versions with their states, the edit's parent and the fixture dates", async () => {
    const { shopId } = await seedDemoShop(FIXTURES);
    const lufa = await db
      .select()
      .from(productDescriptions)
      .where(eq(productDescriptions.productId, demoProductId("lufa")))
      .orderBy(asc(productDescriptions.version));

    expect(lufa).toMatchObject([
      { id: demoDescriptionId("lufa", 1), version: 1, status: "draft", source: "generated", parentId: null, language: "ro", model: "claude-haiku-5-5" },
      {
        id: demoDescriptionId("lufa", 2),
        version: 2,
        status: "approved",
        source: "edited",
        parentId: demoDescriptionId("lufa", 1),
        model: null,
        createdAt: new Date("2026-11-22T10:00:00.000Z"),
        approvedAt: new Date("2026-11-22T10:00:00.000Z"),
      },
    ]);
    expect(shopId).toBeTruthy();
  });

  it("is identical on every run, also after the data was changed by hand", async () => {
    await seedDemoShop(FIXTURES);
    const first = await snapshot();

    await db.update(productDescriptions).set({ status: "draft", approvedAt: null });
    await db.delete(products).where(eq(products.handle, "lingura"));
    await seedDemoShop(FIXTURES);

    expect(await snapshot()).toEqual(first);
  });

  it("replaces products that are no longer in the fixtures", async () => {
    await seedDemoShop(FIXTURES);
    await seedDemoShop({ ...FIXTURES, products: FIXTURES.products.slice(0, 1), descriptions: { cana: FIXTURES.descriptions.cana } });

    const rows = await db.select({ handle: products.handle }).from(products);
    expect(rows).toEqual([{ handle: "cana" }]);
  });

  it("leaves every other shop byte-equal", async () => {
    const other = await createShop("Alt magazin");
    const otherProduct = await createProduct(other.id, { handle: "cana" });
    await addDescription(otherProduct.id, 1, "approved");
    const unowned = await createShop("Magazin Demo");
    await createProduct(unowned.id);

    const otherRows = async () => {
      const s = await snapshot();
      const demo = await getDemoShop();
      return {
        shops: s.shopRows.filter((row) => row.id !== demo?.id),
        products: await db.select().from(products).where(ne(products.shopId, demo?.id ?? other.id)).orderBy(asc(products.id)),
        versions: s.versionRows.filter((row) => row.productId === otherProduct.id),
      };
    };

    await seedDemoShop(FIXTURES);
    const before = await otherRows();
    await seedDemoShop(FIXTURES);
    expect(await otherRows()).toEqual(before);
    expect(before.products).toHaveLength(2);
  });

  it("rolls back everything when the fixtures are invalid", async () => {
    await seedDemoShop(FIXTURES);
    const before = await snapshot();
    const broken = { ...FIXTURES, descriptions: { cana: [version(1, { status: "approved" }), version(1)] } };

    await expect(seedDemoShop(broken)).rejects.toThrow();
    expect(await snapshot()).toEqual(before);
  });
});
