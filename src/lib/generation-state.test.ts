import { describe, expect, it } from "vitest";
import { GENERATION_ERROR_CODES, type DescriptionDto, type GenerationEvent } from "./generation-events";
import {
  fieldProgress,
  generationReducer,
  INITIAL_GENERATION_STATE,
  type GenerationAction,
  type GenerationState,
} from "./generation-state";

const description: DescriptionDto = {
  id: "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9",
  productId: "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b",
  version: 3,
  status: "draft",
  title: "Cană ceramică",
  shortDescription: "Scurt",
  longDescription: "<p>Lung</p>",
  bullets: ["Unu", "Doi", "Trei"],
  metaDescription: "Meta",
  language: "ro",
  source: "generated",
  parentId: null,
  model: "claude-haiku-5-5",
  photoUsed: false,
  createdAt: "2026-11-12T10:00:00.000Z",
};

const event = (e: GenerationEvent): GenerationAction => ({ type: "event", event: e });

function run(actions: GenerationAction[], from: GenerationState = INITIAL_GENERATION_STATE) {
  return actions.reduce(generationReducer, from);
}

const streaming = (...more: GenerationAction[]) =>
  run([{ type: "start" }, event({ type: "started", remaining: 7 }), ...more]);

describe("generationReducer", () => {
  it("starts idle", () => {
    expect(INITIAL_GENERATION_STATE).toMatchObject({
      phase: "idle",
      partial: {},
      activeField: null,
      description: null,
      error: null,
      remaining: null,
      quotaBlock: null,
      notice: null,
    });
  });

  it("start → streaming; started sets the remaining count", () => {
    const state = streaming();
    expect(state.phase).toBe("streaming");
    expect(state.remaining).toBe(7);
  });

  it("builds the partial description from deltas and tracks the active field", () => {
    const state = streaming(
      event({ type: "delta", deltas: [{ field: "title", op: "set", text: "Ca" }] }),
      event({
        type: "delta",
        deltas: [
          { field: "title", op: "append", text: "nă" },
          { field: "shortDescription", op: "set", text: "O cană" },
        ],
      }),
    );
    expect(state.partial).toEqual({ title: "Cană", shortDescription: "O cană" });
    expect(state.activeField).toBe("shortDescription");
  });

  it("tracks bullets as one field", () => {
    const state = streaming(
      event({ type: "delta", deltas: [{ field: "bullets", index: 1, op: "set", text: "Doi" }] }),
    );
    expect(state.activeField).toBe("bullets");
    expect(state.partial.bullets?.[1]).toBe("Doi");
  });

  it("retrying clears the fields and keeps the phase until the end", () => {
    const state = streaming(
      event({ type: "delta", deltas: [{ field: "title", op: "set", text: "Greșit" }] }),
      event({ type: "retrying" }),
    );
    expect(state.phase).toBe("retrying");
    expect(state.partial).toEqual({});
    expect(state.activeField).toBeNull();

    const later = run(
      [event({ type: "delta", deltas: [{ field: "title", op: "set", text: "Bun" }] })],
      state,
    );
    expect(later.phase).toBe("retrying");
    expect(later.partial).toEqual({ title: "Bun" });
    expect(later.activeField).toBe("title");
  });

  it("done → the saved description and the remaining count", () => {
    const state = streaming(event({ type: "done", description, remaining: 6 }));
    expect(state.phase).toBe("done");
    expect(state.description).toEqual(description);
    expect(state.remaining).toBe(6);
    expect(state.activeField).toBeNull();
  });

  it("done after a retry", () => {
    const state = streaming(event({ type: "retrying" }), event({ type: "done", description, remaining: 6 }));
    expect(state.phase).toBe("done");
  });

  it.each(GENERATION_ERROR_CODES)("an error event with code %s → error", (code) => {
    const state = streaming(event({ type: "error", code }));
    expect(state.phase).toBe("error");
    expect(state.error).toBe(code);
  });

  it("failed → error with the client-side code", () => {
    expect(streaming({ type: "failed", code: "network" })).toMatchObject({ phase: "error", error: "network" });
  });

  it("quotaExceeded → error with the quota code, the block and nothing left", () => {
    const resetsAt = "2026-11-12T22:00:00.000Z";
    const user = run([{ type: "start" }, { type: "quotaExceeded", scope: "user", resetsAt }]);
    expect(user).toMatchObject({
      phase: "error",
      error: "quota_user",
      quotaBlock: { scope: "user", resetsAt },
      remaining: 0,
    });
    const global = run([{ type: "start" }, { type: "quotaExceeded", scope: "global", resetsAt }]);
    expect(global.error).toBe("quota_global");
  });

  it("cancelled → cancelled, the partial is dropped", () => {
    const state = streaming(
      event({ type: "delta", deltas: [{ field: "title", op: "set", text: "Ca" }] }),
      { type: "cancelled" },
    );
    expect(state.phase).toBe("cancelled");
    expect(state.partial).toEqual({});
    expect(state.activeField).toBeNull();
  });

  it("ignores events and outcomes after the run has ended", () => {
    const cancelled = streaming({ type: "cancelled" });
    const after = run(
      [
        event({ type: "delta", deltas: [{ field: "title", op: "set", text: "Târziu" }] }),
        event({ type: "done", description, remaining: 1 }),
        { type: "failed", code: "network" },
        { type: "cancelled" },
      ],
      cancelled,
    );
    expect(after).toEqual(cancelled);

    const done = streaming(event({ type: "done", description, remaining: 6 }));
    expect(run([{ type: "cancelled" }, event({ type: "error", code: "network" })], done)).toEqual(done);
  });

  it("ignores events while idle", () => {
    expect(run([event({ type: "retrying" }), { type: "cancelled" }])).toEqual(INITIAL_GENERATION_STATE);
  });

  it("ignores start while a run is in progress", () => {
    const state = streaming(event({ type: "delta", deltas: [{ field: "title", op: "set", text: "Ca" }] }));
    expect(run([{ type: "start" }], state)).toEqual(state);
  });

  it.each([
    ["done", event({ type: "done", description, remaining: 6 })],
    ["error", event({ type: "error", code: "overloaded" })],
    ["cancelled", { type: "cancelled" } as GenerationAction],
  ])("a new start after %s resets the run but keeps the remaining count", (_, end) => {
    const state = run([{ type: "start" }], streaming(end));
    expect(state).toMatchObject({
      phase: "streaming",
      partial: {},
      activeField: null,
      description: null,
      error: null,
    });
    expect(state.remaining).not.toBeNull();
  });

  it("a new start clears a quota block", () => {
    const blocked = run([
      { type: "start" },
      { type: "quotaExceeded", scope: "user", resetsAt: "2026-11-12T22:00:00.000Z" },
    ]);
    expect(run([{ type: "start" }], blocked).quotaBlock).toBeNull();
  });
});

describe("fieldProgress", () => {
  it("is all pending before the first delta", () => {
    expect(fieldProgress(streaming())).toEqual({
      title: "pending",
      shortDescription: "pending",
      longDescription: "pending",
      bullets: "pending",
      metaDescription: "pending",
    });
  });

  it("marks fields before the active one done and the ones after pending", () => {
    const state = streaming(
      event({
        type: "delta",
        deltas: [
          { field: "title", op: "set", text: "T" },
          { field: "shortDescription", op: "set", text: "S" },
          { field: "longDescription", op: "set", text: "<p>L" },
        ],
      }),
    );
    expect(fieldProgress(state)).toEqual({
      title: "done",
      shortDescription: "done",
      longDescription: "writing",
      bullets: "pending",
      metaDescription: "pending",
    });
  });

  it("moves through every field in schema order", () => {
    const order = ["title", "shortDescription", "longDescription", "bullets", "metaDescription"] as const;
    let state = streaming();
    for (const field of order) {
      state = generationReducer(
        state,
        event({
          type: "delta",
          deltas: [field === "bullets" ? { field, index: 0, op: "set", text: "x" } : { field, op: "set", text: "x" }],
        }),
      );
      expect(fieldProgress(state)[field]).toBe("writing");
    }
  });

  it("is all done once the run is done", () => {
    const progress = fieldProgress(streaming(event({ type: "done", description, remaining: 6 })));
    expect(new Set(Object.values(progress))).toEqual(new Set(["done"]));
  });
});

describe("photo notices (task 5)", () => {
  it("records a notice while streaming and keeps it once done", () => {
    const noticed = streaming(event({ type: "notice", code: "photo_unreachable" }));
    expect(noticed.phase).toBe("streaming");
    expect(noticed.notice).toBe("photo_unreachable");

    const done = run([event({ type: "done", description, remaining: 6 })], noticed);
    expect(done.phase).toBe("done");
    expect(done.notice).toBe("photo_unreachable");
  });

  it("keeps the notice when the generation then fails", () => {
    const failed = streaming(
      event({ type: "notice", code: "photo_too_large" }),
      event({ type: "error", code: "overloaded" }),
    );
    expect(failed.phase).toBe("error");
    expect(failed.notice).toBe("photo_too_large");
  });

  it("clears the notice when a new generation starts", () => {
    const done = streaming(
      event({ type: "notice", code: "photo_unsupported" }),
      event({ type: "done", description, remaining: 6 }),
    );
    expect(run([{ type: "start" }], done).notice).toBeNull();
  });
});
