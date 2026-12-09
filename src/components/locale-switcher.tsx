"use client";

import { CheckIcon, GlobeIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { cn, focusRing } from "@/lib/utils";

// Same size as LocaleSwitcher. Its Suspense fallback in the app shell and the
// demo header: under a dynamic segment usePathname suspends during
// prerendering.
export function LocaleSwitcherSkeleton({ compactOnMobile = false }: { compactOnMobile?: boolean }) {
  return (
    <>
      {compactOnMobile && <span aria-hidden="true" className="inline-flex h-10 w-16 md:hidden" />}
      <div
        aria-hidden="true"
        className={cn(
          "rounded-md border border-border p-0.5",
          compactOnMobile ? "hidden md:inline-flex" : "inline-flex",
        )}
      >
        {routing.locales.map((locale) => (
          <span key={locale} className="inline-flex min-h-10 min-w-10 md:min-h-7 md:min-w-8" />
        ))}
      </div>
    </>
  );
}

// RO / EN: the current page in the other locale. The UI language only; it
// does not change the language of generated descriptions. Segmented links,
// the current one marked with aria-current, a filled background and bold
// text. With compactOnMobile (the public and demo headers), below md it is
// one globe button with a small menu instead, so the header stays one compact
// row next to the logo.
export function LocaleSwitcher({ compactOnMobile = false }: { compactOnMobile?: boolean }) {
  const t = useTranslations("Header");
  const active = useLocale();
  const pathname = usePathname();

  return (
    <>
      {compactOnMobile && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="h-10 gap-1 px-2 text-xs font-semibold md:hidden"
              aria-label={t("languageCurrent", { language: t(`${active}Label`) })}
            >
              <GlobeIcon aria-hidden="true" />
              {t(active)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{t("language")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {routing.locales.map((locale) => (
              <DropdownMenuItem key={locale} asChild>
                <Link
                  href={pathname}
                  locale={locale}
                  lang={locale}
                  aria-current={locale === active ? "true" : undefined}
                >
                  <CheckIcon aria-hidden="true" className={cn(locale !== active && "invisible")} />
                  {t(`${locale}Label`)}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <nav
        aria-label={t("language")}
        className={cn(
          "rounded-md border border-border p-0.5",
          compactOnMobile ? "hidden md:inline-flex" : "inline-flex",
        )}
      >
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
    </>
  );
}
