import Image from "next/image";
import type { Locale } from "@/i18n/routing";
import sizes from "./landing-images.json";

// A demo-shop screenshot in the visitor's theme and at a readable scale: the
// page holds a light and a dark variant of a "desktop" crop (from lg up, where
// the step column is about 580 px) and a "mobile" crop (below lg, the real
// mobile UI). CSS shows one of the four (the theme is only known in the
// browser) and lazy loading skips the hidden ones. Files: public/landing/,
// made by scripts/landing-images.ts, which writes their sizes to
// landing-images.json.

export const LANDING_SHOTS = ["products", "product", "export"] as const;
export type LandingShot = (typeof LANDING_SHOTS)[number];
type Theme = "light" | "dark";
type Variant = "desktop" | "mobile";

const SIZES = sizes as Record<string, { width: number; height: number }>;

export function screenshotImage(shot: LandingShot, locale: Locale, theme: Theme, variant: Variant) {
  const name = `${shot}-${locale}-${theme}-${variant}`;
  const size = SIZES[name];
  if (!size) throw new Error(`No landing image "${name}": run npm run landing:images`);
  return { src: `/landing/${name}.webp`, ...size };
}

// Theme outside, breakpoint inside: one class per wrapper, so no two display
// utilities compete on the same element.
const THEMES: { theme: Theme; className: string }[] = [
  { theme: "light", className: "dark:hidden" },
  { theme: "dark", className: "hidden dark:block" },
];
const VARIANTS: { variant: Variant; className: string; sizes: string }[] = [
  { variant: "desktop", className: "hidden lg:block", sizes: "582px" },
  { variant: "mobile", className: "lg:hidden", sizes: "(min-width: 768px) 430px, 100vw" },
];

export function ThemedScreenshot({
  shot,
  locale,
  alt,
  className,
}: {
  shot: LandingShot;
  locale: Locale;
  alt: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {THEMES.map(({ theme, className: themeClass }) => (
        <div key={theme} className={themeClass}>
          {VARIANTS.map(({ variant, className: variantClass, sizes: imageSizes }) => {
            const image = screenshotImage(shot, locale, theme, variant);
            return (
              <div key={variant} className={variantClass}>
                <Image
                  src={image.src}
                  width={image.width}
                  height={image.height}
                  alt={alt}
                  sizes={imageSizes}
                  className="h-auto w-full"
                />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
