import { readFileSync } from "node:fs";
import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "../db/index";
import { products } from "../db/schema";
import { addDescription, createShop } from "../db/test/fixtures";
import { confirmImport, previewImport } from "./csv-import";
import { exportShopifyCsv, getShopifyExportSummary } from "./shopify-export";

// The sample CSV on the import page (task 9) goes through the real import
// service cleanly, and every product it creates is exportable once approved:
// the whole tester path minus generation.

const file = new Uint8Array(readFileSync(new URL("../../../public/samples/produse-exemplu.csv", import.meta.url)));

// The data rows' URL handle cells (second column; every cell is quoted).
const exportedHandles = (csv: string) =>
  csv
    .trimEnd()
    .split("\n")
    .slice(1)
    .map((line) => /^"(?:[^"]|"")*","([^"]*)"/.exec(line)?.[1]);

describe("public/samples/produse-exemplu.csv", () => {
  it("previews with no errors and imports every product with its Shopify handle", async () => {
    const shop = await createShop("Magazin tester");

    const preview = await previewImport({ shopId: shop.id, file });
    expect(preview.fileErrors).toEqual([]);
    expect(preview.warnings).toEqual([]);
    expect(preview.counts.error).toBe(0);
    expect(preview.counts.update).toBe(0);
    expect(preview.rows.every((row) => row.warnings.length === 0)).toBe(true);
    const count = preview.counts.new;
    expect(count).toBeGreaterThanOrEqual(5);

    const result = await confirmImport({ shopId: shop.id, file, mapping: preview.mapping });
    expect(result).toEqual({ ok: true, inserted: count, updated: 0, skipped: 0 });

    const rows = await db.select().from(products).where(eq(products.shopId, shop.id)).orderBy(asc(products.handle));
    expect(rows).toHaveLength(count);
    for (const row of rows) {
      expect(row.shopifyHandle).toBe(row.handle);
      expect(row.shopifyTitle).toBeTruthy();
    }
  });

  it("makes every product exportable once it has an approved description", async () => {
    const shop = await createShop("Magazin tester");
    const preview = await previewImport({ shopId: shop.id, file });
    await confirmImport({ shopId: shop.id, file, mapping: preview.mapping });
    const rows = await db.select().from(products).where(eq(products.shopId, shop.id));

    expect(await getShopifyExportSummary({ shopId: shop.id })).toMatchObject({
      total: rows.length,
      exportable: 0,
      notApproved: rows.length,
    });

    for (const row of rows) await addDescription(row.id, 1, "approved", { title: `SEO ${row.name}` });

    expect(await getShopifyExportSummary({ shopId: shop.id })).toEqual({
      total: rows.length,
      exportable: rows.length,
      newerDraft: 0,
      withoutShopifyHandle: 0,
      unsafeTitle: 0,
      notApproved: 0,
    });
    const { csv, exported } = await exportShopifyCsv({ shopId: shop.id });
    expect(exported).toBe(rows.length);
    expect(exportedHandles(csv).sort()).toEqual(rows.map((row) => row.shopifyHandle).sort());
  });
});
