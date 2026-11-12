// Takes full-page screenshots of one or more pages at 375 / 768 / 1280px,
// in light and dark theme, plus the mobile menu opened at 375px.
//
// Usage (dev server running on :3000):
//   node scripts/screenshots.mjs                       -> /ro/dev/styleguide
//   node scripts/screenshots.mjs /ro/dashboard /ro/dashboard/import
//   BASE_URL=https://your-app.vercel.app node scripts/screenshots.mjs /ro
//   node scripts/screenshots.mjs --out="D:\Screenshots\shop-ai"   -> custom folder
//   (or set SCREENSHOT_DIR in .env.local / the shell to make it the default)
//
// Pages behind login: set SCREENSHOT_STORAGE_STATE to a Playwright storage-state
// JSON file (a logged-in session), e.g. the one the e2e setup writes.
//
// Output: <out dir>/<timestamp>/<page>__<width>__<theme>[__menu].png

import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const STORAGE_STATE = process.env.SCREENSHOT_STORAGE_STATE;
const WIDTHS = [375, 768, 1280];
const THEMES = ["light", "dark"];
const THEME_STORAGE_KEY = "theme"; // must match src/lib/theme.ts
const GOTO_TIMEOUT_MS = 60_000;
const BUSY_TIMEOUT_MS = 10_000;
const args = process.argv.slice(2);
const outArg = args.find((a) => a.startsWith("--out="));
const pages = args.filter((a) => !a.startsWith("--"));
if (pages.length === 0) pages.push("/ro/dev/styleguide");

// Output folder: --out=<path>, else SCREENSHOT_DIR, else ./screenshots.
// A timestamped subfolder is created inside it on every run.
const baseDir = outArg?.slice("--out=".length) || process.env.SCREENSHOT_DIR || "screenshots";
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = path.resolve(baseDir, stamp);
await mkdir(outDir, { recursive: true });

const slug = (p) =>
  p.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9-]+/g, "_").replace(/^_+|_+$/g, "") || "home";
const browser = await chromium.launch();
try {
  for (const theme of THEMES) {
    for (const width of WIDTHS) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        deviceScaleFactor: 1,
        colorScheme: theme,
        ...(STORAGE_STATE ? { storageState: STORAGE_STATE } : {}),
      });
      // Set the stored theme before any page script runs (no flash, no toggle clicks).
      await context.addInitScript(
        ([key, value]) => {
          try {
            localStorage.setItem(key, value);
          } catch {}
        },
        [THEME_STORAGE_KEY, theme],
      );

      const page = await context.newPage();
      for (const p of pages) {
        const name = `${slug(p)}__${width}__${theme}`;
        // Not "networkidle": in dev, link prefetching (e.g. ~30 product rows)
        // keeps the network busy. 60s covers the first cold compile.
        await page.goto(BASE_URL + p, { waitUntil: "load", timeout: GOTO_TIMEOUT_MS });
        await page.evaluate(() => document.fonts.ready);
        // Wait for pending UI (aria-busy) to finish, but never block the run on it.
        await page
          .waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, {
            timeout: BUSY_TIMEOUT_MS,
          })
          .catch(() => console.warn(`! ${name}: still aria-busy after ${BUSY_TIMEOUT_MS / 1000}s`));
        // Let transitions settle.
        await page.waitForTimeout(300);

        const actual = await page.evaluate(() => document.documentElement.dataset.theme);
        if (actual !== theme) console.warn(`! ${name}: data-theme is "${actual}", expected "${theme}"`);

        await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
        console.log(`✓ ${name}`);

        // Mobile: also capture the navigation sheet opened (viewport only).
        if (width === 375) {
          const menuButton = page.getByRole("button", { name: /deschide meniul|open menu/i }).first();
          if (await menuButton.isVisible().catch(() => false)) {
            await menuButton.click();
            await page.waitForTimeout(400);
            await page.screenshot({ path: path.join(outDir, `${name}__menu.png`) });
            console.log(`✓ ${name}__menu`);
            await page.keyboard.press("Escape");
          }
        }
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`\nSaved to ${outDir}`);
