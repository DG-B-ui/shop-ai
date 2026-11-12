import { getRequestConfig } from "next-intl/server";
import { locale as rootLocale } from "next/root-params";
import { isLocale, routing } from "./routing";

// The locale comes from the [locale] root segment via next/root-params, so
// pages stay prerenderable under cacheComponents (no headers() read).
export default getRequestConfig(async () => {
  const requested = await rootLocale();
  const locale = isLocale(requested) ? requested : routing.defaultLocale;
  return {
    locale,
    // Dates are formatted on the server; the shops are in Romania.
    timeZone: "Europe/Bucharest",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
