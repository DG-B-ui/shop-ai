"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

// RO / EN links to the current page in the other locale. The UI language only;
// it does not change the language of generated descriptions.
export function LocaleSwitcher() {
  const t = useTranslations("Header");
  const active = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("language")} className="flex gap-2 text-sm">
      {routing.locales.map((locale) => (
        <Link
          key={locale}
          href={pathname}
          locale={locale}
          lang={locale}
          aria-label={t(`${locale}Label`)}
          aria-current={locale === active ? "true" : undefined}
          className={
            locale === active
              ? "font-semibold underline"
              : "opacity-70 hover:opacity-100"
          }
        >
          {t(locale)}
        </Link>
      ))}
    </nav>
  );
}
