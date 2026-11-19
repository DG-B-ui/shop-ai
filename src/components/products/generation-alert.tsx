"use client";

import { CircleAlertIcon, CircleSlashIcon, RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { GenerationState } from "@/lib/generation-state";
import { GENERATION_ERROR_UI } from "@/lib/generation-ui";

// The banner for how the latest run is going or ended: retrying, cancelled,
// or an error with "Try again" where trying again can help. Quota errors are
// shown by GenerationControls instead (the disabled button says why).
// Retrying and cancelled are announced by the view's live region, so only
// errors get role="alert".
export function GenerationAlert({
  state,
  onRetry,
}: {
  state: Pick<GenerationState, "phase" | "error">;
  onRetry: () => void;
}) {
  const t = useTranslations("ProductPage");
  const tErrors = useTranslations("ApiErrors");

  if (state.phase === "retrying") {
    return (
      <Alert variant="warning">
        <TriangleAlertIcon aria-hidden="true" />
        <AlertDescription>{t("retrying")}</AlertDescription>
      </Alert>
    );
  }

  if (state.phase === "cancelled") {
    return (
      <Alert>
        <CircleSlashIcon aria-hidden="true" />
        <AlertDescription>{t("cancelled")}</AlertDescription>
      </Alert>
    );
  }

  if (state.phase !== "error" || state.error === null) return null;
  if (state.error === "quota_user" || state.error === "quota_global") return null;

  const { messageKey, retry } = GENERATION_ERROR_UI[state.error];
  return (
    <Alert variant="destructive" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <AlertTitle>{t("errorTitle")}</AlertTitle>
      <AlertDescription>
        <p>{tErrors(messageKey)}</p>
        {retry && (
          <Button variant="outline" size="sm" className="mt-1" onClick={onRetry}>
            <RotateCcwIcon aria-hidden="true" />
            {t("tryAgain")}
          </Button>
        )}
        {state.error === "unauthorized" && (
          <Button asChild variant="outline" size="sm" className="mt-1">
            <Link href="/sign-in">{t("signIn")}</Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
