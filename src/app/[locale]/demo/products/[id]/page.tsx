import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { BackLink } from "@/components/products/back-to-list";
import { DescriptionStatusBadge } from "@/components/products/description-status-badge";
import { ProductStatusBadges } from "@/components/products/new-draft-badge";
import { ProductInfo } from "@/components/products/product-info";
import { ReadOnlyDescription } from "@/components/products/read-only-description";
import { VersionHistory } from "@/components/products/version-history";
import { CardSkeleton, LoadingState, PageHeaderSkeleton } from "@/components/states/skeletons";
import type { DescriptionDto } from "@/lib/generation-events";
import {
  DEFAULT_PRODUCT_LIST_PARAMS,
  DEMO_ROUTES,
  parseProductListParams,
  parseVersionParam,
  productDetailHref,
  productListHref,
  type ProductListParams,
} from "@/lib/product-list-params";
import { getVersion, listVersions, type VersionSummary } from "@/server/services/description-review";
import { getProduct, type ProductDetail } from "@/server/services/products";
import { getDemoShop } from "@/server/services/shops";

type Props = PageProps<"/[locale]/demo/products/[id]">;

// The demo shop's product, loaded once per request for both the tab title and
// the page (React cache dedupes the calls). Null for a malformed or unknown id.
const loadDemoProduct = cache(async (id: string) => {
  const productId = z.uuid().safeParse(id);
  if (!productId.success) return null;
  const shop = await getDemoShop();
  const product = shop ? await getProduct({ shopId: shop.id, productId: productId.data }) : null;
  return shop && product ? { shop, product } : null;
});

// The tab names the product; the list's title for a missing one.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, tDemo, { id }] = await Promise.all([getTranslations("Products"), getTranslations("Demo"), params]);
  const found = await loadDemoProduct(id);
  return { title: `${found ? found.product.name : t("title")} · ${tDemo("metaTitle")}` };
}

// A demo product: its data, the description version on screen (the latest,
// or an older one with ?v=) and the version history, all read-only. The same
// layout as the dashboard's product page, without generation and review.
export default function DemoProductPage({ params, searchParams }: Props) {
  return (
    <>
      <div>
        <Suspense fallback={<BackLink href={productListHref(DEMO_ROUTES, DEFAULT_PRODUCT_LIST_PARAMS)} />}>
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
        <DemoProductContent params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function BackToList({ searchParams }: Pick<Props, "searchParams">) {
  return <BackLink href={productListHref(DEMO_ROUTES, parseProductListParams(await searchParams))} />;
}

// A product of another shop (or a malformed id) is a 404: only the demo
// shop's products are reachable here.
async function DemoProductContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const found = await loadDemoProduct((await params).id);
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

  return <DemoProductView product={product} shown={older ?? latest} versions={versions} listParams={listParams} />;
}

function DemoProductView({
  product,
  shown,
  versions,
  listParams,
}: {
  product: ProductDetail;
  shown: DescriptionDto | null;
  versions: VersionSummary[];
  listParams: ProductListParams;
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
          <ReadOnlyDescription
            shown={shown}
            parentVersion={parentVersion}
            latestVersion={latest?.version ?? null}
            latestHref={productDetailHref(DEMO_ROUTES, product.id, listParams)}
            hasNewDraft={product.hasNewDraft && shown?.status === "approved"}
          />
        </div>
        <div className="xl:col-start-1 xl:row-start-2">
          <VersionHistory
            productId={product.id}
            versions={versions}
            shownVersion={shown?.version ?? null}
            listParams={listParams}
            routes={DEMO_ROUTES}
          />
        </div>
      </div>
    </>
  );
}
