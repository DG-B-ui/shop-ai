import { sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { db } from "../db/index";
import { products, type NewProductRow } from "../db/schema";
import type { Product } from "./importers/types";

export type UpsertResult = { inserted: number; updated: number };

// 500 rows × 13 columns stays far below Postgres's 65,535 bind parameters.
const CHUNK_SIZE = 500;

function excluded(column: PgColumn) {
  return sql.raw(`excluded."${column.name}"`);
}

// Fields an import owns. id, shop_id and created_at are never overwritten, and
// generations are a separate table, so drafts and approved descriptions survive.
const IMPORTED_FIELDS = {
  name: excluded(products.name),
  currentDescription: excluded(products.currentDescription),
  brand: excluded(products.brand),
  category: excluded(products.category),
  tags: excluded(products.tags),
  sku: excluded(products.sku),
  price: excluded(products.price),
  imageUrl: excluded(products.imageUrl),
  source: excluded(products.source),
  raw: excluded(products.raw),
  // Set explicitly: Drizzle's $onUpdate does not run for ON CONFLICT updates.
  updatedAt: sql`now()`,
};

// Saves imported products for a shop: a new handle is inserted, an existing
// handle is updated (docs/PRD.md §7). Products missing from the import are kept.
export async function upsertImportedProducts(
  shopId: string,
  imported: Product[],
): Promise<UpsertResult> {
  const handles = new Set<string>();
  for (const product of imported) {
    if (handles.has(product.handle)) {
      throw new Error(`Duplicate handle "${product.handle}" in one import`);
    }
    handles.add(product.handle);
  }
  if (imported.length === 0) return { inserted: 0, updated: 0 };

  const rows: NewProductRow[] = imported.map((product) => ({ shopId, ...product }));

  return db.transaction(async (tx) => {
    let inserted = 0;
    for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
      const results = await tx
        .insert(products)
        .values(rows.slice(start, start + CHUNK_SIZE))
        .onConflictDoUpdate({
          target: [products.shopId, products.handle],
          set: IMPORTED_FIELDS,
        })
        // A freshly inserted row has xmax = 0; a row updated by ON CONFLICT
        // carries the updating transaction's id. One atomic statement, so the
        // counts stay right even with a concurrent import.
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
      inserted += results.filter((result) => result.inserted).length;
    }
    return { inserted, updated: rows.length - inserted };
  });
}
