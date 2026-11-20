"use client";

// Every state of the product page's description panel and controls, for the
// dev-only styleguide. Fixed sample states: nothing calls the API, and the
// buttons do nothing. Sample copy is hardcoded (dev tool, not product UI).

import type { ReactNode } from "react";
import { GenerationAlert } from "@/components/products/generation-alert";
import { GenerationView } from "@/components/products/generation-view";
import type { DescriptionDto } from "@/lib/generation-events";
import {
  INITIAL_GENERATION_STATE,
  UI_ERROR_CODES,
  type GenerationState,
} from "@/lib/generation-state";
import type { QuotaView } from "@/lib/generation-ui";

const PRODUCT_ID = "00000000-0000-4000-8000-000000000001";
const RESETS_AT = "2026-11-12T22:00:00.000Z";

const SAVED: DescriptionDto = {
  id: "00000000-0000-4000-8000-0000000000a3",
  productId: PRODUCT_ID,
  version: 3,
  status: "draft",
  title: "Cană ceramică albastră 350 ml, glazurată manual",
  shortDescription:
    "Cană din ceramică glazurată manual, de 350 ml, potrivită pentru cafea, ceai sau ciocolată caldă. Se spală ușor în mașina de vase.",
  longDescription:
    "<h2>Pentru dimineți liniștite</h2><p>Cana are o glazură albastră, aplicată manual, așa că fiecare bucată e puțin diferită.</p><ul><li>Capacitate: 350 ml</li><li>Rezistă în mașina de spălat vase</li></ul><p>Se poate folosi și în cuptorul cu microunde.</p>",
  bullets: ["Ceramică glazurată manual", "350 ml", "Rezistă în mașina de vase", "Potrivită pentru microunde"],
  metaDescription: "Cană din ceramică albastră de 350 ml, glazurată manual. Rezistă în mașina de vase și la microunde.",
  language: "ro",
  source: "generated",
  parentId: null,
  model: "claude-haiku-5-5",
  createdAt: "2026-11-10T09:30:00.000Z",
};

const OVER_LIMIT: DescriptionDto = {
  ...SAVED,
  title: "Cană ceramică albastră 350 ml, glazurată manual, pentru cafea, ceai și ciocolată caldă",
  bullets: [...SAVED.bullets, "Glazură fără plumb", "Fabricată în România", "Ambalaj reciclabil"],
};

const APPROVED: DescriptionDto = { ...SAVED, status: "approved" };

const NEW_DRAFT: DescriptionDto = {
  ...SAVED,
  id: "00000000-0000-4000-8000-0000000000a4",
  version: 4,
  createdAt: "2026-11-12T10:15:00.000Z",
};

const QUOTA: QuotaView = { remaining: 7, blockedBy: null, resetsAt: RESETS_AT };

const state = (values: Partial<GenerationState>): GenerationState => ({ ...INITIAL_GENERATION_STATE, ...values });

const noop = () => {};

interface Demo {
  label: string;
  state: GenerationState;
  saved: DescriptionDto | null;
  quota?: QuotaView;
  hasApproved?: boolean;
}

const DEMOS: Demo[] = [
  { label: "Empty (no version yet)", state: INITIAL_GENERATION_STATE, saved: null },
  { label: "Saved draft, title and bullets over their limits", state: INITIAL_GENERATION_STATE, saved: OVER_LIMIT },
  {
    label: "Approved version: Regenerate keeps it (hint)",
    state: INITIAL_GENERATION_STATE,
    saved: APPROVED,
    hasApproved: true,
  },
  {
    label: "Streaming: title done, short description being written",
    state: state({
      phase: "streaming",
      remaining: 6,
      partial: { title: SAVED.title, shortDescription: "Cană din ceramică glazurată manual, de 350 ml, potrivită" },
      activeField: "shortDescription",
    }),
    saved: SAVED,
  },
  {
    label: "Streaming: long description as plain text (an unfinished tag is hidden)",
    state: state({
      phase: "streaming",
      remaining: 6,
      partial: {
        title: SAVED.title,
        shortDescription: SAVED.shortDescription,
        longDescription: "<h2>Pentru dimineți liniștite</h2><p>Cana are o glazură albastră, <stro",
      },
      activeField: "longDescription",
    }),
    saved: SAVED,
  },
  {
    label: "Retrying after a formatting problem",
    state: state({ phase: "retrying", remaining: 6, partial: { title: "Cană ceramică" }, activeField: "title" }),
    saved: SAVED,
  },
  {
    label: "Done: the new draft (before the page refresh)",
    state: state({ phase: "done", remaining: 6, description: NEW_DRAFT }),
    saved: SAVED,
  },
  { label: "Cancelled: nothing saved, the attempt still counts (7 → 6 left)", state: state({ phase: "cancelled", remaining: 6 }), saved: SAVED },
  {
    label: "Quota reached (user)",
    state: INITIAL_GENERATION_STATE,
    saved: SAVED,
    quota: { remaining: 0, blockedBy: "user", resetsAt: RESETS_AT },
  },
  {
    label: "Quota reached (global), after a 429 before the stream",
    state: state({
      phase: "error",
      error: "quota_global",
      remaining: 0,
      quotaBlock: { scope: "global", resetsAt: RESETS_AT },
    }),
    saved: null,
  },
  {
    label: "Error with retry (overloaded)",
    state: state({ phase: "error", error: "overloaded", remaining: 6 }),
    saved: SAVED,
  },
];

export function GenerationStatesDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {DEMOS.map((demo) => (
        <Labelled key={demo.label} label={demo.label}>
          <GenerationView
            state={demo.state}
            saved={demo.saved}
            quota={demo.quota ?? QUOTA}
            hasApproved={demo.hasApproved ?? false}
            onGenerate={noop}
            onCancel={noop}
          />
        </Labelled>
      ))}
    </div>
  );
}

// One banner per error code; quota codes render nothing here (the controls
// show them, see above).
export function GenerationErrorsDemo() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {UI_ERROR_CODES.filter((code) => code !== "quota_user" && code !== "quota_global").map((code) => (
        <Labelled key={code} label={code}>
          <GenerationAlert state={{ phase: "error", error: code }} onRetry={noop} />
        </Labelled>
      ))}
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
