import {
  applyDeltas,
  FIELD_ORDER,
  type DescriptionField,
  type PartialDescription,
} from "./description-stream";
import {
  GENERATION_ERROR_CODES,
  type DescriptionDto,
  type GenerationEvent,
  type PhotoNoticeCode,
} from "./generation-events";

// The state of one description generation on the product page: idle →
// streaming → (retrying) → done | error | cancelled. A pure reducer, so the
// whole flow is unit-tested without a browser; useDescriptionStream only
// wires it to React.

// Every error the page can show: the stream's codes plus the ones the client
// sees before the stream starts.
export const UI_ERROR_CODES = [
  ...GENERATION_ERROR_CODES,
  "quota_user",
  "quota_global",
  "not_found",
  "unauthorized",
] as const;
export type UiErrorCode = (typeof UI_ERROR_CODES)[number];

export type QuotaScope = "user" | "global";

export interface QuotaBlock {
  scope: QuotaScope;
  /** ISO time of the next reset (midnight in Bucharest). */
  resetsAt: string;
}

export type GenerationPhase = "idle" | "streaming" | "retrying" | "done" | "error" | "cancelled";

export interface GenerationState {
  phase: GenerationPhase;
  /** The fields written so far (raw model text; never render it as HTML). */
  partial: PartialDescription;
  /** The field the latest delta wrote to. */
  activeField: DescriptionField | null;
  /** The saved draft, once done. */
  description: DescriptionDto | null;
  error: UiErrorCode | null;
  /** Generations left today, from the latest event; null before any. */
  remaining: number | null;
  /** Set when the server refused to start because a daily limit is reached. */
  quotaBlock: QuotaBlock | null;
  /** Why the product photo was not used; kept until the next start. */
  notice: PhotoNoticeCode | null;
}

export type GenerationAction =
  | { type: "start" }
  | { type: "event"; event: GenerationEvent }
  | { type: "quotaExceeded"; scope: QuotaScope; resetsAt: string }
  | { type: "failed"; code: UiErrorCode }
  | { type: "cancelled" };

export const INITIAL_GENERATION_STATE: GenerationState = {
  phase: "idle",
  partial: {},
  activeField: null,
  description: null,
  error: null,
  remaining: null,
  quotaBlock: null,
  notice: null,
};

export function isRunning(state: Pick<GenerationState, "phase">): boolean {
  return state.phase === "streaming" || state.phase === "retrying";
}

function applyEvent(state: GenerationState, event: GenerationEvent): GenerationState {
  switch (event.type) {
    case "started":
      return { ...state, remaining: event.remaining };
    case "delta": {
      const last = event.deltas.at(-1);
      return {
        ...state,
        partial: applyDeltas(state.partial, event.deltas),
        activeField: last ? last.field : state.activeField,
      };
    }
    case "retrying":
      return { ...state, phase: "retrying", partial: {}, activeField: null };
    case "notice":
      return { ...state, notice: event.code };
    case "done":
      return {
        ...state,
        phase: "done",
        description: event.description,
        remaining: event.remaining,
        activeField: null,
      };
    case "error":
      return { ...state, phase: "error", error: event.code, activeField: null };
  }
}

export function generationReducer(state: GenerationState, action: GenerationAction): GenerationState {
  if (action.type === "start") {
    if (isRunning(state)) return state;
    return {
      ...INITIAL_GENERATION_STATE,
      phase: "streaming",
      remaining: state.remaining,
    };
  }

  // Anything arriving after the run ended (e.g. late chunks after a cancel)
  // is ignored.
  if (!isRunning(state)) return state;

  switch (action.type) {
    case "event":
      return applyEvent(state, action.event);
    case "quotaExceeded":
      return {
        ...state,
        phase: "error",
        error: action.scope === "user" ? "quota_user" : "quota_global",
        quotaBlock: { scope: action.scope, resetsAt: action.resetsAt },
        remaining: 0,
        activeField: null,
      };
    case "failed":
      return { ...state, phase: "error", error: action.code, activeField: null };
    case "cancelled":
      return { ...state, phase: "cancelled", partial: {}, activeField: null };
  }
}

export type FieldStatus = "pending" | "writing" | "done";

// Per field, for the live view: fields before the one being written are done
// (Claude writes them in schema order), the ones after it are pending.
export function fieldProgress(state: GenerationState): Record<DescriptionField, FieldStatus> {
  const active = state.activeField === null ? -1 : FIELD_ORDER.indexOf(state.activeField);
  const allDone = state.phase === "done";
  return Object.fromEntries(
    FIELD_ORDER.map((field, index) => [
      field,
      allDone || index < active ? "done" : index === active ? "writing" : "pending",
    ]),
  ) as Record<DescriptionField, FieldStatus>;
}
