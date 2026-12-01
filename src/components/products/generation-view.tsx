"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { EmptyState } from "@/components/states/empty-state";
import type { DescriptionDto } from "@/lib/generation-events";
import { fieldProgress, isRunning, type GenerationState } from "@/lib/generation-state";
import { effectiveQuota, type QuotaView } from "@/lib/generation-ui";
import { DescriptionPanel } from "./description-panel";
import { GenerationAlert } from "./generation-alert";
import { GenerationControls, type PhotoOption } from "./generation-controls";
import { PhotoNotice } from "./photo-notice";

// The version the card shows: a finished run's draft until the refreshed page
// brings it (or something newer), else the saved version. The review actions
// act on this one.
export function versionOnScreen(
  state: GenerationState,
  saved: DescriptionDto | null,
  showGeneration = true,
): DescriptionDto | null {
  return showGeneration && state.description && (!saved || state.description.version > saved.version)
    ? state.description
    : saved;
}

// The description card of the product page, from props only: the version on
// screen, the review and generation controls, the live view while a run
// streams, and the edit form while the owner edits. The page drives it with
// ProductDescription; the styleguide renders fixed states.
export function GenerationView({
  state,
  saved,
  quota: serverQuota,
  hasApproved,
  onGenerate,
  onCancel,
  reviewActions,
  editor,
  banner,
  showGeneration = true,
  parentVersion = null,
  hasNewDraft = false,
  photo,
}: {
  state: GenerationState;
  /** The version on screen (the latest one unless an older one is viewed). */
  saved: DescriptionDto | null;
  quota: QuotaView;
  hasApproved: boolean;
  onGenerate: () => void;
  onCancel: () => void;
  /** Approve / Unapprove / Edit, shown before the generate button. */
  reviewActions?: ReactNode;
  /** The edit form; replaces the saved view and disables generating. */
  editor?: ReactNode;
  /** Above the controls, e.g. "You're viewing version 2, read-only". */
  banner?: ReactNode;
  /** False on an older version: no generate button, no live view. */
  showGeneration?: boolean;
  /** The version the saved one was edited from. */
  parentVersion?: number | null;
  hasNewDraft?: boolean;
  /** The "Use photo" checkbox; only for a product with a usable photo. */
  photo?: PhotoOption;
}) {
  const t = useTranslations("ProductPage");
  const tReview = useTranslations("Review");
  const headingId = useId();
  const running = isRunning(state);
  const quota = effectiveQuota(serverQuota, state);
  const editing = editor !== undefined;

  const shown = versionOnScreen(state, saved, showGeneration);
  // A finished run's draft is the latest version, newer than any approved one.
  const shownHasNewDraft = shown === saved ? hasNewDraft : false;

  const announcement =
    state.phase === "streaming"
      ? t("live.started")
      : state.phase === "retrying"
        ? t("retrying")
        : state.phase === "done" && state.description
          ? t("live.done", { version: state.description.version })
          : state.phase === "cancelled"
            ? t("live.cancelled")
            : "";

  const title = running ? t("liveTitle") : editing && shown ? tReview("editingTitle", { version: shown.version }) : t("descriptionTitle");

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 sm:p-6">
      <h2 id={headingId} className="text-lg font-semibold">
        {title}
      </h2>

      {banner}

      {showGeneration ? (
        <GenerationControls
          hasVersion={shown !== null}
          hasApproved={hasApproved}
          running={running}
          editing={editing}
          quota={quota}
          leading={shown && !editing ? reviewActions : undefined}
          photo={photo}
          onGenerate={onGenerate}
          onCancel={onCancel}
        />
      ) : (
        !editing && reviewActions && <div className="flex flex-wrap items-center gap-2">{reviewActions}</div>
      )}

      {showGeneration && <GenerationAlert state={state} onRetry={onGenerate} />}
      {showGeneration && <PhotoNotice code={state.notice} />}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div aria-busy={running} className="border-t pt-5">
        {editing ? (
          editor
        ) : running ? (
          <DescriptionPanel mode="live" partial={state.partial} progress={fieldProgress(state)} />
        ) : shown ? (
          <DescriptionPanel
            mode="saved"
            description={shown}
            parentVersion={shown === saved ? parentVersion : null}
            hasNewDraft={shownHasNewDraft}
          />
        ) : (
          <EmptyState icon={SparklesIcon} headingLevel="h3" title={t("emptyTitle")} description={t("emptyText")} />
        )}
      </div>
    </section>
  );
}
