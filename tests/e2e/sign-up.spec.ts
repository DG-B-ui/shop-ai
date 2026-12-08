import { expect, test } from "@playwright/test";
import { uniqueId } from "./helpers/flows";
import { E2E_INVITE_CODE, fillInviteCode } from "./helpers/invite";

// Sign-up is invite-only (task 7.5). Runs against the local dev database
// (shop_ai); the successful sign-up leaves one user behind.

async function fillAccount(page: import("@playwright/test").Page, email: string) {
  await page.getByLabel("Nume").fill("Utilizator E2E");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Parolă").fill("parola-e2e-123");
}

test("the sign-up page says it is invite-only and how to ask for a code", async ({ page }) => {
  await page.goto("/ro/sign-up");

  await expect(page.getByText("Conturile se creează doar cu invitație")).toBeVisible();
  await expect(page.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.linkedin\.com\/in\//,
  );
});

test("without a code the form is not sent", async ({ page }) => {
  await page.goto("/ro/sign-up");
  await fillAccount(page, `e2e-nocode-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Creează cont" }).click();

  await expect(page).toHaveURL("/ro/sign-up");
  await expect(page.getByLabel("Cod de invitație")).toHaveJSProperty("validity.valueMissing", true);
});

test("the server refuses a sign-up without a code, whatever the UI does", async ({ request }) => {
  const response = await request.post("/api/auth/sign-up/email", {
    data: { name: "Fără cod", email: `e2e-api-${Date.now()}@example.com`, password: "parola-e2e-123" },
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toMatchObject({ code: "INVITE_CODE_REQUIRED" });
});

test("a wrong code shows a translated error and creates no account", async ({ page }) => {
  const email = `e2e-badcode-${Date.now()}@example.com`;
  await page.goto("/ro/sign-up");
  await fillAccount(page, email);
  await fillInviteCode(page, "NU-EXISTA-1");
  await page.getByRole("button", { name: "Creează cont" }).click();

  await expect(page.getByText("Codul de invitație nu este valid sau a expirat.")).toBeVisible();
  await expect(page).toHaveURL("/ro/sign-up");

  // No account was created: signing in with the same details fails.
  await page.goto("/ro/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Parolă").fill("parola-e2e-123");
  await page.getByRole("button", { name: "Intră în cont" }).click();
  await expect(page.getByText("Email sau parolă greșită.")).toBeVisible();
});

test("a wrong code shows the English error in the English UI", async ({ page }) => {
  await page.goto("/en/sign-up");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(`e2e-badcode-en-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("parola-e2e-123");
  await page.getByLabel("Invite code").fill("NOT-A-CODE-1");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.getByText("This invite code is not valid or has expired.")).toBeVisible();
});

// Tester onboarding (task 9): the invite link /ro/sign-up?code=… fills the
// field in, in display form; the server normalizes it as for a typed code.
test("an invite link's ?code= fills in the code, and the account is created with it", async ({ page }) => {
  await page.goto(`/ro/sign-up?code=${E2E_INVITE_CODE.toLowerCase()}`);
  await expect(page.getByLabel("Cod de invitație")).toHaveValue("E2EL-OCAL");

  await fillAccount(page, `e2e-codelink-${uniqueId()}@example.com`);
  await page.getByRole("button", { name: "Creează cont" }).click();

  await expect(page).toHaveURL("/ro/dashboard");
});

test("an over-long ?code= leaves the field empty", async ({ page }) => {
  await page.goto(`/ro/sign-up?code=${"A".repeat(65)}`);
  await expect(page.getByRole("button", { name: "Creează cont" })).toBeEnabled();
  await expect(page.getByLabel("Cod de invitație")).toHaveValue("");
});

test("a valid code, typed in lowercase, creates the account", async ({ page }) => {
  await page.goto("/ro/sign-up");
  await fillAccount(page, `e2e-code-${Date.now()}@example.com`);
  await fillInviteCode(page, E2E_INVITE_CODE.toLowerCase());
  await page.getByRole("button", { name: "Creează cont" }).click();

  await expect(page).toHaveURL("/ro/dashboard");
  await expect(page.getByText("Magazinul meu")).toBeVisible();
});
