"use client";

import { DownloadIcon, FileSpreadsheetIcon, UploadIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type DragEvent } from "react";
import { SAMPLE_CSV_PATH } from "@/lib/import-file";
import { MAX_FILE_MB, MAX_ROWS } from "@/lib/import-issues";
import { cn, focusRing } from "@/lib/utils";

// The CSV upload: drop a file on the zone or click it to choose one. The
// input is a real (visually hidden) file input inside the label, so it keeps
// its keyboard use (Tab, then Enter or Space opens the picker) and its name;
// the zone shows its focus. The sample link sits in the zone but outside the
// label, so clicking it downloads instead of opening the picker.
export function CsvDropZone({
  inputKey,
  file,
  invalid,
  onFile,
  dragging: forcedDragging,
}: {
  /** Changing it clears the input (Import another file). */
  inputKey: number;
  /** The chosen file, named in the zone. */
  file: File | null;
  /** The chosen file was refused (not a CSV, too big): a destructive border. */
  invalid: boolean;
  onFile: (file: File | null) => void;
  /** Styleguide only: show the drag-over state. */
  dragging?: boolean;
}) {
  const t = useTranslations("CsvImport");
  const [over, setOver] = useState(false);
  const dragging = forcedDragging ?? over;
  const inputId = useId();
  const hintId = `${inputId}-hint`;

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    // Without preventDefault the browser won't fire drop here.
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setOver(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    // Moving onto a child fires dragleave on the zone too; only leaving it counts.
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setOver(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setOver(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) onFile(dropped);
  }

  return (
    <div
      data-slot="csv-drop-zone"
      onDragEnter={handleDragOver}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "flex flex-col gap-3 rounded-lg border-2 border-dashed border-input p-2 transition-colors",
        "has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-background",
        dragging && "border-primary bg-accent",
        invalid && !dragging && "border-destructive",
      )}
    >
      <label
        htmlFor={inputId}
        className="flex cursor-pointer flex-col items-center gap-2 rounded-md px-4 py-6 text-center hover:bg-muted/50"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          {file && !invalid ? (
            <FileSpreadsheetIcon aria-hidden="true" className="size-5" />
          ) : (
            <UploadIcon aria-hidden="true" className="size-5" />
          )}
        </span>
        {file && !invalid ? (
          <>
            <span className="font-medium break-all">
              {t("chosenFile", { name: file.name, size: Math.max(1, Math.round(file.size / 1024)) })}
            </span>
            <span className="text-sm text-muted-foreground">{t("changeHint")}</span>
          </>
        ) : (
          <>
            {/* Dragging needs a mouse; a phone only picks. */}
            <span className="hidden font-medium md:inline">{t("dropTitle")}</span>
            <span className="hidden text-sm text-muted-foreground md:inline">{t("dropHint")}</span>
            <span className="font-medium md:hidden">{t("pickTitle")}</span>
          </>
        )}
        <span id={hintId} className="text-sm text-muted-foreground">
          {t("fileHint", { limit: MAX_FILE_MB, rows: MAX_ROWS })}
        </span>
        <input
          key={inputKey}
          id={inputId}
          type="file"
          accept=".csv,text/csv"
          aria-label={t("fileLabel")}
          aria-describedby={hintId}
          aria-invalid={invalid || undefined}
          onChange={(event) => onFile(event.target.files?.[0] ?? null)}
          className="sr-only"
        />
      </label>
      {/* A static file (public/samples/), for testers without their own export. */}
      <p className="px-4 pb-2 text-center text-sm text-muted-foreground">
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
  );
}
