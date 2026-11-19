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
import { ProductGeneration } from "@/components/products/product-generation";
import { ProductInfo } from "@/components/products/product-info";
import { CardSkeleton, LoadingState, PageHeaderSkeleton } from "@/components/states/skeletons";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import type { QuotaView } from "@/lib/generation-ui";
import {
  DEFAULT_PRODUCT_LIST_PARAMS,
  parseProductListParams,
  productListHref,
} from "@/lib/product-list-params";
import { auth } from "@/server/auth";
import { getGenerationQuota } from "@/server/services/generation-quota";
import { getProduct, type ProductDetail } from "@/server/services/products";
import { getShopForOwner } from "@/server/services/shops";

type Props = PageProps<"/[locale]/dashboard/products/[id]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Products");
  return { title: t("title") };
}

// The product and its latest description, with streamed generation of a new
// draft. params, searchParams and headers() are request-time data, so with
// cacheComponents each part streams inside Suspense.
export default function ProductPage({ params, searchParams }: Props) {
  return (
    <>
      <div>
        <Suspense fallback={<BackLink href={productListHref(DEFAULT_PRODUCT_LIST_PARAMS)} />}>
          <BackToList searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense
        fallback={
          <LoadingState>
            <PageHeaderSkeleton />
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
              <CardSkeleton lines={5} />
              <CardSkeleton lines={8} />
            </div>
          </LoadingState>
        }
      >
        <ProductContent params={params} />
      </Suspense>
    </>
  );
}

// Back to the list the product was opened from: the product links carry the
// list's search, filter, page and sort (productDetailHref).
async function BackToList({ searchParams }: Pick<Props, "searchParams">) {
  return <BackLink href={productListHref(parseProductListParams(await searchParams))} />;
}

function BackLink({ href }: { href: ReturnType<typeof productListHref> }) {
  const t = useTranslations("Products");
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link href={href}>
        <ArrowLeftIcon aria-hidden="true" />
        {t("backToList")}
      </Link>
    </Button>
  );
}

// Another shop's product (or a malformed id) is a 404, the same as a missing
// one, so product ids from other shops are not revealed.
async function ProductContent({ params }: Pick<Props, "params">) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const { id } = await params;
  const productId = z.uuid().safeParse(id);
  if (!productId.success) notFound();

  const [shop, quota] = await Promise.all([
    getShopForOwner(session.user.id),
    getGenerationQuota({ userId: session.user.id }),
  ]);
  const product = shop ? await getProduct({ shopId: shop.id, productId: productId.data }) : null;
  if (!product) notFound();

  return (
    <ProductView
      product={product}
      quota={{ remaining: quota.remaining, blockedBy: quota.blockedBy, resetsAt: quota.resetsAt.toISOString() }}
    />
  );
}

function ProductView({ product, quota }: { product: ProductDetail; quota: QuotaView }) {
  const t = useTranslations("Products");
  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            {product.sku && <span className="font-mono text-sm">{t("skuValue", { sku: product.sku })}</span>}
            <DescriptionStatusBadge status={product.status} />
          </span>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <ProductInfo product={product} />
        {/* A new saved version remounts it, so a finished run's state resets. */}
        <ProductGeneration
          key={product.latestDescription?.id ?? "none"}
          productId={product.id}
          saved={product.latestDescription}
          quota={quota}
          hasApproved={product.status === "approved"}
        />
      </div>
    </>
  );
}
