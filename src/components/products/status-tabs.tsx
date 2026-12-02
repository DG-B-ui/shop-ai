import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  productListPageHref,
  STATUS_FILTERS,
  type ProductListParams,
  type ProductRoutes,
} from "@/lib/product-list-params";
import { cn, focusRing } from "@/lib/utils";
import type { StatusCounts } from "@/server/services/products";
import { ScrollActiveIntoView } from "./scroll-active-into-view";

// Status filters as a segmented control of links (they navigate, so they are
// not ARIA tabs). Each shows the count for the current search. On narrow
// screens the row scrolls inside itself.
export function StatusTabs({
  params,
  counts,
  routes,
}: {
  params: ProductListParams;
  counts: StatusCounts;
  routes: ProductRoutes;
}) {
  const t = useTranslations("Products");
  const format = useFormatter();
  return (
    <ScrollActiveIntoView activeKey={params.status} className="-mx-1 overflow-x-auto px-1 py-1">
      <nav aria-label={t("filtersLabel")}>
        <ul className="inline-flex gap-1 rounded-lg bg-muted p-1">
          {STATUS_FILTERS.map((status) => {
            const active = params.status === status;
            return (
              <li key={status}>
                <Link
                  href={productListPageHref(routes, params, { status })}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors md:h-8",
                    active
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                    focusRing,
                  )}
                >
                  {t(`tabs.${status}`)}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-xs tabular-nums",
                      active ? "bg-muted text-foreground" : "bg-background/60",
                    )}
                  >
                    {format.number(counts[status])}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </ScrollActiveIntoView>
  );
}
