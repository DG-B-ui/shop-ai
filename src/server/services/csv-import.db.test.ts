import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db/index";
import {
  productDescriptions,
  products,
  shops,
  type NewProductRow,
  type ShopRow,
} from "../db/schema";
import { confirmImport, previewImport, ShopNotFoundError } from "./csv-import";

async function createShop(name = "Magazin de test"): Promise<ShopRow> {
  const [shop] = await db.insert(shops).values({ name }).returning();
  return shop;
}

async function createProduct(shopId: string, handle: string, overrides: Partial<NewProductRow> = {}) {
  const [row] = await db
    .insert(products)
    .values({
      shopId,
      handle,
      name: `Produs ${handle}`,
      currentDescription: "<p>Descriere inițială.</p>",
      brand: "Atelier Nord",
      category: "Căni",
      tags: ["ceramică"],
      sku: null,
      price: "10.00",
      imageUrl: `https://cdn.example.com/${handle}.jpg`,
      source: "shopify-csv",
      raw: [{ Handle: handle }],
      ...overrides,
    })
    .returning();
  return row;
}

async function productsOf(shopId: string) {
  return db.select().from(products).where(eq(products.shopId, shopId)).orderBy(asc(products.handle));
}

function file(text: string): Uint8Array {
  return Buffer.from(text, "utf8");
}

// Preview, then confirm with the mapping the preview suggested, as the UI does.
async function importText(shopId: string, text: string) {
  const preview = await previewImport({ shopId, file: file(text) });
  return confirmImport({ shopId, file: file(text), mapping: preview.mapping });
}

const SHOPIFY_HEADER = "Handle,Title,Variant SKU,Variant Price";

describe("previewImport: matching", () => {
  it("classifies rows as new, update by SKU, update by Handle or conflict, within the shop only", async () => {
    const shop = await createShop();
    const other = await createShop("Alt magazin");
    await createProduct(shop.id, "cana", { sku: "CANA-01" });
    await createProduct(shop.id, "farfurie", { sku: "FARF-01" });
    await createProduct(other.id, "bol", { sku: "BOL-01" });

    const preview = await previewImport({
      shopId: shop.id,
      file: file(
        [
          SHOPIFY_HEADER,
          "cana-noua,Cană,CANA-01,10",
          "farfurie,Farfurie,,20",
          "cana,Cană 2,FARF-01,5",
          "bol,Bol,BOL-01,7",
          "pahar,Pahar,,",
        ].join("\n"),
      ),
    });

    expect(preview.fileErrors).toEqual([]);
    expect(preview.warnings).toEqual([]);
    expect(preview.rows.map((row) => [row.row, row.status, row.handle, row.errors])).toEqual([
      // Matched by SKU: the existing handle is kept.
      [2, "update", "cana", []],
      // No SKU: matched by the Handle column.
      [3, "update", "farfurie", []],
      // The SKU and the Handle point to two different products.
      [4, "error", null, [{ code: "matchConflict", row: 4 }]],
      // BOL-01 belongs to another shop.
      [5, "new", "bol", []],
      [6, "new", "pahar", []],
    ]);
    expect(preview.counts).toEqual({ new: 2, update: 2, error: 1 });
    expect(preview.rows[0]).toMatchObject({ name: "Cană", sku: "CANA-01", price: "10.00", priceCell: "10" });
  });

  it("reports a second row that targets the same product as a conflict", async () => {
    const shop = await createShop();
    await createProduct(shop.id, "cana", { sku: "CANA-01" });

    const preview = await previewImport({
      shopId: shop.id,
      file: file([SHOPIFY_HEADER, "cana-noua,Cană,CANA-01,10", "cana,Cană veche,,12"].join("\n")),
    });

    expect(preview.rows.map((row) => [row.status, row.errors])).toEqual([
      ["update", []],
      ["error", [{ code: "duplicateMatch", row: 3 }]],
    ]);
  });

  it("never matches by a generated handle: a product with the same name is a new row", async () => {
    const shop = await createShop();
    const existing = await createProduct(shop.id, "cana-alba", { name: "Cană albă" });

    const preview = await previewImport({ shopId: shop.id, file: file("Nume\nCană albă\n") });

    expect(preview.rows).toEqual([
      expect.objectContaining({ status: "new", handle: "cana-alba-2", errors: [] }),
    ]);

    const result = await importText(shop.id, "Nume\nCană albă\n");

    expect(result).toEqual({ ok: true, inserted: 1, updated: 0, skipped: 0 });
    const rows = await productsOf(shop.id);
    expect(rows.map((row) => row.handle)).toEqual(["cana-alba", "cana-alba-2"]);
    expect(rows[0]).toEqual(existing);
  });

  it("gives a generated handle the first suffix free in the shop and in the file", async () => {
    const shop = await createShop();
    await createProduct(shop.id, "cana");
    await createProduct(shop.id, "cana-2");
    await createProduct(shop.id, "cana-mare");

    const preview = await previewImport({ shopId: shop.id, file: file("Nume,Cod\nCana,C-1\nCană,C-2\n") });

    expect(preview.rows.map((row) => row.handle)).toEqual(["cana-3", "cana-4"]);
  });

  it("returns the normalised price of valid rows next to the raw cell", async () => {
    const shop = await createShop();

    const preview = await previewImport({
      shopId: shop.id,
      file: file('Nume,Cod,Preț\nCană,C-1,"49,90"\nBol,C-2,12.5\nPahar,C-3,\n'),
    });

    expect(preview.rows.map((row) => [row.price, row.priceCell])).toEqual([
      ["49.90", "49,90"],
      ["12.50", "12.5"],
      [null, ""],
    ]);
  });

  it("returns error rows with the cells to show", async () => {
    const shop = await createShop();

    const preview = await previewImport({ shopId: shop.id, file: file("Nume,Cod,Preț\n,X-1,abc\n") });

    expect(preview.rows).toEqual([
      {
        row: 2,
        status: "error",
        handle: null,
        name: "",
        sku: "X-1",
        price: null,
        priceCell: "abc",
        errors: [
          { code: "nameRequired", row: 2 },
          { code: "invalidPrice", row: 2, value: "abc" },
        ],
        warnings: [],
      },
    ]);
    expect(preview.counts).toEqual({ new: 0, update: 0, error: 1 });
  });

  it("returns file errors with the headers and mapping", async () => {
    const shop = await createShop();

    const preview = await previewImport({ shopId: shop.id, file: file("Cod,Preț\nC-1,10\n") });

    expect(preview).toMatchObject({
      headers: ["Cod", "Preț"],
      mapping: ["sku", "price"],
      fileErrors: [{ code: "nameNotMapped", row: 1 }],
      rows: [],
      counts: { new: 0, update: 0, error: 0 },
    });
  });

  it("applies the mapping it is given", async () => {
    const shop = await createShop();

    const preview = await previewImport({
      shopId: shop.id,
      file: file("Cod,Titlu scurt,Denumire\nA-1,Cană,Cană albă\n"),
      mapping: ["sku", "name", null],
    });

    expect(preview.mapping).toEqual(["sku", "name", null]);
    expect(preview.rows[0]).toMatchObject({ status: "new", name: "Cană", handle: "cana" });
  });
});

describe("previewImport: warnings", () => {
  it("warns once, at file level, that a file without SKU or Handle columns will duplicate on re-import", async () => {
    const shop = await createShop();
    const text = "Nume,Preț\nCană,10\nBol,20\n";

    const preview = await previewImport({ shopId: shop.id, file: file(text) });

    expect(preview.warnings).toEqual([{ code: "noMatchKey", row: null }]);
    expect(preview.rows.map((row) => row.warnings)).toEqual([
      // The file-level warning already says it; no repeat on every row.
      [],
      [],
    ]);
    expect(preview.counts).toEqual({ new: 2, update: 0, error: 0 });

    expect(await importText(shop.id, text)).toEqual({ ok: true, inserted: 2, updated: 0, skipped: 0 });
    expect(await importText(shop.id, text)).toEqual({ ok: true, inserted: 2, updated: 0, skipped: 0 });
    const rows = await productsOf(shop.id);
    expect(rows.map((row) => row.handle)).toEqual(["bol", "bol-2", "cana", "cana-2"]);
  });

  it("warns only on the rows without a SKU when the file has a SKU column", async () => {
    const shop = await createShop();

    const preview = await previewImport({ shopId: shop.id, file: file("Nume,Cod\nCană,C-1\nBol,\n") });

    expect(preview.warnings).toEqual([]);
    expect(preview.rows.map((row) => row.warnings)).toEqual([[], [{ code: "rowNoMatchKey", row: 3 }]]);
  });

  it("does not warn when the file has a Handle column", async () => {
    const shop = await createShop();

    const preview = await previewImport({ shopId: shop.id, file: file(`${SHOPIFY_HEADER}\ncana,Cană,,10\n`) });

    expect(preview.warnings).toEqual([]);
    expect(preview.rows[0].warnings).toEqual([]);
  });
});

describe("confirmImport", () => {
  it("inserts new products, updates existing ones and keeps products missing from the file", async () => {
    const shop = await createShop();
    const kept = await createProduct(shop.id, "pastrat", { sku: "P-1" });
    const before = await createProduct(shop.id, "cana", { sku: "CANA-01" });

    const result = await importText(
      shop.id,
      [SHOPIFY_HEADER, "cana-noua,Cană nouă,CANA-01,54.90", "bol,Bol,BOL-01,20", "fara-titlu,,X-1,5"].join("\n"),
    );

    expect(result).toEqual({ ok: true, inserted: 1, updated: 1, skipped: 1 });
    const rows = await productsOf(shop.id);
    expect(rows.map((row) => row.handle)).toEqual(["bol", "cana", "pastrat"]);
    expect(rows[0]).toMatchObject({ name: "Bol", sku: "BOL-01", price: "20.00", source: "shopify-csv" });
    const updated = rows[1];
    expect(updated).toMatchObject({ id: before.id, handle: "cana", name: "Cană nouă", price: "54.90" });
    expect(updated.createdAt).toEqual(before.createdAt);
    expect(updated.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
    expect(rows[2]).toEqual(kept);
  });

  it("updates only the mapped fields; an empty mapped cell clears the field", async () => {
    const shop = await createShop();
    const first = await createProduct(shop.id, "cana", { sku: "SKU-1", tags: ["ceramică", "cadou"] });
    const second = await createProduct(shop.id, "bol", { sku: "SKU-2" });

    const result = await importText(shop.id, 'Nume,Cod,Preț\nCană nouă,SKU-1,"54,90"\nBol nou,SKU-2,\n');

    expect(result).toEqual({ ok: true, inserted: 0, updated: 2, skipped: 0 });
    const rows = await productsOf(shop.id);
    const cana = rows.find((row) => row.id === first.id);
    const bol = rows.find((row) => row.id === second.id);
    expect(cana).toMatchObject({
      handle: "cana",
      name: "Cană nouă",
      price: "54.90",
      sku: "SKU-1",
      // Not in the file: unchanged.
      currentDescription: first.currentDescription,
      brand: first.brand,
      category: first.category,
      tags: ["ceramică", "cadou"],
      imageUrl: first.imageUrl,
      // Always describe the latest import.
      source: "csv",
      raw: [{ Nume: "Cană nouă", Cod: "SKU-1", Preț: "54,90" }],
    });
    expect(bol).toMatchObject({ name: "Bol nou", price: null, imageUrl: second.imageUrl });
  });

  it("keeps a product's descriptions when it is imported again", async () => {
    const shop = await createShop();
    const product = await createProduct(shop.id, "cana", { sku: "CANA-01" });
    await db.insert(productDescriptions).values(
      (["approved", "draft"] as const).map((status, index) => ({
        productId: product.id,
        status,
        version: index + 1,
        title: `Titlu ${status}`,
        shortDescription: "Scurt",
        longDescription: "<p>Lung</p>",
        bullets: ["Unu", "Doi", "Trei"],
        metaDescription: "Meta",
        language: "ro" as const,
        model: "claude-haiku-5-5",
        inputTokens: 100,
        outputTokens: 200,
        approvedAt: status === "approved" ? new Date() : null,
      })),
    );
    const before = await db.select().from(productDescriptions).orderBy(asc(productDescriptions.version));

    await importText(shop.id, `${SHOPIFY_HEADER}\ncana,Nume nou,CANA-01,99\n`);

    expect(await db.select().from(productDescriptions).orderBy(asc(productDescriptions.version))).toEqual(before);
  });

  it("is idempotent for a file with SKU and Handle columns", async () => {
    const shop = await createShop();
    const text = [SHOPIFY_HEADER, "cana,Cană,CANA-01,10", "cana,,CANA-02,12", "bol,Bol,,20"].join("\n");

    expect(await importText(shop.id, text)).toEqual({ ok: true, inserted: 2, updated: 0, skipped: 0 });
    const first = await productsOf(shop.id);
    expect(await importText(shop.id, text)).toEqual({ ok: true, inserted: 0, updated: 2, skipped: 0 });
    const second = await productsOf(shop.id);

    expect(second.map((row) => row.id)).toEqual(first.map((row) => row.id));
    expect(second.map((row) => [row.handle, row.sku])).toEqual([
      ["bol", null],
      ["cana", "CANA-01"],
    ]);
  });

  it("writes nothing when the file has a file-level error", async () => {
    const shop = await createShop();

    const result = await confirmImport({ shopId: shop.id, file: file("Cod,Preț\nC-1,10\n"), mapping: ["sku", "price"] });

    expect(result).toEqual({ ok: false, fileErrors: [{ code: "nameNotMapped", row: 1 }] });
    expect(await productsOf(shop.id)).toEqual([]);
  });

  it("re-validates the file with the given mapping", async () => {
    const shop = await createShop();

    const result = await confirmImport({
      shopId: shop.id,
      file: file("Cod,Titlu scurt,Denumire\nA-1,Cană,Cană albă\n"),
      mapping: ["sku", "name", null],
    });

    expect(result).toEqual({ ok: true, inserted: 1, updated: 0, skipped: 0 });
    expect(await productsOf(shop.id)).toEqual([expect.objectContaining({ name: "Cană", sku: "A-1" })]);
  });

  it("never changes another shop's product with the same SKU or handle", async () => {
    const shop = await createShop();
    const other = await createShop("Alt magazin");
    const otherProduct = await createProduct(other.id, "cana", { sku: "CANA-01" });

    const result = await importText(shop.id, `${SHOPIFY_HEADER}\ncana,Cană din alt magazin,CANA-01,99\n`);

    expect(result).toEqual({ ok: true, inserted: 1, updated: 0, skipped: 0 });
    expect(await productsOf(other.id)).toEqual([otherProduct]);
    expect(await productsOf(shop.id)).toEqual([
      expect.objectContaining({ handle: "cana", sku: "CANA-01", name: "Cană din alt magazin" }),
    ]);
  });
});

describe("confirmImport: the product as Shopify knows it (for the export)", () => {
  it("stores the Shopify handle and the Title exactly as in a Shopify export", async () => {
    const shop = await createShop();

    await importText(shop.id, `${SHOPIFY_HEADER}\nlampa,"  Lampă solară  ",L-1,10.00\n`);

    const [product] = await productsOf(shop.id);
    expect(product).toMatchObject({
      handle: "lampa",
      name: "Lampă solară",
      shopifyHandle: "lampa",
      shopifyTitle: "  Lampă solară  ",
    });
  });

  it("stores neither for a generic CSV", async () => {
    const shop = await createShop();

    await importText(shop.id, "Name,SKU\nCană ceramică,CANA-01\n");

    const [product] = await productsOf(shop.id);
    expect(product).toMatchObject({ shopifyHandle: null, shopifyTitle: null });
  });

  it("sets the real handle on a product first created from a generic CSV and matched by SKU, keeping its own handle", async () => {
    const shop = await createShop();
    await importText(shop.id, "Name,SKU\nCană ceramică,CANA-01\n");
    const [created] = await productsOf(shop.id);

    await importText(shop.id, `${SHOPIFY_HEADER}\ncana-ceramica-albastra,Cană ceramică albastră,CANA-01,49.90\n`);

    const [updated] = await productsOf(shop.id);
    expect(updated).toMatchObject({
      id: created.id,
      handle: created.handle,
      shopifyHandle: "cana-ceramica-albastra",
      shopifyTitle: "Cană ceramică albastră",
    });
  });

  it("keeps them when a generic CSV updates the product later", async () => {
    const shop = await createShop();
    await importText(shop.id, `${SHOPIFY_HEADER}\ncana,Cană,CANA-01,49.90\n`);

    await importText(shop.id, "Name,SKU,Price\nCană nouă,CANA-01,59.90\n");

    const [product] = await productsOf(shop.id);
    expect(product).toMatchObject({ name: "Cană nouă", price: "59.90", shopifyHandle: "cana", shopifyTitle: "Cană" });
  });
});

describe("unknown shop", () => {
  const shopId = "00000000-0000-4000-8000-000000000000";

  it("is rejected by previewImport", async () => {
    await expect(previewImport({ shopId, file: file("Nume\nCană\n") })).rejects.toBeInstanceOf(ShopNotFoundError);
  });

  it("is rejected by confirmImport, which writes nothing", async () => {
    await expect(
      confirmImport({ shopId, file: file("Nume\nCană\n"), mapping: ["name"] }),
    ).rejects.toBeInstanceOf(ShopNotFoundError);
    expect(await db.select().from(products)).toEqual([]);
  });
});
