import { DownloadIcon, PackageIcon } from "lucide-react";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { ProductListSkeleton } from "@/components/products/product-list-skeleton";
import { ProductListView } from "@/components/products/product-list-view";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { DEMO_ROUTES, PRODUCT_PAGE_SIZE, parseProductListParams } from "@/lib/product-list-params";
import { listProducts } from "@/server/services/products";
import { getDemoShop } from "@/server/services/shops";

export async function generateMetadata(): Promise<Metadata> {
  const [t, tDemo] = await Promise.all([getTranslations("Products"), getTranslations("Demo")]);
  return { title: `${t("title")} · ${tDemo("metaTitle")}` };
}

// The demo shop's product list: the dashboard's list, linking into /demo, with
// Export as the only action (no import). searchParams are request-time data,
// so the list streams in inside Suspense.
export default function DemoProductsPage({ searchParams }: PageProps<"/[locale]/demo/products">) {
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
      <DemoProductsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DemoProductsContent({ searchParams }: Pick<PageProps<"/[locale]/demo/products">, "searchParams">) {
  const [shop, params, t, tDemo] = await Promise.all([
    getDemoShop(),
    searchParams.then(parseProductListParams),
    getTranslations("Products"),
    getTranslations("Demo"),
  ]);
  const list = shop ? await listProducts({ shopId: shop.id, ...params, pageSize: PRODUCT_PAGE_SIZE }) : null;
  return (
    <ProductListView
      params={params}
      list={list}
      routes={DEMO_ROUTES}
      actions={
        <Button asChild variant="outline">
          <Link href="/demo/export">
            <DownloadIcon aria-hidden="true" />
            {t("exportAction")}
          </Link>
        </Button>
      }
      empty={<EmptyState icon={PackageIcon} title={t("emptyTitle")} description={tDemo("unavailableText")} />}
    />
  );
}
