import { expect, test } from "@playwright/test";
import { fillInviteCode } from "./helpers/invite";

// Runs against the local dev database (shop_ai); each run leaves one user behind.
// A new account has nothing approved: the export page says so, the download
// is disabled, and the route refuses with a translated error. A download
// with approved products needs a real generation, so the file itself is
// covered by the route and service tests.
test("a new shop's export page explains there is nothing to export yet", async ({ page }) => {
  await page.goto("/ro/sign-up");
  await page.getByLabel("Nume").fill("Utilizator E2E");
  await page.getByLabel("Email").fill(`e2e-export-${Date.now()}@example.com`);
  await page.getByLabel("Parolă").fill("parola-e2e-123");
  await fillInviteCode(page);
  await page.getByRole("button", { name: "Creează cont" }).click();
  await expect(page).toHaveURL("/ro/dashboard");

  await page.getByRole("navigation").getByRole("link", { name: "Export" }).first().click();
  await expect(page).toHaveURL("/ro/dashboard/export");
  await expect(page.getByRole("heading", { level: 1, name: "Export pentru Shopify" })).toBeVisible();
  await expect(page.getByText("Niciun produs nu va fi exportat")).toBeVisible();
  await expect(page.getByRole("button", { name: "Descarcă CSV" })).toBeDisabled();

  const response = await page.request.get("/api/export/shopify");
  expect(response.status()).toBe(404);
  expect(await response.json()).toEqual({ error: expect.stringContaining("Nu ai încă nimic de exportat") });
});
