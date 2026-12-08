"use client";

import {
  CircleAlertIcon,
  CircleCheckIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { toast } from "sonner";
import {
  confirmImportAction,
  previewImportAction,
} from "@/app/[locale]/dashboard/import/actions";
import { Spinner } from "@/components/states/spinner";
import { TableSkeleton } from "@/components/states/skeletons";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, focusRing } from "@/lib/utils";
import {
  MAX_FILE_BYTES,
  MAX_FILE_MB,
  MAX_ROWS,
  type ImportErrorCode,
  type ImportIssue,
  type ImportWarningCode,
} from "@/lib/import-issues";
import { formatPreviewPrice } from "@/lib/import-price";
import { PRODUCT_FIELDS, type ImportMapping, type ProductField } from "@/lib/import-mapping";
import type { ImportPreview, PreviewStatus } from "@/server/services/csv-import";
import { IMPORT_STATUS_BADGE } from "./import-status";
import { PREVIEW_COLUMN_CLASSES, PREVIEW_COLUMN_COUNT } from "./preview-columns";
import {
  previewRowIssueClass,
  PreviewIssueRow,
  type PreviewIssueItem,
} from "./preview-issue-row";

// Re-running the preview on every select change would send the file once per
// click; wait until the owner pauses.
const PREVIEW_DEBOUNCE_MS = 400;

const IGNORE = "";

// The made-up Shopify export for testers (public/samples/, task 9).
const SAMPLE_CSV_PATH = "/samples/produse-exemplu.csv";

const STATUSES: readonly PreviewStatus[] = ["new", "update", "error"];

type Result = { inserted: number; updated: number; skipped: number };

// Upload → preview with column mapping → confirm → result. Stateless on the
// server: the File stays here and is sent again with every preview and with
// the confirmation.
export function CsvImport() {
  const t = useTranslations("CsvImport");
  const locale = useLocale();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [error, setError] = useState<ImportErrorCode | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [inputKey, setInputKey] = useState(0);
  // A mapping change is waiting for the debounce before it is previewed.
  const [mappingPending, setMappingPending] = useState(false);
  const [previewing, startPreview] = useTransition();
  const [confirming, startConfirm] = useTransition();
  // Only the latest preview request may update the screen.
  const latestRequest = useRef(0);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cancel a scheduled preview when the page is left.
  useEffect(
    () => () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    },
    [],
  );

  function clearDebounce() {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = null;
    setMappingPending(false);
  }

  function formData(upload: File, columns: ImportMapping | null): FormData {
    const data = new FormData();
    data.set("file", upload);
    if (columns) data.set("mapping", JSON.stringify(columns));
    return data;
  }

  function runPreview(upload: File, columns: ImportMapping | null) {
    const request = ++latestRequest.current;
    startPreview(async () => {
      const response = await previewImportAction(formData(upload, columns));
      if (request !== latestRequest.current) return;
      if (response.ok) {
        setPreview(response.preview);
        setMapping(response.preview.mapping);
        setError(null);
      } else {
        setError(response.error);
      }
    });
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0] ?? null;
    clearDebounce();
    latestRequest.current++;
    setPreview(null);
    setMapping(null);
    setResult(null);
    setFile(chosen);
    if (!chosen) return;
    if (chosen.size > MAX_FILE_BYTES) {
      setError("tooLarge");
      return;
    }
    setError(null);
    runPreview(chosen, null);
  }

  function handleMapping(column: number, value: string) {
    if (!file || !mapping) return;
    const field = value === IGNORE ? null : (value as ProductField);
    // A field fills one column: choosing it here frees it elsewhere.
    const next = mapping.map((current, i) =>
      i === column ? field : current === field ? null : current,
    );
    setMapping(next);
    clearDebounce();
    setMappingPending(true);
    debounceTimer.current = setTimeout(() => {
      debounceTimer.current = null;
      setMappingPending(false);
      runPreview(file, next);
    }, PREVIEW_DEBOUNCE_MS);
  }

  function handleConfirm() {
    if (!file || !mapping) return;
    startConfirm(async () => {
      const response = await confirmImportAction(formData(file, mapping));
      if (!response.ok) {
        setError(response.error);
        toast.error(t("importFailed"), {
          description: issueText({ code: response.error, row: null, limit: MAX_FILE_MB }),
        });
      } else if (response.result.ok) {
        const { inserted, updated, skipped } = response.result;
        setResult(response.result);
        setError(null);
        toast.success(t("resultTitle"), {
          description: t("result", { inserted, updated, skipped }),
        });
      } else {
        const { fileErrors } = response.result;
        setPreview((current) => (current ? { ...current, fileErrors, rows: [] } : current));
        toast.error(t("importFailed"));
      }
    });
  }

  function reset() {
    clearDebounce();
    latestRequest.current++;
    setFile(null);
    setPreview(null);
    setMapping(null);
    setError(null);
    setResult(null);
    setInputKey((key) => key + 1);
  }

  function issueText(issue: ImportIssue<ImportErrorCode>): string {
    return t(`errors.${issue.code}`, { value: issue.value ?? "", limit: issue.limit ?? 0 });
  }

  function warningText(issue: ImportIssue<ImportWarningCode>): string {
    return t(`warnings.${issue.code}`);
  }

  if (result) {
    return (
      <Card aria-live="polite">
        <CardHeader className="flex flex-row items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success-muted">
            <CircleCheckIcon aria-hidden="true" className="size-5 text-success" />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">{t("resultTitle")}</h2>
            <p className="text-muted-foreground">{t("result", result)}</p>
          </div>
        </CardHeader>
        <CardFooter>
          <Button type="button" variant="outline" onClick={reset}>
            {t("importAnother")}
          </Button>
        </CardFooter>
      </Card>
    );
  }

  const importable = preview ? preview.counts.new + preview.counts.update : 0;
  const pending = previewing || confirming || mappingPending;
  const canConfirm =
    preview !== null && preview.fileErrors.length === 0 && importable > 0 && !pending && error === null;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <h2 className="text-lg leading-none font-semibold">{t("fileCardTitle")}</h2>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2 rounded-lg border border-dashed border-input p-4">
            <Label htmlFor="csv-file" className="gap-2">
              <FileSpreadsheetIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              {t("fileLabel")}
            </Label>
            <Input
              key={inputKey}
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFile}
              aria-describedby="csv-file-hint"
              className="cursor-pointer"
            />
            <p id="csv-file-hint" className="text-sm text-muted-foreground">
              {t("fileHint", { limit: MAX_FILE_MB, rows: MAX_ROWS })}
            </p>
            {/* A static file (public/samples/), for testers without their own export. */}
            <p className="text-sm text-muted-foreground">
              <a
                href={SAMPLE_CSV_PATH}
                download
                className={cn(
                  "inline-flex items-center gap-1 rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover",
                  focusRing,
                )}
              >
                <DownloadIcon aria-hidden="true" className="size-4" />
                {t("sampleLink")}
              </a>{" "}
              {t("sampleHint")}
            </p>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Alert variant="destructive" role="alert">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{issueText({ code: error, row: null, limit: MAX_FILE_MB })}</AlertDescription>
        </Alert>
      )}

      {previewing && !preview && (
        <div className="flex flex-col gap-4">
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            {t("loadingPreview")}
          </p>
          <div aria-hidden="true">
            <TableSkeleton rows={5} columns={5} />
          </div>
        </div>
      )}

      {preview && mapping && (
        <>
          {preview.fileErrors.length > 0 && (
            <Alert variant="destructive" role="alert">
              <CircleAlertIcon aria-hidden="true" />
              <AlertDescription>
                <ul className="flex flex-col gap-1">
                  {preview.fileErrors.map((issue) => (
                    <li key={issue.code}>{issueText(issue)}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {mapping.length > 0 && (
            <Card>
              <CardHeader>
                <h2 className="text-lg leading-none font-semibold">{t("mappingTitle")}</h2>
                <CardDescription>{t("mappingHint")}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="hidden justify-between gap-4 px-3 pb-2 text-xs font-medium text-muted-foreground sm:flex">
                  <span>{t("column")}</span>
                  <span className="w-56">{t("field")}</span>
                </div>
                <ul className="flex flex-col divide-y rounded-md border">
                  {preview.headers.map((header, column) => (
                    <li
                      key={column}
                      className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <label htmlFor={`mapping-${column}`} className="min-w-0 text-sm font-medium break-words">
                        {header || `#${column + 1}`}
                      </label>
                      <NativeSelect
                        id={`mapping-${column}`}
                        value={mapping[column] ?? IGNORE}
                        onChange={(event) => handleMapping(column, event.target.value)}
                        wrapperClassName="w-full shrink-0 sm:w-56"
                      >
                        <NativeSelectOption value={IGNORE}>{t("ignore")}</NativeSelectOption>
                        {PRODUCT_FIELDS.map((field) => (
                          <NativeSelectOption key={field} value={field}>
                            {t(`fields.${field}`)}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {preview.fileErrors.length === 0 && (
            <Card aria-busy={pending}>
              <CardHeader>
                <h2 className="flex items-center gap-2 text-lg leading-none font-semibold">
                  {t("previewTitle")}
                  {pending && <Spinner className="text-muted-foreground" />}
                </h2>
                <p className="sr-only">{t("counts", preview.counts)}</p>
                <div aria-hidden="true" className="flex flex-wrap gap-2 pt-1">
                  {STATUSES.map((status) => (
                    <StatusBadge key={status} {...IMPORT_STATUS_BADGE[status]}>
                      {t(`status.${status}`)}: {preview.counts[status]}
                    </StatusBadge>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {preview.warnings.map((warning) => (
                  <Alert key={warning.code} variant="warning" role="status">
                    <TriangleAlertIcon aria-hidden="true" />
                    <AlertDescription>{warningText(warning)}</AlertDescription>
                  </Alert>
                ))}

                <div className={cn("rounded-md border transition-opacity", pending && "opacity-60")}>
                  <Table scrollLabel={t("previewTableLabel")}>
                    <TableHeader>
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        <TableHead className={PREVIEW_COLUMN_CLASSES.row}>{t("rowColumn")}</TableHead>
                        <TableHead className={PREVIEW_COLUMN_CLASSES.status}>{t("statusColumn")}</TableHead>
                        <TableHead className={PREVIEW_COLUMN_CLASSES.handle}>{t("handleColumn")}</TableHead>
                        <TableHead className={PREVIEW_COLUMN_CLASSES.name}>{t("nameColumn")}</TableHead>
                        <TableHead className={PREVIEW_COLUMN_CLASSES.sku}>{t("skuColumn")}</TableHead>
                        <TableHead className={PREVIEW_COLUMN_CLASSES.price}>{t("priceColumn")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.rows.map((row) => {
                        const issues: PreviewIssueItem[] = [
                          ...row.errors.map((issue) => ({
                            kind: "error" as const,
                            key: issue.code,
                            text: issueText(issue),
                          })),
                          ...row.warnings.map((issue) => ({
                            kind: "warning" as const,
                            key: issue.code,
                            text: warningText(issue),
                          })),
                        ];
                        return (
                          <Fragment key={row.row}>
                            <TableRow className={cn("align-top", previewRowIssueClass(issues))}>
                              <TableCell className="text-muted-foreground tabular-nums">{row.row}</TableCell>
                              <TableCell>
                                <StatusBadge {...IMPORT_STATUS_BADGE[row.status]}>
                                  {t(`status.${row.status}`)}
                                </StatusBadge>
                              </TableCell>
                              <TableCell className="font-mono text-xs">{row.handle ?? "—"}</TableCell>
                              <TableCell className="whitespace-normal">{row.name || "—"}</TableCell>
                              <TableCell className="font-mono text-xs">{row.sku || "—"}</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatPreviewPrice(row, locale)}
                              </TableCell>
                            </TableRow>
                            {issues.length > 0 && (
                              <PreviewIssueRow
                                colSpan={PREVIEW_COLUMN_COUNT}
                                rowLabel={`${t("rowColumn")} ${row.row}`}
                                issues={issues}
                              />
                            )}
                          </Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
              <CardFooter className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                {preview.counts.error > 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("skippedNote", { count: preview.counts.error })}
                  </p>
                ) : (
                  <span />
                )}
                <Button type="button" onClick={handleConfirm} disabled={!canConfirm}>
                  {confirming && <Spinner />}
                  {confirming ? t("importing") : t("confirm", { count: importable })}
                </Button>
              </CardFooter>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
