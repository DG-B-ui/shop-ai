import { describe, expect, it } from "vitest";
import { localeAlternates, OG_IMAGE_SIZE, ogImagePath, socialMetadata } from "./metadata";

describe("ogImagePath", () => {
  it("has one 1200×630 image per locale", () => {
    expect(ogImagePath("ro")).toBe("/og/og-ro.png");
    expect(ogImagePath("en")).toBe("/og/og-en.png");
    expect(OG_IMAGE_SIZE).toEqual({ width: 1200, height: 630 });
  });
});

describe("localeAlternates", () => {
  it("links the page in both locales, with Romanian as x-default", () => {
    expect(localeAlternates("en", "/privacy")).toEqual({
      canonical: "/en/privacy",
      languages: { ro: "/ro/privacy", en: "/en/privacy", "x-default": "/ro/privacy" },
    });
  });

  it("uses /ro and /en for the home page", () => {
    expect(localeAlternates("ro", "")).toEqual({
      canonical: "/ro",
      languages: { ro: "/ro", en: "/en", "x-default": "/ro" },
    });
  });
});

describe("socialMetadata", () => {
  it("builds Open Graph and Twitter metadata with the locale's image", () => {
    const metadata = socialMetadata({ locale: "en", title: "T", description: "D", path: "", imageAlt: "Alt" });

    expect(metadata.openGraph).toMatchObject({
      type: "website",
      siteName: "shop-ai",
      locale: "en_US",
      title: "T",
      description: "D",
      url: "/en",
      images: [{ url: "/og/og-en.png", width: 1200, height: 630, alt: "Alt" }],
    });
    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "T",
      description: "D",
      images: [{ url: "/og/og-en.png", alt: "Alt" }],
    });
  });

  it("leaves out og:url without a path (the root layout's defaults)", () => {
    const metadata = socialMetadata({ locale: "ro", title: "T", description: "D", imageAlt: "A" });
    expect(metadata.openGraph).not.toHaveProperty("url");
  });

  it("uses ro_RO for Romanian", () => {
    const metadata = socialMetadata({ locale: "ro", title: "T", description: "D", path: "/privacy", imageAlt: "A" });
    expect(metadata.openGraph).toMatchObject({ locale: "ro_RO", url: "/ro/privacy" });
  });
});
