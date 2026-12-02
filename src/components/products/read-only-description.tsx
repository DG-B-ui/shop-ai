import { FileTextIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/states/empty-state";
import type { DescriptionDto } from "@/lib/generation-events";
import type { productDetailHref } from "@/lib/product-list-params";
import { DescriptionPanel } from "./description-panel";
import { VersionBanner } from "./version-banner";

// The demo shop's description card (task 7.5): the version on screen, read
// only. Same layout as the product page's card, without generation, review
// or editing, and without the usage quota.
export function ReadOnlyDescription({
  shown,
  parentVersion,
  latestVersion,
  latestHref,
  hasNewDraft,
}: {
  /** The version on screen: the latest, or an older one (?v=). */
  shown: DescriptionDto | null;
  /** The version `shown` was edited from. */
  parentVersion: number | null;
  latestVersion: number | null;
  /** The page showing the latest version, keeping the list state. */
  latestHref: ReturnType<typeof productDetailHref>;
  /** The shown version is approved and a newer draft exists. */
  hasNewDraft: boolean;
}) {
  const t = useTranslations("ProductPage");
  const tDemo = useTranslations("Demo");
  const older = shown !== null && latestVersion !== null && shown.version < latestVersion;

  return (
    <section
      aria-labelledby="read-only-description-title"
      className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 sm:p-6"
    >
      <h2 id="read-only-description-title" className="text-lg font-semibold">
        {t("descriptionTitle")}
      </h2>
      {older && <VersionBanner version={shown.version} latestVersion={latestVersion} latestHref={latestHref} />}
      <div className="border-t pt-5">
        {shown ? (
          <DescriptionPanel mode="saved" description={shown} parentVersion={parentVersion} hasNewDraft={hasNewDraft} />
        ) : (
          <EmptyState
            icon={FileTextIcon}
            headingLevel="h3"
            title={tDemo("noDescriptionTitle")}
            description={tDemo("noDescriptionText")}
          />
        )}
      </div>
    </section>
  );
}
