import type { Metadata } from "next";
import type { Locale } from "@/i18n/routing";

// Social and alternate-language metadata for the public pages. Next replaces a
// parent's openGraph / twitter as a whole, so every page that sets its own
// title builds them here. Relative URLs resolve against metadataBase (the
// root layout, siteUrl()).

export const SITE_NAME = "shop-ai";
export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

const OG_LOCALES: Record<Locale, string> = { ro: "ro_RO", en: "en_US" };

// Static, committed images made by scripts/landing-images.mjs.
export function ogImagePath(locale: Locale): string {
  return `/og/og-${locale}.png`;
}

// path: the page below the locale ("" for the home page, "/privacy").
export function localeAlternates(locale: Locale, path: string): NonNullable<Metadata["alternates"]> {
  return {
    canonical: `/${locale}${path}`,
    languages: { ro: `/ro${path}`, en: `/en${path}`, "x-default": `/ro${path}` },
  };
}

export function socialMetadata({
  locale,
  title,
  description,
  path,
  imageAlt,
}: {
  locale: Locale;
  title: string;
  description: string;
  /** The page below the locale; leave out for defaults shared by many pages (no og:url). */
  path?: string;
  imageAlt: string;
}): Pick<Metadata, "openGraph" | "twitter"> {
  const image = { url: ogImagePath(locale), ...OG_IMAGE_SIZE, alt: imageAlt };
  return {
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: OG_LOCALES[locale],
      title,
      description,
      ...(path === undefined ? {} : { url: `/${locale}${path}` }),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: image.url, alt: imageAlt }],
    },
  };
}
