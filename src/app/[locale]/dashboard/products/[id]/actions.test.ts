import { beforeEach, describe, expect, it, vi } from "vitest";
import { DemoShopReadOnlyError } from "@/server/services/shop-errors";
import { approveVersionAction, saveEditedVersionAction, unapproveVersionAction } from "./actions";

const mocks = vi.hoisted(() => {
  class ProductNotFoundError extends Error {}
  class VersionNotFoundError extends Error {}
  class UnchangedEditError extends Error {}
  class DescriptionValidationError extends Error {
    constructor(readonly issues: Record<string, string>) {
      super("invalid");
    }
  }
  return {
    getSession: vi.fn(),
    headers: vi.fn(),
    // The real redirect throws to stop the action; the fake does the same.
    redirect: vi.fn(() => {
      throw new Error("NEXT_REDIRECT");
    }),
    refresh: vi.fn(),
    getShopForOwner: vi.fn(),
    saveEditedVersion: vi.fn(),
    approveVersion: vi.fn(),
    unapproveVersion: vi.fn(),
    ProductNotFoundError,
    VersionNotFoundError,
    UnchangedEditError,
    DescriptionValidationError,
  };
});

vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/i18n/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/server/auth", () => ({ auth: { api: { getSession: mocks.getSession } } }));
vi.mock("@/server/services/shops", () => ({ getShopForOwner: mocks.getShopForOwner }));
vi.mock("@/server/services/descriptions", () => ({ ProductNotFoundError: mocks.ProductNotFoundError }));
vi.mock("@/server/services/description-review", () => ({
  saveEditedVersion: mocks.saveEditedVersion,
  approveVersion: mocks.approveVersion,
  unapproveVersion: mocks.unapproveVersion,
  VersionNotFoundError: mocks.VersionNotFoundError,
  UnchangedEditError: mocks.UnchangedEditError,
  DescriptionValidationError: mocks.DescriptionValidationError,
}));

const PRODUCT_ID = "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b";
const VERSION_ID = "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9";
const VALUES = { title: "Titlu", shortDescription: "Scurt", longDescription: "<p>Lung</p>", bullets: ["a", "b", "c"], metaDescription: "Meta" };
const SAVED = { id: "11111111-1111-4111-8111-111111111111", version: 4 };

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
  mocks.headers.mockReset().mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=en" }));
  mocks.redirect.mockClear();
  mocks.refresh.mockReset();
  mocks.getShopForOwner.mockReset().mockResolvedValue({ id: "shop-1" });
  mocks.saveEditedVersion.mockReset().mockResolvedValue(SAVED);
  mocks.approveVersion.mockReset().mockResolvedValue({ approved: { version: 2 }, replacedVersion: 1 });
  mocks.unapproveVersion.mockReset().mockResolvedValue({ unapprovedVersion: 2 });
});

const services = () => [mocks.saveEditedVersion, mocks.approveVersion, mocks.unapproveVersion];

describe.each([
  ["saveEditedVersionAction", () => saveEditedVersionAction({ productId: PRODUCT_ID, parentId: VERSION_ID, values: VALUES })],
  ["approveVersionAction", () => approveVersionAction({ productId: PRODUCT_ID, descriptionId: VERSION_ID })],
  ["unapproveVersionAction", () => unapproveVersionAction({ productId: PRODUCT_ID })],
])("%s", (_name, run) => {
  it("redirects to sign-in in the UI locale without a session", async () => {
    mocks.getSession.mockResolvedValue(null);

    await expect(run()).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith({ href: "/sign-in", locale: "en" });
    for (const service of services()) expect(service).not.toHaveBeenCalled();
  });

  it("returns notFound when the user has no shop", async () => {
    mocks.getShopForOwner.mockResolvedValue(null);

    expect(await run()).toEqual({ ok: false, error: "notFound" });
    for (const service of services()) expect(service).not.toHaveBeenCalled();
  });

  it.each([
    ["the product is not the shop's", () => new mocks.ProductNotFoundError()],
    ["the version is not the product's", () => new mocks.VersionNotFoundError()],
  ])("returns notFound when %s", async (_label, makeError) => {
    for (const service of services()) service.mockRejectedValue(makeError());

    expect(await run()).toEqual({ ok: false, error: "notFound" });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("returns readOnly for the demo shop and does not refresh", async () => {
    for (const service of services()) service.mockRejectedValue(new DemoShopReadOnlyError("demo"));

    expect(await run()).toEqual({ ok: false, error: "readOnly" });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("returns unavailable for an unexpected error", async () => {
    for (const service of services()) service.mockRejectedValue(new Error("db down"));

    expect(await run()).toEqual({ ok: false, error: "unavailable" });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });
});

describe("input validation", () => {
  it.each([
    ["a malformed product id", { productId: "nope", parentId: VERSION_ID, values: VALUES }],
    ["a malformed parent id", { productId: PRODUCT_ID, parentId: "nope", values: VALUES }],
    ["no input", undefined],
  ])("saveEditedVersionAction rejects %s as notFound without calling the service", async (_label, input) => {
    expect(await saveEditedVersionAction(input as never)).toEqual({ ok: false, error: "notFound" });
    expect(mocks.saveEditedVersion).not.toHaveBeenCalled();
  });

  it("approveVersionAction rejects a malformed version id", async () => {
    expect(await approveVersionAction({ productId: PRODUCT_ID, descriptionId: "1" })).toEqual({
      ok: false,
      error: "notFound",
    });
    expect(mocks.approveVersion).not.toHaveBeenCalled();
  });

  it("unapproveVersionAction rejects a malformed product id", async () => {
    expect(await unapproveVersionAction({ productId: "x" })).toEqual({ ok: false, error: "notFound" });
    expect(mocks.unapproveVersion).not.toHaveBeenCalled();
  });
});

describe("saveEditedVersionAction", () => {
  it("saves through the service with the session's shop and refreshes", async () => {
    const result = await saveEditedVersionAction({ productId: PRODUCT_ID, parentId: VERSION_ID, values: VALUES });

    expect(result).toEqual({ ok: true, description: SAVED });
    expect(mocks.getShopForOwner).toHaveBeenCalledWith("user-1");
    expect(mocks.saveEditedVersion).toHaveBeenCalledWith({
      shopId: "shop-1",
      productId: PRODUCT_ID,
      parentId: VERSION_ID,
      values: VALUES,
    });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("never takes the shop from the input", async () => {
    await saveEditedVersionAction({ productId: PRODUCT_ID, parentId: VERSION_ID, values: VALUES, shopId: "other" } as never);

    expect(mocks.saveEditedVersion).toHaveBeenCalledWith(expect.objectContaining({ shopId: "shop-1" }));
  });

  it("returns invalid with the field codes", async () => {
    mocks.saveEditedVersion.mockRejectedValue(new mocks.DescriptionValidationError({ title: "tooLong", "bullets.1": "required" }));

    expect(await saveEditedVersionAction({ productId: PRODUCT_ID, parentId: VERSION_ID, values: VALUES })).toEqual({
      ok: false,
      error: "invalid",
      fields: { title: "tooLong", "bullets.1": "required" },
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it("returns unchanged for an edit that changes nothing", async () => {
    mocks.saveEditedVersion.mockRejectedValue(new mocks.UnchangedEditError());

    expect(await saveEditedVersionAction({ productId: PRODUCT_ID, parentId: VERSION_ID, values: VALUES })).toEqual({
      ok: false,
      error: "unchanged",
    });
  });
});

describe("approveVersionAction", () => {
  it("approves through the service with the session's shop and refreshes", async () => {
    const result = await approveVersionAction({ productId: PRODUCT_ID, descriptionId: VERSION_ID });

    expect(result).toEqual({ ok: true, version: 2, replacedVersion: 1 });
    expect(mocks.approveVersion).toHaveBeenCalledWith({ shopId: "shop-1", productId: PRODUCT_ID, descriptionId: VERSION_ID });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
});

describe("unapproveVersionAction", () => {
  it("unapproves through the service with the session's shop and refreshes", async () => {
    const result = await unapproveVersionAction({ productId: PRODUCT_ID });

    expect(result).toEqual({ ok: true, version: 2 });
    expect(mocks.unapproveVersion).toHaveBeenCalledWith({ shopId: "shop-1", productId: PRODUCT_ID });
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });
});
