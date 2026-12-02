import { z } from "zod";
import { DESCRIPTION_LIMITS } from "./description-limits";
import { descriptionOutputSchema } from "./description-output";
import { normalizeEditorHtml } from "./editor-html";
import type { DescriptionDto } from "./generation-events";

// Editing a saved description version (Task 6). Shared by the editor and the
// server, which validates again and never trusts the client.

// Server-only caps on what an owner can submit. Generated output is bounded by
// max_tokens; edits are not, so these keep a request from storing megabytes.
// No real description gets near them, so the editor shows no counter for them.
export const LONG_DESCRIPTION_MAX_LENGTH = 20_000;
export const BULLET_MAX_LENGTH = 300;

// The visible limits are the generation schema's (src/lib/description-limits.ts);
// descriptionOutputSchema itself stays untouched because it is also the
// structured-output schema sent to Claude.
export const editedDescriptionSchema = descriptionOutputSchema.extend({
  longDescription: z.string().trim().min(1).max(LONG_DESCRIPTION_MAX_LENGTH),
  bullets: z
    .array(z.string().trim().min(1).max(BULLET_MAX_LENGTH))
    .min(DESCRIPTION_LIMITS.bullets.min)
    .max(DESCRIPTION_LIMITS.bullets.max),
});

export type EditedDescription = z.infer<typeof editedDescriptionSchema>;

export const EDIT_ISSUE_CODES = ["required", "tooLong", "tooFew", "tooMany"] as const;
export type EditIssueCode = (typeof EDIT_ISSUE_CODES)[number];

/**
 * Issue codes by field: "title", "shortDescription", "longDescription",
 * "metaDescription", "bullets" (their number) or "bullets.<index>" (one bullet).
 * The UI translates the codes.
 */
export type EditIssues = Record<string, EditIssueCode>;

// What a review action (save, approve, unapprove) can fail with; the UI
// translates them (Review.errors).
// readOnly: the shop is the public demo shop (task 7.5).
export type ReviewErrorCode = "notFound" | "invalid" | "unchanged" | "readOnly" | "unavailable";

function issueCode(issue: z.core.$ZodIssue): EditIssueCode {
  switch (issue.code) {
    case "too_big":
      return issue.origin === "array" ? "tooMany" : "tooLong";
    case "too_small":
      return issue.origin === "array" ? "tooFew" : "required";
    default:
      // Missing or of the wrong type.
      return "required";
  }
}

// The first issue of every field.
export function editIssues(error: z.ZodError): EditIssues {
  const issues: EditIssues = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    issues[key] ??= issueCode(issue);
  }
  return issues;
}

// ---- Editor state ------------------------------------------------------------
// The editor's state as a pure reducer, so editing, dirtiness and the payload
// are unit-tested without React. The long description is compared against the
// editor's own first serialization of the stored HTML (its baseline), because
// the editor never reproduces stored HTML byte for byte: loading it must not
// count as a change, and an untouched field is always sent exactly as stored.

export const TEXT_FIELDS = ["title", "shortDescription", "metaDescription"] as const;
export type TextField = (typeof TEXT_FIELDS)[number];

export type EditableField = TextField | "longDescription" | "bullets";

export interface BulletDraft {
  /** Stable while the bullet is edited or moved; never reused after removal. */
  id: string;
  text: string;
}

export interface EditState {
  /** The version the edit is based on (its id becomes the new version's parent). */
  base: DescriptionDto;
  title: string;
  shortDescription: string;
  metaDescription: string;
  /** The editor's current HTML (the stored HTML until the editor is ready). */
  longDescription: string;
  /** The editor's first serialization of the stored HTML; null until it's ready. */
  longDescriptionBaseline: string | null;
  bullets: BulletDraft[];
  nextBulletId: number;
  /** Incremented by reset, so the editor can be remounted with the original content. */
  resetCount: number;
}

export type EditAction =
  | { type: "setField"; field: TextField; value: string }
  | { type: "editorReady"; html: string }
  | { type: "setLongDescription"; html: string }
  | { type: "setBullet"; id: string; text: string }
  | { type: "addBullet" }
  | { type: "removeBullet"; id: string }
  | { type: "moveBullet"; id: string; direction: "up" | "down" }
  | { type: "reset" };

export function initEditState(base: DescriptionDto): EditState {
  return {
    base,
    title: base.title,
    shortDescription: base.shortDescription,
    metaDescription: base.metaDescription,
    longDescription: base.longDescription,
    longDescriptionBaseline: null,
    bullets: base.bullets.map((text, index) => ({ id: `b${index}`, text })),
    nextBulletId: base.bullets.length,
    resetCount: 0,
  };
}

const { min: MIN_BULLETS, max: MAX_BULLETS } = DESCRIPTION_LIMITS.bullets;

// The title and the bullets are one line each (the editor shows them in
// auto-growing textareas): a typed or pasted line break becomes a space.
const SINGLE_LINE_FIELDS: ReadonlySet<TextField> = new Set(["title"]);
// Spaces and tabs around the break go too, so it leaves exactly one space.
const singleLine = (text: string) => text.replace(/[ \t]*[\r\n]+[ \t]*/g, " ");

export function editReducer(state: EditState, action: EditAction): EditState {
  switch (action.type) {
    case "setField":
      return {
        ...state,
        [action.field]: SINGLE_LINE_FIELDS.has(action.field) ? singleLine(action.value) : action.value,
      };
    case "editorReady":
      // A remounted editor (e.g. after the page was hidden and shown again)
      // keeps the first baseline.
      if (state.longDescriptionBaseline !== null) return state;
      return { ...state, longDescription: action.html, longDescriptionBaseline: action.html };
    case "setLongDescription":
      return { ...state, longDescription: action.html };
    case "setBullet": {
      if (!state.bullets.some((bullet) => bullet.id === action.id)) return state;
      return {
        ...state,
        bullets: state.bullets.map((bullet) =>
          bullet.id === action.id ? { ...bullet, text: singleLine(action.text) } : bullet,
        ),
      };
    }
    case "addBullet":
      if (state.bullets.length >= MAX_BULLETS) return state;
      return {
        ...state,
        bullets: [...state.bullets, { id: `b${state.nextBulletId}`, text: "" }],
        nextBulletId: state.nextBulletId + 1,
      };
    case "removeBullet":
      if (state.bullets.length <= MIN_BULLETS || !state.bullets.some((bullet) => bullet.id === action.id)) {
        return state;
      }
      return { ...state, bullets: state.bullets.filter((bullet) => bullet.id !== action.id) };
    case "moveBullet": {
      const from = state.bullets.findIndex((bullet) => bullet.id === action.id);
      const to = action.direction === "up" ? from - 1 : from + 1;
      if (from === -1 || to < 0 || to >= state.bullets.length) return state;
      const bullets = [...state.bullets];
      [bullets[from], bullets[to]] = [bullets[to], bullets[from]];
      return { ...state, bullets };
    }
    case "reset": {
      const fresh = initEditState(state.base);
      const baseline = state.longDescriptionBaseline;
      return {
        ...fresh,
        longDescription: baseline ?? fresh.longDescription,
        longDescriptionBaseline: baseline,
        // Ids keep counting, so a removed bullet's id is never reused.
        bullets: fresh.bullets.map((bullet, index) => ({ ...bullet, id: `b${state.nextBulletId + index}` })),
        nextBulletId: state.nextBulletId + fresh.bullets.length,
        resetCount: state.resetCount + 1,
      };
    }
  }
}

const bulletTexts = (state: EditState) => state.bullets.map((bullet) => bullet.text.trim());

// Fields whose saved value would differ from the base version. Spaces around a
// text don't count: saving trims them.
export function dirtyFields(state: EditState): EditableField[] {
  const textChanged = (field: TextField) => state[field].trim() !== state.base[field].trim();
  const bullets = bulletTexts(state);
  const changed: Record<EditableField, boolean> = {
    title: textChanged("title"),
    shortDescription: textChanged("shortDescription"),
    // Before the editor is ready there is nothing it could have changed.
    longDescription:
      state.longDescriptionBaseline !== null && state.longDescription !== state.longDescriptionBaseline,
    bullets:
      bullets.length !== state.base.bullets.length ||
      bullets.some((text, index) => text !== state.base.bullets[index].trim()),
    metaDescription: textChanged("metaDescription"),
  };
  return (Object.keys(changed) as EditableField[]).filter((field) => changed[field]);
}

export function isDirty(state: EditState): boolean {
  return dirtyFields(state).length > 0;
}

// What Save submits: edited fields trimmed (the long description normalized),
// every untouched field exactly as stored.
export function toEditPayload(state: EditState): EditedDescription {
  const dirty = new Set(dirtyFields(state));
  const text = (field: TextField) => (dirty.has(field) ? state[field].trim() : state.base[field]);
  return {
    title: text("title"),
    shortDescription: text("shortDescription"),
    longDescription: dirty.has("longDescription")
      ? normalizeEditorHtml(state.longDescription.trim())
      : state.base.longDescription,
    bullets: dirty.has("bullets") ? bulletTexts(state) : state.base.bullets,
    metaDescription: text("metaDescription"),
  };
}

// The payload's issues, with a bullet's key by id ("bullets.<id>") instead of
// its index, so the message stays on the right input while bullets move.
export function editStateIssues(state: EditState): EditIssues {
  const parsed = editedDescriptionSchema.safeParse(toEditPayload(state));
  return parsed.success ? {} : issuesByBulletId(editIssues(parsed.error), state);
}

// Re-keys "bullets.<index>" issues (the schema's, and the server's) to
// "bullets.<id>"; an index the state no longer has is dropped.
export function issuesByBulletId(issues: EditIssues, state: EditState): EditIssues {
  const byId: EditIssues = {};
  for (const [key, code] of Object.entries(issues)) {
    const index = /^bullets\.(\d+)$/.exec(key)?.[1];
    if (index === undefined) {
      byId[key] = code;
    } else {
      const bullet = state.bullets[Number(index)];
      if (bullet) byId[`bullets.${bullet.id}`] = code;
    }
  }
  return byId;
}

export function canSave(state: EditState): boolean {
  return isDirty(state) && Object.keys(editStateIssues(state)).length === 0;
}
