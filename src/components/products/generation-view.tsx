"use client";

import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { EmptyState } from "@/components/states/empty-state";
import type { DescriptionDto } from "@/lib/generation-events";
import { fieldProgress, isRunning, type GenerationState } from "@/lib/generation-state";
import { effectiveQuota, type QuotaView } from "@/lib/generation-ui";
import { DescriptionPanel } from "./description-panel";
import { GenerationAlert } from "./generation-alert";
import { GenerationControls } from "./generation-controls";

// The description side of the product page, from props only: the saved
// version, the controls, and the live view while a run streams. The page
// drives it with useDescriptionStream; the styleguide renders fixed states.
export function GenerationView({
  state,
  saved,
  quota: serverQuota,
  hasApproved,
  onGenerate,
  onCancel,
}: {
  state: GenerationState;
  /** The latest saved version from the server, if any. */
  saved: DescriptionDto | null;
  quota: QuotaView;
  hasApproved: boolean;
  onGenerate: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("ProductPage");
  const headingId = useId();
  const running = isRunning(state);
  const quota = effectiveQuota(serverQuota, state);

  // The run's draft until the refreshed page brings it (or something newer).
  const shown =
    state.description && (!saved || state.description.version > saved.version) ? state.description : saved;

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

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 sm:p-6">
      <h2 id={headingId} className="text-lg font-semibold">
        {running ? t("liveTitle") : t("descriptionTitle")}
      </h2>

      <GenerationControls
        hasVersion={shown !== null}
        hasApproved={hasApproved}
        running={running}
        quota={quota}
        onGenerate={onGenerate}
        onCancel={onCancel}
      />

      <GenerationAlert state={state} onRetry={onGenerate} />

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div aria-busy={running} className="border-t pt-5">
        {running ? (
          <DescriptionPanel mode="live" partial={state.partial} progress={fieldProgress(state)} />
        ) : shown ? (
          <DescriptionPanel mode="saved" description={shown} />
        ) : (
          <EmptyState icon={SparklesIcon} headingLevel="h3" title={t("emptyTitle")} description={t("emptyText")} />
        )}
      </div>
    </section>
  );
}
