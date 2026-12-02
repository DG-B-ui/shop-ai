import { z } from "zod";

// Status of a product's description, derived from product_descriptions:
// none = no versions yet, draft = versions but none approved, approved.
export const PRODUCT_STATUSES = ["none", "draft", "approved"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const STATUS_FILTERS = ["all", ...PRODUCT_STATUSES] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];

export const PRODUCT_SORTS = ["updated", "name", "price-asc", "price-desc"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

// Where the product pages live, without the locale prefix (i18n Link adds
// it): the signed-in dashboard, or the public read-only demo shop (task 7.5).
// Every link helper takes one, so a component can't silently link a demo
// visitor into the dashboard.
export interface ProductRoutes {
  products: "/dashboard/products" | "/demo/products";
}

export const DASHBOARD_ROUTES = { products: "/dashboard/products" } as const satisfies ProductRoutes;
export const DEMO_ROUTES = { products: "/demo/products" } as const satisfies ProductRoutes;

export const PRODUCT_PAGE_SIZE = 25;
export const MAX_QUERY_LENGTH = 100;

// The product list state, as it lives in the URL search params.
export interface ProductListParams {
  q?: string;
  status: StatusFilter;
  page: number;
  sort: ProductSort;
}

export const DEFAULT_PRODUCT_LIST_PARAMS = {
  status: "all",
  page: 1,
  sort: "updated",
} as const satisfies ProductListParams;

type SearchParams = Record<string, string | string[] | undefined>;

// Repeated params (?q=a&q=b) use the first value.
const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

// Each field falls back on its own, so one bad value doesn't reset the others.
const schema = z.object({
  q: z.preprocess(
    first,
    z
      .string()
      .transform((q) => q.trim().slice(0, MAX_QUERY_LENGTH).trim() || undefined)
      .optional()
      .catch(undefined),
  ),
  status: z.preprocess(first, z.enum(STATUS_FILTERS).catch(DEFAULT_PRODUCT_LIST_PARAMS.status)),
  page: z.preprocess(
    first,
    z
      .string()
      .regex(/^[1-9]\d{0,5}$/)
      .transform(Number)
      .catch(DEFAULT_PRODUCT_LIST_PARAMS.page),
  ),
  sort: z.preprocess(first, z.enum(PRODUCT_SORTS).catch(DEFAULT_PRODUCT_LIST_PARAMS.sort)),
});

export function parseProductListParams(searchParams: SearchParams): ProductListParams {
  return schema.parse(searchParams);
}

// The query object for a link to the product list: `params` with `overrides`
// applied. Changing anything but the page goes back to page 1. Default values
// are left out, so the plain list stays /dashboard/products.
export function productListQuery(
  params: ProductListParams,
  overrides: Partial<ProductListParams> = {},
): Record<string, string> {
  const next: ProductListParams = { ...params, ...overrides };
  if (!("page" in overrides) && Object.keys(overrides).length > 0) {
    next.page = DEFAULT_PRODUCT_LIST_PARAMS.page;
  }

  const query: Record<string, string> = {};
  if (next.q) query.q = next.q;
  if (next.status !== DEFAULT_PRODUCT_LIST_PARAMS.status) query.status = next.status;
  if (next.page !== DEFAULT_PRODUCT_LIST_PARAMS.page) query.page = String(next.page);
  if (next.sort !== DEFAULT_PRODUCT_LIST_PARAMS.sort) query.sort = next.sort;
  return query;
}

// A product's page, carrying the list state it was opened from, so its back
// link can return to the same search, filter, page and sort. With a version,
// the page shows that version of the description read-only (?v=).
export function productDetailHref(
  routes: ProductRoutes,
  productId: string,
  params: ProductListParams,
  version: number | null = null,
) {
  const query = productListQuery(params);
  if (version !== null) query.v = String(version);
  return { pathname: `${routes.products}/${productId}`, query };
}

const versionSchema = z.coerce.number().int().positive().max(2_147_483_647);

// The description version a product page link asks for (?v=), or null.
export function parseVersionParam(searchParams: SearchParams): number | null {
  const parsed = versionSchema.safeParse(first(searchParams.v));
  return parsed.success ? parsed.data : null;
}

// The product list with the given state (the product page's back link).
export function productListHref(routes: ProductRoutes, params: ProductListParams) {
  return productListPageHref(routes, params);
}

// The product list with `overrides` applied (status tabs, search, sort,
// pagination); see productListQuery.
export function productListPageHref(
  routes: ProductRoutes,
  params: ProductListParams,
  overrides: Partial<ProductListParams> = {},
) {
  return { pathname: routes.products, query: productListQuery(params, overrides) };
}
