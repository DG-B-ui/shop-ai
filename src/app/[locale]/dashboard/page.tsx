import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { DescriptionLanguageForm } from "@/components/dashboard/description-language-form";
import { NextActionCard } from "@/components/dashboard/next-action-card";
import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { PageHeader } from "@/components/page-header";
import { CardSkeleton, LoadingState } from "@/components/states/skeletons";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { redirect } from "@/i18n/navigation";
import { nextAction } from "@/lib/next-action";
import { auth } from "@/server/auth";
import { countProducts } from "@/server/services/products";
import { getShopForOwner } from "@/server/services/shops";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard");
  return { title: t("title") };
}

export default function DashboardPage() {
  const t = useTranslations("Dashboard");
  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      {/* headers() is request-time data, so with cacheComponents it streams inside Suspense. */}
      <Suspense
        fallback={
          <LoadingState>
            <CardSkeleton lines={4} />
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <CardSkeleton />
              <CardSkeleton lines={2} />
            </div>
          </LoadingState>
        }
      >
        <DashboardContent />
      </Suspense>
    </>
  );
}

// The real auth check; src/proxy.ts only redirects early when there is no cookie.
// The shop name is in the header (once), so it isn't repeated here.
async function DashboardContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const [shop, t] = await Promise.all([
    getShopForOwner(session.user.id),
    getTranslations("Dashboard"),
  ]);
  const next = shop ? nextAction(await countProducts({ shopId: shop.id })) : null;

  return (
    <div className="flex flex-col gap-6">
      {next?.kind === "empty" && <OnboardingSteps />}
      {next && next.kind !== "empty" && <NextActionCard next={next} />}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {shop && (
          <Card>
            <CardHeader>
              <h2 className="text-lg leading-none font-semibold">{t("settingsTitle")}</h2>
            </CardHeader>
            <CardContent>
              <DescriptionLanguageForm current={shop.descriptionLanguage} />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <h2 className="text-lg leading-none font-semibold">{t("accountTitle")}</h2>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="flex flex-col gap-1">
              <dt className="text-sm text-muted-foreground">{t("email")}</dt>
              <dd className="font-medium break-all">{session.user.email}</dd>
            </dl>
            <SignOutButton />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
