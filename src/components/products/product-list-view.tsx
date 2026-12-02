import { PackageIcon, SearchXIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { productListPageHref, type ProductListParams, type ProductRoutes } from "@/lib/product-list-params";
import type { ProductList } from "@/server/services/products";
import { ProductCards } from "./product-cards";
import { ProductListResults, ProductListTransition } from "./product-list-transition";
import { ProductTable } from "./product-table";
import { ProductToolbar } from "./product-toolbar";
import { StatusTabs } from "./status-tabs";

// The product list (header, status tabs, search and sort, table or cards,
// pagination), shared by the dashboard and the read-only demo shop. Every
// link comes from `routes`; what the page may do lives in the slots.
export function ProductListView({
  params,
  list,
  routes,
  actions,
  emptyText,
  emptyAction,
}: {
  params: ProductListParams;
  list: ProductList | null;
  routes: ProductRoutes;
  /** The header's buttons, shown when the shop has products. */
  actions?: ReactNode;
  /** The empty shop's text and action (e.g. Import products). */
  emptyText: string;
  emptyAction?: ReactNode;
}) {
  const t = useTranslations("Products");
  const shopTotal = list?.shopTotal ?? 0;

  const header = (
    <PageHeader
      title={t("title")}
      description={shopTotal > 0 ? t("count", { count: shopTotal }) : undefined}
      actions={shopTotal > 0 ? actions : undefined}
    />
  );

  if (!list || shopTotal === 0) {
    return (
      <>
        {header}
        <EmptyState icon={PackageIcon} title={t("emptyTitle")} description={emptyText} action={emptyAction} />
      </>
    );
  }

  const current = { ...params, page: list.page };
  return (
    <>
      {header}
      <ProductListTransition>
        <div className="flex flex-col gap-4">
          <StatusTabs params={current} counts={list.counts} routes={routes} />
          <ProductToolbar params={current} routes={routes} />
          <ProductListResults>
            {list.total === 0 ? (
              <EmptyState
                icon={SearchXIcon}
                title={t("noResultsTitle")}
                description={t("noResultsText")}
                action={
                  <Button asChild variant="outline">
                    <Link href={routes.products}>{t("clearFilters")}</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <div className="hidden md:block">
                  <ProductTable rows={list.rows} params={current} routes={routes} />
                </div>
                <div className="md:hidden">
                  <ProductCards rows={list.rows} params={current} routes={routes} />
                </div>
                <Pagination
                  page={list.page}
                  pageSize={list.pageSize}
                  total={list.total}
                  hrefForPage={(page) => productListPageHref(routes, current, { page })}
                />
              </>
            )}
          </ProductListResults>
        </div>
      </ProductListTransition>
    </>
  );
}
