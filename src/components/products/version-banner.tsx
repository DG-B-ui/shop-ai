import { InfoIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Link } from "@/i18n/navigation";
import type { productDetailHref } from "@/lib/product-list-params";

// On an older version (?v=): it's read-only, and the way back to the latest.
export function VersionBanner({
  version,
  latestVersion,
  latestHref,
}: {
  version: number;
  latestVersion: number;
  latestHref: ReturnType<typeof productDetailHref>;
}) {
  const t = useTranslations("Review.older");
  return (
    <Alert variant="info">
      <InfoIcon aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>
          {t("banner", { version })} {t("latestIs", { latest: latestVersion })}
        </span>
        <Link href={latestHref} className="font-medium text-primary underline underline-offset-4 hover:text-primary-hover">
          {t("backToLatest")}
        </Link>
      </AlertDescription>
    </Alert>
  );
}
