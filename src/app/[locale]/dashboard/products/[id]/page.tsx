import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { DescriptionStatusBadge } from "@/components/products/description-status-badge";
import { CardSkeleton, LoadingState, PageHeaderSkeleton } from "@/components/states/skeletons";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { PRODUCTS_PATH } from "@/lib/product-list-params";
import { auth } from "@/server/auth";
import { getProduct, type ProductSummary } from "@/server/services/products";
import { getShopForOwner } from "@/server/services/shops";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Products");
  return { title: t("title") };
}

// Placeholder until Task 4 (product page + streamed generation).
export default function ProductPage({ params }: PageProps<"/[locale]/dashboard/products/[id]">) {
  const t = useTranslations("Products");
  return (
    <>
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={PRODUCTS_PATH}>
            <ArrowLeftIcon aria-hidden="true" />
            {t("backToList")}
          </Link>
        </Button>
      </div>
      {/* headers() and params are request-time data, so with cacheComponents this streams inside Suspense. */}
      <Suspense
        fallback={
          <LoadingState>
            <PageHeaderSkeleton />
            <CardSkeleton lines={1} />
          </LoadingState>
        }
      >
        <ProductContent params={params} />
      </Suspense>
    </>
  );
}

// Another shop's product (or a malformed id) is a 404, the same as a missing
// one, so product ids from other shops are not revealed.
async function ProductContent({ params }: Pick<PageProps<"/[locale]/dashboard/products/[id]">, "params">) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const { id } = await params;
  const productId = z.uuid().safeParse(id);
  if (!productId.success) notFound();

  const shop = await getShopForOwner(session.user.id);
  const product = shop ? await getProduct({ shopId: shop.id, productId: productId.data }) : null;
  if (!product) notFound();

  return <ProductSummaryView product={product} />;
}

function ProductSummaryView({ product }: { product: ProductSummary }) {
  const t = useTranslations("Products");
  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            {product.sku && (
              <span className="font-mono text-sm">{t("skuValue", { sku: product.sku })}</span>
            )}
            <DescriptionStatusBadge status={product.status} />
          </span>
        }
      />
      <p className="text-muted-foreground">{t("detailComingSoon")}</p>
    </>
  );
}
