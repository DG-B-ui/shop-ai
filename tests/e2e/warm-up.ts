import { chromium } from "@playwright/test";
import { testProducts, uploadCsv, versionLink } from "./helpers/flows";
import { E2E_INVITE_CODE } from "./helpers/invite";

// `next dev` compiles each route (and its client chunks) on the first request.
// From a cold start, the specs that sign up raced those compiles with 4
// workers and their first redirect to /ro/dashboard missed its timeout. This
// loads, in a real browser, every page and route those specs hit, once,
// before any test starts. Playwright starts the webServer before
// globalSetup, so the server is already up here.
//
// Leaves one warm-up user behind in the local dev database, like each e2e
// sign-up does.

// First compiles can take a while; this is not a test, so be generous.
const STEP_TIMEOUT = 120_000;

export async function warmUp(baseURL: string): Promise<void> {
  const started = Date.now();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL });
    page.setDefaultTimeout(STEP_TIMEOUT);
    page.setDefaultNavigationTimeout(STEP_TIMEOUT);

    // The public demo shop: list and a product page.
    await page.goto("/ro/demo/products");
    await page.getByRole("table").getByRole("link").first().click();
    await page.waitForURL(/\/ro\/demo\/products\/[0-9a-f-]{36}/);
    await page.getByRole("link", { name: "Înapoi la produse" }).waitFor();

    // Public pages and the auth route (sign-up, then sign-in after sign-out).
    await page.goto("/en/sign-up");
    await page.goto("/ro/sign-in");
    await page.goto("/ro/sign-up");
    await page.getByLabel("Nume").fill("Warm-up E2E");
    await page.getByLabel("Email").fill(`e2e-warmup-${Date.now()}@example.com`);
    await page.getByLabel("Parolă").fill("parola-e2e-123");
    await page.getByLabel("Cod de invitație").fill(E2E_INVITE_CODE);
    await page.getByRole("button", { name: "Creează cont" }).click();
    await page.waitForURL("**/ro/dashboard");

    // Pages behind sign-in, in both UI languages, and the export download route.
    await page.goto("/ro/dashboard/export");
    await page.request.get("/api/export/shopify");
    await page.goto("/en/dashboard");
    await page.goto("/ro/dashboard");

    // The description-language Server Action (its first compile outlasted a
    // reload right after saving).
    await page.getByLabel("Limba descrierilor").selectOption("en");
    await Promise.all([
      page.waitForResponse((response) => response.request().method() === "POST" && response.url().includes("/ro/dashboard")),
      page.getByRole("button", { name: "Salvează" }).click(),
    ]);

    // Import (page + Server Actions), the product page and one generation
    // through the stream route (the fake Anthropic server).
    const products = testProducts(`warmup${Date.now().toString(36)}`).slice(0, 1);
    await uploadCsv(page, products, STEP_TIMEOUT);
    await page.getByRole("button", { name: "Importă 1 produs" }).click();
    await page.getByRole("heading", { name: "Import finalizat" }).waitFor();
    await page.goto("/ro/dashboard/products");
    await page.getByRole("table").getByRole("link", { name: products[0].name }).click();
    await page.getByRole("button", { name: "Generează descrierea" }).click();
    await versionLink(page, 1).waitFor();
    await page.goto("/ro/dashboard");

    await page.getByRole("button", { name: "Ieși din cont" }).click();
    await page.waitForURL("**/ro/sign-in");
  } finally {
    await browser.close();
  }
  console.log(`Warmed up the dev server in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
