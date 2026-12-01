"use client";

import { InfoIcon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Spinner } from "@/components/states/spinner";
import { Button } from "@/components/ui/button";
import type { QuotaView } from "@/lib/generation-ui";
import { cn, focusRing } from "@/lib/utils";
import { ProductThumbnail } from "./product-thumbnail";

// The "Use photo" option (task 5): shown only for a product with a usable
// photo; the caller owns the checked state.
export interface PhotoOption {
  /** The image shown next to the checkbox. */
  src: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

// The daily limits reset at midnight in Bucharest, whatever the viewer's zone.
const RESET_TIME_ZONE = "Europe/Bucharest";

// Generate / Regenerate, Cancel while streaming, and today's remaining count.
// When a daily limit is reached the button is disabled and says why and when
// it resets. Once a version exists, Regenerate is an outline button: the
// review actions (`leading`, e.g. Approve) come first. While the owner edits,
// generating is disabled until the edits are saved or discarded. With a
// photo, a "Use photo" checkbox and the thumbnail sit under the buttons.
export function GenerationControls({
  hasVersion,
  hasApproved,
  running,
  editing = false,
  quota,
  leading,
  photo,
  onGenerate,
  onCancel,
}: {
  hasVersion: boolean;
  /** An approved version exists; regenerating adds a draft and keeps it. */
  hasApproved: boolean;
  running: boolean;
  /** The owner is editing a version: generating is disabled. */
  editing?: boolean;
  quota: QuotaView;
  /** Buttons before Generate / Regenerate (the review actions). */
  leading?: ReactNode;
  photo?: PhotoOption;
  onGenerate: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("ProductPage");
  const tReview = useTranslations("Review");
  const format = useFormatter();
  const id = useId();
  const remainingId = `${id}-remaining`;
  const blockedId = `${id}-blocked`;
  const hintId = `${id}-hint`;
  const editingId = `${id}-editing`;
  const photoHintId = `${id}-photo-hint`;

  const blocked = quota.blockedBy !== null;
  const showHint = hasApproved && !blocked && !editing;
  const describedBy = [blocked ? blockedId : remainingId, showHint && hintId, editing && editingId]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {leading}
        {running ? (
          <>
            <Button disabled>
              <Spinner />
              {t("generating")}
            </Button>
            <Button variant="outline" onClick={onCancel}>
              {t("cancel")}
            </Button>
          </>
        ) : (
          <Button
            variant={hasVersion ? "outline" : "default"}
            onClick={onGenerate}
            disabled={blocked || editing}
            aria-describedby={describedBy}
          >
            <SparklesIcon aria-hidden="true" />
            {hasVersion ? t("regenerate") : t("generate")}
          </Button>
        )}
        {!blocked && (
          <span id={remainingId} className="text-sm text-muted-foreground">
            {t("remaining", { count: quota.remaining })}
          </span>
        )}
      </div>

      {photo && (
        <div className="flex items-center gap-3">
          <ProductThumbnail src={photo.src} size={40} alt={t("photoAlt")} />
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-60 md:min-h-0">
            <input
              type="checkbox"
              className={cn("size-4 shrink-0 cursor-[inherit] rounded-sm accent-primary", focusRing)}
              checked={photo.checked}
              disabled={running || editing}
              aria-describedby={photoHintId}
              onChange={(event) => photo.onCheckedChange(event.target.checked)}
            />
            {t("usePhoto")}
          </label>
          <span id={photoHintId} className="sr-only">
            {t("usePhotoHint")}
          </span>
        </div>
      )}

      {blocked && (
        <p
          id={blockedId}
          className="flex items-start gap-2 rounded-md bg-warning-muted px-3 py-2 text-sm text-foreground"
        >
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            {t(quota.blockedBy === "global" ? "quotaGlobal" : "quotaUser")}{" "}
            {t("resetsAt", {
              time: format.dateTime(new Date(quota.resetsAt), {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: RESET_TIME_ZONE,
              }),
            })}
          </span>
        </p>
      )}

      {editing && (
        <p id={editingId} className="flex items-start gap-2 text-sm text-muted-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {tReview("generateWhileEditing")}
        </p>
      )}

      {showHint && (
        <p id={hintId} className="flex items-start gap-2 text-sm text-muted-foreground">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("approvedHint")}
        </p>
      )}
    </div>
  );
}
