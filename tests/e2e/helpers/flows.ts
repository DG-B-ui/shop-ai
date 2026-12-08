import { expect, type Page } from "@playwright/test";
import { fillInviteCode } from "./invite";

// Shared steps of the core-flow, review and generation-error specs (Romanian UI).
// Product names carry a per-test id: specs run in parallel against one fake
// Anthropic server, which tells their requests apart by product name.

export const E2E_PASSWORD = "parola-e2e-123";

export function uniqueId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export async function signUp(page: Page, prefix: string): Promise<{ email: string }> {
  const email = `e2e-${prefix}-${uniqueId()}@example.com`;
  await page.goto("/ro/sign-up");
  await page.getByLabel("Nume").fill("Utilizator E2E");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Parolă").fill(E2E_PASSWORD);
  await fillInviteCode(page);
  await page.getByRole("button", { name: "Creează cont" }).click();
  await expect(page).toHaveURL("/ro/dashboard");
  return { email };
}

export interface CsvProduct {
  name: string;
  handle: string;
  description: string;
  sku: string;
  price: string;
}

// Three products of a Shopify export, unique to one test.
export function testProducts(id: string): CsvProduct[] {
  return [
    {
      name: `Lumânare din ceară de soia ${id}`,
      handle: `lumanare-soia-${id}`,
      description: "<p>Lumânare turnată manual, ardere de aproximativ 40 de ore.</p>",
      sku: `LUM-${id}`,
      price: "59.90",
    },
    {
      name: `Cană ceramică albastră ${id}`,
      handle: `cana-albastra-${id}`,
      description: "<p>Cană de 350 ml, glazurată.</p>",
      sku: `CAN-${id}`,
      price: "49.90",
    },
    {
      name: `Săpun cu lavandă ${id}`,
      handle: `sapun-lavanda-${id}`,
      description: "",
      sku: `SAP-${id}`,
      price: "21.90",
    },
  ];
}

// A Shopify product export with the current column names.
export function shopifyCsv(products: CsvProduct[]): string {
  const header = "Title,URL handle,Description,Vendor,Type,SKU,Price";
  const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const rows = products.map((p) =>
    [p.name, p.handle, p.description, "Atelier E2E", "Casă", p.sku, p.price].map(quote).join(","),
  );
  return [header, ...rows].join("\n") + "\n";
}

// Opens the import page and uploads the CSV until the preview shows. The
// preview starts from the input's onChange, so a file set before hydration
// (a cold dev-server compile) is lost; setting it again is what a user would do.
export async function uploadCsv(page: Page, products: CsvProduct[], timeout = 30_000): Promise<void> {
  await uploadCsvFile(page, Buffer.from(shopifyCsv(products), "utf8"), timeout);
}

// The same, for a file's raw bytes.
export async function uploadCsvFile(page: Page, buffer: Buffer, timeout = 30_000): Promise<void> {
  await page.goto("/ro/dashboard/import");
  const file = { name: "produse.csv", mimeType: "text/csv", buffer };
  await expect(async () => {
    await page.getByLabel("Fișier CSV").setInputFiles(file);
    await expect(page.getByRole("heading", { name: "Previzualizare" })).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout });
}

// CSV upload → preview → confirm, on the import page.
export async function importProducts(page: Page, products: CsvProduct[]): Promise<void> {
  await uploadCsv(page, products);
  await expect(page.getByText(`Noi: ${products.length} · Actualizări: 0 · Erori: 0`, { exact: true })).toBeAttached();

  await page.getByRole("button", { name: `Importă ${products.length} produse` }).click();

  await expect(page.getByRole("heading", { name: "Import finalizat" })).toBeVisible();
  // In the page, not the success toast that repeats it.
  await expect(
    page.getByRole("main").getByText(`Adăugate: ${products.length} · Actualizate: 0 · Omise: 0`, { exact: true }),
  ).toBeVisible();
}

// From the product list (the table; the mobile cards are hidden at this width).
export async function openProduct(page: Page, name: string): Promise<void> {
  await page.goto("/ro/dashboard/products");
  await page.getByRole("table").getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

export function versionLink(page: Page, version: number) {
  return page
    .getByRole("region", { name: "Versiuni" })
    .getByRole("link", { name: new RegExp(`^Versiunea ${version}(\\D|$)`) });
}

// The version history comes from the router.refresh() after a generation's
// "done"; on the dev server with 4 workers that refresh has taken over 5 s.
export const REFRESH_TIMEOUT = 15_000;

// Waits until a finished generation is saved and the page has refreshed.
export async function expectGenerated(page: Page, version: number): Promise<void> {
  // The toast (exact: the sr-only status line contains the same words).
  await expect(page.getByText(`Salvată ca ciornă, versiunea ${version}.`, { exact: true })).toBeVisible();
  await expect(versionLink(page, version)).toBeVisible({ timeout: REFRESH_TIMEOUT });
}

// Clicks Generate (or Regenerate) and waits until the new version is saved.
export async function generate(page: Page, expectedVersion: number): Promise<void> {
  const name = expectedVersion === 1 ? "Generează descrierea" : "Generează din nou";
  await page.getByRole("button", { name }).click();
  await expectGenerated(page, expectedVersion);
}
