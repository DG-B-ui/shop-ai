"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// "Discard your changes?" before unsaved edits are thrown away (leaving the
// page, signing out, or the editor's Discard button). Escape, the close button
// and "Keep editing" all cancel. The dialog has no trigger, so the caller
// says where focus goes when it closes (onCloseAutoFocus, as in Radix).
export function UnsavedChangesDialog({
  open,
  onConfirm,
  onCancel,
  onCloseAutoFocus,
}: {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const t = useTranslations("Review.leave");
  const tCommon = useTranslations("Common");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent closeLabel={tCommon("close")} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t("keep")}
          </Button>
          <Button variant="destructive-solid" onClick={onConfirm}>
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
