import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiOutputError, AiRefusalError } from "@/server/services/ai";
import {
  generateDescription,
  ProductNotFoundError,
} from "@/server/services/descriptions";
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

  it.each([
    ["invalid output", new AiOutputError("invalid")],
    ["a refusal", new AiRefusalError("refused")],
  ])("returns 502 with a message for %s", async (_label, error) => {
    vi.mocked(generateDescription).mockRejectedValue(error);

    const response = await post();

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: expect.any(String) });
  });

  it("generates for the user's shop and returns 201 with the saved description", async () => {
    const saved = { id: "d-1", productId: PRODUCT_ID, version: 1, status: "draft" };
    vi.mocked(generateDescription).mockResolvedValue(saved as never);

    const response = await post();

    expect(getShopForOwner).toHaveBeenCalledWith("user-1");
    expect(generateDescription).toHaveBeenCalledWith({
      shopId: SHOP.id,
      productId: PRODUCT_ID,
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
