import { FilePenLineIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/status-badge";
import { cn } from "@/lib/utils";

// Next to the "approved" badge when a version newer than the approved one
// exists. The product's status stays approved.
export function NewDraftBadge() {
  const t = useTranslations("ProductStatus");
  const tReview = useTranslations("Review");
  return (
    <span title={tReview("newDraftHint")}>
      <StatusBadge tone="info" icon={FilePenLineIcon}>
        {t("newDraft")}
      </StatusBadge>
    </span>
  );
}

// The product's status badge plus the new-draft badge when it applies.
// `stacked` puts them one under the other (the narrow mobile cards).
export function ProductStatusBadges({
  children,
  hasNewDraft,
  stacked = false,
}: {
  children: React.ReactNode;
  hasNewDraft: boolean;
  stacked?: boolean;
}) {
  return (
    <span className={cn("inline-flex gap-1.5", stacked ? "flex-col items-end" : "flex-wrap items-center")}>
      {children}
      {hasNewDraft && <NewDraftBadge />}
    </span>
  );
}
