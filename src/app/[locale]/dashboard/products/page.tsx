import { DownloadIcon, PackageIcon, SearchXIcon, UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { ProductCards } from "@/components/products/product-cards";
import { ProductListResults, ProductListTransition } from "@/components/products/product-list-transition";
import { ProductListSkeleton } from "@/components/products/product-list-skeleton";
import { ProductTable } from "@/components/products/product-table";
import { ProductToolbar } from "@/components/products/product-toolbar";
import { StatusTabs } from "@/components/products/status-tabs";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import {
  PRODUCT_PAGE_SIZE,
  PRODUCTS_PATH,
  parseProductListParams,
  productListQuery,
  type ProductListParams,
} from "@/lib/product-list-params";
import { auth } from "@/server/auth";
import { listProducts, type ProductList } from "@/server/services/products";
import { getShopForOwner } from "@/server/services/shops";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Products");
  return { title: t("title") };
}

// The list reads the session and the search params (both request-time under
// Cache Components), so it streams in; the fallback already shows the title.
export default function ProductsPage({ searchParams }: PageProps<"/[locale]/dashboard/products">) {
  const t = useTranslations("Products");
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title={t("title")} />
          <ProductListSkeleton />
        </>
      }
    >
      <ProductsContent searchParams={searchParams} />
    </Suspense>
  );
}

// The real auth check; src/proxy.ts only redirects early when there is no
// cookie. The shop always comes from the session, never from the URL.
async function ProductsContent({
  searchParams,
}: Pick<PageProps<"/[locale]/dashboard/products">, "searchParams">) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const [shop, params] = await Promise.all([
    getShopForOwner(session.user.id),
    searchParams.then(parseProductListParams),
  ]);
  const list: ProductList | null = shop
    ? await listProducts({ shopId: shop.id, ...params, pageSize: PRODUCT_PAGE_SIZE })
    : null;
  return <ProductListView params={params} list={list} />;
}

function ProductListView({ params, list }: { params: ProductListParams; list: ProductList | null }) {
  const t = useTranslations("Products");
  const shopTotal = list?.shopTotal ?? 0;

  const header = (
    <PageHeader
      title={t("title")}
      description={shopTotal > 0 ? t("count", { count: shopTotal }) : undefined}
      actions={
        shopTotal > 0 && (
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard/import">
                <UploadIcon aria-hidden="true" />
                {t("importAction")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/export">
                <DownloadIcon aria-hidden="true" />
                {t("exportAction")}
              </Link>
            </Button>
          </>
        )
      }
    />
  );

  if (!list || shopTotal === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={PackageIcon}
          title={t("emptyTitle")}
          description={t("emptyText")}
          action={
            <Button asChild>
              <Link href="/dashboard/import">
                <UploadIcon aria-hidden="true" />
                {t("importAction")}
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  const current = { ...params, page: list.page };
  return (
    <>
      {header}
      <ProductListTransition>
        <div className="flex flex-col gap-4">
          <StatusTabs params={current} counts={list.counts} />
          <ProductToolbar params={current} />
          <ProductListResults>
            {list.total === 0 ? (
              <EmptyState
                icon={SearchXIcon}
                title={t("noResultsTitle")}
                description={t("noResultsText")}
                action={
                  <Button asChild variant="outline">
                    <Link href={PRODUCTS_PATH}>{t("clearFilters")}</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <div className="hidden md:block">
                  <ProductTable rows={list.rows} params={current} />
                </div>
                <div className="md:hidden">
                  <ProductCards rows={list.rows} params={current} />
                </div>
                <Pagination
                  page={list.page}
                  pageSize={list.pageSize}
                  total={list.total}
                  hrefForPage={(page) => ({
                    pathname: PRODUCTS_PATH,
                    query: productListQuery(current, { page }),
                  })}
                />
              </>
            )}
          </ProductListResults>
        </div>
      </ProductListTransition>
    </>
  );
}
