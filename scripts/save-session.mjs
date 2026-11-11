// Signs in to the running app through the real sign-in form and saves the
// session as a Playwright storage-state file, for scripts/screenshots.mjs
// (SCREENSHOT_STORAGE_STATE). The file holds a live session cookie: it is
// git-ignored (.auth/) and must never be committed.
//
// Usage (dev server running on :3000):
//   SCREENSHOT_EMAIL=you@example.com SCREENSHOT_PASSWORD=... node scripts/save-session.mjs
//   optional: BASE_URL (default http://localhost:3000),
//             SESSION_FILE (default .auth/session.json)

import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const SESSION_FILE = path.resolve(process.env.SESSION_FILE ?? ".auth/session.json");
const email = process.env.SCREENSHOT_EMAIL;
const password = process.env.SCREENSHOT_PASSWORD;

if (!email || !password) {
  console.error("Set SCREENSHOT_EMAIL and SCREENSHOT_PASSWORD (your dev account).");
  process.exit(1);
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  // Same labels as the e2e tests (Romanian UI).
  await page.goto(`${BASE_URL}/ro/sign-in`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Parolă").fill(password);
  await page.getByRole("button", { name: "Intră în cont" }).click();

  try {
    await page.waitForURL("**/ro/dashboard", { timeout: 15_000 });
  } catch {
    const alert = await page.locator("form").getByRole("alert").textContent().catch(() => null);
    throw new Error(`Sign-in failed${alert ? `: ${alert.trim()}` : " (no redirect to /ro/dashboard)"}`);
  }

  await mkdir(path.dirname(SESSION_FILE), { recursive: true });
  await context.storageState({ path: SESSION_FILE });
  console.log(`Saved session to ${SESSION_FILE}`);
} finally {
  await browser.close();
}
