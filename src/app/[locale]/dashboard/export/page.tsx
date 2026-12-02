import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ExportSummary, SHOPIFY_EXPORT_HREF } from "@/components/export/export-summary";
import { PageHeader } from "@/components/page-header";
import { CardSkeleton, LoadingState } from "@/components/states/skeletons";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/server/auth";
import { getShopifyExportSummary, type ShopifyExportSummary } from "@/server/services/shopify-export";
import { getShopForOwner } from "@/server/services/shops";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Export");
  return { title: t("title") };
}

const EMPTY_SUMMARY: ShopifyExportSummary = {
  total: 0,
  exportable: 0,
  newerDraft: 0,
  withoutShopifyHandle: 0,
  unsafeTitle: 0,
  notApproved: 0,
};

export default function ExportPage() {
  const t = useTranslations("Export");
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {/* headers() is request-time data, so with cacheComponents it streams inside Suspense. */}
      <Suspense
        fallback={
          <LoadingState>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <CardSkeleton lines={4} />
              <CardSkeleton lines={4} />
            </div>
          </LoadingState>
        }
      >
        <ExportContent />
      </Suspense>
    </>
  );
}

// The real auth check; src/proxy.ts only redirects early when there is no
// cookie. The shop comes from the session; the download route checks again.
async function ExportContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const shop = await getShopForOwner(session.user.id);
  const summary = shop ? await getShopifyExportSummary({ shopId: shop.id }) : EMPTY_SUMMARY;
  return <ExportSummary summary={summary} downloadHref={SHOPIFY_EXPORT_HREF} />;
}
