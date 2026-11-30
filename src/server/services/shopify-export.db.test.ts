import { beforeEach, describe, expect, it } from "vitest";
import type { ShopRow } from "../db/schema";
import { addDescription, createProduct, createShop } from "../db/test/fixtures";
import { exportShopifyCsv, getShopifyExportSummary } from "./shopify-export";

const NOW = new Date("2026-11-30T10:00:00Z");

// A product imported from the shop's Shopify export.
function fromShopify(handle: string, title = `Produs ${handle}`) {
  return { handle, name: title.trim(), shopifyHandle: handle, shopifyTitle: title };
}

const approvedFields = (seoTitle: string) => ({
  title: seoTitle,
  longDescription: "<p>Text aprobat.</p>",
  bullets: ["Unu", "Doi", "Trei"],
  metaDescription: `Meta ${seoTitle}`,
});

// The CSV's data rows (after the header), as their URL handle cells.
const exportedHandles = (csv: string) =>
  csv
    .trimEnd()
    .split("\n")
    .slice(1)
    .map((line) => /^"(?:[^"]|"")*","([^"]*)"/.exec(line)?.[1]);

let shop: ShopRow;

beforeEach(async () => {
  shop = await createShop("Magazinul Meu Șic");
});

describe("exportShopifyCsv", () => {
  it("exports the approved version of each product, never a newer draft", async () => {
    const lampa = await createProduct(shop.id, fromShopify("lampa"));
    await addDescription(lampa.id, 1, "approved", approvedFields("SEO aprobat"));
    await addDescription(lampa.id, 2, "draft", approvedFields("SEO ciornă"));

    const { csv, exported } = await exportShopifyCsv({ shopId: shop.id, now: NOW });

    expect(exported).toBe(1);
    expect(csv).toContain('"SEO aprobat"');
    expect(csv).not.toContain("SEO ciornă");
    expect(csv.split("\n")[0]).toBe('"Title","URL handle","Description","SEO title","SEO description"');
  });

  it("writes the Title exactly as in the Shopify export and the Shopify handle, not ours", async () => {
    const product = await createProduct(shop.id, {
      handle: "generat-din-nume",
      name: "Lampă",
      shopifyHandle: "lampa-solara",
      shopifyTitle: "  Lampă  ",
    });
    await addDescription(product.id, 1, "approved", approvedFields("Lampă solară"));

    const { csv } = await exportShopifyCsv({ shopId: shop.id, now: NOW });

    expect(csv.split("\n")[1].startsWith('"  Lampă  ","lampa-solara","<p>Text aprobat.</p><ul><li>Unu</li>')).toBe(true);
    expect(csv).not.toContain("generat-din-nume");
  });

  it("leaves out products without an approved version or without a Shopify handle", async () => {
    const draftOnly = await createProduct(shop.id, fromShopify("ciorna"));
    await addDescription(draftOnly.id, 1, "draft", approvedFields("Doar ciornă"));
    await createProduct(shop.id, fromShopify("fara-descriere"));
    const generic = await createProduct(shop.id, { handle: "din-csv-generic" });
    await addDescription(generic.id, 1, "approved", approvedFields("Generic"));
    const ok = await createProduct(shop.id, fromShopify("ok"));
    await addDescription(ok.id, 1, "approved", approvedFields("OK"));

    const { csv, exported } = await exportShopifyCsv({ shopId: shop.id, now: NOW });

    expect(exported).toBe(1);
    expect(exportedHandles(csv)).toEqual(["ok"]);
  });

  it("leaves out products that share a Shopify handle, and a Title a spreadsheet would run as a formula", async () => {
    for (const title of ["Prima", "A doua"]) {
      const product = await createProduct(shop.id, { ...fromShopify(`dublura-${title}`, title), shopifyHandle: "dublura" });
      await addDescription(product.id, 1, "approved", approvedFields(title));
    }
    const formula = await createProduct(shop.id, fromShopify("formula", "=HYPERLINK(\"x\")"));
    await addDescription(formula.id, 1, "approved", approvedFields("Formula"));
    const ok = await createProduct(shop.id, fromShopify("ok"));
    await addDescription(ok.id, 1, "approved", approvedFields("OK"));

    const { csv } = await exportShopifyCsv({ shopId: shop.id, now: NOW });

    expect(exportedHandles(csv)).toEqual(["ok"]);
  });

  it("never includes another shop's products", async () => {
    const other = await createShop("Alt magazin");
    const theirs = await createProduct(other.id, fromShopify("al-lor"));
    await addDescription(theirs.id, 1, "approved", approvedFields("Al lor"));
    const ours = await createProduct(shop.id, fromShopify("al-nostru"));
    await addDescription(ours.id, 1, "approved", approvedFields("Al nostru"));

    const { csv } = await exportShopifyCsv({ shopId: shop.id, now: NOW });

    expect(exportedHandles(csv)).toEqual(["al-nostru"]);
  });

  it("sanitizes the long description again on read", async () => {
    const product = await createProduct(shop.id, fromShopify("lampa"));
    await addDescription(product.id, 1, "approved", {
      ...approvedFields("Lampă"),
      longDescription: '<p onclick="x()">Text</p><script>alert(1)</script>',
    });

    const { csv } = await exportShopifyCsv({ shopId: shop.id, now: NOW });

    expect(csv).toContain('"<p>Text</p><ul>');
    expect(csv).not.toMatch(/<script|alert|onclick/);
  });

  it("names the file after the shop and the Bucharest date", async () => {
    const { filename } = await exportShopifyCsv({ shopId: shop.id, now: new Date("2026-11-30T22:30:00Z") });

    expect(filename).toBe("shopify-magazinul-meu-sic-2026-12-01.csv");
  });

  it("writes just the header when nothing can be exported", async () => {
    const { csv, exported } = await exportShopifyCsv({ shopId: shop.id, now: NOW });

    expect(exported).toBe(0);
    expect(csv).toBe('"Title","URL handle","Description","SEO title","SEO description"\n');
  });
});

describe("getShopifyExportSummary", () => {
  it("counts what will be exported and why the rest won't", async () => {
    const ok = await createProduct(shop.id, fromShopify("ok"));
    await addDescription(ok.id, 1, "approved", approvedFields("OK"));
    const withDraft = await createProduct(shop.id, fromShopify("cu-ciorna"));
    await addDescription(withDraft.id, 1, "approved", approvedFields("Aprobat"));
    await addDescription(withDraft.id, 2, "draft", approvedFields("Ciornă nouă"));
    const generic = await createProduct(shop.id, { handle: "generic" });
    await addDescription(generic.id, 1, "approved", approvedFields("Generic"));
    const formula = await createProduct(shop.id, fromShopify("formula", "+40 lei"));
    await addDescription(formula.id, 1, "approved", approvedFields("Formula"));
    const draftOnly = await createProduct(shop.id, fromShopify("ciorna"));
    await addDescription(draftOnly.id, 1, "draft", approvedFields("Ciornă"));
    await createProduct(shop.id, fromShopify("nimic"));
    const other = await createShop("Alt magazin");
    const theirs = await createProduct(other.id, fromShopify("al-lor"));
    await addDescription(theirs.id, 1, "approved", approvedFields("Al lor"));

    expect(await getShopifyExportSummary({ shopId: shop.id })).toEqual({
      total: 6,
      exportable: 2,
      newerDraft: 1,
      withoutShopifyHandle: 1,
      unsafeTitle: 1,
      notApproved: 2,
    });
  });

  it("is all zeros for a shop without products", async () => {
    expect(await getShopifyExportSummary({ shopId: shop.id })).toEqual({
      total: 0,
      exportable: 0,
      newerDraft: 0,
      withoutShopifyHandle: 0,
      unsafeTitle: 0,
      notApproved: 0,
    });
  });
});
