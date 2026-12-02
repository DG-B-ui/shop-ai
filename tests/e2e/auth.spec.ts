import { expect, test } from "@playwright/test";
import { fillInviteCode } from "./helpers/invite";

// Runs against the local dev database (shop_ai); each run leaves one user behind.
test("sign up, log out, log in", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  const password = "parola-e2e-123";

  await page.goto("/ro/sign-up");
  await page.getByLabel("Nume").fill("Utilizator E2E");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Parolă").fill(password);
  await fillInviteCode(page);
  await page.getByRole("button", { name: "Creează cont" }).click();

  await expect(page).toHaveURL("/ro/dashboard");
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("Magazinul meu")).toBeVisible();

  await page.getByRole("button", { name: "Ieși din cont" }).click();
  await expect(page).toHaveURL("/ro/sign-in");

  await page.goto("/ro/dashboard");
  await expect(page).toHaveURL("/ro/sign-in");

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Parolă").fill(password);
  await page.getByRole("button", { name: "Intră în cont" }).click();

  await expect(page).toHaveURL("/ro/dashboard");
  await expect(page.getByText(email)).toBeVisible();
});
