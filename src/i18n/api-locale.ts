import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import ro from "../../messages/ro.json";
import { isLocale, LOCALE_COOKIE, routing, type Locale } from "./routing";

const MESSAGES = { ro, en } satisfies Record<Locale, typeof ro>;

// Route handlers live outside /[locale] and cannot use next/root-params, so
// they take the UI locale from the NEXT_LOCALE cookie (set by src/proxy.ts).
export function localeFromCookieHeader(cookieHeader: string | null): Locale {
  for (const part of cookieHeader?.split(";") ?? []) {
    const [name, ...rest] = part.trim().split("=");
    if (name === LOCALE_COOKIE) {
      const value = rest.join("=");
      return isLocale(value) ? value : routing.defaultLocale;
    }
  }
  return routing.defaultLocale;
}

// A plain translator (no request config) for API error messages.
export function apiTranslator(locale: Locale) {
  return createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: "ApiErrors",
  });
}
