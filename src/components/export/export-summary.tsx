import { CircleCheckIcon, CircleDashedIcon, DownloadIcon, InfoIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ShopifyExportSummary } from "@/server/services/shopify-export";

// The routes that return the file (outside the locale, like the other APIs):
// the signed-in owner's shop, and the public demo shop (task 7.5).
export const SHOPIFY_EXPORT_HREF = "/api/export/shopify";
export const DEMO_SHOPIFY_EXPORT_HREF = "/api/demo/export/shopify";

// The export page's content, from props only (the page passes the summary;
// the styleguide renders fixed ones): what the file will contain, why other
// products aren't in it, the download, and how to import it into Shopify.
export function ExportSummary({ summary, downloadHref }: { summary: ShopifyExportSummary; downloadHref: string }) {
  const t = useTranslations("Export");
  const id = useId();
  const summaryId = `${id}-summary`;
  const stepsId = `${id}-steps`;
  const nothingId = `${id}-nothing`;
  const canDownload = summary.exportable > 0;

  const excluded: { key: string; text: string }[] = [
    summary.withoutShopifyHandle > 0 && {
      key: "handle",
      text: t("withoutShopifyHandle", { count: summary.withoutShopifyHandle }),
    },
    summary.unsafeTitle > 0 && { key: "unsafe", text: t("unsafeTitle", { count: summary.unsafeTitle }) },
    summary.notApproved > 0 && { key: "notApproved", text: t("notApproved", { count: summary.notApproved }) },
  ].filter((item): item is { key: string; text: string } => Boolean(item));

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <Card labelledBy={summaryId}>
        <h2 id={summaryId} className="text-lg font-semibold">
          {t("summaryTitle")}
        </h2>
        <div className="flex flex-col gap-2">
          <p className="flex items-start gap-2 font-medium">
            {canDownload ? (
              <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
            ) : (
              <CircleDashedIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            )}
            {t("exportable", { count: summary.exportable })}
          </p>
          {canDownload && <p className="text-sm text-muted-foreground">{t("exportableHint")}</p>}
          {summary.newerDraft > 0 && (
            <p className="text-sm text-muted-foreground">{t("newerDraft", { count: summary.newerDraft })}</p>
          )}
        </div>

        {excluded.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("excludedTitle")}</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {excluded.map((item) => (
                <li key={item.key} className="flex items-start gap-2">
                  <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
                  {item.text}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col gap-2 border-t pt-5">
          {canDownload ? (
            <div>
              <Button asChild>
                {/* A plain link: the route answers with an attachment, so the page stays. */}
                <a href={downloadHref} download>
                  <DownloadIcon aria-hidden="true" />
                  {t("download")}
                </a>
              </Button>
            </div>
          ) : (
            <>
              <div>
                <Button disabled aria-describedby={nothingId}>
                  <DownloadIcon aria-hidden="true" />
                  {t("download")}
                </Button>
              </div>
              <p id={nothingId} className="text-sm text-muted-foreground">
                {t("nothingToExport")}
              </p>
            </>
          )}
          <Note>{t("shortDescriptionNote")}</Note>
        </div>
      </Card>

      <Card labelledBy={stepsId}>
        <h2 id={stepsId} className="text-lg font-semibold">
          {t("stepsTitle")}
        </h2>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
          <li>{t("step1")}</li>
          <li>{t("step2")}</li>
          <li>{t("step3")}</li>
          <li>{t("step4")}</li>
        </ol>
        <div className="flex flex-col gap-2 border-t pt-5">
          <Note>{t("titleNote")}</Note>
          <Note>{t("spreadsheetNote")}</Note>
        </div>
      </Card>
    </div>
  );
}

function Card({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  return (
    <section aria-labelledby={labelledBy} className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 sm:p-6">
      {children}
    </section>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
