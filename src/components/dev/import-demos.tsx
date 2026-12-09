"use client";

// The CSV import's interactive pieces for the dev-only styleguide: the drop
// zone in each state and the mobile preview cards. Fixed sample data; nothing
// is uploaded. Labels are hardcoded English (dev tool, not product UI).

import { useTranslations } from "next-intl";
import { useState } from "react";
import { CsvDropZone } from "@/components/import/csv-drop-zone";
import { ImportPreviewCards } from "@/components/import/preview-cards";
import type { PreviewIssueItem } from "@/components/import/preview-issue-row";
import type { PreviewRow } from "@/server/services/csv-import";

const SAMPLE_FILE_TEXT = "Title,URL handle,Price\n".padEnd(12_400, "x");

const PREVIEW_ROWS: PreviewRow[] = [
  { row: 2, status: "new", handle: "cana-ceramica-albastra-350-ml", name: "Cană ceramică albastră 350 ml", sku: "CAN-350-BL", priceCell: "49.90", price: "49.90", errors: [], warnings: [] },
  { row: 3, status: "update", handle: "ceai-verde-sencha", name: "Ceai verde Sencha 100 g", sku: "CEA-SEN-100", priceCell: "32", price: "32.00", errors: [], warnings: [] },
  { row: 4, status: "error", handle: null, name: "", sku: "TRI-001", priceCell: "", price: null, errors: [{ code: "nameRequired", row: 4 }], warnings: [] },
  { row: 5, status: "new", handle: "sosete-lana-merinos", name: "Șosete din lână merinos, mărimea 39–42", sku: "", priceCell: "39", price: "39.00", errors: [], warnings: [{ code: "rowNoMatchKey", row: 5 }] },
  { row: 6, status: "error", handle: "lumanare-parfumata", name: "Lumânare parfumată cu ceară de soia", sku: "LUM-SOI-01", priceCell: "abc", price: null, errors: [{ code: "invalidPrice", row: 6, value: "abc" }], warnings: [] },
];

export function DropZoneStatesDemo() {
  const [file] = useState(() => new File([SAMPLE_FILE_TEXT], "produse-shopify.csv", { type: "text/csv" }));
  const states = [
    { label: "idle", props: { file: null, invalid: false } },
    { label: "dragging a file over it", props: { file: null, invalid: false, dragging: true } },
    { label: "file chosen", props: { file, invalid: false } },
    { label: "refused file (not a CSV / too big)", props: { file: null, invalid: true } },
  ];
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {states.map((state) => (
        <div key={state.label} className="flex flex-col gap-2">
          <p className="font-mono text-xs text-muted-foreground">{state.label}</p>
          <CsvDropZone inputKey={0} onFile={() => {}} {...state.props} />
        </div>
      ))}
    </div>
  );
}

export function PreviewCardsDemo() {
  const t = useTranslations("CsvImport");
  const issuesOf = (row: PreviewRow): PreviewIssueItem[] => [
    ...row.errors.map((issue) => ({
      kind: "error" as const,
      key: issue.code,
      text: t(`errors.${issue.code}`, { value: issue.value ?? "", limit: issue.limit ?? 0 }),
    })),
    ...row.warnings.map((issue) => ({ kind: "warning" as const, key: issue.code, text: t(`warnings.${issue.code}`) })),
  ];
  return (
    <div className="max-w-sm">
      <ImportPreviewCards rows={PREVIEW_ROWS} issuesOf={issuesOf} />
    </div>
  );
}
