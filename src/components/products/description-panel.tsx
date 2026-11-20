import { CircleCheckIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { DescriptionField, PartialDescription } from "@/lib/description-stream";
import { htmlToPlainText } from "@/lib/description-text";
import type { DescriptionDto } from "@/lib/generation-events";
import type { FieldStatus } from "@/lib/generation-state";
import { cn } from "@/lib/utils";
import { BulletsCount, CharCount } from "./char-count";
import { DESCRIPTION_HTML_CLASSES } from "./description-html-classes";
import { DescriptionStatusBadge } from "./description-status-badge";
import { ProductStatusBadges } from "./new-draft-badge";
import { useSourceLabel } from "./use-source-label";

// The fields of a description, either a saved version (the long description
// rendered from server-sanitized HTML) or one being streamed (raw model
// output, shown only as plain text, with per-field progress).

export type DescriptionPanelProps =
  | {
      mode: "saved";
      description: DescriptionDto;
      /** The version an edited description was based on. */
      parentVersion?: number | null;
      /** Approved with a newer version: shows the new-draft badge. */
      hasNewDraft?: boolean;
    }
  | { mode: "live"; partial: PartialDescription; progress: Record<DescriptionField, FieldStatus> };


export function DescriptionPanel(props: DescriptionPanelProps) {
  const t = useTranslations("ProductPage");
  const format = useFormatter();
  const sourceLabel = useSourceLabel();

  const values: PartialDescription = props.mode === "saved" ? props.description : props.partial;
  const status = (field: DescriptionField): FieldStatus | undefined =>
    props.mode === "live" ? props.progress[field] : undefined;
  const live = props.mode === "live";
  const bullets = values.bullets ?? [];

  return (
    <div className="flex flex-col gap-5">
      {props.mode === "saved" && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
          <span>
            {t("version", {
              version: props.description.version,
              date: format.dateTime(new Date(props.description.createdAt), {
                dateStyle: "medium",
                timeStyle: "short",
              }),
            })}
          </span>
          <span>
            {sourceLabel({
              source: props.description.source,
              model: props.description.model,
              parentVersion: props.parentVersion ?? null,
            })}
          </span>
          <ProductStatusBadges hasNewDraft={props.hasNewDraft ?? false}>
            <DescriptionStatusBadge status={props.description.status} />
          </ProductStatusBadges>
        </div>
      )}

      <Field
        label={t("fields.title")}
        status={status("title")}
        count={<CharCount field="title" text={values.title ?? ""} />}
      >
        <Text value={values.title} status={status("title")} className="font-medium" />
      </Field>

      <Field
        label={t("fields.shortDescription")}
        status={status("shortDescription")}
        count={<CharCount field="shortDescription" text={values.shortDescription ?? ""} />}
      >
        <Text value={values.shortDescription} status={status("shortDescription")} />
      </Field>

      <Field label={t("fields.longDescription")} status={status("longDescription")}>
        {props.mode === "saved" ? (
          <div
            className={DESCRIPTION_HTML_CLASSES}
            // Sanitized on the server when read (getProduct) or saved.
            dangerouslySetInnerHTML={{ __html: props.description.longDescription }}
          />
        ) : (
          <Text
            value={values.longDescription === undefined ? undefined : htmlToPlainText(values.longDescription)}
            status={status("longDescription")}
            className="whitespace-pre-line"
            lines={3}
          />
        )}
      </Field>

      <Field
        label={t("fields.bullets")}
        status={status("bullets")}
        count={bullets.length > 0 || !live ? <BulletsCount count={bullets.length} live={live} /> : undefined}
      >
        {bullets.length > 0 ? (
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {bullets.map((bullet, index) => (
              <li key={index}>
                {bullet}
                {status("bullets") === "writing" && index === bullets.length - 1 && <Caret />}
              </li>
            ))}
          </ul>
        ) : (
          <Text value={undefined} status={status("bullets")} lines={2} />
        )}
      </Field>

      <Field
        label={t("fields.metaDescription")}
        status={status("metaDescription")}
        count={<CharCount field="metaDescription" text={values.metaDescription ?? ""} />}
      >
        <Text value={values.metaDescription} status={status("metaDescription")} />
      </Field>
    </div>
  );
}

function Field({
  label,
  status,
  count,
  children,
}: {
  label: string;
  status?: FieldStatus;
  count?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("ProductPage");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {/* Small muted caps, so labels never compete with headings inside the long description. */}
        <h3 className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
          {status === "writing" && <span className="font-normal tracking-normal normal-case">{t("writing")}</span>}
          {status === "done" && (
            <>
              <CircleCheckIcon aria-hidden="true" className="size-4 text-success" />
              <span className="sr-only">{t("fieldDone")}</span>
            </>
          )}
        </h3>
        {count}
      </div>
      {children}
    </div>
  );
}

// A text field's value; a placeholder while it hasn't started streaming.
function Text({
  value,
  status,
  className,
  lines = 1,
}: {
  value: string | undefined;
  status?: FieldStatus;
  className?: string;
  lines?: number;
}) {
  if (value === undefined || (value === "" && status === "pending")) {
    if (status === undefined) return null;
    return (
      <div aria-hidden="true" className="flex flex-col gap-2 py-0.5">
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className={i === lines - 1 ? "h-4 w-2/3" : "h-4 w-full"} />
        ))}
      </div>
    );
  }
  return (
    <p className={cn("text-sm leading-relaxed break-words", className)}>
      {value}
      {status === "writing" && <Caret />}
    </p>
  );
}

// Blinks while a field is being written; steady with reduced motion.
function Caret() {
  return (
    <span
      aria-hidden="true"
      className="ml-0.5 inline-block h-[1.1em] w-0.5 translate-y-[0.2em] animate-caret-blink bg-primary motion-reduce:animate-none"
    />
  );
}
