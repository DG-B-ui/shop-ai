import { HistoryIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { Link } from "@/i18n/navigation";
import { productDetailHref, type ProductListParams, type ProductRoutes } from "@/lib/product-list-params";
import { cn } from "@/lib/utils";
import type { VersionSummary } from "@/server/services/description-review";
import { DescriptionStatusBadge } from "./description-status-badge";
import { useSourceLabel } from "./use-source-label";

// The product's description versions, newest first. Each row links to the
// product page showing that version (the latest without ?v=); the shown one is
// marked. The links keep the list state for the page's back link.
export function VersionHistory({
  productId,
  versions,
  shownVersion,
  listParams,
  routes,
}: {
  productId: string;
  versions: VersionSummary[];
  shownVersion: number | null;
  listParams: ProductListParams;
  routes: ProductRoutes;
}) {
  const t = useTranslations("Review.history");
  const format = useFormatter();
  const sourceLabel = useSourceLabel();
  const headingId = useId();
  const latestVersion = versions[0]?.version;
  if (versions.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 sm:p-6">
      <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold">
        <HistoryIcon aria-hidden="true" className="size-5 text-muted-foreground" />
        {t("title")}
      </h2>
      <ol className="-mx-2 flex flex-col">
        {versions.map((version) => {
          const shown = version.version === shownVersion;
          return (
            <li key={version.id}>
              <Link
                href={productDetailHref(
                  routes,
                  productId,
                  listParams,
                  version.version === latestVersion ? null : version.version,
                )}
                aria-current={shown ? "page" : undefined}
                className={cn(
                  "flex min-h-11 flex-col gap-1 rounded-md px-2 py-2 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                  shown && "bg-accent",
                )}
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {t("version", { version: version.version })}
                    {shown && <span className="ml-1.5 font-normal text-muted-foreground">({t("shown")})</span>}
                  </span>
                  {version.status === "approved" && <DescriptionStatusBadge status="approved" />}
                </span>
                <span className="text-muted-foreground">
                  {sourceLabel(version)} · {format.dateTime(version.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
