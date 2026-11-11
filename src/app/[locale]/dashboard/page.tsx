import { PackageIcon, UploadIcon, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { DescriptionLanguageForm } from "@/components/dashboard/description-language-form";
import { PageHeader } from "@/components/page-header";
import { CardSkeleton, LoadingState } from "@/components/states/skeletons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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

  return (
    <div className="flex flex-col gap-6">
      {shop && (
        <Card>
          <CardHeader>
            <h2 className="text-lg leading-none font-semibold">{t("getStartedTitle")}</h2>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              <ActionRow
                icon={UploadIcon}
                title={t("importCardTitle")}
                text={t("importCardText")}
                action={
                  <Button asChild>
                    <Link href="/dashboard/import">{t("importLink")}</Link>
                  </Button>
                }
              />
              <ActionRow
                icon={PackageIcon}
                title={t("productsCardTitle")}
                text={t("productsCardText")}
                action={
                  <Button asChild variant="outline">
                    <Link href="/dashboard/products">{t("productsLink")}</Link>
                  </Button>
                }
              />
            </ul>
          </CardContent>
        </Card>
      )}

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

function ActionRow({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-medium">{title}</h3>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
      </div>
      <div className="shrink-0 sm:ml-4">{action}</div>
    </li>
  );
}
