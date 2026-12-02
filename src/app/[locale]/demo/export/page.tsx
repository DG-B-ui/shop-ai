import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { DemoUnavailable } from "@/components/demo/demo-unavailable";
import { DEMO_SHOPIFY_EXPORT_HREF, ExportSummary } from "@/components/export/export-summary";
import { PageHeader } from "@/components/page-header";
import { CardSkeleton, LoadingState } from "@/components/states/skeletons";
import { getShopifyExportSummary } from "@/server/services/shopify-export";
import { getDemoShop } from "@/server/services/shops";

export async function generateMetadata(): Promise<Metadata> {
  const [t, tDemo] = await Promise.all([getTranslations("Export"), getTranslations("Demo")]);
  return { title: `${t("title")} · ${tDemo("metaTitle")}` };
}

// The demo shop's Shopify export: the dashboard's summary, with the download
// from the public demo route.
export default function DemoExportPage() {
  const t = useTranslations("Export");
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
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
        <DemoExportContent />
      </Suspense>
    </>
  );
}

async function DemoExportContent() {
  const shop = await getDemoShop();
  if (!shop) return <DemoUnavailable />;
  const summary = await getShopifyExportSummary({ shopId: shop.id });
  return <ExportSummary summary={summary} downloadHref={DEMO_SHOPIFY_EXPORT_HREF} />;
}
