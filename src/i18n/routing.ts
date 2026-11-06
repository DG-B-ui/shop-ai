import { hasLocale } from "next-intl";
import { defineRouting } from "next-intl/routing";

// UI language only. The language of generated descriptions is a separate,
// per-shop setting (docs/phase-1.md).
export const routing = defineRouting({
  locales: ["ro", "en"],
  defaultLocale: "ro",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];

export const LOCALE_COOKIE = "NEXT_LOCALE";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && hasLocale(routing.locales, value);
}
