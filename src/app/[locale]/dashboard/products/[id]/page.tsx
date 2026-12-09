import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { BackLink } from "@/components/products/back-to-list";
import { DescriptionStatusBadge } from "@/components/products/description-status-badge";
import { ProductStatusBadges } from "@/components/products/new-draft-badge";
import { ProductDescription } from "@/components/products/product-description";
import { ProductInfo } from "@/components/products/product-info";
import { VersionHistory } from "@/components/products/version-history";
import { CardSkeleton, LoadingState, PageHeaderSkeleton } from "@/components/states/skeletons";
import { redirect } from "@/i18n/navigation";
import type { DescriptionDto } from "@/lib/generation-events";
import type { QuotaView } from "@/lib/generation-ui";
import { SITE_NAME } from "@/lib/metadata";
import {
  DASHBOARD_ROUTES,
  DEFAULT_PRODUCT_LIST_PARAMS,
  parseProductListParams,
  parseVersionParam,
  productDetailHref,
  productListHref,
  type ProductListParams,
} from "@/lib/product-list-params";
import { auth } from "@/server/auth";
import { getVersion, listVersions, type VersionSummary } from "@/server/services/description-review";
import { getGenerationQuota } from "@/server/services/generation-quota";
import { getProduct, type ProductDetail } from "@/server/services/products";
import { usablePhotoUrl } from "@/lib/photo-url";
import { getShopForOwner } from "@/server/services/shops";

type Props = PageProps<"/[locale]/dashboard/products/[id]">;

// The session and the product, loaded once per request for both the tab
// title and the page (React cache dedupes the calls).
const loadSession = cache(async () => auth.api.getSession({ headers: await headers() }));

const loadProduct = cache(async (userId: string, productId: string) => {
  const shop = await getShopForOwner(userId);
  const product = shop ? await getProduct({ shopId: shop.id, productId }) : null;
  return shop && product ? { shop, product } : null;
});

// The tab names the product; the list's title for a missing one.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, session, { id }] = await Promise.all([getTranslations("Products"), loadSession(), params]);
  const productId = z.uuid().safeParse(id);
  const found = session && productId.success ? await loadProduct(session.user.id, productId.data) : null;
  return { title: found ? `${found.product.name} · ${SITE_NAME}` : t("title") };
}

// The product and its description: the latest version (or an older one with
// ?v=, read-only), review (approve, edit into a new version), streamed
// generation of a new draft, and the version history. params, searchParams
// and headers() are request-time data, so with cacheComponents each part
// streams inside Suspense.
export default function ProductPage({ params, searchParams }: Props) {
  return (
    <>
      <div>
        <Suspense fallback={<BackLink href={productListHref(DASHBOARD_ROUTES, DEFAULT_PRODUCT_LIST_PARAMS)} />}>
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
        <ProductContent params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// Back to the list the product was opened from: the product links carry the
// list's search, filter, page and sort (productDetailHref).
async function BackToList({ searchParams }: Pick<Props, "searchParams">) {
  return <BackLink href={productListHref(DASHBOARD_ROUTES, parseProductListParams(await searchParams))} />;
}

// Another shop's product (or a malformed id) is a 404, the same as a missing
// one, so product ids from other shops are not revealed.
async function ProductContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const session = await loadSession();
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const { id } = await params;
  const productId = z.uuid().safeParse(id);
  if (!productId.success) notFound();

  const [found, quota] = await Promise.all([
    loadProduct(session.user.id, productId.data),
    getGenerationQuota({ userId: session.user.id }),
  ]);
  if (!found) notFound();
  const { shop, product } = found;

  const query = await searchParams;
  const listParams = parseProductListParams(query);
  // An unknown or invalid ?v= shows the latest version.
  const requested = parseVersionParam(query);
  const latest = product.latestDescription;
  const [versions, older] = await Promise.all([
    listVersions({ shopId: shop.id, productId: product.id }),
    requested !== null && latest && requested !== latest.version
      ? getVersion({ shopId: shop.id, productId: product.id, version: requested })
      : null,
  ]);

  return (
    <ProductView
      product={product}
      shown={older ?? latest}
      versions={versions}
      listParams={listParams}
      quota={{ remaining: quota.remaining, blockedBy: quota.blockedBy, resetsAt: quota.resetsAt.toISOString() }}
    />
  );
}

function ProductView({
  product,
  shown,
  versions,
  listParams,
  quota,
}: {
  product: ProductDetail;
  /** The version on screen: the latest, or the one asked for with ?v=. */
  shown: DescriptionDto | null;
  versions: VersionSummary[];
  listParams: ProductListParams;
  quota: QuotaView;
}) {
  const t = useTranslations("Products");
  const latest = product.latestDescription;
  const parentVersion = versions.find((version) => version.id === shown?.id)?.parentVersion ?? null;
  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <span className="flex flex-wrap items-center gap-3">
            {product.sku && <span className="font-mono text-sm">{t("skuValue", { sku: product.sku })}</span>}
            <ProductStatusBadges hasNewDraft={product.hasNewDraft}>
              <DescriptionStatusBadge status={product.status} />
            </ProductStatusBadges>
          </span>
        }
      />
      {/* Narrow: info, description, versions. From xl: info and versions on the left. */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[20rem_minmax(0,1fr)] xl:grid-rows-[auto_1fr]">
        <div className="xl:col-start-1 xl:row-start-1">
          <ProductInfo product={product} />
        </div>
        <div className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          {/* A new latest version or another version on screen remounts it, so
              a finished run's state and an open editor reset. */}
          <ProductDescription
            key={`${latest?.id ?? "none"}:${shown?.id ?? "none"}`}
            productId={product.id}
            saved={shown}
            parentVersion={parentVersion}
            latestVersion={latest?.version ?? null}
            latestHref={productDetailHref(DASHBOARD_ROUTES, product.id, listParams)}
            quota={quota}
            hasApproved={product.status === "approved"}
            hasNewDraft={product.hasNewDraft && shown?.status === "approved"}
            photoUrl={usablePhotoUrl(product.imageUrl)}
          />
        </div>
        <div className="xl:col-start-1 xl:row-start-2">
          <VersionHistory
            productId={product.id}
            versions={versions}
            shownVersion={shown?.version ?? null}
            listParams={listParams}
            routes={DASHBOARD_ROUTES}
          />
        </div>
      </div>
    </>
  );
}
