"use client";

import { useLocale, useTranslations } from "next-intl";
import { ListCard, ListCardList } from "@/components/list-card";
import { StatusBadge } from "@/components/status-badge";
import { formatPreviewPrice } from "@/lib/import-price";
import type { PreviewRow } from "@/server/services/csv-import";
import { IMPORT_STATUS_BADGE } from "./import-status";
import { previewCardIssueClass, PreviewIssueList, type PreviewIssueItem } from "./preview-issue-row";

// The import preview below md: one card per row (the table's columns as
// title, badge and facts), with the row's errors and warnings under it.
export function ImportPreviewCards({
  rows,
  issuesOf,
}: {
  rows: PreviewRow[];
  /** The row's translated errors and warnings (the same as the table's strip). */
  issuesOf: (row: PreviewRow) => PreviewIssueItem[];
}) {
  const t = useTranslations("CsvImport");
  const locale = useLocale();

  return (
    <ListCardList label={t("previewTableLabel")}>
      {rows.map((row) => {
        const issues = issuesOf(row);
        return (
          <ListCard
            key={row.row}
            title={row.name || "—"}
            subtitle={t("rowValue", { row: row.row })}
            badge={<StatusBadge {...IMPORT_STATUS_BADGE[row.status]}>{t(`status.${row.status}`)}</StatusBadge>}
            meta={
              <>
                <span>
                  {t("handleColumn")}: <span className="font-mono text-xs break-all">{row.handle ?? "—"}</span>
                </span>
                <span>
                  {t("skuColumn")}: <span className="font-mono text-xs">{row.sku || "—"}</span>
                </span>
                <span className="tabular-nums">
                  {t("priceColumn")}: {formatPreviewPrice(row, locale)}
                </span>
              </>
            }
            footer={
              issues.length > 0 && (
                <PreviewIssueList rowLabel={t("rowValue", { row: row.row })} issues={issues} />
              )
            }
            className={previewCardIssueClass(issues)}
          />
        );
      })}
    </ListCardList>
  );
}
