import type { Page } from "@playwright/test";

// Sign-up is invite-only (task 7.5). tests/e2e/global-setup.ts creates this
// code in the local dev database with enough uses for every e2e sign-up.
export const E2E_INVITE_CODE = "E2E-LOCAL";

// Fills the invite code field of the sign-up form (Romanian UI).
export async function fillInviteCode(page: Page, code = E2E_INVITE_CODE): Promise<void> {
  await page.getByLabel("Cod de invitație").fill(code);
}
