"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import {
  confirmImportAction,
  previewImportAction,
} from "@/app/[locale]/dashboard/import/actions";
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

// Re-running the preview on every select change would send the file once per
// click; wait until the owner pauses.
const PREVIEW_DEBOUNCE_MS = 400;

const IGNORE = "";

const STATUS_CLASSES: Record<PreviewStatus, string> = {
  new: "bg-green-100 text-green-800",
  update: "bg-blue-100 text-blue-800",
  error: "bg-red-100 text-red-800",
};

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
      } else if (response.result.ok) {
        setResult(response.result);
        setError(null);
      } else {
        const { fileErrors } = response.result;
        setPreview((current) => (current ? { ...current, fileErrors, rows: [] } : current));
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
      <section className="flex flex-col gap-4" aria-live="polite">
        <h2 className="text-xl font-semibold">{t("resultTitle")}</h2>
        <p>{t("result", result)}</p>
        <button type="button" onClick={reset} className="self-start rounded border px-3 py-1 font-medium">
          {t("importAnother")}
        </button>
      </section>
    );
  }

  const importable = preview ? preview.counts.new + preview.counts.update : 0;
  const pending = previewing || confirming || mappingPending;
  const canConfirm =
    preview !== null && preview.fileErrors.length === 0 && importable > 0 && !pending && error === null;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <label htmlFor="csv-file" className="font-medium">
          {t("fileLabel")}
        </label>
        <input
          key={inputKey}
          id="csv-file"
          type="file"
          accept=".csv,text/csv"
          onChange={handleFile}
          aria-describedby="csv-file-hint"
        />
        <p id="csv-file-hint" className="text-sm opacity-70">
          {t("fileHint", { limit: MAX_FILE_MB, rows: MAX_ROWS })}
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {issueText({ code: error, row: null, limit: MAX_FILE_MB })}
        </p>
      )}
      {previewing && !preview && <p>{t("loadingPreview")}</p>}

      {preview && mapping && (
        <>
          {preview.fileErrors.length > 0 && (
            <ul role="alert" className="flex flex-col gap-1 text-sm text-red-600">
              {preview.fileErrors.map((issue) => (
                <li key={issue.code}>{issueText(issue)}</li>
              ))}
            </ul>
          )}

          {mapping.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-xl font-semibold">{t("mappingTitle")}</h2>
              <p className="text-sm opacity-70">{t("mappingHint")}</p>
              <table className="w-full max-w-xl text-left text-sm">
                <thead>
                  <tr>
                    <th className="py-1 pr-4">{t("column")}</th>
                    <th className="py-1">{t("field")}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.headers.map((header, column) => (
                    <tr key={column}>
                      <td className="py-1 pr-4">
                        <label htmlFor={`mapping-${column}`}>{header || `#${column + 1}`}</label>
                      </td>
                      <td className="py-1">
                        <select
                          id={`mapping-${column}`}
                          value={mapping[column] ?? IGNORE}
                          onChange={(event) => handleMapping(column, event.target.value)}
                          className="rounded border px-2 py-1"
                        >
                          <option value={IGNORE}>{t("ignore")}</option>
                          {PRODUCT_FIELDS.map((field) => (
                            <option key={field} value={field}>
                              {t(`fields.${field}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {preview.fileErrors.length === 0 && (
            <section className="flex flex-col gap-3" aria-busy={pending}>
              <h2 className="text-xl font-semibold">{t("previewTitle")}</h2>
              <p>{t("counts", preview.counts)}</p>
              {preview.warnings.map((warning) => (
                <p key={warning.code} role="status" className="rounded bg-amber-100 px-3 py-2 text-sm text-amber-900">
                  {warningText(warning)}
                </p>
              ))}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="py-1 pr-3">{t("rowColumn")}</th>
                      <th className="py-1 pr-3">{t("statusColumn")}</th>
                      <th className="py-1 pr-3">{t("handleColumn")}</th>
                      <th className="py-1 pr-3">{t("nameColumn")}</th>
                      <th className="py-1 pr-3">{t("skuColumn")}</th>
                      <th className="py-1 pr-3">{t("priceColumn")}</th>
                      <th className="py-1">{t("issuesColumn")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.row} className="border-b align-top">
                        <td className="py-1 pr-3">{row.row}</td>
                        <td className="py-1 pr-3">
                          <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}>
                            {t(`status.${row.status}`)}
                          </span>
                        </td>
                        <td className="py-1 pr-3 font-mono text-xs">{row.handle ?? "—"}</td>
                        <td className="py-1 pr-3">{row.name || "—"}</td>
                        <td className="py-1 pr-3">{row.sku || "—"}</td>
                        <td className="py-1 pr-3">{formatPreviewPrice(row, locale)}</td>
                        <td className="py-1">
                          <ul>
                            {row.errors.map((issue) => (
                              <li key={issue.code} className="text-red-700">
                                {issueText(issue)}
                              </li>
                            ))}
                            {row.warnings.map((issue) => (
                              <li key={issue.code} className="text-amber-800">
                                {warningText(issue)}
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-2">
                {preview.counts.error > 0 && (
                  <p className="text-sm">{t("skippedNote", { count: preview.counts.error })}</p>
                )}
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={!canConfirm}
                  className="self-start rounded border px-3 py-1 font-medium disabled:opacity-50"
                >
                  {confirming ? t("importing") : t("confirm", { count: importable })}
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
