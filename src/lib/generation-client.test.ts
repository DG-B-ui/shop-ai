import { describe, expect, it, vi } from "vitest";
import { generationStreamUrl, runGeneration } from "./generation-client";
import {
  encodeEvent,
  GENERATION_ERROR_CODES,
  type DescriptionDto,
  type GenerationEvent,
} from "./generation-events";
import {
  generationReducer,
  INITIAL_GENERATION_STATE,
  type GenerationAction,
  type GenerationState,
} from "./generation-state";

const productId = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";

const description: DescriptionDto = {
  id: "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9",
  productId,
  version: 2,
  status: "draft",
  title: "Șosete",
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

const started: GenerationEvent = { type: "started", remaining: 4 };
const titleDelta: GenerationEvent = { type: "delta", deltas: [{ field: "title", op: "set", text: "Șosete" }] };
const done: GenerationEvent = { type: "done", description, remaining: 4 };

const encoder = new TextEncoder();

// A body that sends `chunks` and then ends, or (hang) stays open until cancelled.
function body(chunks: (string | Uint8Array)[], { hang = false } = {}) {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < chunks.length) {
        const chunk = chunks[i++];
        controller.enqueue(typeof chunk === "string" ? encoder.encode(chunk) : chunk);
      } else if (!hang) {
        controller.close();
      } else {
        return new Promise(() => {}); // never resolves; cancel() ends the read
      }
    },
  });
}

function sse(events: GenerationEvent[]) {
  return events.map(encodeEvent).join("");
}

function streamResponse(chunks: (string | Uint8Array)[], options?: { hang?: boolean }) {
  return new Response(body(chunks, options), {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

async function start(
  respond: (url: string, init: RequestInit) => Promise<Response>,
  { signal = new AbortController().signal } = {},
) {
  const actions: GenerationAction[] = [];
  const fetchFn = vi.fn(respond);
  await runGeneration({
    productId,
    signal,
    fetch: fetchFn as unknown as typeof fetch,
    dispatch: (action) => actions.push(action),
  });
  const state = [{ type: "start" } as GenerationAction, ...actions].reduce<GenerationState>(
    generationReducer,
    INITIAL_GENERATION_STATE,
  );
  return { actions, state, fetchFn };
}

describe("runGeneration", () => {
  it("POSTs to the product's stream route with the signal", async () => {
    const controller = new AbortController();
    const { fetchFn } = await start(async () => streamResponse([sse([started, done])]), {
      signal: controller.signal,
    });
    expect(generationStreamUrl(productId)).toBe(`/api/products/${productId}/descriptions/stream`);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(`/api/products/${productId}/descriptions/stream`);
    expect(init).toMatchObject({ method: "POST", signal: controller.signal });
  });

  it("a normal run ends done", async () => {
    const { actions, state } = await start(async () => streamResponse([sse([started, titleDelta, done])]));
    expect(actions).toEqual([
      { type: "event", event: started },
      { type: "event", event: titleDelta },
      { type: "event", event: done },
    ]);
    expect(state.phase).toBe("done");
    expect(state.description).toEqual(description);
  });

  it("a run with a retry ends done", async () => {
    const { state, actions } = await start(async () =>
      streamResponse([sse([started, titleDelta, { type: "retrying" }, titleDelta, done])]),
    );
    expect(actions.map((a) => a.type === "event" && a.event.type)).toContain("retrying");
    expect(state.phase).toBe("done");
  });

  it("handles events split across chunks, including a character split between two chunks", async () => {
    const bytes = encoder.encode(sse([started, titleDelta, done]));
    // Split inside the two bytes of the first "Ș" and in the middle of events.
    const sIndex = bytes.findIndex((byte, i) => byte === 0xc8 && bytes[i + 1] === 0x98);
    expect(sIndex).toBeGreaterThan(0);
    const chunks = [bytes.slice(0, 10), bytes.slice(10, sIndex + 1), bytes.slice(sIndex + 1, sIndex + 30), bytes.slice(sIndex + 30)];
    const { state } = await start(async () => streamResponse(chunks));
    expect(state.phase).toBe("done");
    expect(state.partial.title).toBe("Șosete");
  });

  it.each(GENERATION_ERROR_CODES)("an error event %s ends in that error", async (code) => {
    const { state } = await start(async () => streamResponse([sse([started, titleDelta, { type: "error", code }])]));
    expect(state).toMatchObject({ phase: "error", error: code });
  });

  it("stops reading after a terminal event", async () => {
    const { actions } = await start(async () =>
      streamResponse([sse([started, done]), sse([titleDelta])], { hang: true }),
    );
    expect(actions.at(-1)).toEqual({ type: "event", event: done });
  });

  it("cancel mid-stream → cancelled, with nothing dispatched after it", async () => {
    const controller = new AbortController();
    const actions: GenerationAction[] = [];
    const finished = runGeneration({
      productId,
      signal: controller.signal,
      fetch: (async () => streamResponse([sse([started, titleDelta])], { hang: true })) as typeof fetch,
      dispatch: (action) => {
        actions.push(action);
        if (action.type === "event" && action.event.type === "delta") controller.abort();
      },
    });
    await finished;
    expect(actions.at(-1)).toEqual({ type: "cancelled" });
    expect(actions.filter((a) => a.type === "cancelled")).toHaveLength(1);
    expect(actions.map((a) => a.type)).toEqual(["event", "event", "cancelled"]);
  });

  it("abort before the response → cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    const { actions, state } = await start(
      async (_url, init) => {
        if (init.signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");
        return streamResponse([sse([started, done])]);
      },
      { signal: controller.signal },
    );
    expect(actions).toEqual([{ type: "cancelled" }]);
    expect(state.phase).toBe("cancelled");
  });

  it.each([
    ["user", "quota_user"],
    ["global", "quota_global"],
  ] as const)("a 429 %s before the stream → quota block", async (scope, code) => {
    const resetsAt = "2026-11-12T22:00:00.000Z";
    const { actions, state } = await start(async () =>
      Response.json({ error: "Limită", code, resetsAt }, { status: 429 }),
    );
    expect(actions).toEqual([{ type: "quotaExceeded", scope, resetsAt }]);
    expect(state).toMatchObject({ phase: "error", error: code, quotaBlock: { scope, resetsAt } });
  });

  it("a 429 without a quota body → unavailable", async () => {
    const { actions } = await start(async () => new Response("Too many", { status: 429 }));
    expect(actions).toEqual([{ type: "failed", code: "unavailable" }]);
  });

  it.each([
    [404, "not_found"],
    [401, "unauthorized"],
    [400, "unavailable"],
    [500, "unavailable"],
    [503, "unavailable"],
  ] as const)("HTTP %i before the stream → %s", async (status, code) => {
    const { actions } = await start(async () => Response.json({ error: "x" }, { status }));
    expect(actions).toEqual([{ type: "failed", code }]);
  });

  it("fetch rejecting (offline) → network", async () => {
    const { actions } = await start(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(actions).toEqual([{ type: "failed", code: "network" }]);
  });

  it("a body that ends without done or error → network", async () => {
    const { actions, state } = await start(async () => streamResponse([sse([started, titleDelta])]));
    expect(actions.at(-1)).toEqual({ type: "failed", code: "network" });
    expect(state.error).toBe("network");
  });

  it("a body that fails mid-read → network", async () => {
    let sent = false;
    const failing = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (!sent) {
          sent = true;
          controller.enqueue(encoder.encode(sse([started])));
        } else {
          controller.error(new TypeError("network error"));
        }
      },
    });
    const { actions } = await start(async () => new Response(failing, { status: 200 }));
    expect(actions.at(-1)).toEqual({ type: "failed", code: "network" });
  });

  it("a malformed event → unavailable", async () => {
    const { actions } = await start(async () =>
      streamResponse([sse([started]), 'event: delta\ndata: {"type":"delta","deltas":"nope"}\n\n']),
    );
    expect(actions.at(-1)).toEqual({ type: "failed", code: "unavailable" });
  });

  it("a 200 without a body → network", async () => {
    const { actions } = await start(async () => new Response(null, { status: 200 }));
    expect(actions).toEqual([{ type: "failed", code: "network" }]);
  });
});

describe("runGeneration with the photo option (task 5)", () => {
  async function runWith(usePhoto: boolean | undefined) {
    const fetchFn = vi.fn(async () => streamResponse([sse([started, done])]));
    await runGeneration({
      productId,
      signal: new AbortController().signal,
      fetch: fetchFn as unknown as typeof fetch,
      dispatch: () => {},
      ...(usePhoto !== undefined && { usePhoto }),
    });
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    return init;
  }

  it.each([true, false])("sends usePhoto=%s as a JSON body", async (usePhoto) => {
    const init = await runWith(usePhoto);
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ usePhoto });
  });

  it("sends usePhoto=false when not given", async () => {
    const init = await runWith(undefined);
    expect(JSON.parse(init.body as string)).toEqual({ usePhoto: false });
  });

  it("dispatches a photo notice like any other event", async () => {
    const notice: GenerationEvent = { type: "notice", code: "photo_unreachable" };
    const { state } = await start(async () => streamResponse([sse([started, notice, titleDelta, done])]));
    expect(state).toMatchObject({ phase: "done", notice: "photo_unreachable" });
  });
});
