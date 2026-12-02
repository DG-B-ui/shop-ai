import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { fakeRequests } from "./helpers/fake-anthropic";
import {
  REFRESH_TIMEOUT,
  generate,
  importProducts,
  openProduct,
  signUp,
  testProducts,
  uniqueId,
  versionLink,
} from "./helpers/flows";

// The core flow of Phase 1, end to end: sign up with an invite → import a
// Shopify CSV → generate → edit → approve → regenerate → export. Generation
// goes through the real route, service and database; only the Anthropic API
// is the local fake server (playwright.config.ts), so no real API call is made.

test("sign up, import, generate, edit, approve, regenerate, export", async ({ page }) => {
  // One long serial flow; the 30 s default is for single steps.
  test.setTimeout(90_000);
  const id = uniqueId();
  const products = testProducts(id);
  const product = products[0];
  const editedTitle = `Lumânare de soia turnată manual ${id}`;

  await test.step("sign up with the invite code", async () => {
    await signUp(page, "core");
  });

  await test.step("import a CSV: preview, then confirm", async () => {
    await importProducts(page, products);
  });

  await test.step("open a product", async () => {
    await openProduct(page, product.name);
    await expect(page.getByRole("heading", { level: 3, name: "Nicio descriere încă" })).toBeVisible();
  });

  await test.step("generate a description (fake API)", async () => {
    await generate(page, 1);

    const requests = await fakeRequests(id);
    expect(requests).toEqual([
      expect.objectContaining({ productName: product.name, maxTokens: 4000, effort: "low", stream: true, status: 200 }),
    ]);
  });

  await test.step("edit one field and save a new version", async () => {
    await page.getByRole("button", { name: "Editează", exact: true }).click();
    await page.getByLabel("Titlu SEO").fill(editedTitle);
    await page.getByRole("button", { name: "Salvează ca versiune nouă" }).click();

    await expect(page.getByText("Versiunea 2 a fost salvată")).toBeVisible();
    await expect(versionLink(page, 2)).toBeVisible({ timeout: REFRESH_TIMEOUT });
  });

  await test.step("approve", async () => {
    await page.getByRole("button", { name: "Aprobă", exact: true }).click();

    await expect(page.getByText("Versiunea 2 a fost aprobată")).toBeVisible();
    await expect(page.getByRole("button", { name: "Retrage aprobarea" })).toBeVisible();
  });

  await test.step("regenerate: a new draft next to the approved version", async () => {
    await generate(page, 3);

    // In the page header only: version 3 (a draft) is on screen, so the
    // description panel has no new-draft badge of its own.
    await expect(page.getByRole("main").getByText("Ciornă nouă", { exact: true })).toHaveCount(1, {
      timeout: REFRESH_TIMEOUT,
    });
    await expect(page.getByRole("main").getByText("Ciornă nouă", { exact: true })).toBeVisible();
    expect(await fakeRequests(id)).toHaveLength(2);
  });

  await test.step("export: the counts, then the CSV has the approved version", async () => {
    await page.getByRole("navigation").getByRole("link", { name: "Export" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "Export pentru Shopify" })).toBeVisible();
    await expect(page.getByText("Un produs va fi exportat", { exact: true })).toBeVisible();

    const downloading = page.waitForEvent("download");
    await page.getByRole("link", { name: "Descarcă CSV" }).click();
    const download = await downloading;

    const csv = readFileSync((await download.path())!, "utf8");
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe('"Title","URL handle","Description","SEO title","SEO description"');
    expect(csv).toContain(`"${product.handle}"`);
    // The approved version 2 (the edited title), not the newer draft 3.
    expect(csv).toContain(`"${editedTitle}"`);
    expect(csv).not.toContain("varianta 2");
    for (const other of products.slice(1)) expect(csv).not.toContain(other.handle);
    expect(csv).toMatch(/[șț]/);
    expect(csv).not.toMatch(/[şţŞŢ]/);
  });
});
