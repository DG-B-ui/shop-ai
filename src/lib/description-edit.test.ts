import { describe, expect, it } from "vitest";
import {
  BULLET_MAX_LENGTH,
  canSave,
  dirtyFields,
  editedDescriptionSchema,
  editIssues,
  editReducer,
  editStateIssues,
  initEditState,
  issuesByBulletId,
  isDirty,
  LONG_DESCRIPTION_MAX_LENGTH,
  toEditPayload,
  type EditAction,
  type EditState,
} from "./description-edit";
import { fieldCount } from "./description-limits";
import type { DescriptionDto } from "./generation-events";

function values(overrides: Record<string, unknown> = {}) {
  return {
    title: "Cană ceramică albastră 350 ml",
    shortDescription: "Cană din ceramică albastră de 350 ml.",
    longDescription: "<p>O cană de <strong>350 ml</strong>.</p>",
    bullets: ["Capacitate 350 ml", "Ceramică", "Lavabilă"],
    metaDescription: "Cană ceramică albastră de 350 ml.",
    ...overrides,
  };
}

const issuesOf = (input: unknown) => {
  const result = editedDescriptionSchema.safeParse(input);
  return result.success ? {} : editIssues(result.error);
};

describe("editedDescriptionSchema", () => {
  it("accepts a valid description and trims every text", () => {
    const parsed = editedDescriptionSchema.parse(
      values({ title: "  Titlu  ", bullets: [" Unu ", "Doi", "Trei "] }),
    );
    expect(parsed.title).toBe("Titlu");
    expect(parsed.bullets).toEqual(["Unu", "Doi", "Trei"]);
  });

  it("has the same visible limits as generation", () => {
    expect(issuesOf(values({ title: "a".repeat(70) }))).toEqual({});
    expect(issuesOf(values({ shortDescription: "a".repeat(300) }))).toEqual({});
    expect(issuesOf(values({ metaDescription: "a".repeat(160) }))).toEqual({});
    expect(issuesOf(values({ bullets: ["1", "2", "3", "4", "5", "6"] }))).toEqual({});
  });

  it("caps the long description and each bullet on the server", () => {
    expect(issuesOf(values({ longDescription: `<p>${"a".repeat(LONG_DESCRIPTION_MAX_LENGTH)}</p>` }))).toEqual({
      longDescription: "tooLong",
    });
    expect(issuesOf(values({ bullets: ["a".repeat(BULLET_MAX_LENGTH + 1), "Doi", "Trei"] }))).toEqual({
      "bullets.0": "tooLong",
    });
  });
});

describe("editIssues", () => {
  it("reports a text over its limit as tooLong", () => {
    expect(issuesOf(values({ title: "a".repeat(71) }))).toEqual({ title: "tooLong" });
    expect(issuesOf(values({ shortDescription: "a".repeat(301) }))).toEqual({ shortDescription: "tooLong" });
    expect(issuesOf(values({ metaDescription: "a".repeat(161) }))).toEqual({ metaDescription: "tooLong" });
  });

  it("reports an empty or blank field as required", () => {
    expect(issuesOf(values({ title: "" }))).toEqual({ title: "required" });
    expect(issuesOf(values({ shortDescription: "   " }))).toEqual({ shortDescription: "required" });
    expect(issuesOf(values({ longDescription: "" }))).toEqual({ longDescription: "required" });
  });

  it("reports a missing or mistyped field as required", () => {
    const withoutMeta: Partial<ReturnType<typeof values>> = values();
    delete withoutMeta.metaDescription;
    expect(issuesOf(withoutMeta)).toEqual({ metaDescription: "required" });
    expect(issuesOf(values({ title: 42 }))).toEqual({ title: "required" });
  });

  it("reports the number of bullets as tooFew or tooMany", () => {
    expect(issuesOf(values({ bullets: ["Unu", "Doi"] }))).toEqual({ bullets: "tooFew" });
    expect(issuesOf(values({ bullets: ["1", "2", "3", "4", "5", "6", "7"] }))).toEqual({ bullets: "tooMany" });
  });

  it("reports an empty bullet at its index", () => {
    expect(issuesOf(values({ bullets: ["Unu", "  ", "Trei"] }))).toEqual({ "bullets.1": "required" });
  });

  it("collects every issue at once", () => {
    expect(issuesOf(values({ title: "", metaDescription: "a".repeat(161), bullets: ["Unu", ""] }))).toEqual({
      title: "required",
      metaDescription: "tooLong",
      bullets: "tooFew",
      "bullets.1": "required",
    });
  });

  it("agrees with the character counter about surrounding spaces", () => {
    const title = `  ${"a".repeat(70)}   `;
    expect(fieldCount("title", title).over).toBe(false);
    expect(issuesOf(values({ title }))).toEqual({});

    const over = `${"a".repeat(71)} `;
    expect(fieldCount("title", over).over).toBe(true);
    expect(issuesOf(values({ title: over }))).toEqual({ title: "tooLong" });
  });
});

// ---- Editor state ----------------------------------------------------------

const BASE: DescriptionDto = {
  id: "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9",
  productId: "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b",
  version: 2,
  status: "approved",
  title: "Cană ceramică albastră",
  shortDescription: "Cană din ceramică albastră de 350 ml.",
  // As stored: generated HTML, with a line break the editor won't keep.
  longDescription: "<h2>Cană</h2>\n<p>O cană de <strong>350 ml</strong>.</p><ul><li>Ceramică</li></ul>",
  bullets: ["Capacitate 350 ml", "Ceramică", "Lavabilă"],
  metaDescription: "Cană ceramică albastră de 350 ml.",
  language: "ro",
  source: "generated",
  parentId: null,
  model: "claude-haiku-5-5",
  photoUsed: false,
  createdAt: "2026-11-12T10:00:00.000Z",
};

// What the editor serializes BASE.longDescription to when it loads it.
const EDITOR_HTML = "<h2>Cană</h2><p>O cană de <strong>350 ml</strong>.</p><ul><li><p>Ceramică</p></li></ul>";

const apply = (state: EditState, ...actions: EditAction[]) => actions.reduce(editReducer, state);
const ready = () => apply(initEditState(BASE), { type: "editorReady", html: EDITOR_HTML });
const bulletTexts = (state: EditState) => state.bullets.map((bullet) => bullet.text);
const bulletIds = (state: EditState) => state.bullets.map((bullet) => bullet.id);

describe("initEditState", () => {
  it("starts from the version's values, clean, with one id per bullet", () => {
    const state = initEditState(BASE);

    expect(state).toMatchObject({
      base: BASE,
      title: BASE.title,
      shortDescription: BASE.shortDescription,
      longDescription: BASE.longDescription,
      metaDescription: BASE.metaDescription,
      longDescriptionBaseline: null,
    });
    expect(bulletTexts(state)).toEqual(BASE.bullets);
    expect(new Set(bulletIds(state)).size).toBe(3);
    expect(isDirty(state)).toBe(false);
  });
});

describe("editReducer: text fields", () => {
  it("marks a changed field dirty, and clean again when it's changed back", () => {
    const changed = apply(ready(), { type: "setField", field: "title", value: "Cană nouă" });
    expect(isDirty(changed)).toBe(true);
    expect(dirtyFields(changed)).toEqual(["title"]);

    const reverted = apply(changed, { type: "setField", field: "title", value: BASE.title });
    expect(isDirty(reverted)).toBe(false);
  });

  it("doesn't count spaces around a value as a change (saving trims them)", () => {
    const state = apply(ready(), { type: "setField", field: "metaDescription", value: ` ${BASE.metaDescription}  ` });
    expect(isDirty(state)).toBe(false);
  });
});

describe("editReducer: long description", () => {
  it("takes the editor's first serialization as the baseline, so loading isn't a change", () => {
    const state = ready();

    expect(state.longDescriptionBaseline).toBe(EDITOR_HTML);
    expect(state.longDescription).toBe(EDITOR_HTML);
    expect(isDirty(state)).toBe(false);
  });

  it("is dirty when the editor's HTML differs from the baseline, and clean when it's back", () => {
    const changed = apply(ready(), { type: "setLongDescription", html: "<p>Alt text</p>" });
    expect(dirtyFields(changed)).toEqual(["longDescription"]);

    const undone = apply(changed, { type: "setLongDescription", html: EDITOR_HTML });
    expect(isDirty(undone)).toBe(false);
  });

  it("keeps the first baseline when the editor reports ready again (remount)", () => {
    const state = apply(
      ready(),
      { type: "setLongDescription", html: "<p>Alt text</p>" },
      { type: "editorReady", html: "<p>Alt text</p>" },
    );

    expect(state.longDescriptionBaseline).toBe(EDITOR_HTML);
    expect(isDirty(state)).toBe(true);
  });
});

describe("editReducer: bullets", () => {
  it("edits a bullet by id", () => {
    const state = ready();
    const [, second] = state.bullets;

    const edited = apply(state, { type: "setBullet", id: second.id, text: "Porțelan" });

    expect(bulletTexts(edited)).toEqual(["Capacitate 350 ml", "Porțelan", "Lavabilă"]);
    expect(bulletIds(edited)).toEqual(bulletIds(state));
    expect(dirtyFields(edited)).toEqual(["bullets"]);
  });

  it("adds an empty bullet at the end with a new id, up to 6", () => {
    const state = ready();

    const added = apply(state, { type: "addBullet" });
    expect(bulletTexts(added)).toEqual([...BASE.bullets, ""]);
    expect(bulletIds(added).slice(0, 3)).toEqual(bulletIds(state));
    expect(new Set(bulletIds(added)).size).toBe(4);

    const six = apply(added, { type: "addBullet" }, { type: "addBullet" });
    expect(six.bullets).toHaveLength(6);
    expect(apply(six, { type: "addBullet" })).toBe(six);
  });

  it("removes a bullet by id, down to 3", () => {
    const four = apply(ready(), { type: "addBullet" });
    const [first, ...rest] = four.bullets;

    const removed = apply(four, { type: "removeBullet", id: first.id });
    expect(removed.bullets).toEqual(rest);

    expect(apply(removed, { type: "removeBullet", id: rest[0].id })).toBe(removed);
  });

  it("never reuses the id of a removed bullet", () => {
    const four = apply(ready(), { type: "addBullet" });
    const last = four.bullets[3];

    const readded = apply(four, { type: "removeBullet", id: last.id }, { type: "addBullet" });

    expect(readded.bullets[3].id).not.toBe(last.id);
  });

  it("moves a bullet up or down with its id, and does nothing at the ends", () => {
    const state = ready();
    const [first, second, third] = state.bullets;

    expect(apply(state, { type: "moveBullet", id: second.id, direction: "up" }).bullets).toEqual([second, first, third]);
    expect(apply(state, { type: "moveBullet", id: second.id, direction: "down" }).bullets).toEqual([first, third, second]);
    expect(apply(state, { type: "moveBullet", id: first.id, direction: "up" })).toBe(state);
    expect(apply(state, { type: "moveBullet", id: third.id, direction: "down" })).toBe(state);
  });

  it("is clean again after moving a bullet away and back", () => {
    const state = ready();
    const id = state.bullets[0].id;

    const moved = apply(state, { type: "moveBullet", id, direction: "down" });
    expect(isDirty(moved)).toBe(true);
    expect(isDirty(apply(moved, { type: "moveBullet", id, direction: "up" }))).toBe(false);
  });

  it("ignores an unknown bullet id", () => {
    const state = ready();
    expect(apply(state, { type: "setBullet", id: "nope", text: "x" })).toBe(state);
    expect(apply(state, { type: "removeBullet", id: "nope" })).toBe(state);
    expect(apply(state, { type: "moveBullet", id: "nope", direction: "up" })).toBe(state);
  });
});

describe("editReducer: reset", () => {
  it("drops every edit and is clean afterwards", () => {
    const edited = apply(
      ready(),
      { type: "setField", field: "title", value: "Alt titlu" },
      { type: "setLongDescription", html: "<p>Alt text</p>" },
      { type: "addBullet" },
    );

    const reset = apply(edited, { type: "reset" });

    expect(isDirty(reset)).toBe(false);
    expect(reset.title).toBe(BASE.title);
    expect(bulletTexts(reset)).toEqual(BASE.bullets);
    expect(reset.longDescription).toBe(EDITOR_HTML);
    expect(reset.longDescriptionBaseline).toBe(EDITOR_HTML);
  });

  it("counts resets, so the editor can be remounted with the original content", () => {
    const state = ready();
    expect(apply(state, { type: "reset" }).resetCount).toBe(state.resetCount + 1);
  });
});

describe("toEditPayload", () => {
  it("sends the stored values, byte for byte, for every untouched field", () => {
    const state = apply(ready(), { type: "setField", field: "title", value: "Cană nouă" });

    expect(toEditPayload(state)).toEqual({
      title: "Cană nouă",
      shortDescription: BASE.shortDescription,
      longDescription: BASE.longDescription,
      bullets: BASE.bullets,
      metaDescription: BASE.metaDescription,
    });
  });

  it("sends the stored long description, not the editor's re-serialization, when it wasn't edited", () => {
    expect(toEditPayload(ready()).longDescription).toBe(BASE.longDescription);
  });

  it("normalizes an edited long description and trims edited texts", () => {
    const start = ready();
    const state = apply(
      start,
      { type: "setLongDescription", html: "<p>Text</p><ul><li><p>Unu</p></li></ul><p></p>" },
      { type: "setField", field: "shortDescription", value: "  Scurt  " },
      { type: "setBullet", id: start.bullets[0].id, text: "  Primul  " },
    );

    expect(toEditPayload(state)).toMatchObject({
      longDescription: "<p>Text</p><ul><li>Unu</li></ul>",
      shortDescription: "Scurt",
      bullets: ["Primul", "Ceramică", "Lavabilă"],
    });
  });
});

describe("editStateIssues and canSave", () => {
  it("can't save a clean state", () => {
    expect(canSave(ready())).toBe(false);
  });

  it("can save a valid edit", () => {
    expect(canSave(apply(ready(), { type: "setField", field: "title", value: "Cană nouă" }))).toBe(true);
  });

  it("blocks saving a field over its limit", () => {
    const state = apply(ready(), { type: "setField", field: "title", value: "a".repeat(71) });

    expect(editStateIssues(state)).toEqual({ title: "tooLong" });
    expect(canSave(state)).toBe(false);
  });

  it("keys an empty bullet's issue by its id", () => {
    const state = apply(ready(), { type: "addBullet" });
    const added = state.bullets[3];

    expect(editStateIssues(state)).toEqual({ [`bullets.${added.id}`]: "required" });
    expect(canSave(state)).toBe(false);
  });

  it("requires text in the long description: an emptied editor is required", () => {
    const state = apply(ready(), { type: "setLongDescription", html: "<p></p>" });

    expect(editStateIssues(state)).toEqual({ longDescription: "required" });
  });
});

describe("issuesByBulletId", () => {
  it("re-keys bullet issues from index to the bullet's id, leaving the others", () => {
    const state = ready();
    const [, second] = state.bullets;

    expect(issuesByBulletId({ title: "tooLong", "bullets.1": "required", bullets: "tooFew" }, state)).toEqual({
      title: "tooLong",
      [`bullets.${second.id}`]: "required",
      bullets: "tooFew",
    });
  });

  it("drops an index the state no longer has", () => {
    expect(issuesByBulletId({ "bullets.9": "required" }, ready())).toEqual({});
  });
});

describe("single-line fields", () => {
  it("replaces line breaks in the title with a space (typed or pasted)", () => {
    const state = apply(ready(), { type: "setField", field: "title", value: "Cană\nceramică\r\n\n albastră" });
    expect(state.title).toBe("Cană ceramică albastră");
  });

  it("replaces line breaks in a bullet with a space", () => {
    const start = ready();
    const state = apply(start, { type: "setBullet", id: start.bullets[0].id, text: "Capacitate\n350 ml" });
    expect(state.bullets[0].text).toBe("Capacitate 350 ml");
  });

  it("keeps line breaks in the short and meta descriptions", () => {
    const state = apply(ready(), { type: "setField", field: "shortDescription", value: "Unu\nDoi" });
    expect(state.shortDescription).toBe("Unu\nDoi");
  });
});
