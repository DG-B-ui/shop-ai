import { expect, test } from "@playwright/test";
import { fillInviteCode } from "./helpers/invite";

// Runs against the local dev database (shop_ai); each run leaves one user behind.
test("the shop's description language persists and is independent of the UI language", async ({
  page,
}) => {
  await page.goto("/ro/sign-up");
  await page.getByLabel("Nume").fill("Utilizator E2E");
  await page.getByLabel("Email").fill(`e2e-lang-${Date.now()}@example.com`);
  await page.getByLabel("Parolă").fill("parola-e2e-123");
  await fillInviteCode(page);
  await page.getByRole("button", { name: "Creează cont" }).click();
  await expect(page).toHaveURL("/ro/dashboard");

  const select = page.getByLabel("Limba descrierilor");
  await expect(select).toHaveValue("ro");

  await select.selectOption("en");
  await page.getByRole("button", { name: "Salvează" }).click();
  await expect(select).toHaveValue("en");
  // The save is a server action: wait until it has finished before reloading.
  await expect(page.getByText("Setare salvată.", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Limba descrierilor")).toHaveValue("en");

  // The UI stays Romanian; switching the UI to English keeps the setting.
  await page.goto("/en/dashboard");
  await expect(page.getByLabel("Description language")).toHaveValue("en");
});
