import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiError, AiOutputError, AiRefusalError } from "@/server/services/ai";
import {
  generateDescription,
  ProductNotFoundError,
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
  generateDescription: vi.fn(),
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

function post(productId = PRODUCT_ID) {
  return POST(
    new Request(`http://localhost/api/products/${productId}/descriptions`, {
      method: "POST",
    }),
    { params: Promise.resolve({ productId }) },
  );
}

describe("POST /api/products/[productId]/descriptions", () => {
  beforeEach(() => {
    vi.mocked(generateDescription).mockReset();
    getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
    getShopForOwner.mockReset().mockResolvedValue(SHOP);
    headers.mockReset().mockResolvedValue(new Headers());
  });

  it("returns 401 without a session and does not generate", async () => {
    getSession.mockResolvedValue(null);

    const response = await post();

    expect(response.status).toBe(401);
    expect(generateDescription).not.toHaveBeenCalled();
  });

  it("returns 400 for a product id that is not a uuid", async () => {
    const response = await post("not-a-uuid");

    expect(response.status).toBe(400);
    expect(generateDescription).not.toHaveBeenCalled();
  });

  it("returns 404 when the user has no shop", async () => {
    getShopForOwner.mockResolvedValue(null);

    const response = await post();

    expect(response.status).toBe(404);
    expect(generateDescription).not.toHaveBeenCalled();
  });

  it("returns 404 when the product is not in the user's shop", async () => {
    vi.mocked(generateDescription).mockRejectedValue(new ProductNotFoundError());

    const response = await post();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: expect.any(String) });
  });

  it("returns 403 with a translated message for the read-only demo shop", async () => {
    headers.mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=en" }));
    vi.mocked(generateDescription).mockRejectedValue(new DemoShopReadOnlyError("demo"));

    const response = await post();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "The demo shop is read-only." });
  });

  it.each([
    ["invalid output", new AiOutputError("invalid")],
    ["a refusal", new AiRefusalError("refused")],
  ])("returns 502 with a message for %s", async (_label, error) => {
    vi.mocked(generateDescription).mockRejectedValue(error);

    const response = await post();

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: expect.any(String) });
  });

  it.each([
    ["user", "quota_user", "Ai folosit toate generările de azi. Încearcă din nou mâine."],
    ["global", "quota_global", "Demo-ul a atins limita de generări pentru azi. Încearcă din nou mâine."],
  ] as const)("returns 429 with the code and reset time when the %s limit is reached", async (scope, code, message) => {
    const resetsAt = new Date("2026-11-12T22:00:00Z");
    vi.mocked(generateDescription).mockRejectedValue(new QuotaExceededError(scope, resetsAt));

    const response = await post();

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: message, code, resetsAt: resetsAt.toISOString() });
  });

  it.each([
    ["spend_limit_workspace", 503, "Demo-ul și-a atins limita pentru luna aceasta. Încearcă din nou mai târziu."],
    ["spend_limit_org", 503, "Demo-ul și-a atins limita pentru luna aceasta. Încearcă din nou mai târziu."],
    ["spend_limit_tier", 503, "Demo-ul și-a atins limita pentru luna aceasta. Încearcă din nou mai târziu."],
    ["rate_limited", 503, "Sunt prea multe cereri în acest moment. Încearcă din nou peste un minut."],
    ["overloaded", 503, "Serviciul AI este supraîncărcat. Încearcă din nou peste câteva momente."],
    ["network", 503, "Nu am putut contacta serviciul AI. Încearcă din nou."],
    ["config", 503, "Generarea nu este disponibilă momentan. Încearcă din nou mai târziu."],
    ["api_error", 502, "Generarea nu este disponibilă momentan. Încearcă din nou mai târziu."],
    ["max_tokens", 502, "Descrierea generată a fost prea lungă și s-a oprit la jumătate. Încearcă din nou."],
  ] as const)("maps the AI error %s to %i with its message", async (code, status, message) => {
    vi.mocked(generateDescription).mockRejectedValue(new AiError("failed", code));

    const response = await post();

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: message });
  });

  it("generates for the user's shop and returns 201 with the saved description", async () => {
    const saved = { id: "d-1", productId: PRODUCT_ID, version: 1, status: "draft" };
    vi.mocked(generateDescription).mockResolvedValue(saved as never);

    const response = await post();

    expect(getShopForOwner).toHaveBeenCalledWith("user-1");
    expect(generateDescription).toHaveBeenCalledWith({
      userId: "user-1",
      shopId: SHOP.id,
      productId: PRODUCT_ID,
      usePhoto: false,
      signal: expect.any(AbortSignal),
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(saved);
  });

  describe("error language", () => {
    function withLocaleCookie(locale: string) {
      headers.mockResolvedValue(new Headers({ cookie: `NEXT_LOCALE=${locale}` }));
    }

    it("answers in Romanian without a locale cookie", async () => {
      getShopForOwner.mockResolvedValue(null);

      const response = await post();

      expect(await response.json()).toEqual({
        error: "Produsul nu a fost găsit.",
      });
    });

    it("answers 401 in English with NEXT_LOCALE=en", async () => {
      withLocaleCookie("en");
      getSession.mockResolvedValue(null);

      const response = await post();

      expect(await response.json()).toEqual({
        error: "You need to be signed in.",
      });
    });

    it("answers 400 in English with NEXT_LOCALE=en", async () => {
      withLocaleCookie("en");

      const response = await post("not-a-uuid");

      expect(await response.json()).toEqual({
        error: "The product ID is not valid.",
      });
    });

    it("answers 404 in English with NEXT_LOCALE=en", async () => {
      withLocaleCookie("en");
      vi.mocked(generateDescription).mockRejectedValue(new ProductNotFoundError());

      const response = await post();

      expect(await response.json()).toEqual({ error: "Product not found." });
    });

    it("answers 502 in English with NEXT_LOCALE=en", async () => {
      withLocaleCookie("en");
      vi.mocked(generateDescription).mockRejectedValue(
        new AiOutputError("invalid"),
      );

      const response = await post();

      expect(await response.json()).toEqual({
        error: "We couldn't generate a valid description. Please try again.",
      });
    });

    it("falls back to Romanian for an unsupported locale cookie", async () => {
      withLocaleCookie("fr");
      getSession.mockResolvedValue(null);

      const response = await post();

      expect(await response.json()).toEqual({
        error: "Trebuie să fii autentificat.",
      });
    });
  });
});

const RESULT = { id: "d-1", productId: PRODUCT_ID, version: 1, status: "draft" };

// Task 5: the optional { usePhoto } body; the route only passes the flag on.
describe("POST /api/products/[productId]/descriptions with the photo option", () => {
  beforeEach(() => {
    vi.mocked(generateDescription).mockReset();
    getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
    getShopForOwner.mockReset().mockResolvedValue(SHOP);
    headers.mockReset().mockResolvedValue(new Headers());
  });

  function postBody(body: BodyInit | null, contentType = "application/json") {
    return POST(
      new Request(`http://localhost/api/products/${PRODUCT_ID}/descriptions`, {
        method: "POST",
        body,
        headers: body === null ? {} : { "Content-Type": contentType },
      }),
      { params: Promise.resolve({ productId: PRODUCT_ID }) },
    );
  }

  it.each([true, false])("passes usePhoto=%s to the service", async (usePhoto) => {
    vi.mocked(generateDescription).mockResolvedValue(RESULT as never);

    await postBody(JSON.stringify({ usePhoto }));

    expect(generateDescription).toHaveBeenCalledWith(expect.objectContaining({ usePhoto }));
  });

  it.each([
    ["no body", null],
    ["an empty body", ""],
    ["an empty object", "{}"],
  ])("passes usePhoto=false for %s", async (_label, body) => {
    vi.mocked(generateDescription).mockResolvedValue(RESULT as never);

    await postBody(body);

    expect(generateDescription).toHaveBeenCalledWith(expect.objectContaining({ usePhoto: false }));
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
    expect(generateDescription).not.toHaveBeenCalled();
  });
});
