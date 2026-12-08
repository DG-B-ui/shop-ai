import { expect, test } from "@playwright/test";
import { expectGenerated, signUp, uploadCsvFile } from "./helpers/flows";

// Tester onboarding (task 9): the import page offers a made-up sample CSV
// (public/samples/produse-exemplu.csv) that goes through the whole flow.
// Every test signs up a new account (its own shop), so the sample's fixed
// handles and names never clash between parallel tests.

const SAMPLE_PATH = "/samples/produse-exemplu.csv";
const SAMPLE_COUNT = 8;
const SAMPLE_PRODUCT = "Săpun solid cu ovăz și miere";

test("the sample CSV downloads from the import page, imports cleanly and a product goes through to the export", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signUp(page, "sample");

  let sample: Buffer = Buffer.alloc(0);
  await test.step("the import page links to the sample file", async () => {
    await page.goto("/ro/dashboard/import");
    const link = page.getByRole("link", { name: "Descarcă un fișier de exemplu" });
    await expect(link).toHaveAttribute("href", SAMPLE_PATH);
    await expect(link).toHaveAttribute("download", /.*/);

    const response = await page.request.get(SAMPLE_PATH);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^text\/csv/);
    sample = await response.body();
  });

  await test.step("the file imports with no errors", async () => {
    await uploadCsvFile(page, sample);
    await expect(
      page.getByText(`Noi: ${SAMPLE_COUNT} · Actualizări: 0 · Erori: 0`, { exact: true }),
    ).toBeAttached();
    await page.getByRole("button", { name: `Importă ${SAMPLE_COUNT} produse` }).click();
    await expect(page.getByRole("heading", { name: "Import finalizat" })).toBeVisible();
    await expect(
      page.getByRole("main").getByText(`Adăugate: ${SAMPLE_COUNT} · Actualizate: 0 · Omise: 0`, { exact: true }),
    ).toBeVisible();
  });

  await test.step("generate (fake API) and approve one sample product", async () => {
    await page.goto("/ro/dashboard/products");
    await page.getByRole("table").getByRole("link", { name: SAMPLE_PRODUCT }).click();
    await expect(page.getByRole("heading", { level: 1, name: SAMPLE_PRODUCT })).toBeVisible();
    await page.getByRole("button", { name: "Generează descrierea" }).click();
    await expectGenerated(page, 1);
    await page.getByRole("button", { name: "Aprobă", exact: true }).click();
    await expect(page.getByText("Versiunea 1 a fost aprobată")).toBeVisible();
  });

  await test.step("the export counts it", async () => {
    await page.goto("/ro/dashboard/export");
    await expect(page.getByRole("heading", { level: 1, name: "Export pentru Shopify" })).toBeVisible();
    await expect(page.getByText("Un produs va fi exportat", { exact: true })).toBeVisible();
  });
});

test("the sample CSV link is translated in the English UI", async ({ page }) => {
  await signUp(page, "sample-en");
  await page.goto("/en/dashboard/import");
  await expect(page.getByRole("link", { name: "Download a sample file" })).toHaveAttribute("href", SAMPLE_PATH);
});
