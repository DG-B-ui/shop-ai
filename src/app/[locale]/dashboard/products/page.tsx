import { DownloadIcon, UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ProductListSkeleton } from "@/components/products/product-list-skeleton";
import { ProductListView } from "@/components/products/product-list-view";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { DASHBOARD_ROUTES, PRODUCT_PAGE_SIZE, parseProductListParams } from "@/lib/product-list-params";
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
  const t = await getTranslations("Products");
  const list: ProductList | null = shop
    ? await listProducts({ shopId: shop.id, ...params, pageSize: PRODUCT_PAGE_SIZE })
    : null;
  return (
    <ProductListView
      params={params}
      list={list}
      routes={DASHBOARD_ROUTES}
      actions={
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
      }
      emptyText={t("emptyText")}
      emptyAction={
        <Button asChild>
          <Link href="/dashboard/import">
            <UploadIcon aria-hidden="true" />
            {t("importAction")}
          </Link>
        </Button>
      }
    />
  );
}
