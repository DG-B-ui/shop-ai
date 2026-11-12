"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn, focusRing } from "@/lib/utils";

// RO / EN links to the current page in the other locale. The UI language only;
// it does not change the language of generated descriptions. The current
// language is marked with aria-current, a filled background and bold text.
// Same size as LocaleSwitcher. Its Suspense fallback in the app shell: under
// a dynamic segment usePathname suspends during prerendering.
export function LocaleSwitcherSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="inline-flex rounded-md border border-border p-0.5"
    >
      {routing.locales.map((locale) => (
        <span key={locale} className="inline-flex min-h-10 min-w-10 md:min-h-7 md:min-w-8" />
      ))}
    </div>
  );
}

export function LocaleSwitcher() {
  const t = useTranslations("Header");
  const active = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("language")} className="inline-flex rounded-md border border-border p-0.5">
      {routing.locales.map((locale) => {
        const current = locale === active;
        return (
          <Link
            key={locale}
            href={pathname}
            locale={locale}
            lang={locale}
            aria-label={t(`${locale}Label`)}
            aria-current={current ? "true" : undefined}
            className={cn(
              "inline-flex min-h-10 min-w-10 items-center justify-center rounded-sm px-2 text-xs transition-colors md:min-h-7 md:min-w-8",
              focusRing,
              current
                ? "bg-secondary font-semibold text-foreground"
                : "font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {t(locale)}
          </Link>
        );
      })}
    </nav>
  );
}
