import { expect, test } from "@playwright/test";
import { ACCESS_REQUEST_URL, PROFILE_URL, SOURCE_URL } from "../../src/lib/contact";
import { signUp } from "./helpers/flows";

// The landing page (task 9, part 2): static, RO and EN, CTAs, privacy page,
// social metadata. The demo shop is seeded by the global setup.

const LOCALES = [
  {
    locale: "ro",
    h1: "Descrieri de produs în română, scrise din datele pe care le ai deja",
    demo: "Vezi magazinul demo",
    signUp: "Creează cont",
    signIn: "Intră în cont",
    linkedIn: "Cere unul pe LinkedIn",
    privacy: "Confidențialitate",
    signUpPrivacy: "Confidențialitate",
    source: "Cod sursă",
    generatedWith: "Generată cu Claude Haiku 5.5",
  },
  {
    locale: "en",
    h1: "Romanian product descriptions, written from the data you already have",
    demo: "See the demo shop",
    signUp: "Create account",
    signIn: "Sign in",
    linkedIn: "Ask for one on LinkedIn",
    privacy: "Privacy",
    signUpPrivacy: "Privacy",
    source: "Source code",
    generatedWith: "Generated with Claude Haiku 5.5",
  },
] as const;

for (const l of LOCALES) {
  test.describe(`landing page (${l.locale})`, () => {
    test("loads with its heading, steps and the before/after example", async ({ page }) => {
      const response = await page.goto(`/${l.locale}`);

      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", l.locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(l.h1);
      // Three steps, each with a screenshot that has alt text.
      await expect(page.locator("#steps li")).toHaveCount(3);
      for (const img of await page.locator("#steps img:visible").all()) {
        await expect(img).toHaveAttribute("alt", /.+/);
      }
      // The before/after: the demo shop's teapot, imported text and generated title.
      const example = page.locator("#example");
      await expect(example).toContainText("Capacitate 600 ml, potrivit pentru 2–3 căni de ceai.");
      await expect(example).toContainText("Ceainic din porțelan alb Atelier Lut, 600 ml");
      await expect(example).toContainText("Claude Haiku 5.5");
    });

    test("the primary CTA opens the demo shop", async ({ page }) => {
      await page.goto(`/${l.locale}`);
      await page.getByRole("link", { name: l.demo }).first().click();

      // /demo opens the product list.
      await expect(page).toHaveURL(`/${l.locale}/demo/products`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });

    test("the before/after links to the version it shows, with the model named for people", async ({ page }) => {
      await page.goto(`/${l.locale}`);
      await page.locator("#example").getByRole("link").click();

      await expect(page).toHaveURL(new RegExp(`/${l.locale}/demo/products/[0-9a-f-]{36}\\?v=1$`));
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Ceainic din porțelan alb");
      // The version line and the history name the model, not its API id.
      await expect(page.getByText(l.generatedWith).first()).toBeVisible();
      await expect(page.getByText("claude-haiku-5-5")).toHaveCount(0);
    });

    test("sign-up, sign-in and LinkedIn links go to the right places", async ({ page }) => {
      await page.goto(`/${l.locale}`);

      const linkedIn = page.getByRole("link", { name: l.linkedIn }).first();
      await expect(linkedIn).toHaveAttribute("href", ACCESS_REQUEST_URL);
      await expect(linkedIn).toHaveAttribute("target", "_blank");
      await expect(page.getByRole("link", { name: l.signIn, exact: true }).first()).toHaveAttribute(
        "href",
        `/${l.locale}/sign-in`,
      );

      await page.getByRole("link", { name: l.signUp, exact: true }).first().click();
      await expect(page).toHaveURL(`/${l.locale}/sign-up`);
    });

    test("the footer credits the author and links to the privacy page", async ({ page }) => {
      await page.goto(`/${l.locale}`);
      const footer = page.getByRole("contentinfo");

      await expect(footer.getByRole("link", { name: "Dan George" })).toHaveAttribute("href", PROFILE_URL);
      const source = footer.getByRole("link", { name: l.source, exact: true });
      await expect(source).toHaveAttribute("href", SOURCE_URL);
      await expect(source).toHaveAttribute("target", "_blank");

      await footer.getByRole("link", { name: l.privacy }).click();
      await expect(page).toHaveURL(`/${l.locale}/privacy`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(l.privacy);
      await expect(page.getByRole("main")).toContainText("Anthropic");
    });

    test("the sign-up page links to the privacy page", async ({ page }) => {
      await page.goto(`/${l.locale}/sign-up`);
      await page.getByRole("main").getByRole("link", { name: l.signUpPrivacy }).click();

      await expect(page).toHaveURL(`/${l.locale}/privacy`);
    });

    test("has social metadata, an og:image that loads and hreflang alternates", async ({ page, request }) => {
      await page.goto(`/${l.locale}`);

      const ogImage = await page.locator('meta[property="og:image"]').first().getAttribute("content");
      expect(ogImage).toMatch(new RegExp(`^https?://[^/]+/og/og-${l.locale}\.png$`));
      const image = await request.get(ogImage!);
      expect(image.status()).toBe(200);
      expect(image.headers()["content-type"]).toBe("image/png");

      await expect(page.locator('meta[property="og:image:width"]').first()).toHaveAttribute("content", "1200");
      await expect(page.locator('meta[property="og:image:height"]').first()).toHaveAttribute("content", "630");
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/${l.locale}$`));
      for (const [hreflang, path] of [
        ["ro", "/ro"],
        ["en", "/en"],
        ["x-default", "/ro"],
      ]) {
        await expect(page.locator(`link[rel="alternate"][hreflang="${hreflang}"]`)).toHaveAttribute(
          "href",
          new RegExp(`${path}$`),
        );
      }
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    });
  });
}

test.describe("language control in the public header", () => {
  test("on a phone it is one compact menu button", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/ro");
    const header = page.getByRole("banner");

    // The segmented RO/EN links are the desktop layout.
    await expect(header.getByRole("link", { name: "English" })).toBeHidden();
    const trigger = header.getByRole("button", { name: "Limba: Română" });
    await expect(trigger).toBeVisible();
    // One row: the header stays as tall as the logo row.
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(57);

    await trigger.click();
    await page.getByRole("menuitem", { name: "English" }).click();
    await expect(page).toHaveURL("/en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("banner").getByRole("button", { name: "Language: English" })).toBeVisible();
  });

  test("on desktop it keeps the RO/EN links", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/ro");
    const header = page.getByRole("banner");

    await expect(header.getByRole("button", { name: "Limba: Română" })).toBeHidden();
    await header.getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL("/en");
  });
});

test("the dashboard is noindex", async ({ page }) => {
  await signUp(page, "landing-noindex");

  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
