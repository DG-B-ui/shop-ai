"use client";

import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ErrorStateProps = {
  /** Defaults to States.errorTitle. */
  title?: string;
  /** Defaults to States.errorText. */
  message?: string;
  /** Shows a "Try again" button when given. */
  onRetry?: () => void;
  className?: string;
};

// A neutral card; only the icon and the title carry the destructive color.
export function ErrorState({ title, message, onRetry, className }: ErrorStateProps) {
  const t = useTranslations("States");
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-12 text-center text-card-foreground",
        className,
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-destructive-muted">
        <TriangleAlertIcon aria-hidden="true" className="size-6 text-destructive" />
      </div>
      <h2 className="text-lg font-semibold text-destructive">{title ?? t("errorTitle")}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{message ?? t("errorText")}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} className="mt-2">
          <RotateCwIcon aria-hidden="true" />
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
