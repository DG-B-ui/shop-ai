import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEventStreamParser, type GenerationEvent } from "@/lib/generation-events";
import {
  ProductNotFoundError,
  startDescriptionGeneration,
} from "@/server/services/descriptions";
import { QuotaExceededError } from "@/server/services/generation-quota";
import { DemoShopReadOnlyError } from "@/server/services/shop-errors";
import { POST } from "./route";

const { getSession, getShopForOwner, headers } = vi.hoisted(() => ({
  getSession: vi.fn(),
  getShopForOwner: vi.fn(),
  headers: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers }));
vi.mock("@/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/server/services/shops", () => ({ getShopForOwner }));
vi.mock("@/server/services/descriptions", () => ({
  startDescriptionGeneration: vi.fn(),
  ProductNotFoundError: class ProductNotFoundError extends Error {},
}));
vi.mock("@/server/services/generation-quota", () => ({
  QuotaExceededError: class QuotaExceededError extends Error {
    constructor(
      readonly scope: "user" | "global",
      readonly resetsAt: Date,
    ) {
      super("quota");
    }
  },
}));

const PRODUCT_ID = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";
const SHOP = { id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d", name: "Magazin" };

const EVENTS: GenerationEvent[] = [
  { type: "started", remaining: 4 },
  { type: "delta", deltas: [{ field: "title", op: "set", text: "Cană" }] },
  { type: "error", code: "overloaded" },
];

function post(productId = PRODUCT_ID, signal?: AbortSignal) {
  return POST(
    new Request(`http://localhost/api/products/${productId}/descriptions/stream`, {
      method: "POST",
      signal,
    }),
    { params: Promise.resolve({ productId }) },
  );
}

// A run whose events wait until the test releases them, so it can check what
// happens while the stream is still open.
function runWith(events: GenerationEvent[]) {
  async function* generate() {
    for (const event of events) yield event;
  }
  return { attemptId: "attempt-1", quota: { remaining: 4 }, events: generate() };
}

async function readEvents(response: Response): Promise<GenerationEvent[]> {
  const parser = createEventStreamParser();
  return parser.push(await response.text());
}

function serviceSignal(): AbortSignal {
  return vi.mocked(startDescriptionGeneration).mock.calls[0][0].signal!;
}

describe("POST /api/products/[productId]/descriptions/stream", () => {
  beforeEach(() => {
    vi.mocked(startDescriptionGeneration).mockReset();
    getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
    getShopForOwner.mockReset().mockResolvedValue(SHOP);
    headers.mockReset().mockResolvedValue(new Headers());
  });

  it("returns 401 JSON without a session and does not start", async () => {
    getSession.mockResolvedValue(null);

    const response = await post();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Trebuie să fii autentificat." });
    expect(startDescriptionGeneration).not.toHaveBeenCalled();
  });

  it("returns 400 JSON for a product id that is not a uuid", async () => {
    const response = await post("not-a-uuid");

    expect(response.status).toBe(400);
    expect(startDescriptionGeneration).not.toHaveBeenCalled();
  });

  it("returns 404 JSON when the user has no shop", async () => {
    getShopForOwner.mockResolvedValue(null);

    const response = await post();

    expect(response.status).toBe(404);
    expect(startDescriptionGeneration).not.toHaveBeenCalled();
  });

  it("returns 404 JSON when the product is not in the user's shop", async () => {
    vi.mocked(startDescriptionGeneration).mockRejectedValue(new ProductNotFoundError());

    const response = await post();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Produsul nu a fost găsit." });
  });

  it("returns 403 JSON for the read-only demo shop and streams nothing", async () => {
    headers.mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=ro" }));
    vi.mocked(startDescriptionGeneration).mockRejectedValue(new DemoShopReadOnlyError("demo"));

    const response = await post();

    expect(response.status).toBe(403);
    expect(response.headers.get("content-type")).toMatch(/application\/json/);
    expect(await response.json()).toEqual({ error: "Magazinul demo poate fi doar vizualizat." });
  });

  it("returns 429 JSON with the code and reset time when a limit is reached", async () => {
    const resetsAt = new Date("2026-11-12T22:00:00Z");
    headers.mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=en" }));
    vi.mocked(startDescriptionGeneration).mockRejectedValue(new QuotaExceededError("global", resetsAt));

    const response = await post();

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({
      error: "The demo has reached today's generation limit. Try again tomorrow.",
      code: "quota_global",
      resetsAt: resetsAt.toISOString(),
    });
  });

  it("starts the generation for the session's shop and user", async () => {
    vi.mocked(startDescriptionGeneration).mockResolvedValue(runWith(EVENTS) as never);

    await post();

    expect(getShopForOwner).toHaveBeenCalledWith("user-1");
    expect(startDescriptionGeneration).toHaveBeenCalledWith({
      userId: "user-1",
      shopId: SHOP.id,
      productId: PRODUCT_ID,
      usePhoto: false,
      signal: expect.any(AbortSignal),
    });
  });

  it("streams the service's events as server-sent events", async () => {
    vi.mocked(startDescriptionGeneration).mockResolvedValue(runWith(EVENTS) as never);

    const response = await post();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("no-cache, no-transform");
    expect(response.headers.get("x-accel-buffering")).toBe("no");
    expect(await readEvents(response)).toEqual(EVENTS);
  });

  it("aborts the service's signal when the request is aborted", async () => {
    vi.mocked(startDescriptionGeneration).mockResolvedValue(runWith(EVENTS) as never);
    const client = new AbortController();

    await post(PRODUCT_ID, client.signal);
    expect(serviceSignal().aborted).toBe(false);
    client.abort();

    expect(serviceSignal().aborted).toBe(true);
  });

  it("aborts the service's signal when the response stream is cancelled", async () => {
    vi.mocked(startDescriptionGeneration).mockResolvedValue(runWith(EVENTS) as never);

    const response = await post();
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();

    expect(serviceSignal().aborted).toBe(true);
  });
});

const RESULT = runWith(EVENTS);

// Task 5: the optional { usePhoto } body; the route only passes the flag on.
describe("POST /api/products/[productId]/descriptions/stream with the photo option", () => {
  beforeEach(() => {
    vi.mocked(startDescriptionGeneration).mockReset();
    getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
    getShopForOwner.mockReset().mockResolvedValue(SHOP);
    headers.mockReset().mockResolvedValue(new Headers());
  });

  function postBody(body: BodyInit | null, contentType = "application/json") {
    return POST(
      new Request(`http://localhost/api/products/${PRODUCT_ID}/descriptions/stream`, {
        method: "POST",
        body,
        headers: body === null ? {} : { "Content-Type": contentType },
      }),
      { params: Promise.resolve({ productId: PRODUCT_ID }) },
    );
  }

  it.each([true, false])("passes usePhoto=%s to the service", async (usePhoto) => {
    vi.mocked(startDescriptionGeneration).mockResolvedValue(RESULT as never);

    await postBody(JSON.stringify({ usePhoto }));

    expect(startDescriptionGeneration).toHaveBeenCalledWith(expect.objectContaining({ usePhoto }));
  });

  it.each([
    ["no body", null],
    ["an empty body", ""],
    ["an empty object", "{}"],
  ])("passes usePhoto=false for %s", async (_label, body) => {
    vi.mocked(startDescriptionGeneration).mockResolvedValue(RESULT as never);

    await postBody(body);

    expect(startDescriptionGeneration).toHaveBeenCalledWith(expect.objectContaining({ usePhoto: false }));
  });

  it.each([
    ["a non-boolean usePhoto", JSON.stringify({ usePhoto: "yes" })],
    ["an unknown field", JSON.stringify({ usePhoto: true, model: "claude-opus-5-5" })],
    ["a JSON array", "[]"],
    ["text that isn't JSON", "usePhoto=true"],
  ])("returns 400 for %s and does not generate", async (_label, body) => {
    const response = await postBody(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Cererea nu este validă." });
    expect(startDescriptionGeneration).not.toHaveBeenCalled();
  });
});
