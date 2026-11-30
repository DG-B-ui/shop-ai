import { and, asc, eq, max } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { bucharestDate } from "@/lib/bucharest-day";
import { db } from "../db/index";
import { productDescriptions, products, shops } from "../db/schema";
import { ShopNotFoundError } from "./csv-import";
import { buildShopifyCsv, toShopifyRow } from "./exporters/shopify-csv";
import { slugify } from "./importers/handle";

// The Shopify CSV export (Phase 1 task 7): every product of the shop with an
// approved description and a Shopify identity (handle and Title from a
// Shopify export, migration 0009), as a file Shopify imports with "Overwrite
// products with matching handles" to update those products' descriptions.
// Scoped to the shop the door takes from the session.

export interface ShopifyExportSummary {
  /** All of the shop's products. */
  total: number;
  /** Products the file will contain. */
  exportable: number;
  /** Exportable products whose approved version has a newer, unapproved draft (the approved one is exported). */
  newerDraft: number;
  /** Approved, but no usable Shopify handle: never imported from a Shopify export, or a handle shared with another product. */
  withoutShopifyHandle: number;
  /** Approved, but the Title starts with a character a spreadsheet would run as a formula. */
  unsafeTitle: number;
  /** No approved version. */
  notApproved: number;
}

export interface ShopifyExport {
  filename: string;
  /** UTF-8 text, no byte order mark. */
  csv: string;
  /** Data rows in the file. */
  exported: number;
}

const approved = alias(productDescriptions, "approved");

// Every product of the shop, its approved version (if any) and its highest
// version, classified into the file's rows and the summary's counts.
async function plan(shopId: string) {
  const [rows, latest] = await Promise.all([
    db
      .select({
        shopifyHandle: products.shopifyHandle,
        shopifyTitle: products.shopifyTitle,
        approved: {
          version: approved.version,
          title: approved.title,
          longDescription: approved.longDescription,
          bullets: approved.bullets,
          metaDescription: approved.metaDescription,
        },
        productId: products.id,
      })
      .from(products)
      .leftJoin(approved, and(eq(approved.productId, products.id), eq(approved.status, "approved")))
      .where(eq(products.shopId, shopId))
      .orderBy(asc(products.name), asc(products.id)),
    db
      .select({ productId: productDescriptions.productId, version: max(productDescriptions.version) })
      .from(productDescriptions)
      .innerJoin(products, eq(products.id, productDescriptions.productId))
      .where(eq(products.shopId, shopId))
      .groupBy(productDescriptions.productId),
  ]);
  const latestVersion = new Map(latest.map((row) => [row.productId, row.version ?? 0]));

  const summary: ShopifyExportSummary = {
    total: rows.length,
    exportable: 0,
    newerDraft: 0,
    withoutShopifyHandle: 0,
    unsafeTitle: 0,
    notApproved: 0,
  };

  // Approved products with a Shopify identity.
  const candidates = [];
  for (const { productId, shopifyHandle, shopifyTitle, approved: description } of rows) {
    if (!description) summary.notApproved++;
    else if (!shopifyHandle || !shopifyTitle) summary.withoutShopifyHandle++;
    else candidates.push({ productId, shopifyHandle, shopifyTitle, description });
  }

  // A handle used twice can't tell Shopify which product to update, so
  // neither product is exported.
  const handleCount = new Map<string, number>();
  for (const { shopifyHandle } of candidates) handleCount.set(shopifyHandle, (handleCount.get(shopifyHandle) ?? 0) + 1);

  const csvRows: string[][] = [];
  for (const { productId, shopifyHandle, shopifyTitle, description } of candidates) {
    if ((handleCount.get(shopifyHandle) ?? 0) > 1) {
      summary.withoutShopifyHandle++;
      continue;
    }
    const result = toShopifyRow({
      shopifyHandle,
      shopifyTitle,
      longDescription: description.longDescription,
      bullets: description.bullets,
      seoTitle: description.title,
      metaDescription: description.metaDescription,
    });
    if (!result.ok) {
      if (result.reason === "unsafeTitle") summary.unsafeTitle++;
      else summary.withoutShopifyHandle++;
      continue;
    }
    csvRows.push(result.row);
    summary.exportable++;
    if ((latestVersion.get(productId) ?? 0) > description.version) summary.newerDraft++;
  }

  return { summary, csvRows };
}

// What the export would contain, for the export page before download.
export async function getShopifyExportSummary({ shopId }: { shopId: string }): Promise<ShopifyExportSummary> {
  return (await plan(shopId)).summary;
}

// The file: "shopify-<shop>-<YYYY-MM-DD>.csv" (Bucharest date). With nothing
// to export it holds just the header (exported: 0). Throws ShopNotFoundError.
export async function exportShopifyCsv({ shopId, now = new Date() }: { shopId: string; now?: Date }): Promise<ShopifyExport> {
  const [shop] = await db.select({ name: shops.name }).from(shops).where(eq(shops.id, shopId));
  if (!shop) throw new ShopNotFoundError(`Shop ${shopId} not found`);
  const { csvRows } = await plan(shopId);
  return {
    filename: `shopify-${slugify(shop.name)}-${bucharestDate(now)}.csv`,
    csv: buildShopifyCsv(csvRows),
    exported: csvRows.length,
  };
}
