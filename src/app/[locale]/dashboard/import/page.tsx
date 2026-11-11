import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CsvImport } from "@/components/import/csv-import";
import { Link, redirect } from "@/i18n/navigation";
import { auth } from "@/server/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("CsvImport");
  return { title: t("title") };
}

export default function ImportPage() {
  const t = useTranslations("CsvImport");
  const tDashboard = useTranslations("Dashboard");
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-16">
      <Link href="/dashboard" className="text-sm underline">
        {t("backToDashboard")}
      </Link>
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p>{t("intro")}</p>
      {/* headers() is request-time data, so with cacheComponents it streams inside Suspense. */}
      <Suspense fallback={<p>{tDashboard("loading")}</p>}>
        <ImportContent />
      </Suspense>
    </main>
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
