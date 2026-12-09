import {
  DASHBOARD_ROUTES,
  DEFAULT_PRODUCT_LIST_PARAMS,
  productListPageHref,
  type ProductStatus,
} from "./product-list-params";

// The dashboard's next useful step, from the shop's description counts:
// onboarding for an empty shop, then the products without a description,
// then the drafts to approve, then the export.

type Counts = { shopTotal: number } & Record<ProductStatus, number>;

export type NextAction =
  | { kind: "empty" }
  | { kind: "none" | "draft"; count: number; href: ReturnType<typeof productListPageHref> }
  | { kind: "export"; count: number; href: "/dashboard/export" };

export function nextAction(counts: Counts): NextAction {
  if (counts.shopTotal === 0) return { kind: "empty" };
  for (const status of ["none", "draft"] as const) {
    if (counts[status] > 0) {
      return {
        kind: status,
        count: counts[status],
        href: productListPageHref(DASHBOARD_ROUTES, DEFAULT_PRODUCT_LIST_PARAMS, { status }),
      };
    }
  }
  return { kind: "export", count: counts.approved, href: "/dashboard/export" };
}
