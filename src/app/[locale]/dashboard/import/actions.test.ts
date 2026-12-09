import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_FILE_BYTES } from "@/lib/import-issues";
import { DemoShopReadOnlyError } from "@/server/services/shop-errors";
import { confirmImportAction, previewImportAction } from "./actions";

const { getSession, headers, redirect, getShopForOwner, previewImport, confirmImport, ImportConflictError } =
  vi.hoisted(() => ({
    getSession: vi.fn(),
    headers: vi.fn(),
    // The real redirect throws to stop the action; the fake does the same.
    redirect: vi.fn(() => {
      throw new Error("NEXT_REDIRECT");
    }),
    getShopForOwner: vi.fn(),
    previewImport: vi.fn(),
    confirmImport: vi.fn(),
    ImportConflictError: class ImportConflictError extends Error {},
  }));

vi.mock("next/headers", () => ({ headers }));
vi.mock("@/i18n/navigation", () => ({ redirect }));
vi.mock("@/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/server/services/shops", () => ({ getShopForOwner }));
vi.mock("@/server/services/csv-import", () => ({ previewImport, confirmImport, ImportConflictError }));

const CSV = "Nume,Preț\nCană,10\n";

function form(fields: { file?: File | string | null; mapping?: string; shopId?: string } = {}) {
  const data = new FormData();
  const file = fields.file === undefined ? new File([CSV], "produse.csv", { type: "text/csv" }) : fields.file;
  if (file !== null) data.set("file", file);
  if (fields.mapping !== undefined) data.set("mapping", fields.mapping);
  if (fields.shopId !== undefined) data.set("shopId", fields.shopId);
  return data;
}

const PREVIEW = { headers: ["Nume", "Preț"], mapping: ["name", "price"], rows: [] };

beforeEach(() => {
  getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
  headers.mockReset().mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=en" }));
  redirect.mockClear();
  getShopForOwner.mockReset().mockResolvedValue({ id: "shop-1" });
  previewImport.mockReset().mockResolvedValue(PREVIEW);
  confirmImport.mockReset().mockResolvedValue({ ok: true, inserted: 1, updated: 0, skipped: 0 });
});

describe.each([
  ["previewImportAction", previewImportAction],
  ["confirmImportAction", confirmImportAction],
] as const)("%s", (_name, action) => {
  const mapping = JSON.stringify(["name", "price"]);

  it("redirects to sign-in in the UI locale without a session", async () => {
    getSession.mockResolvedValue(null);

    await expect(action(form({ mapping }))).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith({ href: "/sign-in", locale: "en" });
    expect(previewImport).not.toHaveBeenCalled();
    expect(confirmImport).not.toHaveBeenCalled();
  });

  it("reports a user without a shop", async () => {
    getShopForOwner.mockResolvedValue(null);

    expect(await action(form({ mapping }))).toEqual({ ok: false, error: "noShop" });
  });

  it.each([null, "not a file"])("reports a missing file (%j)", async (file) => {
    expect(await action(form({ file, mapping }))).toEqual({ ok: false, error: "noFile" });
    expect(previewImport).not.toHaveBeenCalled();
    expect(confirmImport).not.toHaveBeenCalled();
  });

  it("rejects a file over the limit before reading it", async () => {
    const big = new File([new Uint8Array(MAX_FILE_BYTES + 1)], "mare.csv");

    expect(await action(form({ file: big, mapping }))).toEqual({ ok: false, error: "tooLarge" });
    expect(previewImport).not.toHaveBeenCalled();
    expect(confirmImport).not.toHaveBeenCalled();
  });

  it("rejects a file that is not a CSV before reading it", async () => {
    const text = new File(["note"], "notite.txt", { type: "text/plain" });

    expect(await action(form({ file: text, mapping }))).toEqual({ ok: false, error: "notCsv" });
    expect(previewImport).not.toHaveBeenCalled();
    expect(confirmImport).not.toHaveBeenCalled();
  });

  it.each(["{", '{"name":1}', '["name","name"]', '["shopId"]'])("rejects mapping %j", async (bad) => {
    expect(await action(form({ mapping: bad }))).toEqual({ ok: false, error: "invalidMapping" });
    expect(previewImport).not.toHaveBeenCalled();
    expect(confirmImport).not.toHaveBeenCalled();
  });
});

describe("previewImportAction", () => {
  it("previews the file for the session's shop, ignoring a shopId in the form", async () => {
    const result = await previewImportAction(form({ shopId: "someone-elses-shop" }));

    expect(getShopForOwner).toHaveBeenCalledWith("user-1");
    expect(previewImport).toHaveBeenCalledWith({ shopId: "shop-1", file: expect.any(Uint8Array), mapping: undefined });
    const { file } = previewImport.mock.calls[0][0];
    expect(Buffer.from(file).toString("utf8")).toBe(CSV);
    expect(result).toEqual({ ok: true, preview: PREVIEW });
  });

  it("passes a mapping override", async () => {
    await previewImportAction(form({ mapping: JSON.stringify([null, "name"]) }));

    expect(previewImport).toHaveBeenCalledWith(expect.objectContaining({ mapping: [null, "name"] }));
  });
});

describe("confirmImportAction", () => {
  it("imports the file for the session's shop with the mapping", async () => {
    const result = await confirmImportAction(
      form({ mapping: JSON.stringify(["name", "price"]), shopId: "someone-elses-shop" }),
    );

    expect(confirmImport).toHaveBeenCalledWith({
      shopId: "shop-1",
      file: expect.any(Uint8Array),
      mapping: ["name", "price"],
    });
    expect(result).toEqual({ ok: true, result: { ok: true, inserted: 1, updated: 0, skipped: 0 } });
  });

  it("requires a mapping", async () => {
    expect(await confirmImportAction(form())).toEqual({ ok: false, error: "invalidMapping" });
    expect(confirmImport).not.toHaveBeenCalled();
  });

  it("reports a concurrent import conflict", async () => {
    confirmImport.mockRejectedValue(new ImportConflictError("unique violation"));

    expect(await confirmImportAction(form({ mapping: JSON.stringify(["name", "price"]) }))).toEqual({
      ok: false,
      error: "conflict",
    });
  });

  it.each([
    ["previewImportAction", previewImportAction, () => previewImport],
    ["confirmImportAction", confirmImportAction, () => confirmImport],
  ] as const)("%s reports the read-only demo shop", async (_name, action, service) => {
    service().mockRejectedValue(new DemoShopReadOnlyError("demo"));

    expect(await action(form({ mapping: JSON.stringify(["name", "price"]) }))).toEqual({ ok: false, error: "readOnly" });
  });

  it("rethrows other errors", async () => {
    confirmImport.mockRejectedValue(new Error("boom"));

    await expect(confirmImportAction(form({ mapping: JSON.stringify(["name", "price"]) }))).rejects.toThrow("boom");
  });
});
