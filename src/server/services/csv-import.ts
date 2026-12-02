import { and, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import type {
  ImportErrorCode,
  ImportIssue,
  ImportWarningCode,
} from "@/lib/import-issues";
import type { ImportMapping, ProductField } from "@/lib/import-mapping";
import { db } from "../db/index";
import { products, shops, type NewProductRow } from "../db/schema";
import { parseProductCsv, type ParsedCsv } from "./importers/csv";
import { assertShopWritable } from "./shops";
import { firstFreeHandle } from "./importers/handle";
import type { Product, ProductSource } from "./importers/types";

// CSV import of a shop's products (docs/phase-1.md, task 2). Stateless: the
// owner previews a file, and confirming sends the same file and mapping again,
// which are re-parsed and re-validated against the database before writing.
//
// Matching: a row updates the shop's product with the same SKU, else the one
// with the same handle from the file's Handle column. Handles generated from
// the name never match, so a file without SKU and Handle columns creates new
// products on every import (the preview warns about it).

export class ShopNotFoundError extends Error {
  name = "ShopNotFoundError";
}

// Another import changed the shop's products at the same time (a unique
// SKU or handle was taken meanwhile). Nothing was written; retrying is safe.
export class ImportConflictError extends Error {
  name = "ImportConflictError";
}

export type PreviewStatus = "new" | "update" | "error";

export type PreviewRow = {
  row: number;
  status: PreviewStatus;
  // Handle the product will have: the existing one for an update; null for
  // an error.
  handle: string | null;
  // Raw cells, shown also for rows with errors.
  name: string;
  sku: string;
  priceCell: string;
  // The price as it will be saved ("49.90"); null when empty or invalid.
  price: string | null;
  errors: ImportIssue<ImportErrorCode>[];
  warnings: ImportIssue<ImportWarningCode>[];
};

export type ImportPreview = {
  headers: string[];
  mapping: ImportMapping;
  source: ProductSource;
  fileErrors: ImportIssue<ImportErrorCode>[];
  warnings: ImportIssue<ImportWarningCode>[];
  rows: PreviewRow[];
  counts: Record<PreviewStatus, number>;
};

export type ConfirmResult =
  | { ok: true; inserted: number; updated: number; skipped: number }
  | { ok: false; fileErrors: ImportIssue<ImportErrorCode>[] };

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type PlannedRow = PreviewRow & { product: Product | null; targetId: string | null };

// 500 rows × 13 columns stays far below Postgres's 65,535 bind parameters.
const INSERT_CHUNK_SIZE = 500;

const UNIQUE_VIOLATION = "23505";

// Fields an update may write, each only when its column is mapped. The handle
// is never changed; descriptions live in another table and are never touched.
const UPDATABLE_FIELDS = [
  "name",
  "currentDescription",
  "brand",
  "category",
  "tags",
  "sku",
  "price",
  "imageUrl",
] as const satisfies readonly ProductField[];

export async function previewImport({
  shopId,
  file,
  mapping,
}: {
  shopId: string;
  file: Uint8Array;
  mapping?: ImportMapping;
}): Promise<ImportPreview> {
  const parsed = parseProductCsv(file, mapping);
  // One transaction for a consistent snapshot of the shop's products.
  const planned = await db.transaction(async (tx) => {
    await assertShopExists(tx, shopId);
    return parsed.fileErrors.length > 0 ? [] : planRows(tx, shopId, parsed);
  });

  const rows = planned.map(toPreviewRow);
  const counts = { new: 0, update: 0, error: 0 };
  for (const row of rows) counts[row.status]++;
  const hasMatchKey = parsed.mappedFields.includes("sku") || parsed.mappedFields.includes("handle");

  return {
    headers: parsed.headers,
    mapping: parsed.mapping,
    source: parsed.source,
    fileErrors: parsed.fileErrors,
    warnings:
      parsed.fileErrors.length === 0 && !hasMatchKey ? [{ code: "noMatchKey", row: null }] : [],
    rows,
    counts,
  };
}

export async function confirmImport({
  shopId,
  file,
  mapping,
}: {
  shopId: string;
  file: Uint8Array;
  mapping: ImportMapping;
}): Promise<ConfirmResult> {
  const parsed = parseProductCsv(file, mapping);
  try {
    return await db.transaction(async (tx): Promise<ConfirmResult> => {
      await assertShopExists(tx, shopId);
      if (parsed.fileErrors.length > 0) {
        return { ok: false, fileErrors: parsed.fileErrors };
      }
      const planned = await planRows(tx, shopId, parsed);

      const inserts: NewProductRow[] = [];
      const updates: { id: string; product: Product }[] = [];
      for (const row of planned) {
        if (row.status === "new" && row.product && row.handle) {
          inserts.push({ shopId, ...row.product, handle: row.handle });
        } else if (row.status === "update" && row.product && row.targetId) {
          updates.push({ id: row.targetId, product: row.product });
        }
      }

      for (let start = 0; start < inserts.length; start += INSERT_CHUNK_SIZE) {
        await tx.insert(products).values(inserts.slice(start, start + INSERT_CHUNK_SIZE));
      }
      for (const { id, product } of updates) {
        await tx
          .update(products)
          .set(updateValues(product, parsed.mappedFields))
          .where(and(eq(products.id, id), eq(products.shopId, shopId)));
      }

      return {
        ok: true,
        inserted: inserts.length,
        updated: updates.length,
        skipped: planned.length - inserts.length - updates.length,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ImportConflictError("A concurrent import changed the shop's products", {
        cause: error,
      });
    }
    throw error;
  }
}

async function assertShopExists(tx: Tx, shopId: string): Promise<void> {
  const [shop] = await tx.select({ id: shops.id }).from(shops).where(eq(shops.id, shopId));
  if (!shop) throw new ShopNotFoundError(`Shop ${shopId} not found`);
  await assertShopWritable(shopId, tx);
}

// Classifies every parsed row against the shop's products and picks the handle
// of each new product.
async function planRows(tx: Tx, shopId: string, parsed: ParsedCsv): Promise<PlannedRow[]> {
  // Without SKU and Handle columns the file-level noMatchKey warning covers
  // every row; row warnings only flag gaps in a file that has a match key.
  const hasMatchKey = parsed.mappedFields.includes("sku") || parsed.mappedFields.includes("handle");
  const valid = parsed.rows.flatMap((row) => (row.product ? [{ ...row, product: row.product }] : []));

  const skus = valid.flatMap((row) => (row.product.sku ? [row.product.sku] : []));
  const explicitHandles = valid.flatMap((row) => (row.generatedHandleBase === null ? [row.product.handle] : []));
  const matchConditions: SQL[] = [];
  if (skus.length > 0) matchConditions.push(inArray(products.sku, skus));
  if (explicitHandles.length > 0) matchConditions.push(inArray(products.handle, explicitHandles));
  const candidates =
    matchConditions.length === 0
      ? []
      : await tx
          .select({ id: products.id, sku: products.sku, handle: products.handle })
          .from(products)
          .where(and(eq(products.shopId, shopId), or(...matchConditions)));
  const bySku = new Map(candidates.flatMap((p) => (p.sku ? [[p.sku, p] as const] : [])));
  const byHandle = new Map(candidates.map((p) => [p.handle, p] as const));

  // Existing handles a generated one could collide with: base and base-N.
  // Bases are [a-z0-9-] only, so they contain no LIKE wildcards.
  const bases = [...new Set(valid.flatMap((row) => (row.generatedHandleBase ? [row.generatedHandleBase] : [])))];
  const takenHandles = new Set<string>();
  if (bases.length > 0) {
    const existing = await tx
      .select({ handle: products.handle })
      .from(products)
      .where(
        and(
          eq(products.shopId, shopId),
          or(...bases.flatMap((base) => [eq(products.handle, base), like(products.handle, `${base}-%`)])),
        ),
      );
    for (const { handle } of existing) takenHandles.add(handle);
  }

  const claimed = new Set<string>();
  return parsed.rows.map((row): PlannedRow => {
    const base = {
      row: row.row,
      name: row.cells.name,
      sku: row.cells.sku,
      priceCell: row.cells.price,
      price: row.product?.price ?? null,
      product: row.product,
      handle: null,
      targetId: null,
      warnings: [],
    };
    const error = (code: ImportErrorCode): PlannedRow => ({
      ...base,
      status: "error",
      errors: [{ code, row: row.row }],
    });

    const { product } = row;
    if (!product) return { ...base, status: "error", errors: row.errors };

    const skuMatch = product.sku ? bySku.get(product.sku) : undefined;
    const handleMatch = row.generatedHandleBase === null ? byHandle.get(product.handle) : undefined;
    if (skuMatch && handleMatch && skuMatch.id !== handleMatch.id) return error("matchConflict");

    const target = skuMatch ?? handleMatch;
    if (target) {
      if (claimed.has(target.id)) return error("duplicateMatch");
      claimed.add(target.id);
      return { ...base, status: "update", handle: target.handle, targetId: target.id, errors: [] };
    }

    let handle = product.handle;
    if (row.generatedHandleBase !== null) {
      handle = firstFreeHandle(row.generatedHandleBase, takenHandles);
      takenHandles.add(handle);
    }
    return {
      ...base,
      status: "new",
      handle,
      errors: [],
      // Neither a SKU nor a Handle from the file: a later import cannot find it.
      warnings:
        hasMatchKey && product.sku === null && row.generatedHandleBase !== null
          ? [{ code: "rowNoMatchKey", row: row.row }]
          : [],
    };
  });
}

function toPreviewRow(row: PlannedRow): PreviewRow {
  const { row: number, status, handle, name, sku, priceCell, price, errors, warnings } = row;
  return { row: number, status, handle, name, sku, priceCell, price, errors, warnings };
}

function updateValues(product: Product, mapped: ProductField[]): PgUpdateSetSource<typeof products> {
  const values: PgUpdateSetSource<typeof products> = {
    source: product.source,
    raw: product.raw,
    // The database clock, like the column default: a host clock that drifts
    // from the container's could otherwise move updated_at backwards.
    updatedAt: sql`now()`,
  };
  for (const field of UPDATABLE_FIELDS) {
    if (mapped.includes(field)) Object.assign(values, { [field]: product[field] });
  }
  // Set by a Shopify export (also when matched by SKU), never cleared by a
  // generic CSV: the shop's Shopify handle doesn't change with our files.
  if (product.shopifyHandle !== null && product.shopifyTitle !== null) {
    Object.assign(values, { shopifyHandle: product.shopifyHandle, shopifyTitle: product.shopifyTitle });
  }
  return values;
}

// Drizzle wraps driver errors; the Postgres error with its SQLSTATE is the cause.
function isUniqueViolation(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return (
    (typeof cause === "object" && cause !== null && "code" in cause && cause.code === UNIQUE_VIOLATION) ||
    (typeof error === "object" && error !== null && "code" in error && error.code === UNIQUE_VIOLATION)
  );
}
