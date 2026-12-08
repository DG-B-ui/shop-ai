import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD, signUp } from "./helpers/flows";

// With Cache Components, Next keeps up to 3 routes alive in a hidden
// <Activity> instead of unmounting them. The auth forms must still come back
// empty with an enabled button, and no password or invite code may stay in
// the document, not even on a hidden page. Locators are scoped to the visible
// <main> (getByRole skips hidden routes).

function visible(page: Page) {
  return page.getByRole("main");
}

// Every password and invite-code input in the whole document, hidden routes included.
async function expectNoSecretsInDom(page: Page) {
  const values = await page
    .locator('input[type="password"], input[name="inviteCode"]')
    .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
  expect(values.filter((value) => value !== "")).toEqual([]);
}

async function signOut(page: Page) {
  await visible(page).getByRole("button", { name: "Ieși din cont" }).click();
  await expect(page).toHaveURL("/ro/sign-in");
}

// Sign-out is a full page load; the submit button is enabled once the form has
// hydrated, so waiting for it is what a user does too.
async function signIn(page: Page, email: string) {
  const main = visible(page);
  const submit = main.getByRole("button", { name: "Intră în cont" });
  await expect(submit).toBeEnabled();
  await main.getByLabel("Email").fill(email);
  await main.getByLabel("Parolă").fill(E2E_PASSWORD);
  await submit.click();
  await expect(page).toHaveURL("/ro/dashboard");
}

async function expectEmptySignIn(page: Page) {
  const main = visible(page);
  await expect(main.getByLabel("Email")).toHaveValue("");
  await expect(main.getByLabel("Parolă")).toHaveValue("");
  await expect(main.getByRole("button", { name: "Intră în cont" })).toBeEnabled();
  await expectNoSecretsInDom(page);
}

test("sign-up, sign out, then the sign-up form is empty and enabled", async ({ page }) => {
  await signUp(page, "auth-state");
  await signOut(page);

  await visible(page).getByRole("link", { name: "Creează cont" }).click();
  await expect(page).toHaveURL("/ro/sign-up");

  const main = visible(page);
  await expect(main.getByLabel("Nume")).toHaveValue("");
  await expect(main.getByLabel("Email")).toHaveValue("");
  await expect(main.getByLabel("Parolă")).toHaveValue("");
  await expect(main.getByLabel("Cod de invitație")).toHaveValue("");
  await expect(main.getByRole("button", { name: "Creează cont" })).toBeEnabled();
  await expectNoSecretsInDom(page);
});

test("sign-in, sign out, then the sign-in form is empty and signs in again without a reload", async ({ page }) => {
  const { email } = await signUp(page, "auth-state");
  await signOut(page);
  await signIn(page, email);
  await signOut(page);

  await expectEmptySignIn(page);

  await signIn(page, email);
  // The sign-out button is usable again too.
  await expect(visible(page).getByRole("button", { name: "Ieși din cont" })).toBeEnabled();
  await signOut(page);
});

// Before hydration the form is plain HTML: a native GET submit would put the
// password in the URL. Two layers stop it: the submit is disabled until
// hydration (which also blocks Enter) and the form is method="post".
// JavaScript is blocked here so the page never hydrates.
for (const path of ["/ro/sign-in", "/ro/sign-up"]) {
  test(`before hydration, ${path} can't be submitted (no password in the URL)`, async ({ page }) => {
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto(path);
    const main = visible(page);

    await expect(main.getByRole("button", { name: /^(Intră în cont|Creează cont)$/ })).toBeDisabled();
    await main.getByLabel("Email").fill("pre-hydration@example.com");
    await main.getByLabel("Parolă").fill(E2E_PASSWORD);
    await main.getByLabel("Parolă").press("Enter");

    await page.waitForTimeout(500);
    expect(page.url()).not.toContain("password");
    expect(new URL(page.url()).search).toBe("");
    await expect(page).toHaveURL(path);
    // Second layer: even if the button were enabled, a native submit is a POST.
    await expect(main.locator("form")).toHaveAttribute("method", "post");
  });
}

// Back brings the kept sign-in page back with no server request, so the proxy
// can't redirect; RedirectIfSignedIn sends a signed-in user on to the
// dashboard (task 9). The hidden sign-in page was emptied when it was hidden.
test("going back to the sign-in page after signing in lands on the dashboard, with no password left in the page", async ({
  page,
}) => {
  const { email } = await signUp(page, "auth-state");
  await signOut(page);
  await signIn(page, email);

  await page.goBack();
  await expect(page).toHaveURL("/ro/dashboard");

  await expectNoSecretsInDom(page);
});
