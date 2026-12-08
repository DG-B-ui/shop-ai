import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { demoProductId } from "../src/server/dev/demo-ids";

// The landing page's images (task 9), made from the running app so they show
// the real UI and the real demo shop:
// - public/landing/<shot>-<locale>-<theme>-<variant>.webp: one element of a
//   demo page per step, clipped so its text stays readable where it is shown:
//     products: the product list, header + 6 rows (table) / 6 cards (mobile)
//     product:  the teapot's description panel, down to the long description
//     export:   the "what the file contains" card with the download button
//   "desktop" is captured at the width the landing column has from lg up
//   (about 580 px), "mobile" at 390 px (the real mobile UI), both at 2×.
//   Their sizes go to src/components/landing/landing-images.json for next/image.
// - public/og/og-<locale>.png: the Open Graph image, a 1200×630 screenshot of
//   the dev-only /[locale]/dev/og-image page (light theme), which uses the
//   product screenshot above, so it runs second.
//
// Usage (dev server on :3000, demo shop seeded with npm run db:seed:demo):
//   npm run landing:images
//   BASE_URL=http://localhost:3100 npm run landing:images

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const LOCALES = ["ro", "en"] as const;
const THEMES = ["light", "dark"] as const;
const THEME_STORAGE_KEY = "theme"; // must match src/lib/theme.ts
const LANDING_DIR = join(process.cwd(), "public", "landing");
const OG_DIR = join(process.cwd(), "public", "og");
const MANIFEST = join(process.cwd(), "src", "components", "landing", "landing-images.json");
const EXAMPLE_HANDLE = "ceainic-ceramica"; // src/components/landing/landing-example.ts
const SCALE = 2;
const ROWS = 6;
// Room around the clipped element, so its border and shadow stay visible.
const MARGIN = 4;
// Tall enough that each clipped region is on screen, so its lazy images load.
const VIEWPORT_HEIGHT = 2000;

type Variant = "desktop" | "mobile";
type Rect = { x: number; y: number; width: number; height: number };

// Viewport widths: the list needs md (768) for its table; the product panel
// and the export card stack into one column below lg, about 580 px wide at 640.
const VIEWPORTS: Record<string, Record<Variant, number>> = {
  products: { desktop: 768, mobile: 390 },
  product: { desktop: 640, mobile: 390 },
  export: { desktop: 640, mobile: 390 },
};

const LONG_DESCRIPTION_LABEL = { ro: "Descriere lungă", en: "Long description" } as const;
const EXPORT_CARD_TITLE = { ro: "Ce conține fișierul", en: "What the file contains" } as const;

const SHOTS: Record<string, { path: string; clip: (page: Page, locale: (typeof LOCALES)[number]) => Promise<Rect> }> = {
  products: {
    path: "/demo/products",
    // Table header + the first rows (md and up), or the first cards (mobile).
    clip: (page) =>
      // No named helpers inside evaluate: tsx would wrap them in __name(),
      // which doesn't exist in the page.
      page.evaluate((rows) => {
        const table = [...document.querySelectorAll("main table")].find((el) => (el as HTMLElement).offsetParent !== null);
        const container =
          table ?? [...document.querySelectorAll("main ul[aria-label]")].find((el) => (el as HTMLElement).offsetParent !== null);
        if (!container) throw new Error("no product table or card list");
        const items = table ? [...table.querySelectorAll("tbody tr")] : [...container.querySelectorAll(":scope > li")];
        if (items.length < rows) throw new Error(`only ${items.length} products listed`);
        const top = container.getBoundingClientRect();
        const last = items[rows - 1].getBoundingClientRect();
        return { x: top.left + window.scrollX, y: top.top + window.scrollY, width: top.width, height: last.bottom - top.top };
      }, ROWS),
  },
  product: {
    path: `/demo/products/${demoProductId(EXAMPLE_HANDLE)}`,
    // The description panel, from its title to the end of the long description.
    clip: (page, locale) =>
      page.evaluate((label) => {
        const section = document.querySelector('section[aria-labelledby="read-only-description-title"]');
        if (!section) throw new Error("no description panel");
        const labelEl = [...section.querySelectorAll("*")].find(
          (el) => el.children.length === 0 && el.textContent?.trim().toLowerCase() === label.toLowerCase(),
        );
        if (!labelEl) throw new Error(`no "${label}" field`);
        // The field is the label's ancestor that sits directly in the panel's field list.
        let field: Element = labelEl;
        while (field.parentElement && !field.parentElement.matches(".gap-5")) field = field.parentElement;
        const s = section.getBoundingClientRect();
        const f = field.getBoundingClientRect();
        const bottom = f.bottom + 12; // stops in the 20 px gap before the next field
        return { x: s.left + window.scrollX, y: s.top + window.scrollY, width: s.width, height: bottom - s.top };
      }, LONG_DESCRIPTION_LABEL[locale]),
  },
  export: {
    path: "/demo/export",
    clip: async (page, locale) => {
      const card = page.getByRole("region", { name: EXPORT_CARD_TITLE[locale] });
      return card.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + window.scrollX, y: r.top + window.scrollY, width: r.width, height: r.height };
      });
    },
  },
};

async function newPage(browser: Browser, theme: (typeof THEMES)[number], viewport: { width: number; height: number }, scale: number) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: theme });
  await context.addInitScript(
    ([key, value]) => {
      try {
        localStorage.setItem(key, value);
      } catch {}
    },
    [THEME_STORAGE_KEY, theme] as const,
  );
  return context.newPage();
}

async function settle(page: Page) {
  // The dev server's indicator (bottom left) is not part of the app.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.evaluate(() => document.fonts.ready);
  // Only rendered images on screen: lazy ones further down, or inside a hidden
  // breakpoint variant (the table below md), never load.
  await page.waitForFunction(
    () =>
      [...document.images]
        .filter((img) => img.offsetParent !== null && img.getBoundingClientRect().top < window.innerHeight)
        .every((img) => img.complete && img.naturalWidth > 0),
    null,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(300);
}

async function main() {
  mkdirSync(LANDING_DIR, { recursive: true });
  mkdirSync(OG_DIR, { recursive: true });
  const manifest: Record<string, { width: number; height: number }> = {};
  const browser = await chromium.launch();
  try {
    for (const theme of THEMES) {
      for (const [shot, { path, clip }] of Object.entries(SHOTS)) {
        for (const variant of ["desktop", "mobile"] as const) {
          const page = await newPage(browser, theme, { width: VIEWPORTS[shot][variant], height: VIEWPORT_HEIGHT }, SCALE);
          for (const locale of LOCALES) {
            const response = await page.goto(`${BASE_URL}/${locale}${path}`, { waitUntil: "load", timeout: 60_000 });
            if (!response?.ok()) throw new Error(`${path}: HTTP ${response?.status()} (is the demo shop seeded?)`);
            await settle(page);
            const rect = await clip(page, locale);
            const png = await page.screenshot({
              fullPage: true,
              clip: {
                x: Math.max(0, rect.x - MARGIN),
                y: Math.max(0, rect.y - MARGIN),
                width: rect.width + 2 * MARGIN,
                height: rect.height + 2 * MARGIN,
              },
            });
            const name = `${shot}-${locale}-${theme}-${variant}`;
            const file = join(LANDING_DIR, `${name}.webp`);
            const info = await sharp(png).webp({ quality: 82 }).toFile(file);
            manifest[name] = { width: info.width, height: info.height };
            console.log(`✓ ${name}.webp (${info.width}×${info.height}, ${Math.round(info.size / 1024)} KB)`);
          }
          await page.context().close();
        }
      }
    }
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
    console.log(`✓ ${MANIFEST}`);

    const page = await newPage(browser, "light", { width: 1200, height: 630 }, 1);
    for (const locale of LOCALES) {
      // The page imports landing-images.json, rewritten just above: the dev
      // server may still be recompiling, so try a few times.
      for (let attempt = 1; ; attempt++) {
        const response = await page.goto(`${BASE_URL}/${locale}/dev/og-image`, { waitUntil: "load", timeout: 60_000 });
        if (response?.ok() && (await page.locator("[data-og-image]").count()) === 1) break;
        if (attempt === 5) throw new Error(`/dev/og-image: HTTP ${response?.status()}`);
        await page.waitForTimeout(2000);
      }
      await settle(page);
      const png = await page.locator("[data-og-image]").screenshot();
      const file = join(OG_DIR, `og-${locale}.png`);
      const info = await sharp(png).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(file);
      console.log(`✓ og-${locale}.png (${info.width}×${info.height}, ${Math.round(info.size / 1024)} KB)`);
    }
    await page.context().close();
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
