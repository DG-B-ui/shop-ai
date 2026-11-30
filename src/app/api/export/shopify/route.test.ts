import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { getSession, getShopForOwner, headers, exportShopifyCsv } = vi.hoisted(() => ({
  getSession: vi.fn(),
  getShopForOwner: vi.fn(),
  headers: vi.fn(),
  exportShopifyCsv: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers }));
vi.mock("@/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/server/services/shops", () => ({ getShopForOwner }));
vi.mock("@/server/services/shopify-export", () => ({ exportShopifyCsv }));

const SHOP = { id: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d", name: "Magazin" };
const CSV = '"Title","URL handle","Description","SEO title","SEO description"\n"Cană","cana","<p>Ușor</p>","Cană","Meta"\n';

describe("GET /api/export/shopify", () => {
  beforeEach(() => {
    getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
    getShopForOwner.mockReset().mockResolvedValue(SHOP);
    headers.mockReset().mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=en" }));
    exportShopifyCsv.mockReset().mockResolvedValue({ csv: CSV, exported: 1, filename: "shopify-magazin-2026-11-30.csv" });
  });

  it("returns 401 with a translated error without a session", async () => {
    getSession.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "You need to be signed in." });
    expect(exportShopifyCsv).not.toHaveBeenCalled();
  });

  it("returns 404 when the user has no shop", async () => {
    getShopForOwner.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: expect.any(String) });
    expect(exportShopifyCsv).not.toHaveBeenCalled();
  });

  it("exports the session's shop, never another", async () => {
    await GET();

    expect(getShopForOwner).toHaveBeenCalledWith("user-1");
    expect(exportShopifyCsv).toHaveBeenCalledWith({ shopId: SHOP.id, now: expect.any(Date) });
  });

  it("returns 404 with a translated error when nothing can be exported", async () => {
    exportShopifyCsv.mockResolvedValue({ csv: CSV.split("\n")[0] + "\n", exported: 0, filename: "x.csv" });

    const response = await GET();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: expect.stringMatching(/nothing to export/i) });
  });

  it("returns the file as a UTF-8 CSV download named after the shop and the date", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="shopify-magazin-2026-11-30.csv"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const bytes = new Uint8Array(await response.arrayBuffer());
    // No byte order mark: the file starts with the first header's quote.
    expect(bytes[0]).toBe('"'.charCodeAt(0));
    expect(new TextDecoder().decode(bytes)).toBe(CSV);
  });
});
