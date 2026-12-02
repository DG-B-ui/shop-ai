"use client";

// Review (Task 6) states for the dev-only styleguide: the version on screen
// with its review actions, an older version read-only, the edit form (clean,
// with unsaved changes, over the limit, bullets at 3 and at 6), the leave
// dialog and the history list. The edit forms run the real reducer, so they
// can be tried; nothing is saved. Sample copy is hardcoded (dev tool).

import { useId, useReducer, useState, type ReactNode } from "react";
import { DescriptionEditForm } from "@/components/products/description-edit-form";
import { GenerationView } from "@/components/products/generation-view";
import { LazyLongDescriptionEditor } from "@/components/products/lazy-long-description-editor";
import { ReadOnlyDescription } from "@/components/products/read-only-description";
import { ReviewActions } from "@/components/products/review-actions";
import { UnsavedChangesDialog } from "@/components/products/unsaved-changes-dialog";
import { VersionBanner } from "@/components/products/version-banner";
import { VersionHistory } from "@/components/products/version-history";
import { Button } from "@/components/ui/button";
import { editReducer, initEditState, type EditAction, type EditState } from "@/lib/description-edit";
import type { DescriptionDto } from "@/lib/generation-events";
import { INITIAL_GENERATION_STATE } from "@/lib/generation-state";
import type { QuotaView } from "@/lib/generation-ui";
import { DASHBOARD_ROUTES, DEFAULT_PRODUCT_LIST_PARAMS, productDetailHref } from "@/lib/product-list-params";
import type { VersionSummary } from "@/server/services/description-review";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const QUOTA: QuotaView = { remaining: 7, blockedBy: null, resetsAt: "2026-11-12T22:00:00.000Z" };
const LATEST_HREF = productDetailHref(DASHBOARD_ROUTES, PRODUCT_ID, DEFAULT_PRODUCT_LIST_PARAMS);
const noop = () => {};

const SAMPLE_HTML =
  "<h2>Pentru dimineți liniștite</h2><p>Cana are o glazură albastră, aplicată <strong>manual</strong>.</p><ul><li>Capacitate: 350 ml</li><li>Rezistă în mașina de spălat vase</li></ul>";

const APPROVED_V2: DescriptionDto = {
  id: "00000000-0000-4000-8000-0000000000b2",
  productId: PRODUCT_ID,
  version: 2,
  status: "approved",
  title: "Cană ceramică albastră 350 ml, glazurată manual",
  shortDescription: "Cană din ceramică glazurată manual, de 350 ml, potrivită pentru cafea, ceai sau ciocolată caldă.",
  longDescription: SAMPLE_HTML,
  bullets: ["Ceramică glazurată manual", "350 ml", "Rezistă în mașina de vase"],
  metaDescription: "Cană din ceramică albastră de 350 ml, glazurată manual. Rezistă în mașina de vase și la microunde.",
  language: "ro",
  source: "generated",
  parentId: null,
  model: "claude-haiku-5-5",
  photoUsed: false,
  createdAt: "2026-11-10T09:30:00.000Z",
};

const EDITED_V3: DescriptionDto = {
  ...APPROVED_V2,
  id: "00000000-0000-4000-8000-0000000000b3",
  version: 3,
  status: "draft",
  title: "Cană ceramică albastră de 350 ml, glazurată manual",
  source: "edited",
  parentId: APPROVED_V2.id,
  model: null,
  createdAt: "2026-11-12T10:15:00.000Z",
};

const V1: DescriptionDto = {
  ...APPROVED_V2,
  id: "00000000-0000-4000-8000-0000000000b1",
  version: 1,
  status: "draft",
  title: "Cană ceramică albastră",
  createdAt: "2026-11-08T08:00:00.000Z",
};

const VERSIONS: VersionSummary[] = [
  { id: EDITED_V3.id, version: 3, source: "edited", status: "draft", model: null, parentVersion: 2, createdAt: new Date(EDITED_V3.createdAt), approvedAt: null },
  { id: APPROVED_V2.id, version: 2, source: "generated", status: "approved", model: "claude-haiku-5-5", parentVersion: null, createdAt: new Date(APPROVED_V2.createdAt), approvedAt: new Date("2026-11-11T12:00:00.000Z") },
  { id: V1.id, version: 1, source: "generated", status: "draft", model: "claude-haiku-5-5", parentVersion: null, createdAt: new Date(V1.createdAt), approvedAt: null },
];

const apply = (state: EditState, ...actions: EditAction[]) => actions.reduce(editReducer, state);

const EDIT_STATES: { label: string; state: EditState }[] = [
  { label: "editing, no changes yet (bullets at the minimum of 3)", state: initEditState(EDITED_V3) },
  {
    label: "unsaved changes, valid",
    state: apply(initEditState(EDITED_V3), { type: "setField", field: "shortDescription", value: "Cană din ceramică glazurată manual, de 350 ml." }),
  },
  {
    label: "over the limit, an empty bullet",
    state: apply(
      initEditState(EDITED_V3),
      { type: "setField", field: "title", value: "Cană ceramică albastră 350 ml, glazurată manual, pentru cafea, ceai și ciocolată" },
      { type: "addBullet" },
    ),
  },
  {
    label: "bullets at the maximum of 6",
    state: apply(
      initEditState(EDITED_V3),
      { type: "addBullet" },
      { type: "addBullet" },
      { type: "addBullet" },
      { type: "setBullet", id: "b3", text: "Glazură fără plumb" },
      { type: "setBullet", id: "b4", text: "Fabricată în România" },
      { type: "setBullet", id: "b5", text: "Ambalaj reciclabil" },
    ),
  },
];

// The description card's review states (not editing).
export function ReviewStatesDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Labelled label="approved version with a newer draft (Unapprove)">
        <GenerationView
          state={INITIAL_GENERATION_STATE}
          saved={APPROVED_V2}
          quota={QUOTA}
          hasApproved
          hasNewDraft
          onGenerate={noop}
          onCancel={noop}
          reviewActions={<ReviewActions approved older={false} disabled={false} pending={null} onApprove={noop} onUnapprove={noop} onEdit={noop} />}
        />
      </Labelled>
      <Labelled label="latest version, edited from v2 (Approve, pending)">
        <GenerationView
          state={INITIAL_GENERATION_STATE}
          saved={EDITED_V3}
          parentVersion={2}
          quota={QUOTA}
          hasApproved
          onGenerate={noop}
          onCancel={noop}
          reviewActions={<ReviewActions approved={false} older={false} disabled pending="approve" onApprove={noop} onUnapprove={noop} onEdit={noop} />}
        />
      </Labelled>
      <Labelled label="older version, read-only (?v=1)">
        <GenerationView
          state={INITIAL_GENERATION_STATE}
          saved={V1}
          quota={QUOTA}
          hasApproved
          showGeneration={false}
          onGenerate={noop}
          onCancel={noop}
          banner={<VersionBanner version={1} latestVersion={3} latestHref={LATEST_HREF} />}
          reviewActions={<ReviewActions approved={false} older disabled={false} pending={null} onApprove={noop} onUnapprove={noop} onEdit={noop} />}
        />
      </Labelled>
      <Labelled label="version history (v3 shown)">
        <VersionHistory productId={PRODUCT_ID} versions={VERSIONS} shownVersion={3} listParams={DEFAULT_PRODUCT_LIST_PARAMS} routes={DASHBOARD_ROUTES} />
      </Labelled>
    </div>
  );
}

// The edit form in its states, each running the real reducer.
export function EditStatesDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {EDIT_STATES.map((demo) => (
        <Labelled key={demo.label} label={demo.label}>
          <EditDemo initial={demo.state} />
        </Labelled>
      ))}
      <Labelled label="leave dialog (unsaved changes)">
        <LeaveDialogDemo />
      </Labelled>
    </div>
  );
}

function EditDemo({ initial }: { initial: EditState }) {
  const [state, dispatch] = useReducer(editReducer, initial);
  return (
    <GenerationView
      state={INITIAL_GENERATION_STATE}
      saved={initial.base}
      quota={QUOTA}
      hasApproved
      onGenerate={noop}
      onCancel={noop}
      editor={
        <DescriptionEditForm
          state={state}
          dispatch={dispatch}
          serverIssues={null}
          error={null}
          saving={false}
          onSave={noop}
          onDiscard={() => dispatch({ type: "reset" })}
        />
      }
    />
  );
}

function LeaveDialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open the leave dialog
      </Button>
      <UnsavedChangesDialog open={open} onConfirm={() => setOpen(false)} onCancel={() => setOpen(false)} />
    </div>
  );
}

// The demo shop's read-only description card (task 7.5): the latest version
// (an edit), an approved version with a newer draft, an older version, none.
export function ReadOnlyDescriptionStatesDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Labelled label="latest version (an edit of v2)">
        <ReadOnlyDescription shown={EDITED_V3} parentVersion={2} latestVersion={3} latestHref={LATEST_HREF} hasNewDraft={false} />
      </Labelled>
      <Labelled label="approved, with a newer draft">
        <ReadOnlyDescription shown={APPROVED_V2} parentVersion={null} latestVersion={2} latestHref={LATEST_HREF} hasNewDraft />
      </Labelled>
      <Labelled label="older version (?v=1)">
        <ReadOnlyDescription shown={V1} parentVersion={null} latestVersion={3} latestHref={LATEST_HREF} hasNewDraft={false} />
      </Labelled>
      <Labelled label="no description">
        <ReadOnlyDescription shown={null} parentVersion={null} latestVersion={null} latestHref={LATEST_HREF} hasNewDraft={false} />
      </Labelled>
    </div>
  );
}

// The long-description editor with the HTML it reports, as it would be saved
// before the server's sanitizer runs. e2e tests paste into it and read the output.
export function LongDescriptionEditorDemo() {
  const labelId = useId();
  const [html, setHtml] = useState<string | null>(null);
  return (
    <div data-testid="editor-demo" className="flex flex-col gap-3">
      <span id={labelId} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        Long description
      </span>
      <LazyLongDescriptionEditor initialHtml={SAMPLE_HTML} onReady={setHtml} onChange={setHtml} labelledBy={labelId} />
      <pre
        data-testid="editor-output"
        className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs break-all whitespace-pre-wrap"
      >
        {html ?? "(loading)"}
      </pre>
    </div>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="font-mono text-xs text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}
