import { expect, test } from "@playwright/test";
import { signUp } from "./helpers/flows";

// Signed-in users never see the sign-in or sign-up form (task 9). Two layers:
// - src/proxy.ts checks the session for real when an auth page is requested
//   with a session cookie: valid → dashboard; stale → the page, and the cookie
//   is cleared (no redirect loop with the dashboard's cookie-only check);
// - RedirectIfSignedIn on the auth pages, for a page brought back from the
//   client router's kept routes with no request (Back; auth-state.spec.ts).

test("a signed-in user is sent from sign-in and sign-up to the dashboard", async ({ page }) => {
  await signUp(page, "auth-redirect");

  for (const path of ["/ro/sign-in", "/ro/sign-up?code=ABCD-EFGH", "/en/sign-in"]) {
    await page.goto(path);
    await expect(page).toHaveURL(path.startsWith("/en") ? "/en/dashboard" : "/ro/dashboard");
  }
});

test("a stale session cookie shows the sign-in page and is cleared, with no redirect loop", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "better-auth.session_token", value: "stale.token", url: baseURL! }]);

  await page.goto("/ro/sign-in");
  await expect(page).toHaveURL("/ro/sign-in");
  await expect(page.getByRole("main").getByRole("button", { name: "Intră în cont" })).toBeEnabled();
  const names = (await context.cookies()).map((cookie) => cookie.name);
  expect(names).not.toContain("better-auth.session_token");
});

test("a stale cookie on the dashboard ends on sign-in, not in a loop", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "better-auth.session_token", value: "stale.token", url: baseURL! }]);

  await page.goto("/ro/dashboard");
  await expect(page).toHaveURL("/ro/sign-in");
  await expect(page.getByRole("main").getByRole("button", { name: "Intră în cont" })).toBeEnabled();
});

test("after sign-out the sign-in page stays", async ({ page }) => {
  await signUp(page, "auth-redirect");
  await page.getByRole("main").getByRole("button", { name: "Ieși din cont" }).click();
  await expect(page).toHaveURL("/ro/sign-in");

  // Long enough for the client check's session request to come back.
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL("/ro/sign-in");
  await expect(page.getByRole("main").getByRole("button", { name: "Intră în cont" })).toBeEnabled();
});
