import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// The public read-only demo shop (task 7.5), seeded by the global setup with
// npm run db:seed:demo. No account: every test runs without a session.

const fixtures = JSON.parse(readFileSync(join(process.cwd(), "scripts/data/demo-shop/products.json"), "utf8")) as {
  products: { handle: string; name: string; shopifyHandle: string; demoState: string }[];
};
const byState = (state: string) => fixtures.products.filter((product) => product.demoState === state);
const APPROVED_NEW_DRAFT = byState("approvedNewDraft")[0];
// Approved, edited (approved) and approved + new draft are exported.
const EXPORTABLE = fixtures.products.filter((p) => ["approved", "edited", "approvedNewDraft"].includes(p.demoState));

// Controls that would change data must not exist anywhere in the demo.
const WRITE_CONTROLS = /Generează|Editează|^Aprobă$|Retrage aprobarea|Importă produse|Generate|^Edit$|^Approve$|Unapprove|Import products/;

async function expectNoWriteControls(page: Page) {
  await expect(page.getByRole("button", { name: WRITE_CONTROLS })).toHaveCount(0);
  await expect(page.getByRole("link", { name: WRITE_CONTROLS })).toHaveCount(0);
}

// Every link inside the page content stays in the demo (or is the demo CSV,
// or leaves the site), so nothing leads a visitor into the dashboard.
async function expectLinksStayInDemo(page: Page, locale = "ro") {
  const hrefs = await page.locator("main a[href]").evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    const internal = href.startsWith("/");
    if (!internal) continue;
    expect(href, href).toMatch(new RegExp(`^(/${locale}/demo(/|\\?|$)|/api/demo/)`));
  }
}

test.describe("demo shop", () => {
  test("/ro/demo opens the product list with every status, no write controls", async ({ page }) => {
    await page.goto("/ro/demo");

    await expect(page).toHaveURL(/\/ro\/demo\/products$/);
    await expect(page.getByText("Magazin demo, doar pentru vizualizare")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Produse" })).toBeVisible();
    const table = page.getByRole("table");
    for (const status of ["Aprobată", "Ciornă", "Fără descriere", "Ciornă nouă"]) {
      await expect(table.getByText(status, { exact: true }).first()).toBeVisible();
    }
    await expect(table.getByRole("row")).toHaveCount(fixtures.products.length + 1);
    await expectNoWriteControls(page);
    await expectLinksStayInDemo(page);
  });

  test("an approved product with a new draft, then an older version", async ({ page }) => {
    await page.goto("/ro/demo/products");
    await page.getByRole("table").getByRole("link", { name: APPROVED_NEW_DRAFT.name }).click();

    await expect(page.getByRole("heading", { level: 1, name: APPROVED_NEW_DRAFT.name })).toBeVisible();
    await expect(page.getByText("Ciornă nouă").first()).toBeVisible();
    const history = page.getByRole("region", { name: "Versiuni" });
    await expect(history.getByRole("link")).toHaveCount(2);
    await expectNoWriteControls(page);

    await history.getByRole("link", { name: /Versiunea 1/ }).click();

    await expect(page).toHaveURL(/[?&]v=1(&|$)/);
    await expect(page.getByText("Vezi versiunea 1, doar pentru citire.")).toBeVisible();
    await expectNoWriteControls(page);
    await expectLinksStayInDemo(page);

    await page.getByRole("link", { name: "Înapoi la produse" }).click();
    await expect(page).toHaveURL(/\/ro\/demo\/products$/);
  });

  test("export: summary and a CSV with the Shopify handles and ș/ț", async ({ page }) => {
    await page.goto("/ro/demo/products");
    await page.getByRole("navigation", { name: "Demo" }).getByRole("link", { name: "Export" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Export pentru Shopify" })).toBeVisible();
    // Romanian: "11 produse" (few, 1–19), "20 de produse" (other).
    const de = new Intl.PluralRules("ro").select(EXPORTABLE.length) === "other" ? "de " : "";
    await expect(page.getByText(`${EXPORTABLE.length} ${de}produse vor fi exportate`, { exact: true })).toBeVisible();
    await expectNoWriteControls(page);
    await expectLinksStayInDemo(page);

    const downloading = page.waitForEvent("download");
    await page.getByRole("link", { name: "Descarcă CSV" }).click();
    const download = await downloading;

    expect(download.suggestedFilename()).toMatch(/^shopify-casa-livezii-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = readFileSync((await download.path())!, "utf8");
    expect(csv.split("\n")[0]).toBe('"Title","URL handle","Description","SEO title","SEO description"');
    for (const product of EXPORTABLE) expect(csv).toContain(`"${product.shopifyHandle}"`);
    expect(csv).toContain("ș");
    expect(csv).toContain("ț");
    expect(csv).not.toMatch(/[şţŞŢ]/);
  });

  test("English UI", async ({ page }) => {
    await page.goto("/en/demo/products");

    await expect(page.getByText("Demo shop, read-only")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Products" })).toBeVisible();
    await expectNoWriteControls(page);
    await expectLinksStayInDemo(page, "en");
  });

  test("the home and sign-up pages link to the demo", async ({ page }) => {
    await page.goto("/ro");
    await page.getByRole("link", { name: "Vezi magazinul demo" }).click();
    await expect(page).toHaveURL(/\/ro\/demo\/products$/);

    await page.goto("/ro/sign-up");
    await expect(page.getByRole("link", { name: "Vezi magazinul demo" })).toHaveAttribute("href", "/ro/demo");
  });

  test("generating a demo product's description without a session is refused (401)", async ({ page, request }) => {
    await page.goto("/ro/demo/products");
    const href = await page.getByRole("table").getByRole("link", { name: APPROVED_NEW_DRAFT.name }).getAttribute("href");
    const productId = href!.match(/\/demo\/products\/([0-9a-f-]{36})/)![1];

    const response = await request.post(`/api/products/${productId}/descriptions/stream`, { data: {} });

    expect(response.status()).toBe(401);
  });
});
