import { and, asc, desc, eq, getTableName, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { sanitizeDescriptionHtml } from "@/lib/description-html";
import type { DescriptionDto } from "@/lib/generation-events";
import type { ProductSort, ProductStatus, StatusFilter } from "@/lib/product-list-params";
import { db } from "../db/index";
import { productDescriptions, products } from "../db/schema";
import { toDescriptionDto } from "./descriptions";

// Read side of the product list. Every query is scoped to the caller's shop;
// doors take shopId from the session, never from the URL.

export interface ListProductsInput {
  shopId: string;
  /** Name or SKU substring; case- and diacritic-insensitive. */
  q?: string;
  status: StatusFilter;
  /** 1-based; clamped to the last page. */
  page: number;
  /** Clamped to 1..100. */
  pageSize: number;
  sort: ProductSort;
}

export interface ProductListRow {
  id: string;
  name: string;
  category: string | null;
  sku: string | null;
  /** Numeric string, e.g. "49.90". */
  price: string | null;
  imageUrl: string | null;
  status: ProductStatus;
  /** Approved, with a version newer than the approved one ("new draft" badge). */
  hasNewDraft: boolean;
  /** The later of the product's and its newest description's update. */
  updatedAt: Date;
}

export type StatusCounts = Record<StatusFilter, number>;

export interface ProductList {
  rows: ProductListRow[];
  /** The page actually returned, after clamping. */
  page: number;
  pageSize: number;
  /** Products matching the search and the status filter. */
  total: number;
  /** Products matching the search, per status (the status filter is ignored). */
  counts: StatusCounts;
  /** All of the shop's products, ignoring search and filter. */
  shopTotal: number;
}

const MAX_PAGE_SIZE = 100;

// "table"."column". Drizzle renders columns inside an aliased sql`` select
// field without their table, which would bind "id" in a correlated subquery
// to the inner table; these subqueries need the qualified names.
const q = (column: AnyPgColumn) =>
  sql`${sql.identifier(getTableName(column.table))}.${sql.identifier(column.name)}`;

const descriptionOfProduct = sql`${q(productDescriptions.productId)} = ${q(products.id)}`;

// none = no versions, draft = versions but none approved. Both EXISTS use
// indexes on product_descriptions.product_id (the partial unique index on
// approved rows and the (product_id, version) unique index).
const statusSql = sql<ProductStatus>`case
  when exists (select 1 from ${productDescriptions} where ${descriptionOfProduct} and ${q(productDescriptions.status)} = 'approved') then 'approved'
  when exists (select 1 from ${productDescriptions} where ${descriptionOfProduct}) then 'draft'
  else 'none'
end`;

// An approved version exists and a newer version follows it. The status stays
// "approved"; the list and the product page add a "new draft" badge. Uses the
// same indexes as statusSql: the partial unique index on approved rows, then
// the (product_id, version) unique index.
const hasNewDraftSql = sql<boolean>`exists (
  select 1 from ${productDescriptions} as approved_version
  where approved_version.product_id = ${q(products.id)}
    and approved_version.status = 'approved'
    and exists (
      select 1 from ${productDescriptions} as newer_version
      where newer_version.product_id = approved_version.product_id
        and newer_version.version > approved_version.version
    )
)`;

const updatedAtSql = sql`greatest(${q(products.updatedAt)}, (select max(${q(productDescriptions.updatedAt)}) from ${productDescriptions} where ${descriptionOfProduct}))`.mapWith(
  products.updatedAt,
);

// The shop's products with their derived status, as a CTE both queries share.
function shopProducts(shopId: string) {
  return db.$with("shop_products").as(
    db
      .select({
        id: products.id,
        name: products.name,
        category: products.category,
        sku: products.sku,
        price: products.price,
        imageUrl: products.imageUrl,
        status: statusSql.as("status"),
        hasNewDraft: hasNewDraftSql.as("has_new_draft"),
        updatedAt: updatedAtSql.as("updated_at"),
      })
      .from(products)
      .where(eq(products.shopId, shopId)),
  );
}

type ShopProducts = ReturnType<typeof shopProducts>;

// LIKE wildcards in the user's text are literal.
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function searchCondition(listed: ShopProducts, q: string | undefined): SQL {
  if (!q) return sql`true`;
  const pattern = likePattern(q);
  return sql`(unaccent(${listed.name}) ilike unaccent(${pattern}::text) or unaccent(coalesce(${listed.sku}, '')) ilike unaccent(${pattern}::text))`;
}

function orderBy(listed: ShopProducts, sort: ProductSort): SQL[] {
  switch (sort) {
    case "name":
      return [asc(listed.name), asc(listed.id)];
    case "price-asc":
      return [sql`${listed.price} asc nulls last`, asc(listed.id)];
    case "price-desc":
      return [sql`${listed.price} desc nulls last`, asc(listed.id)];
    case "updated":
      return [desc(listed.updatedAt), asc(listed.id)];
  }
}

export type ProductCounts = StatusCounts & Pick<ProductList, "shopTotal">;

// One query: the per-status counts (matching the search) and the shop total.
async function queryCounts(listed: ShopProducts, search: SQL): Promise<ProductCounts> {
  const countWhere = (status: ProductStatus) =>
    sql<number>`(count(*) filter (where ${search} and ${listed.status} = ${status}))::int`;
  const [row] = await db
    .with(listed)
    .select({
      shopTotal: sql<number>`count(*)::int`,
      all: sql<number>`(count(*) filter (where ${search}))::int`,
      none: countWhere("none"),
      draft: countWhere("draft"),
      approved: countWhere("approved"),
    })
    .from(listed);
  return row;
}

// The counts of listProducts without a page of rows (the dashboard's next action).
export async function countProducts(input: Pick<ListProductsInput, "shopId" | "q">): Promise<ProductCounts> {
  const listed = shopProducts(input.shopId);
  return queryCounts(listed, searchCondition(listed, input.q));
}

export async function listProducts(input: ListProductsInput): Promise<ProductList> {
  const pageSize = Math.min(Math.max(Math.trunc(input.pageSize) || 1, 1), MAX_PAGE_SIZE);
  const requestedPage = Math.max(Math.trunc(input.page) || 1, 1);

  const listed = shopProducts(input.shopId);
  const search = searchCondition(listed, input.q);

  const where =
    input.status === "all" ? search : and(search, eq(listed.status, input.status));
  const rowsAt = (page: number) =>
    db
      .with(listed)
      .select()
      .from(listed)
      .where(where)
      .orderBy(...orderBy(listed, input.sort))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

  // Both queries run together; only a page past the end needs a second try.
  const [countRow, firstRows] = await Promise.all([queryCounts(listed, search), rowsAt(requestedPage)]);
  const { shopTotal, ...counts } = countRow;
  const total = counts[input.status];
  const lastPage = Math.max(Math.ceil(total / pageSize), 1);
  const page = Math.min(requestedPage, lastPage);
  const rows = page === requestedPage ? firstRows : await rowsAt(page);

  return { rows, page, pageSize, total, counts, shopTotal };
}

export interface ProductDetail {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  brand: string | null;
  /** Numeric string, e.g. "49.90". */
  price: string | null;
  imageUrl: string | null;
  /** The description imported from the CSV (may be HTML; never render it as such). */
  currentDescription: string | null;
  status: ProductStatus;
  /** Approved, with a version newer than the approved one. */
  hasNewDraft: boolean;
  /** The highest version, draft or approved; its long description is sanitized. */
  latestDescription: DescriptionDto | null;
}

// One of the shop's products with its latest description, or null if it
// doesn't exist or belongs to another shop (callers can't tell which).
export async function getProduct({
  shopId,
  productId,
}: {
  shopId: string;
  productId: string;
}): Promise<ProductDetail | null> {
  const ownProduct = and(eq(products.id, productId), eq(products.shopId, shopId));
  const [[product], [latest]] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        category: products.category,
        brand: products.brand,
        price: products.price,
        imageUrl: products.imageUrl,
        currentDescription: products.currentDescription,
        status: statusSql,
        hasNewDraft: hasNewDraftSql,
      })
      .from(products)
      .where(ownProduct),
    db
      .select({ description: productDescriptions })
      .from(productDescriptions)
      .innerJoin(products, eq(products.id, productDescriptions.productId))
      .where(ownProduct)
      .orderBy(desc(productDescriptions.version))
      .limit(1),
  ]);
  if (!product) return null;

  // Saved rows are sanitized when generated, but not every writer does it
  // (e.g. the sample-description seed); the page renders this as HTML.
  const latestDescription = latest
    ? toDescriptionDto({
        ...latest.description,
        longDescription: sanitizeDescriptionHtml(latest.description.longDescription),
      })
    : null;
  return { ...product, latestDescription };
}
