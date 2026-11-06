import { expect, test } from "@playwright/test";

// Unprefixed URLs pick the locale from the cookie, then Accept-Language, then ro.
// Playwright's Chromium sends en-US unless told otherwise.
test.use({ locale: "ro-RO" });

test("sends an English-language browser to /en", async ({ browser }) => {
  const context = await browser.newContext({ locale: "en-US" });
  const page = await context.newPage();

  await page.goto("/");

  await expect(page).toHaveURL("/en");
  await context.close();
});

test("defaults to Romanian and switches to English from the header", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL("/ro");
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");
  await expect(page.getByRole("link", { name: "Creează cont" })).toBeVisible();

  await page.getByRole("link", { name: "English" }).click();

  await expect(page).toHaveURL("/en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("link", { name: "Create account" })).toBeVisible();
});

test("keeps the page when switching language", async ({ page }) => {
  await page.goto("/ro/sign-in");

  await page.getByRole("link", { name: "English" }).click();

  await expect(page).toHaveURL("/en/sign-in");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("shows auth errors in English on /en", async ({ page }) => {
  await page.goto("/en/sign-in");
  await page.getByLabel("Email").fill(`nobody-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.locator("form").getByRole("alert")).toHaveText(
    "Wrong email or password.",
  );
});
