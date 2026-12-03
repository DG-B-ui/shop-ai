"use client";

import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import {
  approveVersionAction,
  saveEditedVersionAction,
  unapproveVersionAction,
} from "@/app/[locale]/dashboard/products/[id]/actions";
import { useRouter } from "@/i18n/navigation";
import {
  editReducer,
  initEditState,
  isDirty,
  issuesByBulletId,
  toEditPayload,
  type EditAction,
  type EditIssues,
  type EditState,
  type ReviewErrorCode,
} from "@/lib/description-edit";
import type { DescriptionDto } from "@/lib/generation-events";
import { isRunning } from "@/lib/generation-state";
import type { QuotaView } from "@/lib/generation-ui";
import type { productDetailHref } from "@/lib/product-list-params";
import { DescriptionEditForm } from "./description-edit-form";
import { GenerationView, versionOnScreen } from "./generation-view";
import { ReviewActions, type ReviewPending } from "./review-actions";
import { UnsavedChangesDialog } from "./unsaved-changes-dialog";
import { useDescriptionStream } from "./use-description-stream";
import { useUnsavedChangesGuard } from "./use-unsaved-changes-guard";
import { VersionBanner } from "./version-banner";

type Href = ReturnType<typeof productDetailHref>;

// The product page's description card: the version on screen with Approve /
// Unapprove / Edit, live generation (latest version only), and the edit form.
// The flows live in tested code (editReducer, the review actions, the
// generation reducer); this wires them to React, toasts and the router.
export function ProductDescription({
  productId,
  saved,
  parentVersion,
  latestVersion,
  latestHref,
  quota,
  hasApproved,
  hasNewDraft,
  photoUrl,
}: {
  productId: string;
  /** The version on screen: the latest, or an older one (?v=). */
  saved: DescriptionDto | null;
  /** The version `saved` was edited from. */
  parentVersion: number | null;
  latestVersion: number | null;
  /** The page showing the latest version (no ?v=), keeping the list state. */
  latestHref: Href;
  quota: QuotaView;
  hasApproved: boolean;
  hasNewDraft: boolean;
  /** The product photo Claude may use (usablePhotoUrl), or null. */
  photoUrl: string | null;
}) {
  const t = useTranslations("Review");
  const router = useRouter();
  const { state: generation, generate: generateWith, cancel } = useDescriptionStream(productId);
  // Off by default (task 5, owner's decision after docs/measurements/vision.md):
  // with the photo, Haiku invented details in 9 of 24 runs (a material named
  // from the photo, label text copied) against 0 of 8 text-only. It goes back
  // on only when tuned photo rules bring inventions to the text-only level.
  const [usePhoto, setUsePhoto] = useState(false);
  const generate = useCallback(() => generateWith(photoUrl !== null && usePhoto), [generateWith, photoUrl, usePhoto]);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [serverIssues, setServerIssues] = useState<EditIssues | null>(null);
  const [saveError, setSaveError] = useState<ReviewErrorCode | null>(null);
  const [pending, setPending] = useState<ReviewPending | "save">(null);

  const older = saved !== null && latestVersion !== null && saved.version < latestVersion;
  const onScreen = versionOnScreen(generation, saved, !older);
  const running = isRunning(generation);

  const dispatch = useCallback((action: EditAction) => {
    setEdit((current) => current && editReducer(current, action));
    setServerIssues(null);
    setSaveError(null);
  }, []);

  // Drops the edits and leaves the editor; a page kept alive by <Activity>
  // then shows the saved version when the owner comes back.
  const discard = useCallback(() => {
    setEdit(null);
    setServerIssues(null);
    setSaveError(null);
  }, []);

  const dirty = edit !== null && isDirty(edit);
  const guard = useUnsavedChangesGuard({ dirty, onDiscard: discard });

  // "Keep editing" returns focus to the editor field used last. The dialog's
  // own default (the element focused when it opened) can be gone by then,
  // e.g. a link in the mobile menu, which closes itself, leaving focus on <body>.
  const lastEditorFocus = useRef<HTMLElement | null>(null);
  function returnFocusToEditor(event: Event) {
    const target = lastEditorFocus.current;
    if (!target?.isConnected) return;
    event.preventDefault();
    target.focus();
  }

  async function save() {
    if (!edit) return;
    setPending("save");
    const result = await saveEditedVersionAction({ productId, parentId: edit.base.id, values: toEditPayload(edit) });
    setPending(null);
    if (!result.ok) {
      setSaveError(result.error);
      if (result.error === "invalid") setServerIssues(issuesByBulletId(result.fields, edit));
      return;
    }
    toast.success(t("toast.saved", { version: result.description.version }), { description: t("toast.savedText") });
    discard();
    // The action refreshed this URL; an older version's page moves on to the
    // latest, where the new version is.
    if (older) router.replace(latestHref);
  }

  async function approve() {
    if (!onScreen) return;
    setPending("approve");
    const result = await approveVersionAction({ productId, descriptionId: onScreen.id });
    setPending(null);
    if (!result.ok) {
      toast.error(t("toast.failed"), { description: t(`errors.${result.error}`) });
      return;
    }
    toast.success(
      t("toast.approved", { version: result.version }),
      result.replacedVersion === null ? undefined : { description: t("toast.approvedReplaces", { previous: result.replacedVersion }) },
    );
  }

  async function unapprove() {
    setPending("unapprove");
    const result = await unapproveVersionAction({ productId });
    setPending(null);
    if (!result.ok) {
      toast.error(t("toast.failed"), { description: t(`errors.${result.error}`) });
      return;
    }
    if (result.version !== null) toast.success(t("toast.unapproved", { version: result.version }));
  }

  return (
    <>
      <GenerationView
        state={generation}
        saved={saved}
        quota={quota}
        hasApproved={hasApproved}
        onGenerate={generate}
        onCancel={cancel}
        showGeneration={!older}
        parentVersion={parentVersion}
        hasNewDraft={hasNewDraft}
        photo={photoUrl === null ? undefined : { src: photoUrl, checked: usePhoto, onCheckedChange: setUsePhoto }}
        banner={
          older && saved && latestVersion !== null && !edit ? (
            <VersionBanner version={saved.version} latestVersion={latestVersion} latestHref={latestHref} />
          ) : undefined
        }
        reviewActions={
          onScreen && (
            <ReviewActions
              approved={onScreen.status === "approved"}
              older={older}
              disabled={running || pending !== null}
              pending={pending === "save" ? null : pending}
              onApprove={approve}
              onUnapprove={unapprove}
              onEdit={() => setEdit(initEditState(onScreen))}
            />
          )
        }
        editor={
          edit ? (
            <div
              className="contents"
              onFocus={(event) => {
                if (event.target instanceof HTMLElement) lastEditorFocus.current = event.target;
              }}
            >
              <DescriptionEditForm
                state={edit}
                dispatch={dispatch}
                serverIssues={serverIssues}
                error={saveError}
                saving={pending === "save"}
                onSave={save}
                onDiscard={dirty ? guard.askToDiscard : discard}
              />
            </div>
          ) : undefined
        }
      />
      <UnsavedChangesDialog
        open={guard.dialogOpen}
        onConfirm={guard.confirm}
        onCancel={guard.cancel}
        onCloseAutoFocus={returnFocusToEditor}
      />
    </>
  );
}
