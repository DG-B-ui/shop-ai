import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CsvImport } from "@/components/import/csv-import";
import { PageHeader } from "@/components/page-header";
import { CardSkeleton, LoadingState } from "@/components/states/skeletons";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/server/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CsvImport");
  return { title: t("title") };
}

export default function ImportPage() {
  const t = useTranslations("CsvImport");
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      {/* headers() is request-time data, so with cacheComponents it streams inside Suspense. */}
      <Suspense
        fallback={
          <LoadingState>
            <CardSkeleton lines={2} />
          </LoadingState>
        }
      >
        <ImportContent />
      </Suspense>
    </>
  );
}

// The real auth check; src/proxy.ts only redirects early when there is no
// cookie. The actions check the session again on every call.
async function ImportContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  return <CsvImport />;
}
