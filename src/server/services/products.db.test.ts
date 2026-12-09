import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { ShopRow } from "../db/schema";
import { addDescription, createProduct, createShop } from "../db/test/fixtures";
import { countProducts, getProduct, listProducts, type ListProductsInput } from "./products";

const defaults = { status: "all", page: 1, pageSize: 25, sort: "updated" } as const;

function list(shopId: string, input: Partial<Omit<ListProductsInput, "shopId">> = {}) {
  return listProducts({ shopId, ...defaults, ...input });
}

const names = (rows: { name: string }[]) => rows.map((row) => row.name).sort();

describe("listProducts", () => {
  let shop: ShopRow;

  beforeEach(async () => {
    shop = await createShop();
  });

  describe("status", () => {
    it("derives none, draft and approved from the description versions", async () => {
      const none = await createProduct(shop.id, { name: "Fără descriere" });
      const draft = await createProduct(shop.id, { name: "Cu ciorne" });
      await addDescription(draft.id, 1);
      await addDescription(draft.id, 2);
      const approved = await createProduct(shop.id, { name: "Aprobat" });
      await addDescription(approved.id, 1);
      await addDescription(approved.id, 2, "approved");
      await addDescription(approved.id, 3);

      const result = await list(shop.id);

      const statusOf = (id: string) => result.rows.find((row) => row.id === id)?.status;
      expect(statusOf(none.id)).toBe("none");
      expect(statusOf(draft.id)).toBe("draft");
      expect(statusOf(approved.id)).toBe("approved");
    });

    it("returns one row per product, whatever the number of versions", async () => {
      const product = await createProduct(shop.id);
      await addDescription(product.id, 1);
      await addDescription(product.id, 2);
      await addDescription(product.id, 3, "approved");

      const result = await list(shop.id);
      expect(result.rows).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it("returns the row fields the list shows", async () => {
      const product = await createProduct(shop.id, {
        name: "Cană",
        category: "Căni",
        sku: "CAN-1",
        price: "49.90",
        imageUrl: "https://cdn.example.com/cana.jpg",
      });

      const [row] = (await list(shop.id)).rows;
      expect(row).toEqual({
        id: product.id,
        name: "Cană",
        category: "Căni",
        sku: "CAN-1",
        price: "49.90",
        imageUrl: "https://cdn.example.com/cana.jpg",
        status: "none",
        hasNewDraft: false,
        updatedAt: product.updatedAt,
      });
    });
  });

  describe("new draft after the approved version", () => {
    it("flags an approved product whose latest version is newer than the approved one", async () => {
      const flagged = await createProduct(shop.id, { name: "Aprobat cu ciornă nouă" });
      await addDescription(flagged.id, 1);
      await addDescription(flagged.id, 2, "approved");
      await addDescription(flagged.id, 3);
      const latestApproved = await createProduct(shop.id, { name: "Aprobat, ultima versiune" });
      await addDescription(latestApproved.id, 1);
      await addDescription(latestApproved.id, 2, "approved");
      const draftOnly = await createProduct(shop.id, { name: "Doar ciorne" });
      await addDescription(draftOnly.id, 1);
      await addDescription(draftOnly.id, 2);
      const none = await createProduct(shop.id, { name: "Fără descriere" });

      const rows = (await list(shop.id)).rows;

      const flagOf = (id: string) => rows.find((row) => row.id === id)?.hasNewDraft;
      expect(flagOf(flagged.id)).toBe(true);
      expect(flagOf(latestApproved.id)).toBe(false);
      expect(flagOf(draftOnly.id)).toBe(false);
      expect(flagOf(none.id)).toBe(false);
    });

    it("keeps such a product approved in the status, the filter and the counts", async () => {
      const product = await createProduct(shop.id);
      await addDescription(product.id, 1, "approved");
      await addDescription(product.id, 2);

      const result = await list(shop.id, { status: "approved" });

      expect(result.rows).toEqual([expect.objectContaining({ id: product.id, status: "approved", hasNewDraft: true })]);
      expect(result.counts).toEqual({ all: 1, none: 0, draft: 0, approved: 1 });
    });
  });

  describe("counts", () => {
    beforeEach(async () => {
      for (let i = 0; i < 3; i++) await createProduct(shop.id, { name: `Săpun ${i}` });
      for (let i = 0; i < 2; i++) {
        const product = await createProduct(shop.id, { name: `Cană ${i}` });
        await addDescription(product.id, 1);
      }
      const approved = await createProduct(shop.id, { name: "Săpun aprobat" });
      await addDescription(approved.id, 1, "approved");
    });

    it("counts every status and the shop total", async () => {
      const result = await list(shop.id);
      expect(result.counts).toEqual({ all: 6, none: 3, draft: 2, approved: 1 });
      expect(result.shopTotal).toBe(6);
      expect(result.total).toBe(6);
    });

    it("applies the search to the counts but not to the shop total", async () => {
      const result = await list(shop.id, { q: "sapun" });
      expect(result.counts).toEqual({ all: 4, none: 3, draft: 0, approved: 1 });
      expect(result.shopTotal).toBe(6);
    });

    it("does not apply the status filter to the counts", async () => {
      const result = await list(shop.id, { status: "draft" });
      expect(result.counts).toEqual({ all: 6, none: 3, draft: 2, approved: 1 });
      expect(result.total).toBe(2);
    });

    it("returns zero counts for a shop without products", async () => {
      const empty = await createShop("Gol");
      const result = await list(empty.id);
      expect(result).toMatchObject({
        rows: [],
        total: 0,
        shopTotal: 0,
        page: 1,
        counts: { all: 0, none: 0, draft: 0, approved: 0 },
      });
    });

    // The dashboard's next action reads the counts without a page of rows.
    it("countProducts returns the same counts and shop total as listProducts", async () => {
      const result = await list(shop.id);
      expect(await countProducts({ shopId: shop.id })).toEqual({ ...result.counts, shopTotal: result.shopTotal });
    });

    it("countProducts applies a search like listProducts", async () => {
      expect(await countProducts({ shopId: shop.id, q: "sapun" })).toEqual({
        all: 4,
        none: 3,
        draft: 0,
        approved: 1,
        shopTotal: 6,
      });
    });

    it("countProducts returns zeros for a shop without products and ignores other shops", async () => {
      const empty = await createShop("Gol");
      expect(await countProducts({ shopId: empty.id })).toEqual({
        all: 0,
        none: 0,
        draft: 0,
        approved: 0,
        shopTotal: 0,
      });
    });
  });

  describe("search", () => {
    beforeEach(async () => {
      await createProduct(shop.id, { name: "Săpun natural cu lavandă", sku: "SAP-001" });
      await createProduct(shop.id, { name: "Şampon solid cu ţelină", sku: "SAM-002" });
      await createProduct(shop.id, { name: "Cană ceramică albastră", sku: "CAN-003" });
      await createProduct(shop.id, { name: "Lumânare 100% soia", sku: "LUM_004" });
      await createProduct(shop.id, { name: "Lumânare 1000 soia", sku: null });
    });

    it("finds by a name substring, case-insensitively", async () => {
      expect(names((await list(shop.id, { q: "CERAMICĂ" })).rows)).toEqual(["Cană ceramică albastră"]);
    });

    it("finds by SKU, case-insensitively", async () => {
      expect(names((await list(shop.id, { q: "sap-0" })).rows)).toEqual(["Săpun natural cu lavandă"]);
    });

    it("ignores Romanian diacritics in the name and in the query", async () => {
      expect(names((await list(shop.id, { q: "sapun" })).rows)).toEqual(["Săpun natural cu lavandă"]);
      expect(names((await list(shop.id, { q: "lumanare" })).rows)).toHaveLength(2);
      expect(names((await list(shop.id, { q: "cana" })).rows)).toEqual(["Cană ceramică albastră"]);
    });

    it("matches comma-below and cedilla spellings of ș and ț", async () => {
      expect(names((await list(shop.id, { q: "șampon" })).rows)).toEqual(["Şampon solid cu ţelină"]);
      expect(names((await list(shop.id, { q: "telina" })).rows)).toEqual(["Şampon solid cu ţelină"]);
      expect(names((await list(shop.id, { q: "țelină" })).rows)).toEqual(["Şampon solid cu ţelină"]);
    });

    it("treats % and _ in the query literally", async () => {
      expect(names((await list(shop.id, { q: "100%" })).rows)).toEqual(["Lumânare 100% soia"]);
      expect(names((await list(shop.id, { q: "lum_" })).rows)).toEqual(["Lumânare 100% soia"]);
      expect((await list(shop.id, { q: "%" })).rows).toHaveLength(1);
    });

    it("returns nothing when nothing matches", async () => {
      const result = await list(shop.id, { q: "zzz" });
      expect(result.rows).toEqual([]);
      expect(result.total).toBe(0);
      expect(result.shopTotal).toBe(5);
    });
  });

  describe("status filter", () => {
    beforeEach(async () => {
      await createProduct(shop.id, { name: "None" });
      const draft = await createProduct(shop.id, { name: "Draft" });
      await addDescription(draft.id, 1);
      const approved = await createProduct(shop.id, { name: "Approved" });
      await addDescription(approved.id, 1, "approved");
    });

    it.each([
      ["none", "None"],
      ["draft", "Draft"],
      ["approved", "Approved"],
    ] as const)("status %s returns only those products", async (status, name) => {
      const result = await list(shop.id, { status });
      expect(names(result.rows)).toEqual([name]);
      expect(result.total).toBe(1);
    });

    it("status all returns every product", async () => {
      const result = await list(shop.id, { status: "all" });
      expect(names(result.rows)).toEqual(["Approved", "Draft", "None"]);
    });

    it("combines the status filter with the search", async () => {
      expect((await list(shop.id, { status: "draft", q: "approved" })).rows).toEqual([]);
    });
  });

  describe("pagination", () => {
    beforeEach(async () => {
      for (let i = 0; i < 30; i++) {
        await createProduct(shop.id, { name: `Produs ${String(i).padStart(2, "0")}` });
      }
    });

    it("splits the products into pages without overlap", async () => {
      const page1 = await list(shop.id, { page: 1, sort: "name" });
      const page2 = await list(shop.id, { page: 2, sort: "name" });

      expect(page1.rows).toHaveLength(25);
      expect(page2.rows).toHaveLength(5);
      expect(page1.total).toBe(30);
      expect(page2.page).toBe(2);
      const ids = new Set([...page1.rows, ...page2.rows].map((row) => row.id));
      expect(ids.size).toBe(30);
      expect(page1.rows[0].name).toBe("Produs 00");
      expect(page2.rows[4].name).toBe("Produs 29");
    });

    it("clamps a page past the end to the last page", async () => {
      const result = await list(shop.id, { page: 99, sort: "name" });
      expect(result.page).toBe(2);
      expect(result.rows).toHaveLength(5);
    });

    it("clamps the page against the filtered total", async () => {
      const result = await list(shop.id, { page: 2, q: "Produs 1" });
      // "Produs 10" … "Produs 19".
      expect(result.total).toBe(10);
      expect(result.page).toBe(1);
      expect(result.rows).toHaveLength(10);
    });

    it("clamps the page size to 1..100", async () => {
      expect((await list(shop.id, { pageSize: 0 })).pageSize).toBe(1);
      expect((await list(shop.id, { pageSize: 500 })).pageSize).toBe(100);
    });
  });

  describe("sort", () => {
    it("sorts by name", async () => {
      await createProduct(shop.id, { name: "Ceai" });
      await createProduct(shop.id, { name: "Ardei" });
      await createProduct(shop.id, { name: "Banană" });

      const rows = (await list(shop.id, { sort: "name" })).rows;
      expect(rows.map((row) => row.name)).toEqual(["Ardei", "Banană", "Ceai"]);
    });

    it("sorts by price both ways, products without a price last", async () => {
      await createProduct(shop.id, { name: "Scump", price: "120.00" });
      await createProduct(shop.id, { name: "Fără preț", price: null });
      await createProduct(shop.id, { name: "Ieftin", price: "9.50" });
      await createProduct(shop.id, { name: "Mediu", price: "45.00" });

      const asc = (await list(shop.id, { sort: "price-asc" })).rows.map((row) => row.name);
      const desc = (await list(shop.id, { sort: "price-desc" })).rows.map((row) => row.name);
      expect(asc).toEqual(["Ieftin", "Mediu", "Scump", "Fără preț"]);
      expect(desc).toEqual(["Scump", "Mediu", "Ieftin", "Fără preț"]);
    });

    it("sorts by last update, newest first, counting description changes", async () => {
      const old = new Date("2026-01-01T00:00:00Z");
      const middle = new Date("2026-02-01T00:00:00Z");
      const recent = new Date("2026-03-01T00:00:00Z");
      await createProduct(shop.id, { name: "Vechi", updatedAt: old });
      await createProduct(shop.id, { name: "Mediu", updatedAt: middle });
      const bumped = await createProduct(shop.id, { name: "Cu descriere nouă", updatedAt: old });
      await addDescription(bumped.id, 1, "draft", { updatedAt: recent });

      const rows = (await list(shop.id, { sort: "updated" })).rows;
      expect(rows.map((row) => row.name)).toEqual(["Cu descriere nouă", "Mediu", "Vechi"]);
      expect(rows[0].updatedAt).toEqual(recent);
    });
  });

  describe("ownership", () => {
    it("never returns another shop's products, and their descriptions don't count", async () => {
      const other = await createShop("Alt magazin");
      const mine = await createProduct(shop.id, { name: "Săpun al meu", sku: "SKU-1" });
      const theirs = await createProduct(other.id, { name: "Săpun străin", sku: "SKU-1" });
      await addDescription(theirs.id, 1, "approved");

      const result = await list(shop.id);
      expect(result.rows.map((row) => row.id)).toEqual([mine.id]);
      expect(result.shopTotal).toBe(1);
      expect(result.counts).toEqual({ all: 1, none: 1, draft: 0, approved: 0 });

      const searched = await list(shop.id, { q: "sapun" });
      expect(searched.rows.map((row) => row.id)).toEqual([mine.id]);
      expect((await list(shop.id, { status: "approved" })).rows).toEqual([]);
    });
  });
});

describe("getProduct", () => {
  it("returns the shop's own product with its status", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id, { name: "Cană", sku: "CAN-1" });
    await addDescription(product.id, 1);

    expect(await getProduct({ shopId: shop.id, productId: product.id })).toEqual({
      id: product.id,
      name: "Cană",
      sku: "CAN-1",
      category: null,
      brand: null,
      price: null,
      imageUrl: null,
      currentDescription: null,
      status: "draft",
      hasNewDraft: false,
      latestDescription: expect.objectContaining({ version: 1, status: "draft" }),
    });
  });

  it("flags a newer version than the approved one", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    await addDescription(product.id, 1, "approved");
    await addDescription(product.id, 2);

    expect(await getProduct({ shopId: shop.id, productId: product.id })).toMatchObject({
      status: "approved",
      hasNewDraft: true,
      latestDescription: expect.objectContaining({ version: 2, status: "draft" }),
    });
  });

  it("returns every detail field the product page shows", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id, {
      name: "Cană ceramică",
      sku: "CAN-2",
      category: "Căni",
      brand: "Atelier",
      price: "49.90",
      imageUrl: "https://cdn.example.com/cana.jpg",
      currentDescription: "<p>Descriere din CSV</p>",
    });

    expect(await getProduct({ shopId: shop.id, productId: product.id })).toEqual({
      id: product.id,
      name: "Cană ceramică",
      sku: "CAN-2",
      category: "Căni",
      brand: "Atelier",
      price: "49.90",
      imageUrl: "https://cdn.example.com/cana.jpg",
      currentDescription: "<p>Descriere din CSV</p>",
      status: "none",
      hasNewDraft: false,
      latestDescription: null,
    });
  });

  it("returns the latest version as a description DTO", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    const row = await addDescription(product.id, 1, "draft", { model: "claude-haiku-5-5" });

    const detail = await getProduct({ shopId: shop.id, productId: product.id });
    expect(detail?.latestDescription).toEqual({
      id: row.id,
      productId: product.id,
      version: 1,
      status: "draft",
      title: row.title,
      shortDescription: row.shortDescription,
      longDescription: row.longDescription,
      bullets: row.bullets,
      metaDescription: row.metaDescription,
      language: "ro",
      source: "generated",
      parentId: null,
      model: "claude-haiku-5-5",
      photoUsed: false,
      createdAt: row.createdAt.toISOString(),
    });
  });

  it.each([
    ["v1 approved, v2 draft", ["approved", "draft"], 2, "draft"],
    ["v1 draft, v2 approved", ["draft", "approved"], 2, "approved"],
    ["v1 draft, v2 approved, v3 draft", ["draft", "approved", "draft"], 3, "draft"],
  ] as const)("the highest version wins, draft or approved (%s)", async (_, statuses, latest, status) => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    for (const [index, versionStatus] of statuses.entries()) {
      await addDescription(product.id, index + 1, versionStatus);
    }

    const detail = await getProduct({ shopId: shop.id, productId: product.id });
    expect(detail?.latestDescription).toMatchObject({ version: latest, status });
    // The product's status still says an approved version exists.
    expect(detail?.status).toBe("approved");
  });

  it("never attaches another product's descriptions", async () => {
    const shop = await createShop();
    const other = await createShop("Alt magazin");
    const mine = await createProduct(shop.id);
    const theirs = await createProduct(other.id);
    const sibling = await createProduct(shop.id);
    await addDescription(theirs.id, 5);
    await addDescription(sibling.id, 2);

    const detail = await getProduct({ shopId: shop.id, productId: mine.id });
    expect(detail?.latestDescription).toBeNull();
    expect(detail?.status).toBe("none");
  });

  it("sanitizes the long description again on read", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id);
    await addDescription(product.id, 1, "draft", {
      longDescription: '<p onclick="alert(1)">Cană <a href="javascript:x">bună</a></p><script>alert(2)</script>',
    });

    const detail = await getProduct({ shopId: shop.id, productId: product.id });
    expect(detail?.latestDescription?.longDescription).toBe("<p>Cană bună</p>");
  });

  it("returns null for another shop's product", async () => {
    const shop = await createShop();
    const other = await createShop("Alt magazin");
    const theirs = await createProduct(other.id);
    await addDescription(theirs.id, 1);

    expect(await getProduct({ shopId: shop.id, productId: theirs.id })).toBeNull();
  });

  it("returns null for an unknown id", async () => {
    const shop = await createShop();
    expect(await getProduct({ shopId: shop.id, productId: randomUUID() })).toBeNull();
  });
});
