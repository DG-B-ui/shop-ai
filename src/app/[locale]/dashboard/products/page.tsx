import { PackageIcon, UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/states/empty-state";
import { LoadingState } from "@/components/states/skeletons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, redirect } from "@/i18n/navigation";
import { auth } from "@/server/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Products");
  return { title: t("title") };
}

// Placeholder until the product list (Phase 1, task 3).
export default function ProductsPage() {
  const t = useTranslations("Products");
  return (
    <>
      <PageHeader title={t("title")} />
      {/* headers() is request-time data, so with cacheComponents it streams inside Suspense. */}
      <Suspense
        fallback={
          <LoadingState>
            <Skeleton className="h-64 w-full rounded-xl" />
          </LoadingState>
        }
      >
        <ProductsContent />
      </Suspense>
    </>
  );
}

async function ProductsContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const t = await getTranslations("Products");
  return (
    <EmptyState
      icon={PackageIcon}
      title={t("comingSoonTitle")}
      description={t("comingSoonText")}
      action={
        <Button asChild>
          <Link href="/dashboard/import">
            <UploadIcon aria-hidden="true" />
            {t("importAction")}
          </Link>
        </Button>
      }
    />
  );
}
