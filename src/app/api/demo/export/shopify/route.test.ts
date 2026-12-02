import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { getDemoShop, headers, exportShopifyCsv } = vi.hoisted(() => ({
  getDemoShop: vi.fn(),
  headers: vi.fn(),
  exportShopifyCsv: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers }));
vi.mock("@/server/services/shops", () => ({ getDemoShop }));
vi.mock("@/server/services/shopify-export", () => ({ exportShopifyCsv }));

const DEMO_SHOP = { id: "7c6d5e4f-3a2b-4c1d-8e9f-0a1b2c3d4e5f", name: "Casa Livezii", isDemo: true };
const CSV = '"Title","URL handle","Description","SEO title","SEO description"\n"Coș pentru pâine cu ștergar","cos-paine-stergar","<p>Țesut</p>","Coș","Meta"\n';

describe("GET /api/demo/export/shopify", () => {
  beforeEach(() => {
    getDemoShop.mockReset().mockResolvedValue(DEMO_SHOP);
    headers.mockReset().mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=en" }));
    exportShopifyCsv
      .mockReset()
      .mockResolvedValue({ csv: CSV, exported: 1, filename: "shopify-casa-livezii-2026-12-02.csv" });
  });

  it("needs no session and exports the demo shop", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(exportShopifyCsv).toHaveBeenCalledWith({ shopId: DEMO_SHOP.id, now: expect.any(Date) });
  });

  it("answers with the file as a UTF-8 attachment, byte for byte", async () => {
    const response = await GET();

    expect(response.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="shopify-casa-livezii-2026-12-02.csv"');
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new TextEncoder().encode(CSV));
  });

  it("returns 404 with a translated error when there is no demo shop", async () => {
    getDemoShop.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "The demo shop isn't available right now." });
    expect(exportShopifyCsv).not.toHaveBeenCalled();
  });

  it("returns 404 when the demo shop has nothing to export", async () => {
    exportShopifyCsv.mockResolvedValue({ csv: "", exported: 0, filename: "x.csv" });

    const response = await GET();

    expect(response.status).toBe(404);
  });
});
