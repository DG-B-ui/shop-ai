"use client";

import { CircleCheckIcon, PencilIcon, Undo2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Spinner } from "@/components/states/spinner";
import { Button } from "@/components/ui/button";

export type ReviewPending = "approve" | "unapprove" | null;

// Approve (or Unapprove) and Edit for the version on screen. Approve is the
// primary action of a draft; an approved version offers Unapprove instead.
export function ReviewActions({
  approved,
  older,
  disabled,
  pending,
  onApprove,
  onUnapprove,
  onEdit,
}: {
  /** The version on screen is the approved one. */
  approved: boolean;
  /** It's an older version (read-only view): Edit says "from this version". */
  older: boolean;
  /** A generation is running, or another review action is. */
  disabled: boolean;
  pending: ReviewPending;
  onApprove: () => void;
  onUnapprove: () => void;
  onEdit: () => void;
}) {
  const t = useTranslations("Review");
  return (
    <>
      {approved ? (
        <Button variant="outline" onClick={onUnapprove} disabled={disabled}>
          {pending === "unapprove" ? <Spinner /> : <Undo2Icon aria-hidden="true" />}
          {pending === "unapprove" ? t("unapproving") : t("unapprove")}
        </Button>
      ) : (
        <Button onClick={onApprove} disabled={disabled}>
          {pending === "approve" ? <Spinner /> : <CircleCheckIcon aria-hidden="true" />}
          {pending === "approve" ? t("approving") : t("approve")}
        </Button>
      )}
      <Button variant="outline" onClick={onEdit} disabled={disabled}>
        <PencilIcon aria-hidden="true" />
        {older ? t("editFrom") : t("edit")}
      </Button>
    </>
  );
}
