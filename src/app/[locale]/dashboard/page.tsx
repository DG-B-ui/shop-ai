import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { DescriptionLanguageForm } from "@/components/dashboard/description-language-form";
import { Link, redirect } from "@/i18n/navigation";
import { auth } from "@/server/auth";
import { getShopForOwner } from "@/server/services/shops";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard");
  return { title: t("title") };
}

export default function DashboardPage() {
  const t = useTranslations("Dashboard");
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-16">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      {/* headers() is request-time data, so with cacheComponents it streams inside Suspense. */}
      <Suspense fallback={<p>{t("loading")}</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

// The real auth check; src/proxy.ts only redirects early when there is no cookie.
async function DashboardContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const [shop, t] = await Promise.all([
    getShopForOwner(session.user.id),
    getTranslations("Dashboard"),
  ]);

  return (
    <section className="flex flex-col gap-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="font-medium">{t("email")}</dt>
        <dd>{session.user.email}</dd>
        <dt className="font-medium">{t("shop")}</dt>
        <dd>{shop?.name ?? "—"}</dd>
      </dl>
      {shop && (
        <Link href="/dashboard/import" className="self-start underline">
          {t("importLink")}
        </Link>
      )}
      {shop && <DescriptionLanguageForm current={shop.descriptionLanguage} />}
      <SignOutButton />
    </section>
  );
}
